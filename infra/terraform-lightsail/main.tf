###############################################################################
# TradeAlgo single-server AWS footprint (Lightsail, Mumbai)
#
#   Internet
#      │
#   [Lightsail static IPv4]  (free while attached)
#      │
#   Lightsail Micro 1 GB ($7/mo, 40 GB SSD, 2 TB transfer, ap-south-1)
#      ├── Ubuntu 24.04 + Docker + Compose
#      ├── Caddy     :80/:443  (automatic TLS)
#      ├── app       :8080     (React SPA + Fastify API + relays)
#      ├── postgres  :5432     (private Docker network, persistent volume)
#      ├── adminer   :8080     (private; exposed only at admin.<domain> + basic auth)
#      └── backups   pg_dump -> S3 nightly (retained 30 days)
#
#   S3 bucket      private, TLS-only, lifecycle-expired dumps
#   IAM user       scoped write-only-ish access for the backup script
#   AWS Budget     $12/month canary with email alerts
#
# Deliberately absent: RDS, NAT, ALB, EC2, EIP, CloudWatch, KMS keys, extra
# instances, snapshots. Lightsail plans are flat monthly prices.
###############################################################################

locals {
  name_prefix = "${var.project_name}-${var.environment}"

  tags = merge(
    {
      Project   = var.project_name
      Owner     = var.owner
      ManagedBy = "terraform"
    },
    {},
  )

  az = var.availability_zone != "" ? var.availability_zone : data.aws_availability_zones.available.names[0]
}

data "aws_caller_identity" "current" {}

data "aws_availability_zones" "available" {
  state = "available"

  filter {
    name   = "opt-in-status"
    values = ["opt-in-not-required"]
  }
}

###############################################################################
# SSH key pair for deploys (private key is an output for GitHub secrets)
###############################################################################

resource "aws_lightsail_key_pair" "deploy" {
  name       = "${local.name_prefix}-deploy"
  public_key = var.ssh_public_key != "" ? trimspace(var.ssh_public_key) : null
}

###############################################################################
# S3 backup bucket (created before the instance so cloud-init can use it)
###############################################################################

resource "aws_s3_bucket" "backups" {
  bucket        = "${var.project_name}-lightsail-backups-${data.aws_caller_identity.current.account_id}"
  force_destroy = true

  tags = {
    Name    = "${local.name_prefix}-backups"
    Purpose = "postgres-dumps"
  }
}

resource "aws_s3_bucket_public_access_block" "backups" {
  bucket = aws_s3_bucket.backups.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "backups" {
  bucket = aws_s3_bucket.backups.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "backups" {
  bucket = aws_s3_bucket.backups.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_versioning" "backups" {
  bucket = aws_s3_bucket.backups.id

  versioning_configuration {
    status = "Disabled"
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "backups" {
  bucket = aws_s3_bucket.backups.id

  rule {
    id     = "expire-old-backups"
    status = "Enabled"

    filter {}

    expiration {
      days = var.backup_retention_days
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }
}

data "aws_iam_policy_document" "backups_tls" {
  statement {
    sid       = "DenyInsecureTransport"
    effect    = "Deny"
    actions   = ["s3:*"]
    resources = [aws_s3_bucket.backups.arn, "${aws_s3_bucket.backups.arn}/*"]

    principals {
      type        = "*"
      identifiers = ["*"]
    }

    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }
}

resource "aws_s3_bucket_policy" "backups" {
  bucket = aws_s3_bucket.backups.id
  policy = data.aws_iam_policy_document.backups_tls.json

  depends_on = [aws_s3_bucket_public_access_block.backups]
}

###############################################################################
# Scoped IAM user for the nightly backup script
###############################################################################

resource "aws_iam_user" "backup" {
  name = "${local.name_prefix}-backup"
  path = "/service/"

  tags = {
    Name = "${local.name_prefix}-backup"
  }
}

data "aws_iam_policy_document" "backup" {
  statement {
    sid       = "PutDumps"
    effect    = "Allow"
    actions   = ["s3:PutObject", "s3:GetObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.backups.arn}/postgres/*"]
  }

  statement {
    sid       = "ListBucket"
    effect    = "Allow"
    actions   = ["s3:ListBucket", "s3:GetBucketLocation"]
    resources = [aws_s3_bucket.backups.arn]
  }
}

resource "aws_iam_user_policy" "backup" {
  name   = "${local.name_prefix}-backup-s3"
  user   = aws_iam_user.backup.name
  policy = data.aws_iam_policy_document.backup.json
}

resource "aws_iam_access_key" "backup" {
  user = aws_iam_user.backup.name
}

###############################################################################
# Lightsail instance + static IP + firewall
###############################################################################

resource "aws_lightsail_instance" "app" {
  name              = "${local.name_prefix}-app"
  availability_zone = local.az
  blueprint_id      = var.blueprint_id
  bundle_id         = var.bundle_id
  key_pair_name     = aws_lightsail_key_pair.deploy.name

  user_data = templatefile("${path.module}/cloud-init.sh.tftpl", {
    backup_script            = file("${path.module}/../../scripts/aws/pg-backup.sh")
    backup_access_key_id     = aws_iam_access_key.backup.id
    backup_secret_access_key = aws_iam_access_key.backup.secret
    aws_region               = var.aws_region
    backup_bucket            = aws_s3_bucket.backups.bucket
  })

  tags = {
    Name = "${local.name_prefix}-app"
    Role = "application"
  }
}

resource "aws_lightsail_static_ip" "app" {
  name = "${local.name_prefix}-ip"
}

resource "aws_lightsail_static_ip_attachment" "app" {
  static_ip_name = aws_lightsail_static_ip.app.name
  instance_name  = aws_lightsail_instance.app.name
}

resource "aws_lightsail_instance_public_ports" "app" {
  instance_name = aws_lightsail_instance.app.name

  port_info {
    protocol  = "tcp"
    from_port = 22
    to_port   = 22
    cidrs     = var.ssh_cidrs
  }

  port_info {
    protocol  = "tcp"
    from_port = 80
    to_port   = 80
    cidrs     = ["0.0.0.0/0"]
  }

  port_info {
    protocol  = "tcp"
    from_port = 443
    to_port   = 443
    cidrs     = ["0.0.0.0/0"]
  }
}

###############################################################################
# Budget canary
###############################################################################

resource "aws_budgets_budget" "monthly" {
  count = var.enable_budget ? 1 : 0

  name              = "${local.name_prefix}-lightsail-monthly"
  budget_type       = "COST"
  limit_amount      = tostring(var.budget_limit_usd)
  limit_unit        = "USD"
  time_unit         = "MONTHLY"
  time_period_start = "2024-01-01_00:00"
  time_period_end   = "2087-06-15_00:00"

  dynamic "notification" {
    for_each = var.budget_alert_email == "" ? [] : [1]

    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = 80
      threshold_type             = "PERCENTAGE"
      notification_type          = "ACTUAL"
      subscriber_email_addresses = [var.budget_alert_email]
    }
  }

  dynamic "notification" {
    for_each = var.budget_alert_email == "" ? [] : [1]

    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = 100
      threshold_type             = "PERCENTAGE"
      notification_type          = "ACTUAL"
      subscriber_email_addresses = [var.budget_alert_email]
    }
  }

  dynamic "notification" {
    for_each = var.budget_alert_email == "" ? [] : [1]

    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = 100
      threshold_type             = "PERCENTAGE"
      notification_type          = "FORECASTED"
      subscriber_email_addresses = [var.budget_alert_email]
    }
  }
}

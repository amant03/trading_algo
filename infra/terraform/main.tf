###############################################################################
# Free-tier AWS footprint for TradeAlgo
#
#   Internet
#      |
#   [Internet Gateway]            <- free
#      |
#   public subnet 10.0.0.0/24 (ap-south-1a)  ---> EC2 t3.micro + Elastic IP
#   public subnet 10.0.1.0/24 (ap-south-1b)  ---> (RDS subnet group member)
#                                                   |
#                                              RDS PostgreSQL db.t3.micro
#
# Deliberately absent because they are the usual "surprise bill" services:
# NAT Gateway, Application Load Balancer, ECR, VPC interface endpoints,
# multi-AZ RDS, autoscaling groups, extra Elastic IPs, KMS customer keys.
###############################################################################

locals {
  name_prefix = "${var.project_name}-${var.environment}"

  tags = merge(
    {
      Project   = var.project_name
      Owner     = var.owner
      ManagedBy = "terraform"
    },
    var.extra_tags,
  )

  # RDS insists on a subnet group spanning two AZs. Both subnets are public
  # (route to the IGW) which is free; no NAT is involved.
  azs            = slice(data.aws_availability_zones.available.names, 0, 2)
  public_subnets = { for index, az in local.azs : az => cidrsubnet(var.vpc_cidr, 8, index) }

  # SSH is opt-in. The default posture is "no inbound 22 at all", with access
  # through SSM Session Manager over the instance's outbound HTTPS connection.
  ssh_enabled = var.allowed_ssh_cidr != ""
  ssh_key     = local.ssh_enabled && var.ssh_key_name != "" ? var.ssh_key_name : null

  ami_id = var.ami_id != "" ? var.ami_id : data.aws_ami.al2023.id
}

data "aws_caller_identity" "current" {}

data "aws_availability_zones" "available" {
  state = "available"

  # Ignore Local Zones / Wavelength so the first two entries are real regions.
  filter {
    name   = "opt-in-status"
    values = ["opt-in-not-required"]
  }
}

data "aws_ami" "al2023" {
  most_recent = true
  owners      = ["amazon"]

  filter {
    name   = "name"
    values = ["al2023-ami-2023.*-x86_64"]
  }

  filter {
    name   = "architecture"
    values = ["x86_64"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }

  filter {
    name   = "root-device-type"
    values = ["ebs"]
  }
}

###############################################################################
# Network
###############################################################################

resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = {
    Name = "${local.name_prefix}-vpc"
    Tier = "public"
  }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name = "${local.name_prefix}-igw"
  }
}

resource "aws_subnet" "public" {
  for_each = local.public_subnets

  vpc_id                  = aws_vpc.main.id
  cidr_block              = each.value
  availability_zone       = each.key
  map_public_ip_on_launch = true

  tags = {
    Name = "${local.name_prefix}-public-${each.key}"
    Tier = "public"
  }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }

  tags = {
    Name = "${local.name_prefix}-public-rt"
  }
}

resource "aws_route_table_association" "public" {
  for_each = aws_subnet.public

  subnet_id      = each.value.id
  route_table_id = aws_route_table.public.id
}

# The VPC's default security group is not used by anything. Strip its rules so
# an accidentally-launched instance cannot talk to its neighbours.
resource "aws_default_security_group" "default" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name = "${local.name_prefix}-default-deny"
  }
}

###############################################################################
# Security groups
###############################################################################

resource "aws_security_group" "ec2" {
  name        = "${local.name_prefix}-ec2"
  description = "Public HTTP(S) plus optional operator SSH; application ports stay private"
  vpc_id      = aws_vpc.main.id

  dynamic "ingress" {
    for_each = local.ssh_enabled ? [var.allowed_ssh_cidr] : []

    content {
      description = "SSH from the operator IP only"
      from_port   = 22
      to_port     = 22
      protocol    = "tcp"
      cidr_blocks = [ingress.value]
    }
  }

  ingress {
    description = "HTTP (Caddy redirects to HTTPS once a domain is configured)"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  ingress {
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    description = "Outbound for package installs, SSM and market-data APIs"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${local.name_prefix}-ec2-sg"
  }
}

resource "aws_security_group" "rds" {
  name        = "${local.name_prefix}-rds"
  description = "PostgreSQL reachable only from the app instance"
  vpc_id      = aws_vpc.main.id

  ingress {
    description     = "PostgreSQL from the EC2 security group only"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.ec2.id]
  }

  egress {
    description = "Default egress; RDS never initiates connections to the app"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${local.name_prefix}-rds-sg"
  }
}

###############################################################################
# IAM: SSM Session Manager, no inbound SSH required
###############################################################################

data "aws_iam_policy_document" "ec2_assume" {
  statement {
    sid     = "EC2AssumeRole"
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "ec2_ssm" {
  name               = "${local.name_prefix}-ec2-ssm"
  description        = "EC2 role for SSM Session Manager and backup writes"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume.json

  tags = {
    Name = "${local.name_prefix}-ec2-ssm"
  }
}

resource "aws_iam_role_policy_attachment" "ssm_core" {
  role       = aws_iam_role.ec2_ssm.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

data "aws_iam_policy_document" "ec2_backups" {
  statement {
    sid       = "ReadWriteBackupBucket"
    effect    = "Allow"
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.backups.arn}/*"]
  }

  statement {
    sid       = "ListBackupBucket"
    effect    = "Allow"
    actions   = ["s3:ListBucket", "s3:GetBucketLocation"]
    resources = [aws_s3_bucket.backups.arn]
  }

  statement {
    sid       = "WriteAppLogs"
    effect    = "Allow"
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"]
    resources = ["${aws_cloudwatch_log_group.app.arn}:*"]
  }
}

resource "aws_iam_role_policy" "ec2_backups" {
  name   = "${local.name_prefix}-backups-and-logs"
  role   = aws_iam_role.ec2_ssm.id
  policy = data.aws_iam_policy_document.ec2_backups.json
}

resource "aws_iam_instance_profile" "ec2" {
  name = "${local.name_prefix}-ec2"
  role = aws_iam_role.ec2_ssm.name
}

###############################################################################
# EC2 application host
###############################################################################

resource "aws_instance" "app" {
  ami           = local.ami_id
  instance_type = var.instance_type
  subnet_id     = aws_subnet.public[local.azs[0]].id

  vpc_security_group_ids      = [aws_security_group.ec2.id]
  iam_instance_profile        = aws_iam_instance_profile.ec2.name
  key_name                    = local.ssh_key
  associate_public_ip_address = true

  # IMDSv2 only: blocks the classic SSRF credential-theft path.
  metadata_options {
    http_endpoint = "enabled"
    http_tokens   = "required"
  }

  # "standard" credits prevents t3 "unlimited" CPU-burst surplus charges.
  # You lose burst performance, not money.
  credit_specification {
    cpu_credits = "standard"
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = var.root_volume_size
    encrypted             = true
    delete_on_termination = true
  }

  user_data = <<-EOT
    #!/bin/bash
    set -euo pipefail
    # Amazon Linux 2023 ships the SSM agent; this only guarantees it is running.
    systemctl enable --now amazon-ssm-agent || true
  EOT

  tags = {
    Name = "${local.name_prefix}-app"
    Role = "application"
  }

  depends_on = [
    aws_route_table_association.public,
    aws_iam_role_policy_attachment.ssm_core,
  ]
}

resource "aws_eip" "app" {
  domain   = "vpc"
  instance = aws_instance.app.id

  tags = {
    Name = "${local.name_prefix}-eip"
  }

  depends_on = [aws_internet_gateway.main]
}

###############################################################################
# Backups: S3 bucket capped by lifecycle (5 GB free allowance)
###############################################################################

resource "aws_s3_bucket" "backups" {
  # Account id keeps the name globally unique without a random suffix.
  bucket = "${var.project_name}-backups-${data.aws_caller_identity.current.account_id}"

  # Destroy must be able to empty the bucket; see the destroy runbook.
  force_destroy = true

  tags = {
    Name    = "${local.name_prefix}-backups"
    Purpose = "postgres-dumps-and-app-backups"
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

# Versioning stays off: every retained version is billable storage and would
# eat the 5 GB free allowance invisibly.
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
      days = var.s3_backup_retention_days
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
# RDS PostgreSQL (single-AZ, 20 GB gp2, 7-day backups)
###############################################################################

resource "aws_db_subnet_group" "main" {
  name       = "${local.name_prefix}-db"
  subnet_ids = [for subnet in aws_subnet.public : subnet.id]

  tags = {
    Name = "${local.name_prefix}-db-subnets"
  }
}

resource "aws_db_instance" "postgres" {
  identifier = "${local.name_prefix}-pg"

  engine         = "postgres"
  engine_version = var.db_engine_version
  instance_class = var.db_instance_class

  allocated_storage     = var.db_allocated_storage
  max_allocated_storage = 0
  storage_type          = "gp2"
  storage_encrypted     = true

  db_name  = var.db_name
  username = var.db_username
  password = var.db_password

  # Pinned to the EC2 AZ: cross-AZ database traffic is billable and slower.
  availability_zone      = local.azs[0]
  db_subnet_group_name   = aws_db_subnet_group.main.name
  vpc_security_group_ids = [aws_security_group.rds.id]
  publicly_accessible    = false
  multi_az               = false

  backup_retention_period  = var.db_backup_retention_days
  backup_window            = "19:00-19:30"
  maintenance_window       = "sun:20:00-sun:20:30"
  copy_tags_to_snapshot    = true
  delete_automated_backups = true

  auto_minor_version_upgrade  = true
  allow_major_version_upgrade = false
  apply_immediately           = false

  performance_insights_enabled = false
  monitoring_interval          = 0

  # Deliberate free-tier teardown defaults: no orphaned snapshots, no
  # protected instance that `terraform destroy` cannot remove.
  deletion_protection = false
  skip_final_snapshot = true

  tags = {
    Name = "${local.name_prefix}-postgres"
    Role = "database"
  }
}

###############################################################################
# Logging (7-day retention keeps storage inside the free allowance)
###############################################################################

resource "aws_cloudwatch_log_group" "app" {
  name              = "/aws/ec2/${local.name_prefix}"
  retention_in_days = var.log_retention_days

  tags = {
    Name = "${local.name_prefix}-logs"
  }
}

###############################################################################
# Budget canary ($1/month, email notifications, no SNS topic required)
###############################################################################

resource "aws_budgets_budget" "monthly" {
  count = var.enable_budget ? 1 : 0

  name              = "${local.name_prefix}-monthly"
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
      notification_type          = "FORECASTED"
      subscriber_email_addresses = [var.budget_alert_email]
    }
  }
}

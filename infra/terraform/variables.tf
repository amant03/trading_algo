###############################################################################
# Inputs
#
# Every default here is chosen for the AWS 12-month free tier. The validations
# are cost guardrails, not style preferences: they make an expensive typo fail
# at `terraform validate` time instead of on the invoice.
###############################################################################

variable "aws_region" {
  description = "AWS region. ap-south-1 (Mumbai) is the closest region to NSE data and offers free-tier-eligible t3.micro / db.t3.micro."
  type        = string
  default     = "ap-south-1"
}

variable "project_name" {
  description = "Short lowercase project slug. Used in resource names and the S3 backup bucket."
  type        = string
  default     = "trading-algo"

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{2,23}$", var.project_name))
    error_message = "project_name must be 3-24 chars, start with a letter, and contain only lowercase letters, digits and hyphens."
  }
}

variable "owner" {
  description = "Owner tag value. Used by Cost Explorer and by the IAM policy scoping in docs/devops/AWS-SETUP.md."
  type        = string
  default     = "amant03"
}

variable "environment" {
  description = "Deployment environment. Included in every resource name."
  type        = string
  default     = "production"

  validation {
    condition     = contains(["dev", "staging", "production"], var.environment)
    error_message = "environment must be one of: dev, staging, production."
  }
}

variable "vpc_cidr" {
  description = "CIDR block for the VPC. /16 gives room for the two /24 public subnets RDS needs."
  type        = string
  default     = "10.0.0.0/16"

  validation {
    condition     = can(cidrhost(var.vpc_cidr, 0))
    error_message = "vpc_cidr must be a valid IPv4 CIDR block, e.g. 10.0.0.0/16."
  }
}

variable "allowed_ssh_cidr" {
  description = "Optional single CIDR allowed to reach port 22, e.g. 203.0.113.7/32. Empty string (default) means no SSH at all: use SSM Session Manager instead."
  type        = string
  default     = ""

  validation {
    condition     = var.allowed_ssh_cidr == "" || can(cidrhost(var.allowed_ssh_cidr, 0))
    error_message = "Set allowed_ssh_cidr to \"\" (recommended) or to one CIDR such as 203.0.113.7/32. 0.0.0.0/0 is rejected by the security review in docs/devops/AWS-SETUP.md."
  }
}

variable "ssh_key_name" {
  description = "Optional name of an EXISTING EC2 key pair. Only used when allowed_ssh_cidr is set. Leave empty to keep the instance keyless (SSM only)."
  type        = string
  default     = ""
}

variable "domain" {
  description = "Optional public DNS name for the app. Empty string means the app is reached by the Elastic IP. A Route 53 hosted zone is NOT free ($0.50/month), so leave this empty unless you already own the domain."
  type        = string
  default     = ""

  validation {
    condition     = var.domain == "" || can(regex("^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\\.[a-z]{2,}$", var.domain))
    error_message = "domain must be empty or a bare lowercase hostname like app.example.com (no scheme, no trailing slash)."
  }
}

variable "instance_type" {
  description = "EC2 instance type. Locked to free-tier-eligible sizes on purpose."
  type        = string
  default     = "t3.micro"

  validation {
    condition     = contains(["t3.micro", "t2.micro"], var.instance_type)
    error_message = "Free-tier guard: only t3.micro or t2.micro are allowed. Anything larger bills from the first hour."
  }
}

variable "ami_id" {
  description = "Optional AMI override. Empty string resolves the latest Amazon Linux 2023 x86_64 AMI for the region."
  type        = string
  default     = ""
}

variable "root_volume_size" {
  description = "Root EBS volume size in GB. The free tier covers 30 GB of EBS total, so 20 GB leaves headroom."
  type        = number
  default     = 20

  validation {
    condition     = var.root_volume_size >= 8 && var.root_volume_size <= 30
    error_message = "root_volume_size must be between 8 and 30 GB (30 GB is the whole free EBS allowance)."
  }
}

variable "db_instance_class" {
  description = "RDS instance class. db.t3.micro is the free-tier single-AZ size; db.t4g.micro is the equivalent in regions where only the Graviton class is listed as free."
  type        = string
  default     = "db.t3.micro"

  validation {
    condition     = contains(["db.t3.micro", "db.t2.micro", "db.t4g.micro"], var.db_instance_class)
    error_message = "Free-tier guard: only db.t3.micro, db.t2.micro or db.t4g.micro are allowed. Larger classes bill hourly and are not covered by the free tier."
  }
}

variable "db_engine_version" {
  description = "PostgreSQL major version. The provider resolves the latest minor release of this major."
  type        = string
  default     = "16"
}

variable "db_allocated_storage" {
  description = "RDS storage in GB. The free tier covers exactly 20 GB of gp2, so this is fixed."
  type        = number
  default     = 20

  validation {
    condition     = var.db_allocated_storage == 20
    error_message = "Free-tier guard: RDS allocated_storage must stay at 20 GB (the entire free gp2 allowance)."
  }
}

variable "db_name" {
  description = "Initial database name created inside the PostgreSQL instance."
  type        = string
  default     = "trading_algo"

  validation {
    condition     = can(regex("^[a-z][a-z0-9_]{0,62}$", var.db_name))
    error_message = "db_name must start with a lowercase letter and contain only lowercase letters, digits and underscores."
  }
}

variable "db_username" {
  description = "RDS master username. Not a secret, but not 'postgres' (reserved by RDS for PostgreSQL)."
  type        = string
  default     = "trading_algo"

  validation {
    condition     = can(regex("^[a-zA-Z][a-zA-Z0-9_]{0,15}$", var.db_username))
    error_message = "db_username must start with a letter and contain only letters, digits and underscores (max 16 chars)."
  }
}

variable "db_password" {
  description = "RDS master password. Supply via TF_VAR_db_password or terraform.tfvars; never commit it."
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.db_password) >= 12 && length(var.db_password) <= 64 && !can(regex("[/\"@]", var.db_password)) && var.db_password != "change-me-16-chars-min"
    error_message = "db_password must be 12-64 chars and must not contain /, \" or @ (RDS restriction). Replace the example placeholder with a real password."
  }
}

variable "db_backup_retention_days" {
  description = "Automated backup retention. The free tier covers 20 GB of backup storage; 7 days of a small DB stays far below that."
  type        = number
  default     = 7

  validation {
    condition     = var.db_backup_retention_days >= 0 && var.db_backup_retention_days <= 7
    error_message = "db_backup_retention_days must be between 0 and 7 to stay inside the free backup allowance."
  }
}

variable "s3_backup_retention_days" {
  description = "Days before objects in the backup bucket expire. Caps the bucket well under the 5 GB free S3 allowance."
  type        = number
  default     = 30

  validation {
    condition     = var.s3_backup_retention_days >= 1 && var.s3_backup_retention_days <= 90
    error_message = "s3_backup_retention_days must be between 1 and 90."
  }
}

variable "log_retention_days" {
  description = "CloudWatch Logs retention for the app log group. 7 days keeps ingestion + storage inside the 5 GB free allowance."
  type        = number
  default     = 7

  validation {
    condition     = contains([1, 3, 5, 7, 14, 30, 60, 90, 120, 150, 180, 365, 400, 545, 731, 1096, 1827, 2192, 2557, 2922, 3288, 3653], var.log_retention_days)
    error_message = "log_retention_days must be a value CloudWatch Logs accepts: 1, 3, 5, 7, 14, 30, 60, 90, 120, 150, 180, 365, 400, 545, 731, 1096, 1827, 2192, 2557, 2922, 3288 or 3653."
  }
}

variable "enable_budget" {
  description = "Create a monthly AWS Budget. The first two budgets are free and the Terraform resource needs no SNS topic."
  type        = bool
  default     = true
}

variable "budget_limit_usd" {
  description = "Monthly budget limit in USD. $1 is a canary: any real spend alerts almost immediately."
  type        = number
  default     = 1

  validation {
    condition     = var.budget_limit_usd > 0 && var.budget_limit_usd <= 10
    error_message = "budget_limit_usd must be greater than 0 and at most 10."
  }
}

variable "budget_alert_email" {
  description = "Email for budget alerts. Empty string creates the budget silently; set it to get 80% actual / 100% forecasted emails."
  type        = string
  default     = ""

  validation {
    condition     = var.budget_alert_email == "" || can(regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", var.budget_alert_email))
    error_message = "budget_alert_email must be empty or a valid email address."
  }
}

variable "extra_tags" {
  description = "Additional tags merged into the default Project / Owner / ManagedBy set."
  type        = map(string)
  default     = {}
}

###############################################################################
# Inputs — defaults are chosen for the cheapest predictable AWS setup:
# Lightsail 1 GB ($7/month, 40 GB SSD, 2 TB transfer, Mumbai) + $0.10/mo S3.
###############################################################################

variable "aws_region" {
  description = "AWS region. ap-south-1 (Mumbai) is closest to NSE data."
  type        = string
  default     = "ap-south-1"
}

variable "availability_zone" {
  description = "Lightsail availability zone. Empty string picks the first available AZ in the region."
  type        = string
  default     = ""
}

variable "project_name" {
  description = "Short lowercase project slug used in resource and bucket names."
  type        = string
  default     = "trading-algo"

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{2,23}$", var.project_name))
    error_message = "project_name must be 3-24 chars, start with a letter, and contain only lowercase letters, digits and hyphens."
  }
}

variable "environment" {
  description = "Deployment environment."
  type        = string
  default     = "production"

  validation {
    condition     = contains(["dev", "staging", "production"], var.environment)
    error_message = "environment must be one of: dev, staging, production."
  }
}

variable "owner" {
  description = "Owner tag value."
  type        = string
  default     = "amant03"
}

variable "blueprint_id" {
  description = "Lightsail OS blueprint. Ubuntu 24.04 LTS is the supported default."
  type        = string
  default     = "ubuntu_24_04"
}

variable "bundle_id" {
  description = "Lightsail plan. micro_3_0 = 1 GB / 40 GB / $7/mo. small_3_0 = 2 GB / $12/mo. Larger plans are rejected to prevent surprise bills."
  type        = string
  default     = "micro_3_0"

  validation {
    condition     = contains(["micro_3_0", "small_3_0"], var.bundle_id)
    error_message = "Cost guardrail: only micro_3_0 ($7/mo, 1 GB) or small_3_0 ($12/mo, 2 GB) are allowed."
  }
}

variable "ssh_cidrs" {
  description = "CIDRs allowed to reach SSH (22). CI deploy runners use dynamic IPs, so the default is world with key-only auth. Set your own /32 once you stop using CI SSH deploys."
  type        = list(string)
  default     = ["0.0.0.0/0"]

  validation {
    condition     = length(var.ssh_cidrs) > 0 && alltrue([for c in var.ssh_cidrs : can(cidrhost(c, 0))])
    error_message = "ssh_cidrs must be a non-empty list of valid IPv4 CIDRs."
  }
}

variable "ssh_public_key" {
  description = "OpenSSH public key (authorized_keys line) for the ubuntu deploy user. Recommended: generate a key locally/GitHub-side and set this so the private key never enters Terraform state. Empty lets Terraform generate a key pair and expose the private key as a sensitive output (local CLI only)."
  type        = string
  default     = ""
}

variable "backup_retention_days" {
  description = "Days to keep PostgreSQL dumps in S3. Local dumps are always pruned after 7 days."
  type        = number
  default     = 30

  validation {
    condition     = var.backup_retention_days >= 7 && var.backup_retention_days <= 365
    error_message = "backup_retention_days must be between 7 and 365."
  }
}

variable "enable_budget" {
  description = "Create an AWS Budgets canary. First two budgets are free."
  type        = bool
  default     = true
}

variable "budget_limit_usd" {
  description = "Monthly AWS budget limit in USD. Default $12 covers the $7 plan plus headroom; alerts fire at 80%/100% actual."
  type        = number
  default     = 12

  validation {
    condition     = var.budget_limit_usd >= 1 && var.budget_limit_usd <= 25
    error_message = "Cost guardrail: budget_limit_usd must be between 1 and 25."
  }
}

variable "budget_alert_email" {
  description = "Email address that receives budget alerts. Leave empty to skip notifications."
  type        = string
  default     = ""
}

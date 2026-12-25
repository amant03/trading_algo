###############################################################################
# Terraform + AWS provider pinning (Lightsail single-server stack)
#
# State lives in S3 with DynamoDB locking, same bootstrap bucket/table as the
# legacy EC2 stack but under a separate key:
#   trading-algo/lightsail/terraform.tfstate
#
#   terraform init -backend-config=backend.hcl
#
# Bootstrap commands: docs/devops/LIGHTSAIL-SETUP.md
###############################################################################

terraform {
  required_version = ">= 1.9.0, < 2.0.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }

  backend "s3" {}
}

provider "aws" {
  region = var.aws_region

  default_tags {
    tags = local.tags
  }
}

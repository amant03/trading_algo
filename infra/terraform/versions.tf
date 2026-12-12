###############################################################################
# Terraform and provider pinning
#
# State lives in S3 with DynamoDB locking. No account id, bucket name, secret
# or state path is committed: the backend block is deliberately empty (partial
# configuration) and is filled in at `terraform init` time either from a local
# file:
#
#   terraform init -backend-config=backend.hcl
#
# ...or entirely from the command line (what CI does):
#
#   terraform init \
#     -backend-config="bucket=trading-algo-tfstate-123456789012" \
#     -backend-config="key=trading-algo/production/terraform.tfstate" \
#     -backend-config="region=ap-south-1" \
#     -backend-config="dynamodb_table=trading-algo-tf-lock" \
#     -backend-config="encrypt=true"
#
# Bootstrap for the bucket + lock table: docs/devops/AWS-SETUP.md
###############################################################################

terraform {
  required_version = ">= 1.9.0, < 2.0.0"

  required_providers {
    aws = {
      source = "hashicorp/aws"
      # Deliberately on the 5.x line: v6 renamed/removed several attributes.
      # Upgrade in a dedicated PR (and re-read the upgrade guide) instead of
      # letting CI float onto a breaking major.
      version = "~> 5.80"
    }
  }

  backend "s3" {}
}

provider "aws" {
  region = var.aws_region

  # Every taggable resource inherits these, so Cost Explorer can group by
  # Project / Owner / ManagedBy without per-resource effort.
  default_tags {
    tags = local.tags
  }
}

# Terraform: free-tier AWS deployment

This directory creates the smallest production-shaped AWS deployment that still
fits the 12-month free tier: one EC2 host, one private PostgreSQL instance, one
backup bucket, one log group, one budget.

- New to AWS? Start with [`docs/devops/AWS-SETUP.md`](../../docs/devops/AWS-SETUP.md) (console clicks, OIDC, state bootstrap).
- Worried about the bill? Read [`docs/devops/AWS-COSTS.md`](../../docs/devops/AWS-COSTS.md) (ledger, expiry date, what breaks it).

## What gets created

```
Internet
   │
[Internet Gateway]                       free
   │
VPC 10.0.0.0/16
├── public subnet 10.0.0.0/24 (az-a) ── EC2 t3.micro + Elastic IP
│                                        ├── 20 GB gp3 root, encrypted
│                                        ├── IAM role: SSM + S3 backups + logs
│                                        ├── SG: 80/443 world, 22 opt-in /32
│                                        └── IMDSv2 required, T3 standard credits
└── public subnet 10.0.1.0/24 (az-b) ── RDS subnet group member only

RDS PostgreSQL db.t3.micro, single-AZ, 20 GB gp2, 7-day backups
   └── SG: 5432 from the EC2 security group id, nothing else

S3 bucket       backups, private, TLS-only, objects expire in 30 days
CloudWatch      /aws/ec2/<project>-<env>, 7-day retention
AWS Budget      $1/month, email alerts at 80% actual / 100% forecasted
```

No NAT Gateway, no Application Load Balancer, no ECR, no multi-AZ, no
autoscaling, no VPC interface endpoints, no extra Elastic IPs, no KMS customer
keys, no Secrets Manager. Those are the things that turn a free tier into a
$50/month surprise.

## Files

| File                       | Purpose                                     |
| -------------------------- | ------------------------------------------- |
| `versions.tf`              | Terraform/provider pins, partial S3 backend |
| `variables.tf`             | Inputs plus cost-guardrail validations      |
| `main.tf`                  | Every resource, grouped by layer            |
| `outputs.tf`               | IPs, endpoints, SSM commands, bucket name   |
| `terraform.tfvars.example` | Copy to `terraform.tfvars` (git-ignored)    |
| `backend.hcl.example`      | Copy to `backend.hcl` (git-ignored)         |
| `.gitignore`               | Keeps state, plans and tfvars out of git    |

## Prerequisites

1. An AWS account with a $1 budget and MFA enabled — see `docs/devops/AWS-SETUP.md` steps 1–2.
2. The state bucket and lock table — see `docs/devops/AWS-SETUP.md` step 7.
3. Terraform ≥ 1.9 (`terraform version`).
4. AWS credentials in your shell. Use a **short-lived** session; never a root
   access key.

## Local commands

```bash
cd infra/terraform

# One-time: local config files (both are git-ignored)
cp backend.hcl.example backend.hcl          # replace 123456789012 with your account id
cp terraform.tfvars.example terraform.tfvars
# edit terraform.tfvars -> db_password, budget_alert_email

terraform init -backend-config=backend.hcl
terraform fmt -recursive
terraform validate

terraform plan -out=tfplan
terraform apply tfplan

terraform output
```

`terraform output` gives you:

- `instance_public_ip` / `app_url`
- `ssm_start_session_command` — shell access with no open port 22
- `ssm_port_forward_command` — reach RDS from your laptop
- `rds_endpoint`, `s3_backup_bucket`, `cloudwatch_log_group`

PowerShell users: set the password for a single session with
`$env:TF_VAR_db_password = "..."` instead of exporting it.

After the first successful `terraform init`, commit `.terraform.lock.hcl`. It
pins the exact provider build and checksums, so CI and your laptop resolve the
same version. Until it exists, each `init` resolves the newest `5.x` patch
release.

### Why `-backend-config` instead of a committed bucket name

`versions.tf` has `backend "s3" {}` with no values. Bucket names, account ids
and state paths are environment facts, not source code. They are injected at
`init` time, which also means the same code can be applied to a second account
without editing a tracked file.

### Never commit these

- `terraform.tfvars` — contains `db_password`
- `backend.hcl` — contains your account id
- `*.tfstate`, `*.tfplan` — state and plans contain the DB password in plaintext

The included `.gitignore` covers all of them.

> **State contains secrets.** Terraform stores the RDS master password in the
> state file. The bucket is private, encrypted and versioned, but anyone who can
> read it can read that password. If the bucket is ever exposed, treat the
> password as leaked and rotate it (`terraform apply` with a new
> `TF_VAR_db_password`). The alternative — `manage_master_user_password` with
> Secrets Manager — costs $0.40/secret/month, so it is deliberately not used
> here.

## CI/CD (GitHub Actions, OIDC)

`.github/workflows/terraform.yml`:

| Trigger                                    | Jobs                                | Gate                                  |
| ------------------------------------------ | ----------------------------------- | ------------------------------------- |
| Pull request touching `infra/terraform/**` | `fmt` → `plan` (comment + artifact) | none, read-only plan                  |
| Push to `main`                             | `fmt` → `plan` → `apply`            | **`production` environment approval** |
| Manual run                                 | `plan`, optionally `apply`          | environment approval + typing `APPLY` |

Key properties:

- `permissions: id-token: write, contents: read, pull-requests: write` — the
  OIDC token is the only credential.
- `aws-actions/configure-aws-credentials` assumes `secrets.AWS_ROLE_ARN` for the
  duration of one job. No AWS access keys are stored in GitHub.
- Actions are pinned to commit SHAs (resolved from the upstream tags), so a
  retagged release cannot silently change behaviour.
- The apply job applies the **exact plan artifact** that was reviewed, not a
  fresh plan.
- Plan artifacts are kept 3 days because they contain sensitive values.
- Two concurrency groups: one per ref, plus a serialized
  `terraform-apply-production` so two applies can never overlap.

### Required repository configuration

Secrets:

| Name                 | Value                                                            |
| -------------------- | ---------------------------------------------------------------- |
| `AWS_ROLE_ARN`       | `arn:aws:iam::<account>:role/trading-algo-github-actions-deploy` |
| `TF_VAR_DB_PASSWORD` | RDS master password                                              |
| `BUDGET_ALERT_EMAIL` | budget notification email                                        |

Variables:

| Name              | Value                                           |
| ----------------- | ----------------------------------------------- |
| `AWS_REGION`      | `ap-south-1` (optional, defaults to ap-south-1) |
| `TF_STATE_BUCKET` | `trading-algo-tfstate-<account-id>`             |
| `TF_LOCK_TABLE`   | `trading-algo-tf-lock`                          |

Environment `production` **must** have at least one required reviewer,
otherwise the approval gate does not exist. Setup: `docs/devops/AWS-SETUP.md`
step 6a.

## Cost guardrails baked into the code

These are enforced, not documented aspirations:

| Guardrail                                     | Where                                                     |
| --------------------------------------------- | --------------------------------------------------------- |
| Only `t3.micro` / `t2.micro`                  | `variables.tf` validation                                 |
| Only `db.t3.micro` / `db.t2.micro`, single-AZ | `variables.tf` + `main.tf`                                |
| Root volume 8–30 GB                           | `root_volume_size` validation                             |
| RDS storage fixed at 20 GB, autoscaling off   | `db_allocated_storage == 20`, `max_allocated_storage = 0` |
| 7-day max backup retention                    | `db_backup_retention_days` validation                     |
| No final snapshot / no deletion protection    | `skip_final_snapshot`, `deletion_protection = false`      |
| Automated backups deleted with the DB         | `delete_automated_backups = true`                         |
| S3 versioning off, objects expire             | `aws_s3_bucket_versioning`, lifecycle rule                |
| TLS-only, fully private bucket                | public access block + bucket policy                       |
| No SSH by default                             | `allowed_ssh_cidr = ""`                                   |
| IMDSv2 enforced                               | `http_tokens = "required"`                                |
| No T3 CPU-burst surplus charges               | `credit_specification { cpu_credits = "standard" }`       |
| 7-day log retention                           | `log_retention_days = 7`                                  |
| Same-AZ EC2 + RDS (no cross-AZ transfer)      | `availability_zone = local.azs[0]`                        |
| $1 budget canary                              | `aws_budgets_budget.monthly`                              |
| No NAT / ALB / ECR / endpoints                | simply absent from `main.tf`                              |

## Free vs billable

| Free (within allowances)                  | Billable the moment you exceed them                           |
| ----------------------------------------- | ------------------------------------------------------------- |
| EC2 750 h/month, EBS 30 GB                | Second instance, larger instance, extra volumes, snapshots    |
| RDS 750 h/month, 20 GB gp2, 20 GB backups | Multi-AZ, larger class, storage autoscaling, manual snapshots |
| S3 5 GB, 20k GET / 2k PUT                 | More storage, more requests, versioning, egress               |
| 100 GB/month data transfer out            | Streaming large files from EC2                                |
| 1 Elastic IP while attached               | Unattached EIPs, additional EIPs                              |
| CloudWatch 5 GB logs, 10 alarms           | Debug-level log floods                                        |
| 2 AWS Budgets                             | A third budget                                                |
| IAM, VPC, IGW, security groups, SSM       | NAT Gateway, ALB, interface endpoints, Route 53 zones         |

Detailed numbers: [`docs/devops/AWS-COSTS.md`](../../docs/devops/AWS-COSTS.md).

**The 12-month clock starts at account creation, not at apply.** If your account
is older than a year, or was created after 15 Jul 2025, this stack is not free —
check `Billing → Free Tier` before applying.

## Destroy runbook

```bash
cd infra/terraform

export TF_VAR_db_password='the-same-value-you-applied-with'
terraform init -backend-config=backend.hcl

terraform plan -destroy -out=destroy.tfplan   # optional: review first
terraform apply destroy.tfplan
```

Then check the console:

1. **EC2 → Instances** — terminated.
2. **EC2 → Elastic IPs** — **empty**. Release anything left behind manually.
3. **RDS → Databases** — gone; **Snapshots** — none.
4. **S3** — the `*-backups-*` bucket is gone (it was emptied by `force_destroy`).
5. **CloudWatch → Log groups** — the app group is gone.
6. **Cost Explorer** the next day — no new charges.

The state bucket and lock table are **not** managed here and survive. Keep them;
they cost effectively nothing and are needed for the next apply.

Export data first — `terraform destroy` deletes the database and empties the
backup bucket:

```bash
pg_dump "host=<rds-address> dbname=trading_algo user=trading_algo sslmode=require" \
  | gzip > /tmp/trading_algo-$(date +%F).sql.gz
aws s3 cp /tmp/trading_algo-$(date +%F).sql.gz s3://<backup-bucket>/
```

## Troubleshooting

| Error                                                                    | Cause                                           | Fix                                                                                                    |
| ------------------------------------------------------------------------ | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `No value for required variable "db_password"`                           | No tfvars/env var                               | Set `TF_VAR_db_password` or edit `terraform.tfvars`                                                    |
| `Error: Failed to get existing workspaces: S3 bucket does not exist`     | `backend.hcl` not passed / wrong bucket         | `terraform init -backend-config=backend.hcl`, or re-run the state bootstrap                            |
| `Error acquiring the state lock`                                         | Previous run crashed                            | Wait 5 minutes, then `terraform force-unlock <LOCK_ID>`                                                |
| `BucketAlreadyExists`                                                    | S3 names are global                             | The name includes your account id; if it still collides, change `project_name`                         |
| `InvalidParameterValue: ... db.t3.micro`                                 | Region lacks the class                          | Try `db.t2.micro` or `db.t4g.micro` (allowed by validation)                                            |
| Plan wants to replace `aws_instance.app`                                 | New Amazon Linux 2023 AMI published             | Expected every few weeks; apply during a quiet window                                                  |
| `Cannot create a DB instance because the service-linked role is missing` | Deploy role lacks `iam:CreateServiceLinkedRole` | Re-apply the inline policy from `AWS-SETUP.md` step 5b                                                 |
| `AccessDenied` creating `aws_budgets_budget`                             | The deploy role cannot manage Budgets           | Grant `budgets:*`, or set `enable_budget = false` and make the budget by hand (`AWS-SETUP.md` step 2a) |
| `ssh: connect to host ... port 22: Connection timed out`                 | SSH disabled by default                         | Use `ssm_start_session_command` from `terraform output`                                                |
| `terraform fmt -check` fails in CI                                       | Formatting drift                                | `terraform fmt -recursive` and commit                                                                  |

## Related docs

- [`docs/devops/AWS-SETUP.md`](../../docs/devops/AWS-SETUP.md) — console setup, OIDC trust policy, state bootstrap
- [`docs/devops/AWS-COSTS.md`](../../docs/devops/AWS-COSTS.md) — free-tier ledger, expiry, monthly checklist
- [`TECHNICAL_DOCUMENTATION.md`](../../TECHNICAL_DOCUMENTATION.md) — how the services themselves fit together

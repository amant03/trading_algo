# AWS costs: what is free, what is not, and when it stops being free

The goal of this stack is **$0.00/month for 12 months**. That is achievable, but
it depends on two things outside Terraform's control: which free-tier program
your account is on, and whether you stay inside the usage allowances. This page
is the ledger.

> Prices below are approximate, in USD, for `ap-south-1` (Mumbai), and exclude
> tax. AWS changes prices; confirm on the
> [pricing pages](https://aws.amazon.com/pricing/) before making decisions.
> Treat every number here as an estimate with a ±20% margin.

---

## The honest headline

| Your situation                                                                             | Monthly bill                                                  |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| Legacy free-tier account (created before 15 Jul 2025), inside the allowances, one instance | **$0.00** for 12 months                                       |
| Legacy account, after the 12 months end                                                    | **≈$30–35**                                                   |
| New free-plan account (created on/after 15 Jul 2025)                                       | $0 while the ~$200 credit lasts (≈6 months), then **≈$30–35** |
| Anything from the [do-not-create list](./AWS-SETUP.md#do-not-create-the-bill-makers)       | **+$4 to +$45 per month each**                                |

**There is no way to sign up today and get the 12-month free tier.** AWS retired
that program for new accounts in July 2025. If a tutorial says otherwise, it is
out of date. Verify your own plan in **Billing and Cost Management → Free Tier**.

### How to check the 12-month clock (legacy accounts)

- **Console:** Billing and Cost Management → **Free Tier** — it shows days
  remaining per service.
- **Rule:** the clock starts at **account creation**, not at your first
  deployment. If the account is 8 months old, you have 4 months left, not 12.
- Put three calendar reminders in now: **60 days before**, **30 days before**,
  and **the expiry date**.

---

## Free-tier ledger

Legacy 12-month allowances versus what this Terraform configuration actually
uses. `terraform plan` is designed to land on the right-hand side of this table.

| Service                                      | Free allowance (per month) | This stack                       | Headroom | Notes                                                                                                                   |
| -------------------------------------------- | -------------------------- | -------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------- |
| EC2 `t3.micro`                               | 750 hours                  | 744 h (31-day month)             | 6 h      | 750 h = one instance, 24/7. A rebuild in the same month can exceed it.                                                  |
| EBS `gp3`                                    | 30 GB total                | 20 GB root                       | 10 GB    | Snapshots are **not** covered.                                                                                          |
| RDS `db.t3.micro`                            | 750 hours, single-AZ       | 744 h                            | 6 h      | Multi-AZ doubles this and is blocked by the config. `db.t4g.micro` is the fallback where that is the listed free class. |
| RDS storage `gp2`                            | 20 GB                      | 20 GB                            | 0 GB     | Hard ceiling. Autoscaling is disabled, so a full DB fails writes instead of growing the bill.                           |
| RDS backups                                  | 20 GB                      | usually <1 GB                    | ~19 GB   | 7-day retention of a small DB.                                                                                          |
| Public IPv4 (Elastic IP)                     | 750 hours                  | 744 h                            | 6 h      | Only while **attached**. An unattached EIP bills immediately.                                                           |
| S3 Standard                                  | 5 GB storage               | state + backups, typically <1 GB | ~4 GB    | Object lifecycle expires backups after 30 days.                                                                         |
| S3 requests                                  | 20,000 GET, 2,000 PUT      | daily backups ≈ 31 PUT           | large    | **Hourly** backups = 720 PUT, per-minute = 44,640 PUT → billed.                                                         |
| CloudWatch Logs                              | 5 GB ingest, 5 GB archive  | small                            | large    | `debug` logging at high volume can eat 5 GB in days.                                                                    |
| Data transfer out                            | 100 GB                     | a few GB                         | large    | The frontend is on Vercel; EC2 serves the API.                                                                          |
| DynamoDB                                     | 25 GB, 25 WCU/RCU          | <1 MB (state lock)               | large    | On-demand mode, no capacity to forget.                                                                                  |
| AWS Budgets                                  | first 2 budgets free       | 1                                | 1        | Email notifications are free. No SNS topic is created.                                                                  |
| IAM, VPC, subnets, IGW, security groups, SSM | always free                | all of it                        | —        | No NAT, no ALB, no interface endpoints.                                                                                 |

### Same-AZ by design

The database is pinned to the **same availability zone** as the EC2 instance
(`availability_zone = local.azs[0]`). Cross-AZ traffic between EC2 and RDS is
billable (≈$0.01/GB each way) and unnecessary here. The subnet group still spans
two AZs because RDS requires that, but the instance does not run in the second
one.

---

## What "free tier" does not mean

- **Free tier is a discount, not a spending cap.** AWS will happily bill you
  beyond the allowance. Only a budget alert (or a service quota) warns you.
- **Stopped ≠ free.** A stopped EC2 instance stops the hourly compute charge,
  but its EBS volume and its public IPv4 address keep billing. A stopped RDS
  instance **restarts itself after 7 days**.
- **The 12-month clock is per account, not per resource.** Recreating a resource
  does not reset it.
- **Regions matter.** Free-tier allowances are per account, but prices and some
  eligibility differ by region. This stack is built for `ap-south-1`.
- **Taxes and currency conversion are extra.** A $0.00 usage bill can still show
  a small GST line in some countries.

---

## What breaks the free tier

| Action                                        | What happens                                                 | Prevention                                                                           |
| --------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Run two EC2 instances at once                 | 750 h split two ways → overage in ~2 weeks                   | `terraform apply` replaces, never duplicates. Never launch a "temporary" second box. |
| Change `instance_type`                        | `t3.small` bills from hour one                               | Variable validation only allows `t3.micro`/`t2.micro`                                |
| Change `db_instance_class`                    | Larger class bills from hour one                             | Validation only allows `db.t3.micro`/`db.t2.micro`                                   |
| Turn on RDS multi-AZ                          | Doubles instance hours and storage                           | `multi_az = false`, not exposed as a variable                                        |
| Enable RDS storage autoscaling                | Storage can grow past 20 GB silently                         | `max_allocated_storage = 0`                                                          |
| Take manual RDS snapshots / enable AWS Backup | Snapshot GB is billable after the 20 GB backup allowance     | `skip_final_snapshot = true`, no snapshot resources                                  |
| Grow the root volume or add EBS volumes       | >30 GB total is billable                                     | `root_volume_size` validation caps at 30                                             |
| Turn on S3 versioning                         | Every old object is billable storage                         | Versioning explicitly `Disabled`                                                     |
| Back up every minute                          | S3 PUT requests exceed 2,000/month                           | Lifecycle + daily `pg_dump`                                                          |
| Debug-level app logging                       | CloudWatch ingestion beyond 5 GB                             | 7-day retention; log level `info` in production                                      |
| Serve large files / video from EC2            | >100 GB egress                                               | Keep media on a CDN/free host                                                        |
| Add a domain                                  | Route 53 hosted zone ≈$0.50/month                            | `domain = ""` by default                                                             |
| Encrypt with a customer-managed KMS key       | $1/key/month + request charges                               | SSE-S3 / AWS-managed keys only                                                       |
| Store the DB password in Secrets Manager      | $0.40/secret/month                                           | GitHub secret + `.env` on the host                                                   |
| Leave an unattached Elastic IP                | ≈$3.60/month each                                            | Exactly one EIP, attached, released on destroy                                       |
| Enable GuardDuty / Config / Security Hub      | Trials end, then monthly                                     | Do not enable them for this project                                                  |
| Leaked access key                             | Crypto-mining instances across regions, often $100s in hours | OIDC only; no long-lived keys exist                                                  |

---

## Monthly checklist (10 minutes)

Do this on the 1st of every month. It is the difference between a $0 bill and a
surprise.

1. **Billing → Free Tier**: note the % used for EC2 hours, RDS hours, EBS, S3,
   data transfer. Anything above 80% needs attention.
2. **Billing → Cost Explorer**: last 30 days, group by **Service**. Every row
   should be `$0.00`. Investigate anything else that day.
3. **Budgets**: confirm `trading-algo-monthly` exists, the email is verified,
   and no alert was missed.
4. **EC2 → Elastic IPs**: exactly one, state `associate`.
5. **EC2 → Volumes**: exactly one 20 GB volume (the root disk).
6. **RDS → Snapshots**: none, unless you made one on purpose.
7. **S3**: open the backup bucket, check total size is well under 5 GB.
8. **RDS → Databases → Monitoring**: `FreeStorageSpace` should stay far above
   0; the DB must not approach 20 GB.
9. **EC2 → AMIs / Snapshots**: no stray images or snapshots.
10. If you will not use the stack for **more than two weeks**: destroy it
    (below). Rebuilding takes ~15 minutes and costs nothing.

---

## Shutdown vs destroy

|                   | `terraform destroy`       | Stop the EC2 instance | Do nothing                |
| ----------------- | ------------------------- | --------------------- | ------------------------- |
| EC2 compute       | gone                      | $0 while stopped      | billed (within allowance) |
| EBS volume        | gone                      | still billed          | billed (within allowance) |
| Elastic IP        | released                  | still billed          | billed (within allowance) |
| RDS               | gone, backups gone        | restarts after 7 days | billed                    |
| Data              | gone unless exported      | preserved             | preserved                 |
| Effort to restore | re-apply + restore backup | start instance        | none                      |

**Stopping is not a cost control.** Either destroy, or accept that EBS + EIP
(≈$5.50/month after the free tier) keep running.

Before destroying, export anything you care about:

```bash
# On the instance (or via SSM session)
pg_dump "host=<rds-address> dbname=trading_algo user=trading_algo sslmode=require" \
  | gzip > /tmp/trading_algo-$(date +%F).sql.gz
aws s3 cp /tmp/trading_algo-$(date +%F).sql.gz s3://<backup-bucket>/
```

Then download it somewhere that is not AWS, because `terraform destroy` empties
the backup bucket (`force_destroy = true`).

---

## Destroy runbook

Run this from `infra/terraform` on a machine with Terraform and AWS credentials
(a short-lived session, not a root access key).

```bash
cd infra/terraform

# The provider needs the DB password variable even for destroy.
export TF_VAR_db_password='the-same-value-you-applied-with'

terraform init -backend-config=backend.hcl

# Optional but recommended: see exactly what will disappear.
terraform plan -destroy -out=destroy.tfplan
terraform apply destroy.tfplan
```

Or the short form:

```bash
terraform destroy
```

It takes 5–10 minutes. RDS deletion is the slow part. There is no final snapshot
and no deletion protection — both are deliberate so a beginner cannot get stuck
with a billable orphan.

### After the destroy, verify in the console

- [ ] **EC2 → Instances**: no `trading-algo-*` instance (terminated is fine).
- [ ] **EC2 → Elastic IPs**: **empty**. If an EIP survives, release it by hand;
      an unattached EIP bills.
- [ ] **RDS → Databases**: none. **Snapshots**: none.
- [ ] **S3**: the `*-backups-*` bucket is gone.
- [ ] **CloudWatch → Log groups**: `/aws/ec2/trading-algo-production` gone.
- [ ] **Budgets**: budget removed (or keep it as a permanent canary — free).
- [ ] **Cost Explorer** next day: no new charges.

### What survives (on purpose)

- The **state bucket** (`trading-algo-tfstate-<account>`) and **lock table**
  (`trading-algo-tf-lock`). They cost a few cents at most and are required to
  manage state. Keep them even when the stack is destroyed.
- The **OIDC provider** and the **GitHub deploy role**. Free, and needed for the
  next apply.

To walk away completely, delete the state bucket (including all object
versions), the DynamoDB table, the IAM role, and the OIDC provider.

---

## "I got a bill" — emergency procedure

1. Do not panic. Most accidental charges are under $10 and refundable once.
2. **Cost Explorer** → last 7 days → group by **Service**, then by **Region**.
   The region matters: a leaked key usually creates instances somewhere you have
   never deployed (often `us-east-1`).
3. Kill the resource: terminate the instance, delete the volume, release the
   EIP, delete the load balancer/NAT gateway.
4. If a credential might be leaked: IAM → Users → **delete the access key**,
   rotate the password, check for new IAM users/roles you did not create.
5. Open **Support → Create case → Billing** and ask for a one-time adjustment.
   Say what happened, when, and which resources. Be specific and honest — AWS
   grants these routinely for first-time accidental usage.
6. Lower `budget_limit_usd` to `1` and add a second zero-spend budget.

---

## Cost math after the free tier ends

If you decide to keep the stack running on a paid account, the run rate is:

| Resource                  | Approx. monthly |
| ------------------------- | --------------- |
| EC2 `t3.micro` (744 h)    | $8–9            |
| EBS `gp3` 20 GB           | ≈$1.80          |
| Elastic IP (attached)     | ≈$3.60          |
| RDS `db.t3.micro` (744 h) | ≈$15–16         |
| RDS `gp2` 20 GB           | ≈$2.50          |
| S3 + CloudWatch + backups | usually <$1     |
| **Total**                 | **≈$30–35**     |

That is the number to compare against "just destroy it and re-apply when
needed". For a project used a few hours a week, destroy/apply is cheaper than
running 24/7.

## Related

- [`AWS-SETUP.md`](./AWS-SETUP.md) — console setup, OIDC, state bootstrap
- [`infra/terraform/README.md`](../../infra/terraform/README.md) — commands and guardrails

# Lightsail cost ledger (December 2026 prices)

The chosen stack is deliberately small and flat-priced.

| Item                                   |        Monthly |       Yearly | Notes                                                                                                 |
| -------------------------------------- | -------------: | -----------: | ----------------------------------------------------------------------------------------------------- |
| AWS Lightsail Micro (`micro_3_0`)      |      **$7.00** |       $84.00 | 1 GB RAM, 2 vCPU, 40 GB SSD, 2 TB transfer, static IPv4 included. Mumbai (ap-south-1).                |
| AWS S3 backups                         |         ~$0.01 |       ~$0.12 | Nightly PostgreSQL dumps, 30-day lifecycle. A few MB total.                                           |
| AWS S3 Terraform state + DynamoDB lock |         ~$0.01 |       ~$0.12 | A few KB; on-demand DynamoDB, usually $0.                                                             |
| AWS Budgets                            |          $0.00 |        $0.00 | First two budgets are free.                                                                           |
| Cloudflare DNS                         |          $0.00 |        $0.00 | Free DNS.                                                                                             |
| Domain `.com` (Cloudflare Registrar)   |         ~$0.93 |   **$11.17** | At-cost registration/renewal; WHOIS privacy free.                                                     |
| GitHub Actions / GHCR                  |          $0.00 |        $0.00 | Free for public repos (or within free minutes); package storage is small.                             |
| AI summaries                           |          $0.00 |        $0.00 | Keyless Pollinations free path; optional OpenRouter key with $0 credits/no card. Never add paid keys. |
| **Total**                              | **≈ $7.95/mo** | **≈ $95/yr** | ≈ ₹670/month, ≈ ₹8,000/year at ₹84/USD.                                                               |

## What could increase the bill

| Risk                                                                            | Cost                               | Guardrail                                                                             |
| ------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------- |
| Upgrading the Lightsail plan                                                    | $12 / $24 / $44+ per month         | Terraform allows only `micro_3_0` ($7) or `small_3_0` ($12).                          |
| Creating extra AWS resources (EC2, RDS, NAT, ALB, Elastic IPs, ECR, CloudWatch) | $8–45/month each                   | Do not use those consoles. Terraform Lightsail creates none.                          |
| Extra static IPs / unattached static IP                                         | $0.005/hour (~$3.60/mo)            | One static IP, attached by Terraform.                                                 |
| Lightsail snapshots                                                             | ~$0.05/GB-month (~$2/mo for 40 GB) | Not created by Terraform. Take manually only before destroy if needed.                |
| S3 storage growth                                                               | $0.023/GB-month                    | 30-day lifecycle on backup bucket; state bucket versions expire after 30 days.        |
| Stopped Lightsail instance                                                      | Full monthly price                 | Stopping does NOT stop billing. Use `terraform destroy` or delete the instance.       |
| Paid AI keys / paid APIs                                                        | Varies                             | Do not add `OPENAI_API_KEY` or billing-enabled Gemini. Keep OpenRouter credits at $0. |
| Screener.in / Yahoo / TradingView                                               | $0                                 | Unauthenticated HTTP only; no paid subscriptions.                                     |

## Free-tier note

Lightsail is **not** part of the AWS 12-month EC2/RDS free tier. The $7/month
price is the deal: no expiry cliff, no 750-hour math, no RDS surprise. Check
`Billing and Cost Management → Free Tier` only if you are curious — the
recommendation here does not depend on it.

The legacy `infra/terraform/` EC2 + RDS scaffold is still in the repo for
reference. Do **not** apply it unless you specifically want the free-tier
experiment; after the free period it costs roughly $30–35/month.

## Monthly 2-minute checklist

1. AWS → **Billing → Budgets**: current month spend should be around $7 (plus
   $0.93 amortized domain if you include it). Budget alert emails at 80%/$9.60
   and 100%/$12.
2. AWS → **Lightsail → Instances**: exactly one instance, Micro, Mumbai,
   running. No snapshots.
3. AWS → **S3**: two buckets only (`trading-algo-lightsail-backups-*` and
   `trading-algo-tfstate-*`).
4. GitHub → **Actions**: Terraform and Deploy workflows green; no paid runners.
5. Domain renewal: keep auto-renew on at Cloudflare; it is the only yearly
   charge outside AWS.
6. AI: no paid key or billing enabled on any provider.

## Destroy runbook (stop paying)

```bash
# from your laptop with Terraform + AWS session, or run locally in CloudShell
cd infra/terraform-lightsail
terraform init -backend-config=backend.hcl
terraform destroy
```

Before destroying:

- Download any PostgreSQL dump you care about from S3 or
  `/opt/tradealgo/backups/` — `terraform destroy` deletes the backup bucket
  (`force_destroy = true`).
- Optionally create a Lightsail snapshot in the console (~$0.05/GB-month) if
  you want to restore the server later.
- Terraform does **not** delete the state bucket (`trading-algo-tfstate-*`) or
  lock table (`trading-algo-tf-lock`); they cost cents and hold the state. Keep
  them, or delete manually in S3/DynamoDB if you are done forever.

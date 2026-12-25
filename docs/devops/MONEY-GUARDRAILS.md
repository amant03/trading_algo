# Money guardrails — keep the project around ₹700/month (~$8)

The rule: **no resource without a known flat price and an alert.** No
third-party app SaaS, no paid AI keys, no managed databases until revenue
justifies it.

## Chosen stack (vanilla, self-hosted on AWS)

| Layer               | Software / service                                                    |                Cost | Hard limit                                  |
| ------------------- | --------------------------------------------------------------------- | ------------------: | ------------------------------------------- |
| Server              | AWS Lightsail Micro 1 GB (`micro_3_0`)                                |        **$7.00/mo** | Flat plan; Terraform rejects larger bundles |
| Database            | PostgreSQL 16 in Docker on the same server                            |                  $0 | 40 GB SSD shared                            |
| DB admin            | Adminer (basic auth, `noindex`)                                       |                  $0 | Behind Caddy                                |
| Reverse proxy + TLS | Caddy 2 (Let's Encrypt)                                               |                  $0 | Automatic certificates                      |
| App/API/relays      | Node 20 + Fastify (`services/api/src/web.ts`)                         |                  $0 | One process, 420 MB cap                     |
| Backups             | `pg_dump` -> S3 (30-day lifecycle)                                    |           ~$0.01/mo | Bucket lifecycle expires old dumps          |
| CI/CD               | GitHub Actions + GHCR                                                 | $0 for public repos | No paid runners                             |
| DNS                 | Cloudflare DNS (domain bought at Cloudflare Registrar)                |                  $0 | —                                           |
| Domain              | `.com` at Cloudflare Registrar                                        |     **$11.17/year** | Only recurring external spend               |
| Batch data          | GitHub Actions -> `automation-data` -> synced to server `/data`       |                  $0 | Workflow fails if broken                    |
| AI summaries        | Keyless Pollinations free + optional OpenRouter free key ($0 credits) |                  $0 | No card / no paid key                       |
| Budget alerts       | AWS Budgets ($12/month canary)                                        |                  $0 | First two budgets free                      |

**Total: ≈ $7.95/month (~₹670/month), ≈ $95/year (~₹8,000/year).**

Full guide: [`LIGHTSAIL-SETUP.md`](./LIGHTSAIL-SETUP.md) · cost ledger:
[`LIGHTSAIL-COSTS.md`](./LIGHTSAIL-COSTS.md).

## Hard money rules

1. **Never add a paid API key.** `OPENAI_API_KEY` stays unset. `GEMINI_API_KEY`
   only with billing disabled. `OPENROUTER_API_KEY` only on a key with **$0
   credits and no payment method**. The keyless Pollinations path costs nothing.
2. **Never create AWS resources outside Terraform.** No EC2/RDS/NAT/ALB/ECR,
   no extra Lightsail instances, no extra static IPs, no unattached IPs, no
   snapshots unless you accept ~$0.05/GB-month.
3. **Stopping Lightsail still bills.** To stop paying, run `terraform destroy`
   (after downloading any backup you need) or delete the instance.
4. **Keep the $12/month AWS Budget and email alerts on.** Also enable Billing →
   Free Tier alerts. Terraform creates the budget (`budget_limit_usd = 12`,
   alerts at 80%/100% actual and 100% forecasted).
5. **Do not apply the legacy `infra/terraform/` EC2 + RDS stack** unless you
   deliberately want the free-tier experiment. After its free period it costs
   ~$30–35/month. Lightsail is the chosen path.
6. **No third-party app SaaS.** Supabase, Neon, Sentry, Grafana Cloud, Auth0,
   Vercel hosting etc. are not used. GitHub is code host + CI/CD; Cloudflare is
   registrar + DNS; the free LLM API is optional and free.
7. **Domain auto-renew stays on.** ~$11.17/year is the only planned yearly
   charge.
8. **Backups stay small.** 30-day S3 lifecycle + 7-day local rotation are
   already configured. Don't disable the lifecycle.

## Monthly 2-minute checklist

1. AWS → Budgets: current month ≈ $7 (+ S3 cents). Investigate anything above
   $10 before month end.
2. AWS → Lightsail: one Micro instance running; no snapshots.
3. AWS → S3: only `trading-algo-lightsail-backups-*` and
   `trading-algo-tfstate-*`.
4. GitHub → Actions: Terraform and Deploy Lightsail green; no paid runners.
5. AI providers: no card/billing enabled.
6. Adminer: still reachable only via `admin.<domain>` with basic auth; never
   open PostgreSQL port 5432 in the Lightsail firewall.

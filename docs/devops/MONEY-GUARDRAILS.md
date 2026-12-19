# Money Guardrails — keep the project at ₹0

The rule: **never attach a payment method unless a hard provider-side budget is
already in place.** If a service has no card and no paid plan, the worst case is
that the free limit is reached and the feature stops, not a bill.

## Recommended $0 stack

| Layer | Service | Free plan | Card needed? | Hard limit |
|---|---|---|---|---|
| Frontend | Vercel Hobby | 100 GB bandwidth, 12 functions | No | Deployments stop; no bill |
| CI/CD | GitHub Actions (public repo) | Unlimited minutes | No | None needed |
| Images | GHCR (public) | Free | No | Storage quota |
| Auth + profiles + watchlists | Supabase Free | 50k MAU, 500 MB DB, 5 GB egress | **No** | Pauses/blocks; no overage |
| AI summaries | Current free chain (Pollinations / OpenRouter free) | Free | **No** | Rate limited; no bill |
| Uptime | UptimeRobot Free | 50 monitors | No | Monitoring stops |
| Errors | Sentry Free | 5k errors/month | No | Events drop |
| Batch data | GitHub Actions + `automation-data` | Unlimited public minutes | No | Workflow fails |
| Domain | Optional | ~₹800/year | Yes | Only real spend; skip if not needed |

## AI summary — what to use

The current concall/insight AI chain in `frontend/api/macro.ts` is:

1. `OPENROUTER_API_KEY` with `openrouter/free` (only if the key is set)
2. Pollinations free keyless
3. `OPENAI_API_KEY` (paid — **leave unset**)
4. `GEMINI_API_KEY` (free tier possible, but only if billing is disabled)

To guarantee **₹0**:

- Do **not** add `OPENAI_API_KEY` or any provider with a card on file.
- If you add `OPENROUTER_API_KEY`, create it with **$0 credits** and no card.
  The free model still works; paid fallback cannot charge.
- Do not enable billing on the Gemini project.
- Prefer precomputing summaries in GitHub Actions and serving cached JSON, so a
  user refresh never triggers a live LLM call. I can implement this if you want
  summaries for all stocks/concalls.

## AWS — optional, and the only real bill risk

The Terraform scaffold in `infra/terraform/` is free-tier-safe, but:

- AWS Free Tier is **12 months from account creation** on legacy accounts.
- New accounts (after 15 Jul 2025) may receive **6 months of credits**, not a
  12-month free tier. Check **Billing → Free Tier** before applying.
- After the free period the stack is roughly **$30–35/month**.
- Do **not** apply Terraform until:
  1. Billing → Free Tier shows the legacy 12-month countdown, and
  2. a **$1 monthly budget** with alerts at 50% and 100% exists, and
  3. Free Tier usage alerts are enabled.
- Never create a second EC2/RDS instance, NAT Gateway, Load Balancer, ECR repo,
  or unattached Elastic IP.
- Run `terraform destroy` when idle; confirm the Elastic IP list is empty.

If the account is credits-based and you want a permanent $0 server, use Oracle
Cloud Always Free (4 OCPU / 24 GB ARM) instead, or skip the VM entirely — the
public site already runs on Vercel + GitHub Actions.

## Monthly 2-minute checklist

1. Vercel → Usage: bandwidth and function invocations under Hobby limits.
2. Supabase → Usage: database under 500 MB; no payment method attached.
3. GitHub → Settings → Billing: public repo, no paid runners.
4. AI providers: no paid key or billing enabled.
5. If AWS is active: Billing → Budgets and Free Tier usage; destroy idle stacks.

# DevOps Roadmap — TradeAlgo

> Goal: run the full stack live on free/cheap infrastructure while producing
> credible DevOps, SRE and product-management evidence for a resume.
>
> Chosen platform: **AWS Free Tier for 12 months**, a custom domain (~₹800/yr),
> and free managed services where they save RAM or money.

## 1. Target architecture

```text
Cloudflare DNS (free)
  │
  ├── app.<domain> ──────► Vercel Hobby (React static + 12 serverless relays)
  │                         GitHub Actions: PR preview + production deploy
  │
  └── api.<domain> ──────► AWS EC2 (Free Tier, t3.micro or t4g.small)
                             Caddy :443 (Let's Encrypt)
                             ├── api (Fastify)
                             ├── market-data
                             ├── algorithm-engine
                             ├── executor
                             ├── news / fundamentals (optional, can run in CI)
                             ├── Kafka 3.9 KRaft (256 MB heap, 24–72 h retention)
                             └── Grafana Alloy (metrics/logs shipper)
                                      │
                                      ├── AWS RDS PostgreSQL (free tier, 20 GB)
                                      ├── Grafana Cloud free (metrics, logs, dashboards)
                                      ├── AWS CloudWatch (EC2/RDS alarms)
                                      ├── S3 (nightly pg_dump, lifecycle to Glacier)
                                      └── UptimeRobot (uptime + status page)
```

**Why this shape:** EC2 Free Tier gives 1 GB RAM. Postgres on the same box would
compete with Kafka and six Node services, so Postgres moves to **RDS free tier**
(20 GB, managed backups). Local Prometheus + Grafana + Loki would need ~1 GB,
so observability moves to **Grafana Cloud free** with a lightweight Alloy agent.
Kafka stays on the VM because managed Kafka free tiers cannot handle tick volume.

### Free-tier budget

| Service | Free allowance | Use |
|---|---|---|
| EC2 t3.micro / t4g.small | 750 h/month, 12 months | App + Kafka + Caddy |
| RDS PostgreSQL db.t3.micro | 750 h, 20 GB, 20 GB backups, 12 months | Production database |
| S3 | 5 GB standard + lifecycle | Encrypted `pg_dump` backups |
| CloudWatch | 10 custom metrics, 5 GB logs, 10 alarms | Host/DB alarms |
| Vercel Hobby | 12 serverless functions, 100 GB bandwidth | Frontend |
| GitHub Actions (public repo) | Unlimited minutes | CI/CD |
| GHCR (public) | Free | Container images |
| Grafana Cloud free | Metrics + logs + dashboards | Observability |
| UptimeRobot free | 50 monitors, 5 min interval | Uptime + status page |
| Sentry free | 5k errors/month | Error tracking |
| Cloudflare DNS | Free | DNS |
| Domain | ~₹800/year | `app.<domain>` + `api.<domain>` |

> Caveats: AWS Free Tier expires after 12 months. The Terraform module is written
> to be provider-portable so the same stack can move to Oracle Always Free or a
> ~€4 Hetzner VPS. Vercel Hobby is for non-commercial projects.

### 1 GB memory plan

Use `mem_limit` and swap. Suggested caps:

| Container | Limit |
|---|---|
| kafka | 320 MB |
| api | 160 MB |
| market-data | 120 MB |
| algorithm-engine | 110 MB |
| executor | 110 MB |
| news | 80 MB |
| fundamentals | 80 MB |
| caddy | 40 MB |
| alloy | 80 MB |
| **Total** | **~1.1 GB + 2 GB swap** |

If it is still tight: run `news` and `fundamentals` only in the scheduled GitHub
Actions pipeline (they already run there) and keep the live box to Kafka, API,
market-data, algorithm-engine, executor and Caddy.

## 2. Current state (audited 2026-12-05)

| Layer | Present | Missing |
|---|---|---|
| CI | 7 workflows, nightly data automation | PR gate, lint, typecheck, tests, security scans |
| CD | Frontend → Vercel | Backend deploy, image registry, rollback |
| Infra | `cloud-init.sh` + Compose | Terraform/Ansible, secrets management, `.dockerignore` |
| Observability | None | Metrics, logs, alerts, SLOs, real health checks |
| Data | Postgres + Kafka volumes | Backups, restore drill, Kafka DLQ, retention |
| Security | JWT, CORS, auth rate limit | SAST/DAST, dependency scanning, secret scanning |
| Product/SEO | Progressive disclosure | Analytics, funnel, Core Web Vitals, correct sitemap |

## 3. Phases

### Phase 1 — Quality gates and repo hygiene ✅ done

- [x] `.dockerignore` (stops `.env`/`.git`/`.infra` being baked into images)
- [x] ESLint 9 flat config + Prettier config
- [x] `scripts/test/run.mjs` — runs the existing 14 suites with Node's test runner
- [x] `ci.yml` — lint, typecheck, tests + coverage, frontend build, Docker build + Trivy, Gitleaks
- [x] `codeql.yml`
- [x] `dependabot.yml` (npm root, npm frontend, Actions, Docker)
- [x] `CODEOWNERS`, PR template, bug/feature issue forms
- [x] Node aligned to `20.19.1` (matches deploy workflow's Node 22 family better than 20.18)
- [x] Coverage baseline: **74.5% statements / 66.4% branches** on the tested modules (15 suites)

**Manual follow-up:** enable branch protection on `main` (require `CI`, require
review, block force-push) in GitHub → Settings → Branches.

### Phase 1b — Data-release gate ✅ done (first slice)

- [x] `scripts/ci/validate-artifacts.ts` — 21 published artifacts, structural and
  numeric invariants, `NaN`/future-date guards, JSON report, non-zero exit.
- [x] Pre-publish gate in `automation.yml` (full + market-hours) and
  `coverage.yml`, `concalls.yml`, `dependencies.yml`.
- [x] `data-validate.yml` — validates the live `automation-data` branch every
  morning after the nightly run.
- [x] `npm run validate:artifacts` + 10 synthetic pass/fail cases in
  `scripts/ci/validate-artifacts.test.ts`.
- [x] `docs/devops/DATA-RELEASES.md` — invariants, failure handling, next steps.

### Phase 2 — Production containers and registry ✅ done

- [x] `docker/Dockerfile.svc` — multi-stage, production-only deps, non-root
  (`uid 10001`), `tini`, OCI labels, immutable-by-SHA friendly.
- [x] `docker-compose.prod.yml` — GHCR image tags, memory limits for the 1 GB
  VM, log rotation, `init`, `stop_grace_period`, API healthcheck, Caddy waits
  for `service_healthy`, `edge`/`app` network split, RDS instead of local PG.
- [x] `.github/workflows/publish.yml` — Buildx `linux/amd64,linux/arm64`, GHCR
  by git SHA, GHA layer cache, Trivy, SBOM + provenance, Cosign keyless signing.
- [x] `docs/devops/CONTAINERS.md` — image layout, deploy/rollback commands.
- [ ] Verify `apache/kafka:3.9.0` has an ARM64 manifest before moving to Oracle;
  AWS `t3.micro` is amd64, so the current target is unaffected.

### Phase 3 — IaC and backend deployment

- `infra/terraform/`: VPC, subnets, security groups, EC2, Elastic IP, RDS,
  S3, IAM, CloudWatch alarms. Remote state in Terraform Cloud free.
- `infra/ansible/`: Docker, UFW (22/80/443), fail2ban, unattended upgrades,
  swap, log rotation, Alloy, backup timer.
- GitHub OIDC → AWS IAM role (no long-lived AWS keys). Optional SSM Session
  Manager instead of open SSH.
- `deploy-backend.yml`: pull image by SHA, run migrations as a one-shot job,
  `docker compose up -d --wait`, smoke-test `/ready`, roll back to the previous
  tag on failure. Use a protected `production` Environment.
- Fix CORS (`CORS_ORIGINS`), `trustProxy`, `VITE_API_URL`, `VITE_WS_URL`.
- App DB role must not be the RDS master user.

### Phase 4 — Observability and SLOs

- `services/shared/src/telemetry.ts` with `prom-client`.
- `services/shared/src/health.ts`: `/live`, `/ready` with real DB/Kafka checks.
- `services/shared/src/lifecycle.ts`: graceful shutdown, consumer/producer
  disconnect, bounded timeout, `uncaughtException`/`unhandledRejection`.
- pino-http access logs, request IDs, service/env/version fields, redaction.
- Grafana Cloud: RED dashboard, Kafka lag, host/container, business KPIs.
- Alerts → Telegram/Discord: API down, 5xx rate, p95 latency, consumer lag,
  no signals during market hours, disk, backup age, TLS expiry.
- SLOs: 99.5% availability, p95 API < 300 ms, freshness < 15 min in market
  hours, error rate < 1%. Write the error-budget policy.

### Phase 5 — Reliability and backups

- Nightly `pg_dump -Fc | age | aws s3 cp`; 7 daily / 4 weekly / 3 monthly;
  `restore.sh` and a quarterly restore drill. RPO 24 h / RTO 1 h.
- Unique index on `signals(instrument_id, strategy, ts)`; Kafka DLQ for
  malformed messages; stop executor swallowing failed fills.
- Startup readiness: API/executor/news `waitForInstruments()`.
- Kafka retention and DB retention jobs; disk alerts.
- Secret rotation runbook; `.env` mode `0600`.

### Phase 6 — Product, SEO and analytics

- Fix `robots.txt` / `sitemap.xml` (currently point at the Vercel preview host).
- Generate the sitemap at build from routes + `universe.json`.
- JSON-LD, RSS, `manifest.webmanifest`, `security.txt`.
- `web-vitals` + Lighthouse CI budgets in PR.
- Umami (self-host) or PostHog free; event taxonomy and funnel.
- North-star metric: time to first insight; A/B test one onboarding/CTA change.
- Remove the 20 MB `signals.json` from the deployed bundle (already split).
- Product docs: PRD, roadmap, personas, success metrics, experiment log,
  UX click audit, accessibility notes.

### Phase 7 — Resume packaging

- README with Mermaid architecture, badges, live/status links, measured results.
- ADRs, runbooks (deploy, rollback, incident, backup/restore, secrets),
  postmortem template + one real postmortem.
- `SECURITY.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, OpenSSF Scorecard.
- Public case study: problem → architecture → trade-offs → results.

## 4. SLOs to publish

| SLI | Target | Alert |
|---|---|---|
| Frontend availability | 99.5% / 30 d | UptimeRobot 2 failures |
| API availability | 99.5% / 30 d | 5xx > 5% for 5 min |
| API latency (cached) | p95 < 300 ms | p95 > 1 s for 10 min |
| Data freshness | < 15 min in market hours | no snapshot for 30 min |
| Pipeline health | signals/orders within 5 min of open | no signals for 10 min |
| Backup age | < 26 h | CloudWatch/Grafana alarm |

## 5. Resume evidence produced

- **Platform:** Terraform + Ansible on AWS Free Tier; EC2 + RDS + S3 + IAM,
  Docker Compose, Kafka, Caddy.
- **CI/CD:** GitHub Actions PR gates, multi-arch GHCR images, SBOM/Cosign,
  OIDC deploys, health-gated rollback.
- **SRE:** Grafana/Prometheus/Loki, RED/USE dashboards, SLOs, error budgets,
  alert routing, measured MTTR.
- **Reliability:** idempotent Kafka consumers, DLQ, graceful shutdown,
  encrypted backups with tested restores.
- **Product/SEO:** analytics funnels, A/B test, Core Web Vitals budgets,
  structured data, measured activation and LCP changes.
- **Domain:** NSE/BSE data model, paper-trading risk, data provenance and
  freshness guarantees.

## 6. Decisions log

| Date | Decision | Reason |
|---|---|---|
| 2026-12-05 | AWS Free Tier for 12 months | User choice; closest to real cloud experience |
| 2026-12-05 | RDS free tier instead of Postgres on EC2 | 1 GB RAM cannot host Kafka + Postgres + services |
| 2026-12-05 | Grafana Cloud free instead of self-hosted stack | Saves ~1 GB RAM on the VM |
| 2026-12-05 | Keep Vercel for the frontend | Free, fast CDN, existing serverless relays |
| 2026-12-05 | Node 20.19.1 | ESLint 9 requires ≥20.19; aligns with deploy toolchain |
| 2026-12-05 | Node test runner for legacy suites | 14 suites already executable; no rewrite needed |

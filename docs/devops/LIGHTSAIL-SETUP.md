# AWS Lightsail setup — one server, PostgreSQL, Adminer, custom domain

This is the beginner-safe, lowest-cost production setup for TradeAlgo. No
Vercel, no Supabase, no managed third-party app services. Everything runs on
one AWS Lightsail server in Mumbai with open-source software:

```text
https://yourdomain.com          https://admin.yourdomain.com
        │                                  │
        └────────── Caddy (automatic TLS) ─┘
                     │                  │
              app :8080           Adminer :8080
      React SPA + Fastify API      (basic auth; noindex)
      /auth/*  /api/watchlist/*          │
      /api/live /api/chart ...           │
      /data/* (nightly artifacts)        │
                     └──── PostgreSQL 16 ┘
                       (private Docker network, volume)
```

- **Server:** AWS Lightsail Micro — 1 GB RAM, 2 vCPU, 40 GB SSD, 2 TB transfer,
  static IPv4 included — **$7/month** flat.
- **Database:** PostgreSQL 16 in Docker on the same server, persistent volume,
  nightly `pg_dump` to S3 (30-day retention).
- **Adminer:** PostgreSQL web UI at `admin.<domain>`, protected by Caddy basic
  auth + `noindex`.
- **Frontend + API + relays:** one Node process (`services/api/src/web.ts`)
  serves the built React app, `/auth/*`, `/api/watchlist/*`, and the existing
  `frontend/api/*` relays.
- **Accounts:** stored in PostgreSQL (`users`, `watchlists`) — same login works
  on every device. Device-local profiles remain only as offline fallback.
- **Data:** the deploy workflow mirrors `automation-data/frontend/public` to
  `/opt/tradealgo/data` and the site reads artifacts from `/data/*` on your own
  domain (no GitHub raw / jsDelivr in the browser path).
- **AI summaries:** existing free chain (Pollinations keyless + optional
  OpenRouter free key with $0 credits). Never add a paid OpenAI/Gemini key.
- **Domain:** Cloudflare Registrar `.com` at cost **$11.17/year** + free
  Cloudflare DNS.

**Total: ≈ $7.95/month (~₹670/month), ≈ $95/year (~₹8,000/year).**

---

## Before you start

You need:

1. An AWS account you can sign into.
2. This GitHub repository (`amant03/trading_algo`) with admin access.
3. A Cloudflare account (free).
4. A terminal on Windows (PowerShell is enough). You do **not** need Docker or
   Terraform installed on your laptop — GitHub Actions runs them.

Do these in order. Steps 1–3 are the only places where money is involved.

---

## Step 1 — Protect the AWS account and set a budget alert

1. Sign in at <https://console.aws.amazon.com>.
2. Top-right account menu → **Security credentials** → **Assign MFA device** →
   authenticator app. Do this for the root user before anything else.
3. Open **Billing and Cost Management → Budgets → Create budget**:
   - **Monthly cost budget**
   - Name: `trading-algo-lightsail-manual`
   - Amount: **12 USD**
   - Email: your email
   - Create. Click the verification link AWS emails you.

Terraform creates its own `$12` budget too. Two budgets are free (the first two
are free per account). Lightsail itself is a flat monthly price; the budget is
an early-warning alarm, not a hard cap, so also follow Step 9.

> Do **not** start anything from the EC2/RDS/Lambda/Marketplace menus. The
> only paid service this project creates is Lightsail + a few cents of S3.

---

## Step 2 — Buy the domain (Cloudflare Registrar)

1. Sign in at <https://dash.cloudflare.com> → **Domain Registration** →
   **Register Domains**.
2. Search for your name, e.g. `tradealgo.in` / `tradingalgo.com`.
3. Buy the `.com` (or `.in` if cheaper) at the listed at-cost price. Current
   `.com`: **$11.17/year** registration and renewal; WHOIS privacy is free.
4. Cloudflare automatically uses its own free DNS for the domain. Keep nameservers
   on Cloudflare.

You will add DNS records in Step 6 after Terraform gives you the server IP.

---

## Step 3 — Create the deploy SSH key (on your laptop)

Open **PowerShell** and run:

```powershell
ssh-keygen -t ed25519 -C "tradealgo-deploy" -f "$HOME\.ssh\tradealgo-lightsail"
```

Press **Enter** twice (leave the passphrase empty — GitHub Actions cannot type a
passphrase). Then print both parts you will paste into GitHub:

```powershell
Get-Content "$HOME\.ssh\tradealgo-lightsail.pub"
Get-Content "$HOME\.ssh\tradealgo-lightsail" -Raw
```

- The `.pub` output is the **public key** → GitHub variable
  `LIGHTSAIL_PUBLIC_KEY` (Step 7).
- The private key output (starts with `-----BEGIN OPENSSH PRIVATE KEY-----`) →
  GitHub secret `LIGHTSAIL_SSH_KEY` (Step 7). Never commit it.

If `ssh-keygen` is not recognized, install the Windows OpenSSH client from
Settings → System → Optional features → OpenSSH Client.

---

## Step 4 — Bootstrap AWS state + GitHub OIDC (CloudShell, once)

This creates:

- S3 bucket `trading-algo-tfstate-<account-id>` for Terraform state
- DynamoDB table `trading-algo-tf-lock` for state locking
- IAM OIDC provider for GitHub Actions
- IAM role `trading-algo-github-actions-deploy` (no long-lived AWS keys)

1. Open <https://console.aws.amazon.com/cloudshell> and pick region
   **Asia Pacific (Mumbai) ap-south-1** (top-right).
2. Paste the entire block below and press Enter. It is safe to re-run.

```bash
set -euo pipefail

REGION="ap-south-1"
OWNER="amant03"
REPO="trading_algo"
ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
BUCKET="trading-algo-tfstate-${ACCOUNT_ID}"
TABLE="trading-algo-tf-lock"
ROLE="trading-algo-github-actions-deploy"

echo "Account: ${ACCOUNT_ID}"
echo "Bucket:  ${BUCKET}"

# ---- private versioned Terraform state bucket -------------------------------
if ! aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
  aws s3api create-bucket \
    --bucket "$BUCKET" \
    --region "$REGION" \
    --create-bucket-configuration LocationConstraint="$REGION"
fi
aws s3api put-bucket-versioning --bucket "$BUCKET" --versioning-configuration Status=Enabled
aws s3api put-bucket-encryption --bucket "$BUCKET" --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-lifecycle-configuration --bucket "$BUCKET" --lifecycle-configuration \
  '{"Rules":[{"ID":"expire-old-state","Status":"Enabled","Filter":{"Prefix":""},"NoncurrentVersionExpiration":{"NoncurrentDays":30},"AbortIncompleteMultipartUpload":{"DaysAfterInitiation":7}}]}'

# ---- DynamoDB lock table ----------------------------------------------------
if ! aws dynamodb describe-table --table-name "$TABLE" --region "$REGION" >/dev/null 2>&1; then
  aws dynamodb create-table \
    --table-name "$TABLE" \
    --attribute-definitions AttributeName=LockID,AttributeType=S \
    --key-schema AttributeName=LockID,KeyType=HASH \
    --billing-mode PAY_PER_REQUEST \
    --region "$REGION"
  aws dynamodb wait table-exists --table-name "$TABLE" --region "$REGION"
fi

# ---- GitHub OIDC provider ---------------------------------------------------
if ! aws iam get-open-id-connect-provider \
  --open-id-connect-provider-arn "arn:aws:iam::${ACCOUNT_ID}:oidc-provider/token.actions.githubusercontent.com" >/dev/null 2>&1; then
  aws iam create-open-id-connect-provider \
    --url "https://token.actions.githubusercontent.com" \
    --client-id-list "sts.amazonaws.com" \
    --thumbprint-list "6938fd4d98bab03faadb97b34396831e3780aea1"
fi

# ---- deploy role trust policy ----------------------------------------------
cat > /tmp/tradealgo-trust.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "GitHubActionsOIDC",
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::${ACCOUNT_ID}:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
        },
        "StringLike": {
          "token.actions.githubusercontent.com:sub": [
            "repo:${OWNER}/${REPO}:ref:refs/heads/main",
            "repo:${OWNER}/${REPO}:pull_request",
            "repo:${OWNER}/${REPO}:environment:production"
          ]
        }
      }
    }
  ]
}
EOF

if aws iam get-role --role-name "$ROLE" >/dev/null 2>&1; then
  aws iam update-assume-role-policy --role-name "$ROLE" --policy-document file:///tmp/tradealgo-trust.json
else
  aws iam create-role --role-name "$ROLE" --assume-role-policy-document file:///tmp/tradealgo-trust.json
fi

# Broad service permissions (Lightsail, S3, Budgets, DynamoDB, ...) minus IAM.
aws iam attach-role-policy --role-name "$ROLE" \
  --policy-arn "arn:aws:iam::aws:policy/PowerUserAccess"

# Narrow IAM permissions for the backup user/access key Terraform creates.
cat > /tmp/tradealgo-iam.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ManageBackupUser",
      "Effect": "Allow",
      "Action": [
        "iam:CreateUser",
        "iam:DeleteUser",
        "iam:GetUser",
        "iam:UpdateUser",
        "iam:TagUser",
        "iam:UntagUser",
        "iam:ListUserTags",
        "iam:ListUserPolicies",
        "iam:GetUserPolicy",
        "iam:PutUserPolicy",
        "iam:DeleteUserPolicy",
        "iam:ListAttachedUserPolicies",
        "iam:CreateAccessKey",
        "iam:DeleteAccessKey",
        "iam:ListAccessKeys",
        "iam:UpdateAccessKey",
        "iam:GetAccessKeyLastUsed"
      ],
      "Resource": "arn:aws:iam::${ACCOUNT_ID}:user/service/${ROLE%-github-actions-deploy}*"
    },
    {
      "Sid": "ManageCostBudget",
      "Effect": "Allow",
      "Action": "budgets:*",
      "Resource": "*"
    },
    {
      "Sid": "ReadIamForTerraformRefresh",
      "Effect": "Allow",
      "Action": [
        "iam:ListUsers",
        "iam:ListRoles",
        "iam:ListInstanceProfiles",
        "iam:GetAccountSummary"
      ],
      "Resource": "*"
    }
  ]
}
EOF

aws iam put-role-policy \
  --role-name "$ROLE" \
  --policy-name "trading-algo-lightsail-iam" \
  --policy-document file:///tmp/tradealgo-iam.json

echo
echo "DONE. Copy these values:"
echo "  AWS_ROLE_ARN=arn:aws:iam::${ACCOUNT_ID}:role/${ROLE}"
echo "  TF_STATE_BUCKET=${BUCKET}"
echo "  TF_LOCK_TABLE=${TABLE}"
```

> The IAM resource ARN matches the path `/service/trading-algo-*` Terraform
> uses for the backup user. If you change `project_name`, update that ARN.

---

## Step 5 — Decide your two passwords

Create a password manager entry with:

| Value                | What it unlocks                                                                                     |
| -------------------- | --------------------------------------------------------------------------------------------------- |
| **Adminer password** | Basic-auth login at `admin.<domain>` **and** the initial PostgreSQL password for user `trading_app` |
| **Domain**           | e.g. `tradealgo.example.com`                                                                        |

Use a long random password (20+ characters). Generate one in PowerShell:

```powershell
-join ((48..57) + (65..90) + (97..122) | Get-Random -Count 28 | ForEach-Object { [char]$_ })
```

Passwords to save in GitHub in Step 7:

- `ADMINER_PASSWORD` (the value above)
- `LIGHTSAIL_SSH_KEY` (private key from Step 3)

> Later deploys preserve the database password already on the server. Changing
> `ADMINER_PASSWORD` changes the Adminer basic-auth login; the PostgreSQL
> password stays the first one (read it with
> `ssh -i ~/.ssh/tradealgo-lightsail ubuntu@<ip> "grep POSTGRES_PASSWORD /opt/tradealgo/.env"`).

---

## Step 6 — Configure GitHub (Settings → Secrets and variables → Actions)

Repository → **Settings**.

### 6a. Create the `production` environment

**Environments → New environment → `production` → Configure environment**.

- Add yourself as a **Required reviewer** if you want a manual approval before
  Terraform/Deploy jobs run. If you are the only user, untick
  **Prevent self-review**.
- **Deployment branches and tags → Selected branches → add `main`**.

### 6b. Add repository **variables**

| Variable               | Value                                                                 |
| ---------------------- | --------------------------------------------------------------------- |
| `TF_STATE_BUCKET`      | bucket name printed by Step 4                                         |
| `TF_LOCK_TABLE`        | `trading-algo-tf-lock`                                                |
| `LIGHTSAIL_PUBLIC_KEY` | entire `.pub` line from Step 3                                        |
| `APP_DOMAIN`           | bare domain, no `https://`, e.g. `tradealgo.example.com`              |
| `AWS_REGION`           | `ap-south-1` (optional but recommended)                               |
| `ACME_EMAIL`           | your email for Let's Encrypt (optional; defaults to `admin@<domain>`) |
| `ADMIN_USER`           | `admin` (optional)                                                    |

### 6c. Add repository **secrets**

| Secret               | Value                                                     |
| -------------------- | --------------------------------------------------------- |
| `AWS_ROLE_ARN`       | ARN printed by Step 4                                     |
| `BUDGET_ALERT_EMAIL` | your email                                                |
| `LIGHTSAIL_SSH_KEY`  | entire private key from Step 3 (multi-line paste is fine) |
| `ADMINER_PASSWORD`   | the strong password from Step 5                           |

Optional free AI/data secrets (all safe to leave empty):

| Secret                    | Notes                                                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `OPENROUTER_API_KEY`      | free key with **$0 credits and no card**; optional. Without it the keyless free Pollinations path is used. |
| `SCREENER_COOKIE`         | optional sessionid cookie for full Screener notes                                                          |
| `IMPORT_KEY` + `REPO_PAT` | optional stock-import button (GitHub workflow dispatch)                                                    |

> **Never** add `OPENAI_API_KEY`, `GEMINI_API_KEY` with billing, or any paid key.

### 6d. Add `LIGHTSAIL_HOST` after Terraform apply

Do this after Step 8 creates the server (see Step 9).

---

## Step 7 — Provision AWS with Terraform (GitHub Actions)

Terraform is already written in `infra/terraform-lightsail/`.

1. Open GitHub → **Actions** → **Terraform Lightsail** → **Run workflow**.
2. Branch `main` (or the PR branch containing these files), Action **plan**, Confirm empty → **Run workflow**.
3. Read the plan. It should propose adding about 15 resources (1 Lightsail
   instance, static IP + attachment, key pair, firewall ports, S3 bucket +
   policy/encryption/lifecycle, IAM user/policy/access key, budget). Nothing
   should be destroyed or replaced. If plan says `skip=true`, read the warning:
   one of `AWS_ROLE_ARN`, `TF_STATE_BUCKET`, `TF_LOCK_TABLE`,
   `LIGHTSAIL_PUBLIC_KEY` is missing.
4. Run the workflow again: Action **apply**, Confirm **`APPLY`** → **Run workflow**.
   Approve the `production` environment if prompted. Apply takes ~2–3 minutes.
5. The run summary prints `instance_ip` and `ssh_command`. Copy the IP.

Wait ~3–5 minutes for first-boot cloud-init to install Docker, swap, fail2ban,
and the backup cron. Check from PowerShell:

```powershell
ssh -i "$HOME\.ssh\tradealgo-lightsail" ubuntu@YOUR_IP "cloud-init status --wait && docker --version"
```

(Your key has no passphrase; if `ssh` says host key changed, remove the old
line from `~/.ssh/known_hosts`.)

---

## Step 8 — Point Cloudflare DNS to the server

In Cloudflare → your domain → **DNS → Records**:

| Type               | Name    | Content   | Proxy status              |
| ------------------ | ------- | --------- | ------------------------- |
| `A`                | `@`     | `YOUR_IP` | **DNS only** (grey cloud) |
| `A`                | `admin` | `YOUR_IP` | **DNS only** (grey cloud) |
| `CNAME` (optional) | `www`   | `@`       | **DNS only**              |

Use **DNS only** so Caddy can get Let's Encrypt certificates directly. (If you
later turn on Cloudflare proxy, set SSL/TLS mode to **Full (strict)**.)

Verify from PowerShell:

```powershell
Resolve-DnsName YOUR_DOMAIN
Resolve-DnsName admin.YOUR_DOMAIN
```

Both should return `YOUR_IP`. Wait 1–2 minutes if not yet.

---

## Step 9 — First deploy (GitHub Actions)

1. Add GitHub secret **`LIGHTSAIL_HOST`** = `YOUR_IP` (from Step 7).
2. GitHub → **Actions** → **Deploy Lightsail** → **Run workflow** (`main`).
3. What it does:
   - builds `ghcr.io/amant03/trading_algo-web:<commit sha>` with
     `VITE_API_URL=https://YOUR_DOMAIN` baked in (so accounts are PostgreSQL,
     not device-local);
   - checks out `automation-data/frontend/public` and rsyncs it to
     `/opt/tradealgo/data` (the site serves it at `/data/*`);
   - generates `/opt/tradealgo/.env` on the server (random `JWT_SECRET`,
     PostgreSQL password = your `ADMINER_PASSWORD`, Caddy bcrypt hash);
   - uploads `docker-compose.lightsail.yml` + `Caddyfile`;
   - pulls the image and runs `docker compose up -d --wait`;
   - smoke-tests `https://YOUR_DOMAIN/api/health` and `/`.
4. First run can take 5–8 minutes (Docker pulls + Let's Encrypt certificate).
   If it fails because cloud-init was still installing Docker, wait 2 minutes
   and rerun.

If the first deploy succeeds, your site is live at `https://YOUR_DOMAIN`.

### Verify

From PowerShell:

```powershell
Invoke-WebRequest https://YOUR_DOMAIN/api/health | Select-Object -ExpandProperty Content
```

Expected: `{"ok":true,"time":...,"services":{"db":true,"mode":"web"}}`.

Open `https://YOUR_DOMAIN`:

1. **Signup** a test account (email + password + confirm password). This calls
   `POST https://YOUR_DOMAIN/auth/signup` and stores the user in PostgreSQL.
2. Add a stock to your watchlist.
3. Open the site in a private/incognito window or on your phone, **log in**
   with the same email/password: the profile and watchlist should be there.
4. Open `/profile` and change the display name; reload — it persists.
5. Try `/api/live?symbols=TCS` to confirm the relay is served from your server.

### Adminer (PostgreSQL UI)

Open `https://admin.YOUR_DOMAIN`:

- Browser prompts for basic auth: username **`admin`** (or `ADMIN_USER`),
  password **`ADMINER_PASSWORD`**.
- Adminer login:
  - System: **PostgreSQL**
  - Server: **`postgres`**
  - Username: **`trading_app`**
  - Password: **`ADMINER_PASSWORD`** (initial DB password from Step 5)
  - Database: **`trading_platform`**
- Click **Login**. You can browse `users`, `watchlists`, `accounts`, etc.

Adminer is only reachable through Caddy basic auth and is marked
`noindex, nofollow`. Do not open port 5432 or 8080 in Lightsail — only 22, 80,
443 are open.

---

## Step 10 — Day-to-day operation

### Deploy a new commit

Push to `main` (or merge a PR). **Deploy Lightsail** rebuilds the image, syncs
fresh data artifacts, and restarts the stack. No SSH needed.

### Manual redeploy

Actions → **Deploy Lightsail** → **Run workflow**. A nightly rebuild also runs
at 04:00 IST after the data pipeline.

### Backups

Cloud-init installs `/opt/tradealgo/pg-backup.sh` and a root cron at 02:00 IST
(20:30 UTC):

- local dumps in `/opt/tradealgo/backups/` (7 days)
- uploaded to `s3://trading-algo-lightsail-backups-<account-id>/postgres/`
  (30-day lifecycle)

Check manually:

```powershell
ssh -i "$HOME\.ssh\tradealgo-lightsail" ubuntu@YOUR_IP "sudo /opt/tradealgo/pg-backup.sh && ls -lh /opt/tradealgo/backups | tail"
```

Restore (replace `FILE.dump`):

```powershell
ssh -i "$HOME\.ssh\tradealgo-lightsail" ubuntu@YOUR_IP "cd /opt/tradealgo && docker compose -f docker-compose.lightsail.yml exec -T postgres pg_restore -U trading_app -d trading_platform --clean --if-exists < backups/FILE.dump"
```

### Logs

```powershell
ssh -i "$HOME\.ssh\tradealgo-lightsail" ubuntu@YOUR_IP "cd /opt/tradealgo && docker compose -f docker-compose.lightsail.yml logs --tail=100 app caddy postgres adminer"
```

### Roll back to a previous image

Every deploy tags the image with the commit SHA. On the server:

```powershell
ssh -i "$HOME\.ssh\tradealgo-lightsail" ubuntu@YOUR_IP "cd /opt/tradealgo && TAG=<previous-sha> docker compose -f docker-compose.lightsail.yml up -d --wait"
```

The previous image may have been pruned by `docker image prune` after a later
deploy; if so, re-run the old workflow commit or redeploy from Git.

### Stop billing (important)

Stopping a Lightsail instance in the console **still bills** the monthly plan.
To actually stop paying:

1. Save a database dump + take a Lightsail snapshot if you want to keep data
   (snapshots cost ~$0.05/GB-month; 40 GB ≈ $2/month).
2. Run **Actions → Terraform Lightsail** locally or `terraform destroy` — or
   delete the instance, static IP, and S3 bucket in the console.
3. Note `terraform destroy` deletes the backup bucket (`force_destroy = true`)
   and the DynamoDB table? (state bucket/table are not managed by Terraform and
   stay). Download any dumps you want to keep first.

---

## Troubleshooting

| Symptom                                                    | Fix                                                                                                                                                                                                          |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Terraform workflow skipped (`skip=true`)                   | Missing secret/variable. Read the warning: `AWS_ROLE_ARN`, `TF_STATE_BUCKET`, `TF_LOCK_TABLE`, `LIGHTSAIL_PUBLIC_KEY`.                                                                                       |
| `Not authorized to perform sts:AssumeRoleWithWebIdentity`  | Trust policy owner/repo must be lowercase `amant03/trading_algo`; check the three `sub` entries.                                                                                                             |
| Terraform plan fails `AccessDenied` on IAM user/access key | Re-run Step 4; the inline policy resource ARN must be `user/service/trading-algo-production-backup`.                                                                                                         |
| Deploy fails `Cannot connect to the Docker daemon`         | Cloud-init still running. Wait 2 min, rerun Deploy Lightsail.                                                                                                                                                |
| Deploy fails `unauthorized` pulling image                  | Make sure deploy job has `packages: read` (in workflow) and `AWS_ROLE_ARN` is fine; GITHUB_TOKEN login should work. As a fallback, set package `trading_algo-web` visibility to public in GitHub → Packages. |
| `ssh: Permission denied (publickey)`                       | `LIGHTSAIL_SSH_KEY` must be the **private** key (multi-line), `LIGHTSAIL_PUBLIC_KEY` the matching `.pub`; rerun Terraform apply after changing public key.                                                   |
| Caddy cannot get certificate / site shows warning          | Cloudflare records must be **DNS only** (grey cloud), and ports 80/443 must be open (Terraform does this). Check `docker compose logs caddy`.                                                                |
| `502` from `/api/*`                                        | Check `docker compose logs app`; DB may still be starting. `docker compose ps` should show app + postgres healthy.                                                                                           |
| Adminer login fails                                        | Server `postgres`, user `trading_app`, password = initial `ADMINER_PASSWORD`, database `trading_platform`. If you changed the secret later, read `POSTGRES_PASSWORD` from `/opt/tradealgo/.env` over SSH.    |
| Accounts still device-local                                | The frontend image was built without `VITE_API_URL`. Set repo variable `APP_DOMAIN` and rerun Deploy Lightsail.                                                                                              |
| Out of memory / container killed on 1 GB                   | Check `free -m`; swap should be 1 GB. `docker stats` shows usage; the app is capped at 420 MB. If you need Kafka, use `small_3_0` ($12) or keep Kafka local only.                                            |
| Budget email not received                                  | Verify the email address in AWS Budgets; check spam.                                                                                                                                                         |

---

## What changed in the repo for this setup

| File                                         | Purpose                                                                                                                                   |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `services/api/src/web.ts`                    | Web-only Fastify server: auth, profile watchlist, `/api/*` relays, static SPA, `/data/*`                                                  |
| `frontend/src/auth.ts`, `frontend/src/ws.ts` | Server accounts use Postgres watchlist (server authoritative; guest list migrated on signup; JWT user id cached correctly across reloads) |
| `frontend/src/**`                            | Artifact URLs now same-origin `/data/*` instead of GitHub raw/jsDelivr                                                                    |
| `frontend/api/macro.ts`                      | Artifacts read from `${origin}/data/*` first; OpenRouter referer uses `PUBLIC_ORIGIN`                                                     |
| `docker/Dockerfile.web`                      | Multi-stage build: Vite SPA + prod Node runtime with `web.ts`                                                                             |
| `docker-compose.lightsail.yml`               | Caddy + app + PostgreSQL 16 + Adminer; memory limits, health checks, persistent volume                                                    |
| `docker/Caddyfile.aws`                       | Automatic HTTPS for app + basic-auth Adminer subdomain                                                                                    |
| `scripts/aws/pg-backup.sh`                   | Nightly `pg_dump` -> local + S3                                                                                                           |
| `infra/terraform-lightsail/`                 | Lightsail instance, static IP, firewall, key pair, S3 backups, IAM backup user, budget, cloud-init                                        |
| .github/workflows/deploy-lightsail.yml | Build/push GHCR image, sync automation-data, deploy over SSH, smoke test |
| .github/workflows/deploy.yml | Existing Vercel deploy — kept so the current public site keeps updating until the AWS cutover is green; remove it afterwards. |
| `.github/workflows/terraform-lightsail.yml`  | fmt/validate, plan, manual apply with confirmation                                                                                        |

See [`LIGHTSAIL-COSTS.md`](./LIGHTSAIL-COSTS.md) for the cost ledger and
[`MONEY-GUARDRAILS.md`](./MONEY-GUARDRAILS.md) for the hard-money rules.

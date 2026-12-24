# AWS setup for the legacy free-tier EC2 + RDS stack

> **New here? Use [`LIGHTSAIL-SETUP.md`](./LIGHTSAIL-SETUP.md) instead.** The
> chosen production setup is one Lightsail 1 GB server + Docker PostgreSQL +
> Adminer + a custom domain (~$7.95/month). This file documents the older
> EC2 + RDS 12-month free-tier experiment, kept for reference.

This is the one-time, click-by-click setup for deploying TradeAlgo to AWS with
Terraform and GitHub Actions. It assumes you have never opened the AWS console
before. Budget about 45 minutes, and do the steps in order.

What you end up with:

- One `t3.micro` EC2 instance (public subnet, Elastic IP, no inbound SSH).
- One `db.t3.micro` PostgreSQL instance, reachable only from that EC2 instance.
- One S3 bucket for backups (objects expire automatically).
- One CloudWatch log group with 7-day retention.
- A $1/month AWS Budget that emails you.
- GitHub Actions deploying via OIDC: **no AWS access keys are ever created.**

Everything is defined in [`infra/terraform`](../../infra/terraform/README.md).
The running cost is tracked in [`AWS-COSTS.md`](./AWS-COSTS.md) — read that one
before you click "Create".

---

## Step 0 — Check which free tier your account has (do this first)

There are two different AWS free tiers, and they are not interchangeable:

| Account created          | Plan             | What is free                                                               |
| ------------------------ | ---------------- | -------------------------------------------------------------------------- |
| **Before 15 Jul 2025**   | Legacy free tier | 12 months of EC2/RDS/S3/EBS allowances, then always-free services          |
| **On/after 15 Jul 2025** | New free plan    | Up to $200 of credits for ~6 months, then the account is charged or closed |

You cannot get the 12-month plan by signing up today. If your account is on the
new plan, this stack still works, but it is **not** guaranteed free for 12
months — the credits run out. Check before going further:

- **Console:** top-right account menu → **Billing and Cost Management** →
  **Free Tier**. A 12-month countdown means legacy. A credits balance means the
  new plan.
- Or ask AWS Support in the console chat: "Which free tier program is my
  account on?" (free to ask).

If you are on the new plan, set the budget in Step 2 to **$1** and treat the
[shutdown checklist](./AWS-COSTS.md#monthly-checklist-10-minutes) as mandatory.

---

## Step 1 — Lock down the root account

The root email is the keys to your house. Do this once, now.

1. Sign in to <https://console.aws.amazon.com> as the root user.
2. Top-right account menu → **Security credentials**.
3. **Multi-factor authentication (MFA)** → **Assign MFA device** → authenticator
   app → scan the QR code → enter two codes in a row.
4. Create a normal admin identity so you stop using root:
   - **IAM** → **Users** → **Create user** → name it `amant-admin`.
   - Tick **Provide user access to the AWS Management Console**.
   - **Next** → **Attach policies directly** → tick `AdministratorAccess` →
     **Next** → **Create user**.
   - Open the user → **Security credentials** → **Assign MFA device** → do MFA
     again for this user.
5. Sign out of root. From now on, sign in as `amant-admin` (account id or alias)
   and keep the root credentials somewhere offline.

**Never create an IAM access key.** This setup uses OIDC, which mints a
short-lived token per workflow run. An access key on your laptop or in GitHub is
the single most common way people get a surprise bill.

---

## Step 2 — Budgets and free-tier alerts (do this before creating anything)

AWS does not warn you by default.

### 2a. A $1 monthly budget with email alerts

1. Console search bar → **Budgets** → **Create budget**.
2. **Use a template** → **Monthly cost budget** → **Next**.
3. Budget name: `trading-algo-monthly`.
4. Budgeted amount: `1` USD.
5. Email recipients: your email.
6. **Create budget**.

Alerts fire at 80% actual and 100% forecasted, so you hear about spending at
roughly **$0.80**. Email notifications and the first two budgets are free. AWS
sends a verification email — click it.

`terraform apply` also creates this budget (`var.enable_budget`, default on), so
this console step is a belt-and-braces duplicate. Keeping both is fine.

### 2b. Free-tier usage alerts (legacy 12-month accounts only)

Billing and Cost Management → **Free Tier** → **Free Tier usage alerts** →
enable alerts and set the email. This is what tells you "you have used 85% of
your 750 EC2 hours" instead of "you owe money".

### 2c. Turn off the services you will never use

Not required, but reduces the chance of a stray charge:

- **Billing** → **Cost Explorer Preferences** → enable Cost Explorer (free).
- Do **not** enable GuardDuty, AWS Config, or Security Hub trials. After the
  trial they bill monthly. This scaffold does not need them.

---

## Step 3 — Create the GitHub OIDC provider (console)

This lets GitHub Actions ask AWS for temporary credentials.

1. Console → **IAM** → **Identity providers** → **Add provider**.
2. **OpenID Connect**.
3. Provider URL: `https://token.actions.githubusercontent.com`
   (type it, do not paste a trailing slash).
4. Audience: `sts.amazonaws.com`.
5. **Add provider**. The console fetches the thumbprint itself.

Record the ARN it creates; it looks like:

```
arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com
```

---

## Step 4 — Create the deploy role

1. **IAM** → **Roles** → **Create role**.
2. Trusted entity type: **Web identity**.
3. Identity provider: `token.actions.githubusercontent.com`.
4. Audience: `sts.amazonaws.com`.
5. **Next** → skip attaching policies for now → **Next**.
6. Role name: `trading-algo-github-actions-deploy` → **Create role**.
7. Open the role → **Trust relationships** → **Edit trust policy** → replace
   everything with the JSON below, after substituting:
   - `<ACCOUNT_ID>` — your 12-digit account number
   - `<OWNER>` — GitHub user or org (lowercase, exact)
   - `<REPO>` — repository name (lowercase, exact)

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "GitHubActionsOIDC",
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
        },
        "StringLike": {
          "token.actions.githubusercontent.com:sub": [
            "repo:<OWNER>/<REPO>:ref:refs/heads/main",
            "repo:<OWNER>/<REPO>:pull_request",
            "repo:<OWNER>/<REPO>:environment:production"
          ]
        }
      }
    }
  ]
}
```

Why three subjects:

| Subject                  | Used by                                                       |
| ------------------------ | ------------------------------------------------------------- |
| `ref:refs/heads/main`    | push-to-main plan, and manual `workflow_dispatch` on main     |
| `pull_request`           | the plan job on pull requests                                 |
| `environment:production` | the apply job, which runs inside the `production` environment |

If you only allow `ref:refs/heads/main`, PR plans fail. If you only allow
`pull_request`, applies fail. Do not use `repo:<OWNER>/<REPO>:*` — that lets any
branch (including a compromised one) deploy.

---

## Step 5 — Give the role permissions

The role needs two things: broad service access (so Terraform can create VPC,
EC2, RDS, S3, CloudWatch, Budgets) and narrowly scoped IAM access (so it can
create exactly one EC2 role and instance profile, nothing else).

### 5a. Attach the AWS-managed policy

Role → **Permissions** → **Add permissions** → **Attach policies directly** →
search `PowerUserAccess` → tick it → **Add permissions**.

`PowerUserAccess` allows everything except IAM and Organizations. That is why
step 5b exists.

### 5b. Add a scoped inline policy for IAM

Role → **Permissions** → **Add permissions** → **Create inline policy** →
**JSON** tab → paste this, replacing `<ACCOUNT_ID>`:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ManageProjectRoles",
      "Effect": "Allow",
      "Action": [
        "iam:CreateRole",
        "iam:DeleteRole",
        "iam:GetRole",
        "iam:UpdateRole",
        "iam:UpdateRoleDescription",
        "iam:UpdateAssumeRolePolicy",
        "iam:TagRole",
        "iam:UntagRole",
        "iam:ListRolePolicies",
        "iam:ListAttachedRolePolicies",
        "iam:GetRolePolicy",
        "iam:PutRolePolicy",
        "iam:DeleteRolePolicy",
        "iam:AttachRolePolicy",
        "iam:DetachRolePolicy",
        "iam:ListInstanceProfilesForRole"
      ],
      "Resource": "arn:aws:iam::<ACCOUNT_ID>:role/trading-algo-*"
    },
    {
      "Sid": "ManageProjectInstanceProfiles",
      "Effect": "Allow",
      "Action": [
        "iam:CreateInstanceProfile",
        "iam:DeleteInstanceProfile",
        "iam:GetInstanceProfile",
        "iam:AddRoleToInstanceProfile",
        "iam:RemoveRoleFromInstanceProfile",
        "iam:TagInstanceProfile",
        "iam:UntagInstanceProfile",
        "iam:ListInstanceProfileTags"
      ],
      "Resource": "arn:aws:iam::<ACCOUNT_ID>:instance-profile/trading-algo-*"
    },
    {
      "Sid": "PassProjectRoleToEc2",
      "Effect": "Allow",
      "Action": "iam:PassRole",
      "Resource": "arn:aws:iam::<ACCOUNT_ID>:role/trading-algo-*",
      "Condition": {
        "StringEquals": {
          "iam:PassedToService": "ec2.amazonaws.com"
        }
      }
    },
    {
      "Sid": "AllowRdsServiceLinkedRole",
      "Effect": "Allow",
      "Action": "iam:CreateServiceLinkedRole",
      "Resource": "arn:aws:iam::<ACCOUNT_ID>:role/aws-service-role/rds.amazonaws.com/AWSServiceRoleForRDS",
      "Condition": {
        "StringLike": {
          "iam:AWSServiceName": "rds.amazonaws.com"
        }
      }
    },
    {
      "Sid": "ReadIamForTerraformRefresh",
      "Effect": "Allow",
      "Action": ["iam:ListRoles", "iam:ListInstanceProfiles", "iam:GetAccountSummary"],
      "Resource": "*"
    }
  ]
}
```

Name it `trading-algo-terraform-iam` and save.

Every resource Terraform creates for IAM starts with `trading-algo-`
(`trading-algo-production-ec2-ssm` and
`trading-algo-production-ec2`), so this policy is useless against any other
role in the account. If you change `project_name`, update these ARNs.

### 5c. Copy the role ARN

Role summary page → copy the ARN:

```
arn:aws:iam::<ACCOUNT_ID>:role/trading-algo-github-actions-deploy
```

That is the only value GitHub needs to reach AWS.

---

## Step 6 — Configure GitHub

Repository → **Settings**.

### 6a. Create the `production` environment (this is the approval gate)

**Environments** → **New environment** → name it exactly `production` →
**Configure environment**.

- Tick **Required reviewers** → add yourself (or a teammate).
- Untick **Prevent self-review** only if you are the sole reviewer; otherwise
  leave it ticked so a second person must approve.
- **Deployment branches and tags** → **Selected branches** → add `main`.

Without a required reviewer, the `production` environment provides **no**
protection and the workflow would apply immediately after merge. Verify the
environment really has the reviewer after saving.

### 6b. Secrets (**Settings → Secrets and variables → Actions → Secrets**)

| Secret               | Value                                              |
| -------------------- | -------------------------------------------------- |
| `AWS_ROLE_ARN`       | the role ARN from step 5c                          |
| `TF_VAR_DB_PASSWORD` | a strong password, 12–64 chars, no `/`, `"` or `@` |
| `BUDGET_ALERT_EMAIL` | your email (budget notification)                   |

Generate the database password once and store it in a password manager:

```bash
openssl rand -base64 32 | tr -d '/"@' | cut -c1-32
```

Terraform reads `TF_VAR_db_password` automatically; you never put the password
in a file that is committed.

### 6c. Variables (**Settings → Secrets and variables → Actions → Variables**)

| Variable          | Value                                                 |
| ----------------- | ----------------------------------------------------- |
| `AWS_REGION`      | `ap-south-1` (optional; defaults to ap-south-1)       |
| `TF_STATE_BUCKET` | from step 7, e.g. `trading-algo-tfstate-123456789012` |
| `TF_LOCK_TABLE`   | `trading-algo-tf-lock`                                |

---

## Step 7 — Bootstrap the Terraform state (CloudShell, once)

Terraform needs somewhere to keep its state file before it can create anything.
Create that by hand once. CloudShell is free and already signed in.

Open <https://console.aws.amazon.com/cloudshell> (region: **Asia Pacific
(Mumbai) ap-south-1**) and paste this block, replacing nothing (it reads your
account id itself):

```bash
set -euo pipefail

REGION="ap-south-1"
ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
BUCKET="trading-algo-tfstate-${ACCOUNT_ID}"
TABLE="trading-algo-tf-lock"

echo "Account: ${ACCOUNT_ID}"
echo "Bucket:  ${BUCKET}"

# Private, versioned state bucket.
aws s3api create-bucket \
  --bucket "$BUCKET" \
  --region "$REGION" \
  --create-bucket-configuration LocationConstraint="$REGION"

aws s3api put-bucket-versioning \
  --bucket "$BUCKET" \
  --versioning-configuration Status=Enabled

aws s3api put-bucket-encryption \
  --bucket "$BUCKET" \
  --server-side-encryption-configuration \
  '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

aws s3api put-public-access-block \
  --bucket "$BUCKET" \
  --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

# State history is useful but tiny; expire old versions so it cannot grow.
aws s3api put-bucket-lifecycle-configuration \
  --bucket "$BUCKET" \
  --lifecycle-configuration \
  '{"Rules":[{"ID":"expire-old-state","Status":"Enabled","Filter":{"Prefix":""},"NoncurrentVersionExpiration":{"NoncurrentDays":30},"AbortIncompleteMultipartUpload":{"DaysAfterInitiation":7}}]}'

# Lock table for concurrent runs (on-demand: cents at most, usually $0).
aws dynamodb create-table \
  --table-name "$TABLE" \
  --attribute-definitions AttributeName=LockID,AttributeType=S \
  --key-schema AttributeName=LockID,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  --region "$REGION"

aws dynamodb wait table-exists --table-name "$TABLE" --region "$REGION"

echo
echo "Done. Put these in GitHub repository variables:"
echo "  TF_STATE_BUCKET=$BUCKET"
echo "  TF_LOCK_TABLE=$TABLE"
```

If you use a region other than ap-south-1, change `REGION` and drop the
`--create-bucket-configuration` flag for `us-east-1` only.

**Do not delete this bucket or table later** — the state file is how Terraform
knows what exists. It costs effectively nothing (a few KB plus version history).

---

## Step 8 — First deployment

The workflow only applies from `main`, and only after approval.

1. Create a branch and open a PR that touches `infra/terraform/**`:

   ```bash
   git checkout -b infra/free-tier-scaffold
   git add infra .github/workflows/terraform.yml docs/devops
   git commit -m "infra: free-tier terraform scaffold"
   git push -u origin infra/free-tier-scaffold
   ```

2. On the PR, the **Terraform** workflow runs `fmt`, `validate`, and `plan`.
   The plan is posted as a PR comment. Read it: it should say **0 to change, 0
   to destroy**, and roughly 25–30 resources to add (the exact count drifts as
   AWS adds resources).

3. Merge to `main`. The same workflow starts again and stops at the **Apply
   (production)** job, waiting for approval.

4. **Settings → Environments → production** (or the Actions run page) →
   **Review deployments** → tick `production` → **Approve and deploy**.

5. Watch the apply. It takes 10–15 minutes; RDS is the slow part.

If the plan fails, the preflight step names the missing secret or variable. See
[Troubleshooting](#troubleshooting).

### Prefer the CLI for the first apply?

You can, but you must authenticate with a short-lived session, not an access
key:

```bash
aws sts get-session-token --duration-seconds 3600   # or use IAM Identity Center
# then export AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY / AWS_SESSION_TOKEN
```

This is optional. The GitHub path is the intended one.

---

## Step 9 — Verify

From a machine with AWS CLI v2 configured:

```bash
# 1. Is the instance visible to SSM? (PingStatus should be "Online" within ~2 min)
aws ssm describe-instance-information \
  --region ap-south-1 \
  --query "InstanceInformationList[].{Id:InstanceId,Ping:PingStatus}" \
  --output table

# 2. Get the public IP from Terraform state via the workflow outputs, or:
aws ec2 describe-addresses --region ap-south-1 \
  --query "Addresses[].{IP:PublicIp,Instance:InstanceId}" --output table
```

Shell without SSH (install the Session Manager plugin first):

- Windows: <https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager-working-with-install-plugin.html>
- Then run the `ssm_start_session_command` output shown in the apply summary.

```bash
aws ssm start-session --target i-0123456789abcdef0 --region ap-south-1
sudo systemctl status amazon-ssm-agent
```

Database check, without exposing port 5432 to the internet:

```bash
# Terminal 1: tunnel localhost:15432 -> RDS:5432 through the instance
aws ssm start-session --target i-0123456789abcdef0 --region ap-south-1 \
  --document-name AWS-StartPortForwardingSessionToRemoteHost \
  --parameters '{"host":["<rds-address>"],"portNumber":["5432"],"localPortNumber":["15432"]}'

# Terminal 2
psql "host=127.0.0.1 port=15432 dbname=trading_algo user=trading_algo sslmode=require"
```

`curl http://<elastic-ip>` will fail until you install the app — that is
expected, not a broken deployment.

---

## Step 10 — Put the application on the instance (optional, next step)

The scaffold stops at "empty, reachable, patched Linux host". To run TradeAlgo:

```bash
aws ssm start-session --target <instance-id> --region ap-south-1

sudo dnf install -y docker git
sudo systemctl enable --now docker
sudo usermod -aG docker ec2-user   # log out and back in

git clone https://github.com/<OWNER>/<REPO>.git
cd <REPO>
cp .env.example .env               # fill in DB host/user/password
docker compose -f docker-compose.prod.yml up -d
```

Keep the database password out of `git`: put it in `.env` on the box only, or
read it at boot from SSM Parameter Store (standard parameters are free).

---

## Do not create (the bill-makers)

| Service                                 | Why not                                          | Approx. cost if you do        |
| --------------------------------------- | ------------------------------------------------ | ----------------------------- |
| **NAT Gateway**                         | Public subnets + IGW cover this stack            | ≈$35–45/month, even idle      |
| **Application Load Balancer**           | One instance; EIP is enough                      | ≈$18–25/month                 |
| **ECR**                                 | Build images on the box or in CI                 | $0.10/GB-month + transfer     |
| **Extra Elastic IPs**                   | 1 is included; unused ones bill                  | ≈$3.60/month each             |
| **Multi-AZ RDS**                        | Doubles instance hours, blows the 750 h          | +≈$15/month                   |
| **Autoscaling group**                   | Free tier covers one instance, not N             | multiples of EC2 cost         |
| **VPC interface endpoints**             | SSM works over the internet from a public subnet | ≈$7.30/month each, ×3 for SSM |
| **Route 53 hosted zone**                | Not free                                         | $0.50/month per zone          |
| **KMS customer-managed key**            | SSE-S3/SSE-RDS use free AWS-managed keys         | $1/month per key              |
| **Secrets Manager**                     | Use a GitHub secret + `.env` on the host         | $0.40/secret-month            |
| **EBS snapshots / AWS Backup**          | Not in the free allowance                        | ≈$0.05/GB-month               |
| **GuardDuty / Config / Security Hub**   | 30-day trials, then monthly                      | $10s/month                    |
| **OpenSearch / ElastiCache / Redshift** | Nothing here needs them                          | $15–100+/month                |
| **Lightsail**                           | Separate product, not free tier                  | $3.50+/month                  |

Also avoid: a second EC2 instance (750 hours covers **one**), a second RDS
instance, and saving the DB password in a public repo (credential theft leads to
crypto-mining charges within hours).

---

## Troubleshooting

| Symptom                                                   | Cause                                               | Fix                                                                                 |
| --------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `Not authorized to perform sts:AssumeRoleWithWebIdentity` | Trust policy `sub` does not match the workflow      | Check owner/repo case, branch `main`, and that all three `sub` entries exist        |
| `Credentials could not be loaded` in a step               | Missing `id-token: write`                           | The workflow already sets it; if you copied the file, keep the `permissions:` block |
| `Error: No value for required variable "db_password"`     | `TF_VAR_DB_PASSWORD` secret missing                 | Add the secret (step 6b)                                                            |
| `Error acquiring the state lock`                          | A previous run died mid-plan                        | Wait 5 min; then `terraform force-unlock <LOCK_ID>` locally if it persists          |
| `BucketAlreadyExists` / `AccessDenied` on init            | `TF_STATE_BUCKET` typo, or bucket in another region | Re-run step 7, copy the exact name                                                  |
| SSM session: `TargetNotConnected`                         | Agent not running, or instance has no outbound path | Check the instance is `running`, has a public IP, and its IAM profile is attached   |
| `psql: connection timed out`                              | Wrong security group path                           | RDS SG must allow 5432 **from the EC2 SG id**, not a CIDR                           |
| RDS apply fails with a service-linked-role error          | Inline IAM policy missing statement 4               | Re-paste the step 5b policy                                                         |
| Plan wants to replace the EC2 instance                    | AMI changed (new AL2023 release)                    | Expected occasionally; replace during a maintenance window, not mid-trading-day     |
| GitHub says "Waiting for approval" forever                | No reviewer on the environment                      | Step 6a                                                                             |

## Related

- [`infra/terraform/README.md`](../../infra/terraform/README.md) — commands, guardrails, destroy runbook
- [`AWS-COSTS.md`](./AWS-COSTS.md) — free-tier ledger and monthly checklist

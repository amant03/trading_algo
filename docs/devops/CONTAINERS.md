# Containers and Images

One image runs all six Node services. The command decides which service starts.

```
ghcr.io/amant03/trading_algo-svc:<git-sha>
```

## Image layout

`docker/Dockerfile.svc` is a two-stage build:

| Stage | Contents | Why |
|---|---|---|
| `deps` | `npm ci --omit=dev` with the workspace lock | One dependency tree, cached separately from source |
| `runtime` | `node:20.19.1-bookworm-slim` + production `node_modules` + `services/` + `scripts/` | Small, non-root, no compilers or dev tooling |

- **Non-root:** runs as `app` (uid 10001).
- **PID 1:** `tini` forwards `SIGTERM` so the services' shutdown handlers run.
- **`tsx` is a production dependency.** The services execute TypeScript directly;
  the root `tsconfig` is `noEmit`. Keeping `tsx` in `dependencies` makes local and
  container commands identical (`node --import tsx ...`).
- **No secrets in the image.** `.dockerignore` excludes `.env`, `.git`, `.infra`,
  `node_modules`, logs and reports.
- **OCI labels** include source, revision and version.

## Tags

`publish.yml` pushes:

| Tag | Meaning |
|---|---|
| `:<full-git-sha>` | Immutable production tag — use this in `TAG` |
| `:latest` | Convenience only; never deploy it to production |

Both `linux/amd64` (AWS t3.micro) and `linux/arm64` (Oracle Always Free) are built.

The image is scanned with Trivy (fails on unfixed CRITICAL/HIGH), gets SBOM and
provenance attestations, and is signed keyless with Cosign.

## Build locally

```powershell
docker build -f docker/Dockerfile.svc -t tradealgo-svc:local .
```

Run one service against a local Kafka/Postgres:

```powershell
docker run --rm --env-file .env tradealgo-svc:local `
  node --import tsx services/api/src/index.ts
```

## Production compose

`docker-compose.prod.yml` is the AWS layout:

- **Postgres is external (RDS).** There is deliberately no `postgres` container.
- Kafka runs on the VM with `-Xmx256m` and 72-hour retention.
- Memory limits: Kafka 384 MB, API 192 MB, market-data 160 MB, others 128 MB.
- Caddy waits for the API healthcheck before starting.
- `edge` network: Caddy + API. `app` network: API + Kafka + data services.
- JSON logs rotate at 10 MB × 3 files.

Required `.env` values on the VM:

```dotenv
TAG=<git-sha>
PGHOST=<rds-endpoint>
PGPORT=5432
PGDATABASE=trading_platform
PGUSER=trading_app
PGPASSWORD=<secret>
JWT_SECRET=<secret>
CORS_ORIGINS=https://app.example.in
DOMAIN=app.example.in
```

Then:

```bash
sed 's/__DOMAIN__/app.example.in/' docker/Caddyfile.tmpl > docker/Caddyfile
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d --wait
docker compose -f docker-compose.prod.yml ps
```

## Deploy and roll back

Deploy a specific SHA:

```bash
TAG=3f2a1c9... docker compose -f docker-compose.prod.yml up -d --wait
```

Roll back by changing `TAG` to the previous SHA and running the same command.
Images are immutable, so rollback never rebuilds.

## Verify

```bash
curl -fsS https://app.example.in/api/health
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs --tail=100 api
```

## Known limits (next phases)

- The API healthcheck is liveness only (the endpoint is static until Phase 4).
- Migrations run at API start; a dedicated one-shot migration job is Phase 3.
- Non-HTTP services have no health endpoint yet; Docker restarts them on crash,
  but cannot detect a hung process until Phase 4 adds `/live` + `/ready`.
- GHCR pulls on the VM need `docker login ghcr.io` with a read-only token.

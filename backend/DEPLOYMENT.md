# VN-Household-Accounting-Lite — Production Deployment Runbook

> Back-end API deployment guide. For front-end deployment, see `agents/frontend/`.

---

## Deployment Topology

```
                        Internet
                           │
                    ┌──────▼──────┐
                    │   Cloudflare │  (DNS + DDoS protection)
                    │   or Route53 │
                    └──────┬──────┘
                           │ HTTPS (TLS 1.2+)
          ┌────────────────┴────────────────┐
          │                                 │
   ┌──────▼──────┐                  ┌───────▼──────┐
   │  Vercel CDN  │                  │  API Server   │
   │  (Frontend)  │                  │  EC2 / GCP VM │
   │  React SPA   │                  │  Port 3000    │
   └─────────────┘                  └───────┬───────┘
                                            │
                                    ┌───────▼───────┐
                                    │   PgBouncer    │
                                    │  (port 6432)   │
                                    │  pool size: 20 │
                                    └───────┬───────┘
                                            │
                                    ┌───────▼───────┐
                                    │  PostgreSQL 15 │
                                    │ (port 5432)    │
                                    │ NOT exposed    │
                                    └───────────────┘
                                            │
                                    ┌───────▼───────┐
                                    │  Daily Backup  │
                                    │  S3 / GCS      │
                                    │  (AES-256 SSE) │
                                    └───────────────┘
```

### Key properties

| Concern          | Solution                                                                 |
|------------------|--------------------------------------------------------------------------|
| HTTPS (transit)  | Vercel TLS (FE), HTTPS-only API (HSTS header), Let's Encrypt / ACM (BE) |
| At-rest (DB)     | Cloud provider TDE: AWS RDS AES-256, GCP Cloud SQL AES-256, Supabase    |
| At-rest (backup) | S3 server-side encryption (`--sse AES256`)                               |
| DB pooling       | PgBouncer transaction mode (max 20 connections per pool)                 |
| Auto-deploy      | GitHub Actions on push to `main`                                         |
| Daily backups    | GitHub Actions cron (02:00 UTC) + 14-day local retention                 |

---

## Prerequisites (one-time setup by operator)

### 1. Provision the backend server

Choose one option:

**Option A — AWS EC2 (recommended)**
```bash
# t3.small or larger; Ubuntu 22.04 LTS
# Security group: allow 80, 443 inbound; 22 from your IP only
# Enable EBS volume encryption when creating the instance
```

**Option B — Google Cloud Run (serverless)**
```bash
gcloud run deploy vn-household-accounting-backend \
  --region asia-southeast1 \
  --platform managed \
  --port 3000 \
  --set-env-vars NODE_ENV=production
```

### 2. Provision the database

Choose one option:

| Provider     | Notes                                              |
|--------------|----------------------------------------------------|
| AWS RDS      | PostgreSQL 15; enable encryption at rest (default) |
| GCP Cloud SQL| PostgreSQL 15; cmek or Google-managed key          |
| Supabase     | Encrypts at rest + in transit by default           |
| Self-hosted  | Use encrypted EBS/GCP disk; enable SSL in `postgresql.conf` |

> **Encryption at rest:** All managed providers encrypt data at rest by default using AES-256.
> For self-hosted PostgreSQL on a VPS, ensure the disk/volume is encrypted at the cloud provider level
> (e.g., AWS EBS encryption checkbox, GCP disk encryption). PostgreSQL Transparent Data Encryption (TDE)
> is not yet available in vanilla PostgreSQL 15; rely on storage-level encryption.

After provisioning, copy the connection string:
```
postgresql://DB_USER:DB_PASSWORD@DB_HOST:5432/DB_NAME?sslmode=require
```

### 3. Configure GitHub secrets

Go to **repo → Settings → Secrets and variables → Actions** and add:

**Backend secrets:**

| Secret                  | Value                                                    |
|-------------------------|----------------------------------------------------------|
| `DATABASE_URL`          | `postgresql://...?sslmode=require`                        |
| `REGISTRY`              | Container registry host (e.g., `ghcr.io`, `registry.hub.docker.com`) |
| `REGISTRY_USERNAME`     | Registry login username                                  |
| `REGISTRY_TOKEN`        | Registry login token / password                          |
| `SSH_HOST`              | Production server IP / hostname                          |
| `SSH_USER`              | SSH user (e.g., `ubuntu`)                               |
| `SSH_KEY`               | Private SSH key (PEM format)                            |
| `PRODUCTION_HOST`       | Public domain for smoke test (e.g., `api.vn-accounting.vn`) |
| `JWT_SECRET`            | 256-bit random secret (see below)                       |
| `CORS_ORIGIN`           | Frontend URL (e.g., `https://app.vn-accounting.vn`)    |
| `BACKUP_S3_BUCKET`      | e.g., `s3://vn-accounting-backups/prod`                 |
| `AWS_BACKUP_ACCESS_KEY_ID`   | IAM key for S3 backup writes                       |
| `AWS_BACKUP_SECRET_ACCESS_KEY` | IAM secret for S3 backup writes                  |
| `AWS_BACKUP_REGION`     | e.g., `ap-southeast-1`                                  |

Generate a JWT secret:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### 4. Configure the production server

SSH to the server and set up the environment:
```bash
sudo mkdir -p /etc/vn-accounting
sudo cp .env.production.example /etc/vn-accounting/.env.production
sudo nano /etc/vn-accounting/.env.production  # fill in all values
sudo chmod 600 /etc/vn-accounting/.env.production
```

Copy production scripts:
```bash
sudo mkdir -p /opt/vn-accounting/scripts
sudo cp scripts/db-backup.sh scripts/db-restore.sh /opt/vn-accounting/scripts/
sudo chmod +x /opt/vn-accounting/scripts/*.sh
```

Set up the cron job (as fallback to GitHub Actions):
```bash
crontab -e
# Add: 0 2 * * * /opt/vn-accounting/scripts/db-backup.sh >> /var/log/vn-accounting-backup.log 2>&1
```

### 5. Configure SSL (Let's Encrypt)

For an EC2/VPS deployment without a load balancer, use Caddy as a reverse proxy:
```bash
# Install Caddy
sudo apt install -y caddy

# /etc/caddy/Caddyfile
cat <<EOF | sudo tee /etc/caddy/Caddyfile
api.vn-accounting.vn {
    reverse_proxy localhost:3000
    header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload"
}
EOF
sudo systemctl reload caddy
```

Caddy automatically provisions and renews Let's Encrypt certificates.

---

## First Deploy

Once all secrets are configured, push to `main`:

```bash
git push origin main
```

GitHub Actions will:
1. Build the Docker image and push to registry
2. Run Prisma migrations against the production DB
3. SSH to the server and start the container
4. Smoke-test `https://<PRODUCTION_HOST>/api/health`

---

## Ongoing Operations

### Daily automated backup

`.github/workflows/db-backup.yml` runs at **02:00 UTC** every day:
- Creates a gzip-compressed `pg_dump` backup
- Uploads to S3 with `--sse AES256` server-side encryption
- Rotates local backups older than 14 days
- Runs a restore smoke test every Sunday

### Manual backup

```bash
# On the production server
/opt/vn-accounting/scripts/db-backup.sh
```

### Restore from backup

```bash
# On the production server (DESTRUCTIVE — drops and recreates the DB)
/opt/vn-accounting/scripts/db-restore.sh /var/backups/vn-accounting/backup_YYYYMMDD_HHMMSS.sql.gz
```

### Verify backup integrity

```bash
# Check S3 for recent backups
aws s3 ls s3://vn-accounting-backups/prod/ | sort | tail -5

# Verify a backup is readable
gunzip -t backup_YYYYMMDD.sql.gz && echo "OK"
```

### Rolling deploy (zero-downtime)

The deploy workflow uses Docker containers with `--restart unless-stopped`. A rolling deploy:
1. Old container serves traffic
2. New container pulls and starts
3. Health check passes
4. Old container stops

For zero-downtime with a load balancer, use two instances behind AWS ALB or GCP Load Balancer.

---

## Security Checklist

- [ ] All secrets stored in GitHub Actions secrets (never committed to code)
- [ ] `JWT_SECRET` is ≥ 256 bits of entropy
- [ ] `DB_PASSWORD` is a strong random password (≥ 20 chars)
- [ ] SSH key is RSA-4096 or Ed25519; password disabled on server
- [ ] Port 5432 (PostgreSQL) is NOT open to the internet
- [ ] Database accepts SSL connections only (`sslmode=require` in DATABASE_URL)
- [ ] Cloud DB encryption at rest is enabled (verify in provider console)
- [ ] S3 backup bucket has versioning enabled and SSE-S3 or SSE-KMS
- [ ] HSTS header is active (verify via `curl -I https://api.vn-accounting.vn`)
- [ ] `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff` active

---

## Environment Variables Reference

See `.env.production.example` for a full annotated list.

| Variable            | Required | Description                              |
|---------------------|----------|------------------------------------------|
| `NODE_ENV`          | ✅       | Set to `production`                      |
| `DATABASE_URL`      | ✅       | PostgreSQL connection string with SSL    |
| `JWT_SECRET`        | ✅       | 256-bit random secret for JWT signing    |
| `CORS_ORIGIN`       | ✅       | Frontend URL (exact match)               |
| `BACKUP_S3_BUCKET`  | Optional | S3/GCS bucket for off-site backup upload |
| `BACKUP_RETAIN_DAYS`| Optional | Days to keep local backups (default: 14) |

---

## Encryption Summary

### Data in transit

All communication is encrypted with TLS 1.2+:
- Frontend (Vercel): automatic HTTPS, HSTS enforced
- API server: HTTPS via Caddy/reverse proxy; HSTS header set by application (`max-age=31536000`)
- Database connections: `sslmode=require` in `DATABASE_URL`

### Data at rest

| Layer          | Mechanism                                                      |
|----------------|----------------------------------------------------------------|
| Database files | Cloud provider AES-256 TDE (AWS RDS, GCP Cloud SQL, Supabase) |
| DB backups     | `pg_dump` gzipped + S3 `--sse AES256` server-side encryption  |
| Server disk    | Cloud provider encrypted EBS/persistent disk (enable at provision time) |
| Secrets        | GitHub Actions secrets (encrypted at rest by GitHub)          |

> **Note:** Vietnamese financial data (tax codes, owner names, transaction amounts) stored in
> PostgreSQL is protected by storage-level encryption. Column-level application encryption
> (e.g., pgcrypto) can be added as a future hardening step for the highest-sensitivity fields
> (e.g., `taxCode`, `ownerName`) if regulatory requirements mandate it.

---

## Rollback

If a deploy introduces a regression:

```bash
# SSH to the production server
# Find the previous image tag from GitHub Actions run history, then:
docker stop vn-accounting-api
docker rm vn-accounting-api
docker run -d \
  --name vn-accounting-api \
  --restart unless-stopped \
  -p 3000:3000 \
  --env-file /etc/vn-accounting/.env.production \
  "$REGISTRY/vn-household-accounting-backend:<previous-tag>"
```

For DB rollback, restore from the most recent pre-deploy backup using `scripts/db-restore.sh`.

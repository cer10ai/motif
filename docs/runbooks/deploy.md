# Deploy runbook (Milestone 0)

Target: one small VPS (Ubuntu/Debian) running Docker Compose. Caddy terminates HTTPS automatically. Images are built by GitHub Actions, pushed to GHCR, and pulled by the server over SSH.

Placeholders: `cer10.example.com` = your domain, `deploy` = the server's deploy user.

## 1. Provision the server

1. Create a VPS (1 vCPU / 2 GB RAM is enough for M0). Add your SSH public key.
2. Point a DNS `A` (and `AAAA` if IPv6) record for your domain at the server's IP.
3. Harden: disable SSH password login, enable the firewall allowing only 22, 80, 443 (UDP 443 for HTTP/3), enable unattended security updates.
4. Install Docker Engine and the Compose plugin ([official instructions](https://docs.docker.com/engine/install/)).
5. Create a non-root deploy user in the `docker` group and the app directory:

   ```bash
   sudo adduser --disabled-password deploy && sudo usermod -aG docker deploy
   sudo -u deploy mkdir -p /home/deploy/cer10ai
   ```

6. Create a **dedicated** SSH key for CI (`ssh-keygen -t ed25519 -f deploy_key -N ""`) and add `deploy_key.pub` to `/home/deploy/.ssh/authorized_keys`.

## 2. Google OIDC client

1. Google Cloud Console → create a project → *APIs & Services → OAuth consent screen* (External; add yourself as a test user; keeping it in Testing is fine for one user).
2. *Credentials → Create credentials → OAuth client ID → Web application*.
3. Authorized redirect URI: `https://cer10.example.com/auth/callback` (exact match).
4. Save the client ID and secret. Login is also restricted by `ALLOWED_EMAILS` in the app.

## 3. Server environment file

On the server, create `/home/deploy/cer10ai/.env` (mode 600) from [`.env.example`](../../.env.example). The values that matter:

```text
SITE_ADDRESS=cer10.example.com
BASE_URL=https://cer10.example.com
APP_ENV=prod
SESSION_SECRET=<output of: openssl rand -base64 48>
OIDC_CLIENT_ID=<from Google>
OIDC_CLIENT_SECRET=<from Google>
ALLOWED_EMAILS=you@gmail.com
```

`IMAGE_PREFIX` and `TAG` are set by the deploy workflow. In prod the API refuses to start unless the base URL is HTTPS, the secret is 32+ chars, OIDC is configured and the allowlist is non-empty.

## 4. GitHub setup

1. Push the repo to GitHub (public). Enable *Settings → Code security*: secret scanning + push protection, Dependabot alerts.
2. *Settings → Environments → New environment* `production` (optionally require your approval).
3. Secrets (in the `production` environment):
   - `DEPLOY_HOST`: server hostname or IP
   - `DEPLOY_USER`: `deploy`
   - `DEPLOY_SSH_KEY`: contents of the private `deploy_key`
   - `DEPLOY_KNOWN_HOSTS`: output of `ssh-keyscan -t ed25519 <host>` (verify the fingerprint against the provider console)
4. Variable `DEPLOY_PATH` = `/home/deploy/cer10ai`.

## 5. First deploy

```bash
git tag v0.1.0 && git push origin v0.1.0
```

The *Deploy* workflow builds and publishes `ghcr.io/<owner>/cer10ai-api` and `-web`, copies `infra/docker-compose.yml` to the server, then runs `docker compose pull && up -d`. Caddy requests the TLS certificate on first start (DNS must resolve and ports 80/443 must be open).

## 6. Verify (M0 acceptance)

- `https://cer10.example.com/api/health` returns `{"status":"ok"}`.
- Opening the site shows *Sign in with Google*; your allowlisted account signs in; another Google account gets 403.
- Phone: open the site in Chrome (Android) or Safari (iOS) → *Install app* / *Add to Home Screen* → it opens standalone with the cer10.ai icon.
- `docker compose ps` shows both services healthy.

## Rollback

On the server, from the app directory:

```bash
export IMAGE_PREFIX=ghcr.io/<owner>/cer10ai TAG=<previous-tag>
docker compose pull && docker compose up -d
```

## Troubleshooting

- **`redirect_uri_mismatch`**: the Google redirect URI must equal `BASE_URL` + `/auth/callback` exactly.
- **API container exits at start**: `docker compose logs api` shows which prod setting failed validation.
- **No certificate**: check DNS resolves to the server and ports 80/443 are reachable; `docker compose logs proxy`.
- **Stale UI after deploy**: the service worker auto-updates; close and reopen the installed app.

## Local stack

```bash
cd infra
cp ../.env.example .env.local
# edit: APP_ENV=local, BASE_URL=http://localhost:8080, HTTP_PORT=8080, TAG=local, AUTH_DISABLED=true
ENV_FILE=.env.local docker compose -f docker-compose.yml -f docker-compose.local.yml --env-file .env.local up --build
```

Then open `http://localhost:8080`.

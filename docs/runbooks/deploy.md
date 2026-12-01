# Deploy runbook

Target: one small VPS (Ubuntu/Debian) running Docker Compose with four services: `proxy` (Caddy, TLS and hostname routing), `site` (`cer10.ai`), `motif-web` and `motif-api` (`motif.cer10.ai`). Images are built by GitHub Actions, pushed to GHCR, and pulled by the server over SSH. Merging to `main` releases and deploys only what changed (see [Releases and deploys](#7-releases-and-deploys)).

Placeholders: `cer10.ai` and `motif.cer10.ai` = your domains, `deploy` = the server's deploy user.

## 1. Provision the server

1. Create a VPS (1 vCPU / 2 GB RAM is enough for M0). Add your SSH public key.
2. Point DNS `A` (and `AAAA` if IPv6) records for **both** `cer10.ai` and `motif.cer10.ai` at the server's IP.
3. Harden: disable SSH password login, enable the firewall allowing only 22, 80, 443 (UDP 443 for HTTP/3), enable unattended security updates.
4. Install Docker Engine and the Compose plugin ([official instructions](https://docs.docker.com/engine/install/)).
5. Create a non-root deploy user in the `docker` group and the app directory:

   ```bash
   sudo adduser --disabled-password deploy && sudo usermod -aG docker deploy
   sudo -u deploy mkdir -p /home/deploy/studio
   ```

6. Create a **dedicated** SSH key for CI (`ssh-keygen -t ed25519 -f deploy_key -N ""`) and add `deploy_key.pub` to `/home/deploy/.ssh/authorized_keys`.

## 2. Google OIDC client

1. Google Cloud Console → create a project → *APIs & Services → OAuth consent screen* (External; add yourself as a test user; keeping it in Testing is fine for one user).
2. *Credentials → Create credentials → OAuth client ID → Web application*.
3. Authorized redirect URI: `https://motif.cer10.ai/auth/callback` (exact match).
4. Save the client ID and secret. Login is also restricted by `ALLOWED_EMAILS` in the app.

## 3. Server environment file

On the server, create `/home/deploy/studio/.env` (mode 600) from [`.env.example`](../../.env.example). Do **not** copy the `*_TAG` lines: image versions live in `versions.env`, which the deploy script manages. The values that matter:

```text
SITE_HOST=cer10.ai
MOTIF_HOST=motif.cer10.ai
BASE_URL=https://motif.cer10.ai
APP_ENV=prod
SESSION_SECRET=<output of: openssl rand -base64 48>
OIDC_CLIENT_ID=<from Google>
OIDC_CLIENT_SECRET=<from Google>
ALLOWED_EMAILS=you@gmail.com
```

`IMAGE_PREFIX` is set by the deploy script. In prod the API refuses to start unless the base URL is HTTPS, the secret is 32+ chars, OIDC is configured and the allowlist is non-empty.

## 4. GitHub setup

1. Push the repo to GitHub (public). Enable *Settings → Code security*: secret scanning + push protection, Dependabot alerts.
2. *Settings → Environments → New environment* `production` (optionally require your approval).
3. Secrets (in the `production` environment):
   - `DEPLOY_HOST`: server hostname or IP
   - `DEPLOY_USER`: `deploy`
   - `DEPLOY_SSH_KEY`: contents of the private `deploy_key`
   - `DEPLOY_KNOWN_HOSTS`: output of `ssh-keyscan -t ed25519 <host>` (verify the fingerprint against the provider console)
4. Variable `DEPLOY_PATH` = `/home/deploy/studio`.
5. Repository secret `RELEASE_PLEASE_TOKEN`: a fine-grained PAT (contents and pull requests: read/write) or a GitHub App token, so release PRs trigger CI. Without it the workflow falls back to `GITHUB_TOKEN` (enable *Settings → Actions → General → Allow GitHub Actions to create and approve pull requests*), but required checks then never run on release PRs.
6. *Settings → Branches*: protect `develop` and `main`; require the `ci-gate` and `conventional-title` status checks. Squash-merge feature PRs into `develop`; merge `develop` into `main` with a **merge commit**.

## 5. First deploy

Compose requires a version for every service, so the first deploy must publish all three images. Run the Release workflow manually on `main` (*Actions → Release → Run workflow*, check **all**), or:

```bash
gh workflow run release.yml --ref main -f all=true
```

It builds and publishes `ghcr.io/cer10ai/cer10ai-motif-api`, `-motif-web` and `-site` at their current versions, uploads `infra/docker-compose.yml`, `infra/Caddyfile` and `infra/deploy.sh`, and runs the deploy script, which writes `versions.env` and starts the stack. Caddy requests TLS certificates for both hostnames on first start (DNS must resolve and ports 80/443 must be open).

## 6. Verify (M0 acceptance)

- `https://cer10.ai` shows the landing page with a link to Motif; `https://cer10.ai/design/` shows the Spectrum design reference.
- `https://motif.cer10.ai/api/health` returns `{"status":"ok"}`.
- Opening Motif shows *Sign in with Google*; your allowlisted account signs in; another Google account gets 403.
- Phone: open Motif in Chrome (Android) or Safari (iOS) → *Install app* / *Add to Home Screen* → it opens standalone with the Aperture Flow icon and a dark splash (`theme_color` from the Spectrum tokens).
- `docker compose --env-file .env --env-file versions.env ps` shows all four services healthy.

## 7. Releases and deploys

Decisions: [ADR-010](../adr/010-versioning-and-releases.md) and [ADR-011](../adr/011-deploy-pipeline-and-shared-proxy.md).

1. Merging `develop` into `main` makes Release Please open or update one release PR per component (`motif-web`, `motif-api`, `site`, `spectrum`, `motif-ui`). Merging a release PR creates the tag (for example `motif-api-v0.2.0`) and a GitHub Release.
2. The Release workflow's deploy set is the released deployables plus the deployables that depend on a released library (a `spectrum` release redeploys `site` and `motif-web`; a `motif-ui` release redeploys the apps that use it, tagged `<version>-<short sha>` when they were not released themselves).
3. Images are pushed as `:<version>` and `:sha-<git>`. `infra/deploy.sh` updates only the changed entries in `versions.env` on the server and keeps the previous file as `versions.env.prev`.
4. It then runs `pull` and `up -d --wait` for the backends, then the web apps, then the `proxy`, and reloads Caddy. Any failure (including a failed healthcheck) restores `versions.env.prev`.
5. `develop` only publishes `sha-<git>` images; there is no staging deployment.
6. Changes only under `infra/` (Dockerfiles, Caddyfile, Compose) do not release a component. Deploy them with the manual run and **all** checked.

## Rollback

On the server, from the app directory, restore the previous versions:

```bash
cd /home/deploy/studio
cp versions.env.prev versions.env
export IMAGE_PREFIX=ghcr.io/cer10ai/cer10ai
docker compose --env-file .env --env-file versions.env up -d --wait
```

To pin one service to a specific older version, edit its entry in `versions.env` (for example `SITE_TAG=0.1.0`) and run the same `up -d --wait`.

## Troubleshooting

- **`redirect_uri_mismatch`**: the Google redirect URI must equal `BASE_URL` + `/auth/callback` exactly.
- **API container exits at start**: `docker compose logs motif-api` shows which prod setting failed validation.
- **No certificate**: check DNS resolves to the server for both hostnames and ports 80/443 are reachable; `docker compose logs proxy`.
- **`set MOTIF_API_TAG` (or another `*_TAG`) error**: `versions.env` is missing a service version. Run the manual Release with **all**, or add the entry by hand.
- **Release PRs have no checks**: `RELEASE_PLEASE_TOKEN` is missing (PRs opened with `GITHUB_TOKEN` do not trigger workflows).
- **Stale UI after deploy**: the service worker auto-updates; close and reopen the installed app.

## Local stack

```bash
cd infra
cp ../.env.example .env.local
# edit: APP_ENV=local, BASE_URL=http://motif.localhost:8080, HTTP_PORT=8080, AUTH_DISABLED=true
ENV_FILE=.env.local docker compose -f docker-compose.yml -f docker-compose.local.yml --env-file .env.local up --build
```

Then open `http://localhost:8080` (landing page) and `http://motif.localhost:8080` (Motif). The `*.localhost` names resolve to your machine in current browsers and `curl`.

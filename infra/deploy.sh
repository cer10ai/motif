#!/usr/bin/env bash
# Runs on the server (uploaded and executed by the Release workflow).
#
# Usage: deploy.sh SITE_TAG=0.1.0 MOTIF_API_TAG=0.2.0 ...
# Env:   DEPLOY_PATH (directory with docker-compose.yml, Caddyfile, .env), IMAGE_PREFIX
#
# Updates only the given service versions in versions.env (keeping the previous file as
# versions.env.prev), restarts just those services and waits for their health checks.
# On any failure the previous versions are restored.
set -Eeuo pipefail

if [ $# -eq 0 ]; then
  echo "Usage: deploy.sh SERVICE_TAG=VERSION..." >&2
  exit 2
fi

cd "$DEPLOY_PATH"
export IMAGE_PREFIX

compose() { docker compose --env-file .env --env-file versions.env "$@"; }

touch versions.env
cp versions.env versions.env.prev

succeeded=false
restore_on_failure() {
  local status=$?
  if [ "$succeeded" != true ]; then
    echo "Deploy failed; restoring previous versions" >&2
    cp versions.env.prev versions.env
    compose up -d --wait || true
  fi
  exit "$status"
}
trap restore_on_failure EXIT

services=()
backend=()
frontend=()
for pair in "$@"; do
  key=${pair%%=*}
  value=${pair#*=}
  [[ $key =~ ^[A-Z0-9_]+_TAG$ ]] || { echo "Unexpected variable: $key" >&2; exit 2; }
  [[ $value =~ ^[0-9A-Za-z._-]+$ ]] || { echo "Unexpected version: $value" >&2; exit 2; }

  { grep -v "^${key}=" versions.env || true; echo "${key}=${value}"; } > versions.env.tmp
  mv versions.env.tmp versions.env

  service=$(echo "${key%_TAG}" | tr 'A-Z_' 'a-z-')
  services+=("$service")
  case $service in
    *-api | *-workers) backend+=("$service") ;;
    *) frontend+=("$service") ;;
  esac
done

compose pull "${services[@]}"
# Backends first: the web apps must always find an API they are compatible with.
if [ ${#backend[@]} -gt 0 ]; then compose up -d --wait "${backend[@]}"; fi
if [ ${#frontend[@]} -gt 0 ]; then compose up -d --wait "${frontend[@]}"; fi
compose up -d --wait proxy
compose exec -T proxy caddy reload --config /etc/caddy/Caddyfile

succeeded=true
docker image prune -f


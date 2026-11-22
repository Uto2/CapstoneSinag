#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Locate and activate Azure App Service (Oryx) virtual environment if not already on PATH
if ! command -v gunicorn >/dev/null 2>&1; then
  for venv_activate in /antenv/bin/activate /home/site/wwwroot/antenv/bin/activate /tmp/*/antenv/bin/activate; do
    if [ -f "$venv_activate" ]; then
      echo "[SINAG Startup] Activating virtual environment: $venv_activate"
      # shellcheck disable=SC1090
      source "$venv_activate"
      break
    fi
  done
fi

echo "[SINAG Startup] Python: $(command -v python || true) | Gunicorn: $(command -v gunicorn || true)"

echo "[SINAG Startup] Running collectstatic..."
python manage.py collectstatic --noinput || echo "[SINAG Startup] collectstatic warning (continuing)."

echo "[SINAG Startup] Running database migrations..."
python manage.py migrate --noinput || echo "[SINAG Startup] migrate warning (check DB env vars / logs)."

if [ "${SINAG_RUN_AI_WORKER:-true}" = "true" ]; then
  echo "[SINAG Startup] Launching background AI worker (watch_ai_jobs)..."
  (
    while true; do
      python manage.py watch_ai_jobs || true
      echo "[SINAG Startup] watch_ai_jobs exited; restarting in 5s..."
      sleep 5
    done
  ) &
fi

PORT="${PORT:-8000}"
WORKERS="${GUNICORN_WORKERS:-2}"
THREADS="${GUNICORN_THREADS:-4}"

echo "[SINAG Startup] Starting Gunicorn on 0.0.0.0:${PORT} (workers=${WORKERS}, threads=${THREADS})..."
exec gunicorn backend_core.wsgi:application \
  --bind "0.0.0.0:${PORT}" \
  --workers "$WORKERS" \
  --threads "$THREADS" \
  --timeout 120 \
  --access-logfile - \
  --error-logfile -

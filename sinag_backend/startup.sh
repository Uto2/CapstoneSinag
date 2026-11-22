#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "[SINAG Startup] Running collectstatic..."
python manage.py collectstatic --noinput || echo "[SINAG Startup] collectstatic skipped."

echo "[SINAG Startup] Running database migrations..."
python manage.py migrate --noinput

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

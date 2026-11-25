#!/usr/bin/env bash
# =============================================================================
# MedicApp (IACHI SpA) — Smoke Test Post-Despliegue (IEEE 29119 / SLA-01)
# Verifica HTTP 200 OK en /health/liveness y /health/readiness en <= 5 segundos
# =============================================================================
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
MAX_TIMEOUT_SEC="${MAX_TIMEOUT_SEC:-5}"

check_endpoint() {
  local path="$1"
  local url="${BASE_URL}${path}"
  local start_ms end_ms elapsed_ms http_code

  start_ms=$(date +%s%3N)
  http_code=$(curl -sS -o /tmp/medicapp_smoke_body.json -w "%{http_code}" \
    --max-time "${MAX_TIMEOUT_SEC}" \
    "${url}") || {
      echo "[FAIL] Error de conexión o timeout (> ${MAX_TIMEOUT_SEC}s) en ${url}" >&2
      exit 1
    }
  end_ms=$(date +%s%3N)
  elapsed_ms=$((end_ms - start_ms))

  if [[ "${http_code}" -ne 200 ]]; then
    echo "[FAIL] ${url} respondió HTTP ${http_code} en ${elapsed_ms}ms (esperado: 200)" >&2
    cat /tmp/medicapp_smoke_body.json >&2 || true
    exit 1
  fi

  if (( elapsed_ms > MAX_TIMEOUT_SEC * 1000 )); then
    echo "[FAIL] ${url} excedió el SLA de ${MAX_TIMEOUT_SEC}s (${elapsed_ms}ms)" >&2
    exit 1
  fi

  echo "[OK] ${url} -> HTTP ${http_code} (${elapsed_ms}ms <= $((MAX_TIMEOUT_SEC * 1000))ms)"
}

echo "=== MedicApp Smoke Test (${BASE_URL}) ==="
check_endpoint "/health/liveness"
check_endpoint "/health/readiness"
echo "=== Smoke Test APROBADO ==="

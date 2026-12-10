#!/usr/bin/env bash
# =============================================================================
# MedicApp — Entrypoint Unificado de Producción (Backend Rust + Frontend Next.js)
# Ejecución Rootless UID 1001 · Autogeneración segura de llaves JWT si no se montan
# =============================================================================
set -euo pipefail

KEY_DIR="${JWT_KEYS_DIR:-/tmp/medicapp-keys}"
mkdir -p "$KEY_DIR"

# 1. Asegurar par criptográfico RSA-2048 para JWT RS256 si no se proveyeron secretos externos
if [[ -z "${JWT_PRIVATE_KEY_PEM:-}" ]] && [[ ! -f "${JWT_PRIVATE_KEY_PEM_PATH:-}" ]]; then
  export JWT_PRIVATE_KEY_PEM_PATH="${KEY_DIR}/jwt_rs256_private.pem"
  export JWT_PUBLIC_KEY_PEM_PATH="${KEY_DIR}/jwt_rs256_public.pem"
  if [[ ! -f "$JWT_PRIVATE_KEY_PEM_PATH" ]]; then
    echo "[MEDICAPP] Generando par RSA-2048 para firma JWT RS256 en ${KEY_DIR}..."
    openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out "$JWT_PRIVATE_KEY_PEM_PATH" 2>/dev/null
    openssl rsa -pubout -in "$JWT_PRIVATE_KEY_PEM_PATH" -out "$JWT_PUBLIC_KEY_PEM_PATH" 2>/dev/null
    chmod 600 "$JWT_PRIVATE_KEY_PEM_PATH"
  fi
fi

# 2. Asegurar clave AES-256-GCM en modo evaluación si el operador no la inyectó
if [[ -z "${CLINICAL_ENC_KEY_HEX:-}" ]]; then
  if [[ "${AUTO_GENERATE_EPHEMERAL_SECRETS:-false}" == "true" ]]; then
    export CLINICAL_ENC_KEY_HEX="$(openssl rand -hex 32)"
    echo "[MEDICAPP][WARN] CLINICAL_ENC_KEY_HEX generada dinámicamente (solo para evaluación/piloto)."
  else
    echo "[MEDICAPP][ERROR] CLINICAL_ENC_KEY_HEX (64 hex chars) es obligatoria en producción." >&2
    exit 1
  fi
fi

export SERVER_HOST="${SERVER_HOST:-0.0.0.0}"
export SERVER_PORT="${SERVER_PORT:-3000}"
export HOSTNAME="${HOSTNAME:-0.0.0.0}"
export PORT="${PORT:-3001}"
export NEXT_PUBLIC_DEMO_FALLBACK="${NEXT_PUBLIC_DEMO_FALLBACK:-false}"
export HSM_FEA_SIMULATION_MODE="${HSM_FEA_SIMULATION_MODE:-false}"
export HSM_FEA_ENDPOINT="${HSM_FEA_ENDPOINT:-http://127.0.0.1:8443/api/v1/sign}"
export NO_PROXY="${NO_PROXY:-localhost,127.0.0.1,postgres,redis,minio,medicapp-app,medicapp-backend,medicapp-frontend}"
export no_proxy="${no_proxy:-$NO_PROXY}"

PIDS=()
cleanup() {
  echo "[MEDICAPP] Deteniendo servicios de forma ordenada..."
  for pid in "${PIDS[@]}"; do
    kill -TERM "$pid" 2>/dev/null || true
  done
  wait || true
}
trap cleanup SIGTERM SIGINT

# 2.5 Iniciar servicio HSM RSA-2048 local si HSM_FEA_ENDPOINT apunta a 127.0.0.1:8443
if [[ "${HSM_FEA_SIMULATION_MODE}" == "false" ]] && [[ "${HSM_FEA_ENDPOINT}" == http://127.0.0.1:8443* ]] && [[ -f /app/hsm/server.js ]]; then
  echo "[MEDICAPP] Iniciando motor HSM FEA RSA-2048 (Ley 19.799) en 127.0.0.1:8443..."
  HSM_HOST=127.0.0.1 HSM_PORT=8443 HSM_KEYS_DIR="$KEY_DIR" node /app/hsm/server.js &
  HSM_PID=$!
  PIDS+=("$HSM_PID")
  for _ in $(seq 1 15); do
    if curl --noproxy '*' -sf "http://127.0.0.1:8443/health" >/dev/null 2>&1; then
      break
    fi
    sleep 0.5
  done
fi

# 3. Iniciar Backend Rust Axum/Tokio (ejecuta migraciones PostgreSQL 001..007 automáticamente)
echo "[MEDICAPP] Iniciando núcleo Rust Axum en ${SERVER_HOST}:${SERVER_PORT}..."
/usr/local/bin/medicapp-backend &
BACKEND_PID=$!
PIDS+=("$BACKEND_PID")

# 4. Esperar liveness del backend (hasta 60s para permitir migraciones iniciales)
READY=0
for i in $(seq 1 60); do
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo "[MEDICAPP][ERROR] El proceso medicapp-backend terminó inesperadamente durante el arranque." >&2
    exit 1
  fi
  if curl --noproxy '*' -sf "http://127.0.0.1:${SERVER_PORT}/health/liveness" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 1
done

if [[ "$READY" -ne 1 ]]; then
  echo "[MEDICAPP][ERROR] Timeout esperando /health/liveness del backend Rust." >&2
  cleanup
  exit 1
fi

echo "[MEDICAPP] Backend operativo. Iniciando portal Next.js 14 standalone en ${HOSTNAME}:${PORT}..."
node /app/server.js &
FRONTEND_PID=$!
PIDS+=("$FRONTEND_PID")

# 5. Supervisar ambos procesos; si alguno cae, detener el contenedor para que Podman/Systemd reinicie
wait -n "$BACKEND_PID" "$FRONTEND_PID"
EXIT_CODE=$?
echo "[MEDICAPP][WARN] Uno de los servicios finalizó (exit=${EXIT_CODE}). Cerrando contenedor..."
cleanup
exit "$EXIT_CODE"

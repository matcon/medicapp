#!/usr/bin/env bash
# =============================================================================
# MedicApp (IACHI SpA) — Despliegue en 1 Comando con Podman Rootless en Servidor
# Funciona tanto desde el repositorio como desde la carpeta portable exportada.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ -f "${SCRIPT_DIR}/compose.server.yaml" ]]; then
  WORK_DIR="${SCRIPT_DIR}"
  COMPOSE_FILE="${WORK_DIR}/compose.server.yaml"
  DEFAULT_CADDYFILE="${WORK_DIR}/Caddyfile.standalone"
else
  WORK_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
  COMPOSE_FILE="${WORK_DIR}/infra/podman/compose.server.yaml"
  DEFAULT_CADDYFILE="${WORK_DIR}/infra/caddy/Caddyfile.standalone"
fi

ENV_FILE="${WORK_DIR}/.env.production"
IMAGE_TAG="${MEDICAPP_IMAGE:-localhost/medicapp-app:1.0.0}"

# 1. Importar imagen OCI automáticamente si no existe localmente y hay un archivo exportado
if ! podman image exists "${IMAGE_TAG}"; then
  if [[ -f "${WORK_DIR}/medicapp-app-1.0.0.oci.tar.zst" ]]; then
    echo "[MEDICAPP] Importando imagen desde medicapp-app-1.0.0.oci.tar.zst..."
    zstd -dc "${WORK_DIR}/medicapp-app-1.0.0.oci.tar.zst" | podman load
  elif [[ -f "${WORK_DIR}/medicapp-app-1.0.0.oci.tar.gz" ]]; then
    echo "[MEDICAPP] Importando imagen desde medicapp-app-1.0.0.oci.tar.gz..."
    gzip -dc "${WORK_DIR}/medicapp-app-1.0.0.oci.tar.gz" | podman load
  else
    echo "[MEDICAPP][ERROR] No se encontró la imagen ${IMAGE_TAG} ni el archivo .tar.zst." >&2
    echo "Ejecute primero: ./scripts/podman_build_and_export.sh" >&2
    exit 1
  fi
fi

# 2. Generar .env.production con secretos criptográficos fuertes la primera vez
if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[MEDICAPP] Generando ${ENV_FILE} con secretos criptográficos aleatorios..."
  PG_PASS="$(openssl rand -hex 16)"
  RD_PASS="$(openssl rand -hex 16)"
  ENC_KEY="$(openssl rand -hex 32)"
  FLOW_SEC="$(openssl rand -hex 24)"
  TURN_SEC="$(openssl rand -hex 24)"

  cat > "${ENV_FILE}" <<EOF
# Configuración Productiva MedicApp — Generada automáticamente
MEDICAPP_IMAGE=${IMAGE_TAG}
APP_ENV=production
APP_DOMAIN=:80
ACME_EMAIL=arquitectura@iachi.cl
HTTP_PORT=8080
HTTPS_PORT=8443
APP_PUBLIC_BASE_URL=http://localhost:8080
CORS_ALLOWED_ORIGINS=http://localhost:8080,https://medicapp.iachi.cl
CADDYFILE_PATH=${DEFAULT_CADDYFILE}

POSTGRES_DB=medicapp
POSTGRES_USER=medicapp
POSTGRES_PASSWORD=${PG_PASS}
REDIS_PASSWORD=${RD_PASS}

CLINICAL_ENC_KEY_ID=iachi-nuble-kek-2026-v1
CLINICAL_ENC_KEY_HEX=${ENC_KEY}
JWT_ISSUER=https://medicapp.iachi.cl
JWT_TTL_SECONDS=86400

MINIO_SIMULATION_MODE=true
FLOW_SIMULATION_MODE=true
FLOW_SECRET_KEY=${FLOW_SEC}
HSM_FEA_SIMULATION_MODE=false
HSM_FEA_ENDPOINT=http://127.0.0.1:8443/api/v1/sign
COTURN_SHARED_SECRET=${TURN_SEC}
EOF
  chmod 600 "${ENV_FILE}"
fi

# Cargar variables para verificación de puerto
set -a
# shellcheck disable=SC1090
source "${ENV_FILE}"
set +a

export CADDYFILE_PATH="${CADDYFILE_PATH:-${DEFAULT_CADDYFILE}}"
HTTP_PORT_CHECK="${HTTP_PORT:-8080}"

echo "[MEDICAPP] Levantando stack Podman (${COMPOSE_FILE})..."
if command -v podman-compose >/dev/null 2>&1; then
  env -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy \
    podman-compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d
else
  env -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy \
    podman compose -f "${COMPOSE_FILE}" --env-file "${ENV_FILE}" up -d
fi

echo "[MEDICAPP] Esperando sonda de salud /health/readiness en puerto ${HTTP_PORT_CHECK}..."
for i in $(seq 1 60); do
  if curl --noproxy '*' -sf "http://127.0.0.1:${HTTP_PORT_CHECK}/health/readiness" >/dev/null 2>&1; then
    echo ""
    echo "============================================================================="
    echo "  MEDICAPP OPERATIVO EN PRODUCCIÓN (PODMAN ROOTLESS)"
    echo "============================================================================="
    echo "  Portal Web / PWA : http://127.0.0.1:${HTTP_PORT_CHECK}"
    echo "  Portales RBAC    : http://127.0.0.1:${HTTP_PORT_CHECK}/login"
    echo "  Planes & ROI B2B : http://127.0.0.1:${HTTP_PORT_CHECK}/planes"
    echo "  Validador QR     : http://127.0.0.1:${HTTP_PORT_CHECK}/farmacia/validar"
    echo "  Health Readiness : http://127.0.0.1:${HTTP_PORT_CHECK}/health/readiness"
    echo "  Archivo Env      : ${ENV_FILE}"
    echo "============================================================================="
    exit 0
  fi
  sleep 2
done

echo "[MEDICAPP][ERROR] Timeout esperando readiness. Revise logs con: podman logs medicapp-app" >&2
exit 1

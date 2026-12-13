#!/usr/bin/env bash
# =============================================================================
# MedicApp (IACHI SpA) — Despliegue en 1 Comando con Podman Rootless en Servidor
# Funciona tanto desde el repositorio como desde la carpeta portable exportada.
# Modos:
#   ./podman_server_up.sh          -> Levanta en segundo plano y verifica readiness
#   ./podman_server_up.sh --logs   -> Levanta y muestra dashboard + logs en vivo (color)
#   ./podman_server_up.sh --tmux   -> Levanta consola 2x2 en tmux (ideal para SSH)
# =============================================================================
set -euo pipefail

MODE="detach"
for arg in "$@"; do
  case "$arg" in
    --logs|-f|--follow|--console) MODE="logs" ;;
    --tmux) MODE="tmux" ;;
    --help|-h)
      echo "Uso: $0 [--logs | --tmux]"
      echo "  (sin flags)  Levanta el stack en segundo plano y verifica /health/readiness"
      echo "  --logs, -f   Muestra dashboard de producción y transmite logs en vivo con colores (Ctrl+C sale sin detener el servidor)"
      echo "  --tmux       Abre tablero 2x2 en tmux (App/HSM, Caddy, Postgres/Redis, Monitor RAM/Readiness)"
      exit 0
      ;;
  esac
done

CLR_RESET="\033[0m"
CLR_BOLD="\033[1m"
CLR_TEAL="\033[38;5;30m"
CLR_CYAN="\033[38;5;44m"
CLR_GREEN="\033[38;5;35m"
CLR_MAGENTA="\033[38;5;135m"
CLR_YELLOW="\033[38;5;214m"
CLR_BLUE="\033[38;5;33m"

SCRIPT_PATH="$(readlink -f "${BASH_SOURCE[0]}")"
SCRIPT_DIR="$(cd "$(dirname "${SCRIPT_PATH}")" && pwd)"

if [[ -f "${SCRIPT_DIR}/compose.server.yaml" ]]; then
  WORK_DIR="${SCRIPT_DIR}"
  COMPOSE_FILE="${WORK_DIR}/compose.server.yaml"
  DEFAULT_CADDYFILE="./Caddyfile.standalone"
else
  WORK_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
  COMPOSE_FILE="${WORK_DIR}/infra/podman/compose.server.yaml"
  DEFAULT_CADDYFILE="../caddy/Caddyfile.standalone"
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
READY=0
for i in $(seq 1 60); do
  if curl --noproxy '*' -sf "http://127.0.0.1:${HTTP_PORT_CHECK}/health/readiness" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 2
done

if [[ "$READY" -ne 1 ]]; then
  echo "[MEDICAPP][ERROR] Timeout esperando readiness. Revise logs con: podman logs medicapp-app" >&2
  exit 1
fi

echo ""
echo -e "${CLR_TEAL}${CLR_BOLD}=============================================================================${CLR_RESET}"
echo -e "  ${CLR_GREEN}${CLR_BOLD}MEDICAPP OPERATIVO EN PRODUCCIÓN (PODMAN ROOTLESS)${CLR_RESET}"
echo -e "${CLR_TEAL}${CLR_BOLD}=============================================================================${CLR_RESET}"
echo -e "  ${CLR_BOLD}Portal Web / PWA :${CLR_RESET} http://127.0.0.1:${HTTP_PORT_CHECK}"
echo -e "  ${CLR_BOLD}Portales RBAC    :${CLR_RESET} http://127.0.0.1:${HTTP_PORT_CHECK}/login"
echo -e "  ${CLR_BOLD}Directorio DEIS  :${CLR_RESET} http://127.0.0.1:${HTTP_PORT_CHECK}/directorio"
echo -e "  ${CLR_BOLD}Planes & ROI B2B :${CLR_RESET} http://127.0.0.1:${HTTP_PORT_CHECK}/planes"
echo -e "  ${CLR_BOLD}Validador QR     :${CLR_RESET} http://127.0.0.1:${HTTP_PORT_CHECK}/farmacia/validar"
echo -e "  ${CLR_BOLD}Health Readiness :${CLR_RESET} http://127.0.0.1:${HTTP_PORT_CHECK}/health/readiness"
echo -e "  ${CLR_BOLD}Archivo Env      :${CLR_RESET} ${ENV_FILE}"
echo -e "${CLR_TEAL}${CLR_BOLD}=============================================================================${CLR_RESET}"
podman ps --filter "name=medicapp" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

if [[ "$MODE" == "logs" ]]; then
  echo ""
  echo -e "${CLR_YELLOW}${CLR_BOLD}[LIVE LOGS] Transmitiendo logs en tiempo real de los 4 contenedores...${CLR_RESET}"
  echo -e "${CLR_CYAN}Presiona Ctrl+C para salir del visor (los contenedores de producción seguirán activos).${CLR_RESET}"
  echo ""

  LOG_PIDS=()
  stop_log_stream() {
    echo -e "\n${CLR_GREEN}[MEDICAPP] Visor de logs cerrado. El servidor sigue operando en segundo plano.${CLR_RESET}"
    for pid in "${LOG_PIDS[@]:-}"; do
      kill "$pid" 2>/dev/null || true
    done
    exit 0
  }
  trap stop_log_stream SIGINT SIGTERM

  podman logs -f --tail=25 medicapp-app 2>&1 | sed -u "s|^|$(printf "${CLR_CYAN}[APP/RUST/HSM]${CLR_RESET} ")|" &
  LOG_PIDS+=("$!")
  podman logs -f --tail=15 medicapp-prod-caddy 2>&1 | sed -u "s|^|$(printf "${CLR_MAGENTA}[CADDY/EDGE]${CLR_RESET}   ")|" &
  LOG_PIDS+=("$!")
  podman logs -f --tail=10 medicapp-prod-postgres 2>&1 | sed -u "s|^|$(printf "${CLR_BLUE}[POSTGRES]${CLR_RESET}     ")|" &
  LOG_PIDS+=("$!")
  podman logs -f --tail=10 medicapp-prod-redis 2>&1 | sed -u "s|^|$(printf "${CLR_YELLOW}[REDIS]${CLR_RESET}        ")|" &
  LOG_PIDS+=("$!")
  wait
fi

if [[ "$MODE" == "tmux" ]]; then
  if ! command -v tmux >/dev/null 2>&1; then
    echo "[MEDICAPP][ERROR] tmux no está instalado. Use: $0 --logs" >&2
    exit 1
  fi
  SESSION="medicapp-prod"
  tmux kill-session -t "$SESSION" 2>/dev/null || true
  tmux new-session -d -s "$SESSION" -n "produccion" "podman logs -f --tail=40 medicapp-app"
  tmux split-window -h -t "$SESSION:produccion" "podman logs -f --tail=30 medicapp-prod-caddy"
  tmux split-window -v -t "$SESSION:produccion.0" "podman logs -f --tail=20 medicapp-prod-postgres"
  tmux split-window -v -t "$SESSION:produccion.1" "watch -n 3 'podman ps --filter name=medicapp --format \"table {{.Names}}\t{{.Status}}\"; echo \"\"; curl --noproxy \"*\" -s http://127.0.0.1:${HTTP_PORT_CHECK}/health/readiness; echo \"\"; podman exec medicapp-app curl --noproxy \"*\" -s http://127.0.0.1:3000/metrics | grep -E \"process_resident_memory_bytes|http_requests_total|medicapp_webrtc_active_rooms\"'"
  tmux select-layout -t "$SESSION:produccion" tiled
  echo -e "${CLR_GREEN}[OK] Sesión tmux '${SESSION}' lista (2x2). Conectando...${CLR_RESET}"
  if [[ -t 0 && -t 1 ]]; then
    tmux attach-session -t "$SESSION"
  else
    echo "Conéctate con: tmux attach -t ${SESSION}"
  fi
fi
exit 0

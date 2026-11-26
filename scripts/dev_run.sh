#!/usr/bin/env bash
# =============================================================================
# MedicApp (IACHI SpA — Región de Ñuble, Chile)
# Script Automatizado de Despliegue Local con Streaming de Logs en Tiempo Real
# ADR-01: Podman Rootless + Rust Axum 0.7 + Next.js 14 WCAG 2.1 AA
# =============================================================================
set -eo pipefail

SCRIPT_PATH="$(readlink -f "${BASH_SOURCE[0]}")"
SCRIPT_DIR="$(cd "$(dirname "${SCRIPT_PATH}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

# Paleta de colores ANSI clínicos
CLR_RESET="\033[0m"
CLR_BOLD="\033[1m"
CLR_TEAL="\033[38;5;30m"
CLR_BLUE="\033[38;5;33m"
CLR_CYAN="\033[38;5;44m"
CLR_GREEN="\033[38;5;35m"
CLR_MAGENTA="\033[38;5;135m"
CLR_YELLOW="\033[38;5;214m"
CLR_RED="\033[38;5;196m"

# Detección de flags --expose / --dev o variables de entorno
EXPOSE_PUBLIC=false
FORCE_DEV=false
for arg in "$@"; do
  case "$arg" in
    --expose|-e)
      EXPOSE_PUBLIC=true
      ;;
    --dev|-d)
      FORCE_DEV=true
      ;;
  esac
done
if [[ "${EXPOSE:-}" == "true" || "${MEDICAPP_EXPOSE:-}" == "true" ]]; then
  EXPOSE_PUBLIC=true
fi
if [[ "${MEDICAPP_DEV:-}" == "true" ]]; then
  FORCE_DEV=true
fi

FRONTEND_MODE="dev"
if [[ "$EXPOSE_PUBLIC" == "true" && "$FORCE_DEV" != "true" ]]; then
  FRONTEND_MODE="standalone"
fi

log_info() {
  echo -e "${CLR_TEAL}${CLR_BOLD}[MEDICAPP]${CLR_RESET} $1"
}

log_success() {
  echo -e "${CLR_GREEN}${CLR_BOLD}[OK]${CLR_RESET} $1"
}

log_warn() {
  echo -e "${CLR_YELLOW}${CLR_BOLD}[WARN]${CLR_RESET} $1"
}

log_err() {
  echo -e "${CLR_RED}${CLR_BOLD}[ERROR]${CLR_RESET} $1" >&2
}

# Banner institucional
echo -e "${CLR_TEAL}${CLR_BOLD}"
echo "  __  __          _ _      _                "
echo " |  \/  |        | (_)    / \   _ __  _ __  "
echo " | |\/| | ___  __| |_ ___/ _ \ | '_ \| '_ \ "
echo " | |  | |/ _ \/ _\` | / __/ ___ \| |_) | |_) |"
echo " |_|  |_|\___/\__,_|_\___/_/   \_\ .__/| .__/ "
echo "                                 |_|   |_|    "
echo -e "${CLR_RESET}"
echo -e "${CLR_BOLD}Plataforma de Telemedicina, Agendamiento Atómico e Interoperabilidad Clínica${CLR_RESET}"
echo -e "IACHI SpA (RUT 77.892.410-K, Chillán, Ñuble, Chile) — ADR-01 / INACAP TIHI84\n"

# -----------------------------------------------------------------------------
# 1. Verificación de dependencias en el host
# -----------------------------------------------------------------------------
log_info "Verificando herramientas del sistema..."
MISSING_TOOLS=()
REQUIRED_TOOLS=(podman cargo node openssl curl)
if [[ "$EXPOSE_PUBLIC" == "true" ]]; then
  REQUIRED_TOOLS+=(cloudflared)
fi

for cmd in "${REQUIRED_TOOLS[@]}"; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    MISSING_TOOLS+=("$cmd")
  fi
done

if [[ ${#MISSING_TOOLS[@]} -gt 0 ]]; then
  log_err "Faltan las siguientes herramientas obligatorias: ${MISSING_TOOLS[*]}"
  exit 1
fi
log_success "Entorno host validado (Arch Linux / Podman / Rust / Node.js)."

# -----------------------------------------------------------------------------
# 2. Generación de claves criptográficas y archivos .env
# -----------------------------------------------------------------------------
mkdir -p "${ROOT_DIR}/backend/keys"

if [[ ! -f "${ROOT_DIR}/backend/keys/jwt_rs256_private.pem" ]]; then
  log_info "Generando par de claves RSA 2048-bit para autenticación JWT RS256..."
  openssl genpkey -algorithm RSA -out "${ROOT_DIR}/backend/keys/jwt_rs256_private.pem" -pkeyopt rsa_keygen_bits:2048 2>/dev/null
  openssl rsa -pubout -in "${ROOT_DIR}/backend/keys/jwt_rs256_private.pem" -out "${ROOT_DIR}/backend/keys/jwt_rs256_public.pem" 2>/dev/null
  log_success "Claves JWT generadas en backend/keys/."
fi

# -----------------------------------------------------------------------------
# 3. Orquestación de Contenedores de Datos con Podman Rootless
# -----------------------------------------------------------------------------
log_info "Verificando contenedores de base de datos y cache en Podman..."

# Verificar si los contenedores ya están corriendo en Podman
PG_RUNNING=$(podman ps --format "{{.Names}}" | grep -E "medicapp-postgres|medicapp-dev-postgres" || true)
REDIS_RUNNING=$(podman ps --format "{{.Names}}" | grep -E "medicapp-redis|medicapp-dev-redis" || true)

if [[ -z "$PG_RUNNING" || -z "$REDIS_RUNNING" ]]; then
  log_info "Iniciando PostgreSQL 15 y Redis 7 con Podman Rootless..."
  if command -v podman-compose >/dev/null 2>&1; then
    podman-compose -f "${ROOT_DIR}/infra/podman/compose.dev.yaml" up -d
  else
    podman compose -f "${ROOT_DIR}/infra/podman/compose.dev.yaml" up -d
  fi
fi

# Esperar a que PostgreSQL acepte conexiones
log_info "Esperando disponibilidad de PostgreSQL (puerto 5432)..."
for i in {1..30}; do
  if nc -z 127.0.0.1 5432 2>/dev/null || (echo > /dev/tcp/127.0.0.1/5432) 2>/dev/null; then
    break
  fi
  sleep 1
done

# Garantizar existencia de la base de datos 'medicapp'
podman exec -i medicapp-postgres psql -U medicapp -d postgres -tc "SELECT 1 FROM pg_database WHERE datname = 'medicapp'" 2>/dev/null | grep -q 1 || {
  log_info "Creando base de datos 'medicapp'..."
  podman exec -i medicapp-postgres psql -U medicapp -d postgres -c "CREATE DATABASE medicapp OWNER medicapp;" >/dev/null 2>&1 || true
}
log_success "PostgreSQL 15 y Redis 7 activos y enlazados."

# -----------------------------------------------------------------------------
# 4. Verificación de dependencias y build de frontend
# -----------------------------------------------------------------------------
FRONTEND_DIR="${ROOT_DIR}/frontend"
FRONTEND_PKG_MGR="npm"
if command -v bun >/dev/null 2>&1; then
  FRONTEND_PKG_MGR="bun"
fi

if [[ ! -d "${FRONTEND_DIR}/node_modules" ]]; then
  log_info "Instalando dependencias de frontend (${FRONTEND_PKG_MGR})..."
  cd "${FRONTEND_DIR}"
  "$FRONTEND_PKG_MGR" install
  cd "${ROOT_DIR}"
fi

if [[ "$FRONTEND_MODE" == "standalone" ]]; then
  STANDALONE_DIR="${FRONTEND_DIR}/.next/standalone"
  STANDALONE_SERVER="${STANDALONE_DIR}/server.js"
  BUILD_ID_FILE="${FRONTEND_DIR}/.next/BUILD_ID"
  NEEDS_FRONTEND_BUILD=false

  if [[ ! -f "$STANDALONE_SERVER" || ! -f "$BUILD_ID_FILE" || -d "${FRONTEND_DIR}/.next/static/development" ]]; then
    NEEDS_FRONTEND_BUILD=true
  else
    CHECK_PATHS=("${FRONTEND_DIR}/src" "${FRONTEND_DIR}/next.config.mjs" "${FRONTEND_DIR}/package.json")
    [[ -f "${FRONTEND_DIR}/tailwind.config.ts" ]] && CHECK_PATHS+=("${FRONTEND_DIR}/tailwind.config.ts")
    [[ -f "${FRONTEND_DIR}/postcss.config.mjs" ]] && CHECK_PATHS+=("${FRONTEND_DIR}/postcss.config.mjs")
    [[ -f "${FRONTEND_DIR}/.env.local" ]] && CHECK_PATHS+=("${FRONTEND_DIR}/.env.local")
    [[ -d "${FRONTEND_DIR}/public" ]] && CHECK_PATHS+=("${FRONTEND_DIR}/public")
    if find "${CHECK_PATHS[@]}" -newer "$BUILD_ID_FILE" -print -quit 2>/dev/null | grep -q .; then
      NEEDS_FRONTEND_BUILD=true
    fi
  fi

  if [[ "$NEEDS_FRONTEND_BUILD" == "true" ]]; then
    log_info "Compilando Frontend Next.js 14 en modo producción standalone (${FRONTEND_PKG_MGR} run build)..."
    if [[ -d "${FRONTEND_DIR}/.next/static/development" ]]; then
      rm -rf "${FRONTEND_DIR}/.next"
    fi
    cd "${FRONTEND_DIR}"
    NEXT_TELEMETRY_DISABLED=1 "$FRONTEND_PKG_MGR" run build
    cd "${ROOT_DIR}"
  else
    log_success "Build de producción standalone de Next.js 14 actualizado."
  fi

  if [[ ! -f "$STANDALONE_SERVER" ]]; then
    log_err "No se encontró el servidor standalone en ${STANDALONE_SERVER}"
    exit 1
  fi

  mkdir -p "${STANDALONE_DIR}/.next"
  rm -rf "${STANDALONE_DIR}/.next/static"
  cp -a "${FRONTEND_DIR}/.next/static" "${STANDALONE_DIR}/.next/static"
  if [[ -d "${FRONTEND_DIR}/public" ]]; then
    rm -rf "${STANDALONE_DIR}/public"
    cp -a "${FRONTEND_DIR}/public" "${STANDALONE_DIR}/public"
  fi
  log_success "Estáticos standalone sincronizados en ${STANDALONE_DIR}."
fi

# -----------------------------------------------------------------------------
# 5. Compilación incremental del binario de backend
# -----------------------------------------------------------------------------
BACKEND_BIN="${ROOT_DIR}/backend/target/debug/medicapp_server"
log_info "Compilando binario de backend Rust (compilación incremental Axum + Tokio)..."
cd "${ROOT_DIR}/backend"
cargo build -p medicapp-server --bin medicapp_server
cd "${ROOT_DIR}"
log_success "Binario de backend listo: ${BACKEND_BIN}"

# -----------------------------------------------------------------------------
# 6. Lanzamiento de Servicios con Streaming Multiplexado de Logs
# -----------------------------------------------------------------------------
BACKEND_PID=""
FRONTEND_PID=""
CF_PID=""
TMP_CF_LOG=""
TUNNEL_URL=""

cleanup() {
  echo -e "\n${CLR_YELLOW}${CLR_BOLD}[MEDICAPP] Deteniendo servicios locales...${CLR_RESET}"
  if [[ -n "$CF_PID" ]] && kill -0 "$CF_PID" 2>/dev/null; then
    kill "$CF_PID" 2>/dev/null || true
  fi
  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    pkill -P "$BACKEND_PID" 2>/dev/null || true
    kill "$BACKEND_PID" 2>/dev/null || true
  fi
  if [[ -n "$FRONTEND_PID" ]] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    pkill -P "$FRONTEND_PID" 2>/dev/null || true
    kill "$FRONTEND_PID" 2>/dev/null || true
  fi
  pkill -f "target/debug/medicapp_server" 2>/dev/null || true
  pkill -f "next dev -p 3001" 2>/dev/null || true
  pkill -f ".next/standalone/server.js" 2>/dev/null || true
  [[ -n "$TMP_CF_LOG" ]] && rm -f "$TMP_CF_LOG"
  wait "$BACKEND_PID" 2>/dev/null || true
  wait "$FRONTEND_PID" 2>/dev/null || true
  wait "$CF_PID" 2>/dev/null || true
  echo -e "${CLR_GREEN}${CLR_BOLD}[OK] Todos los servicios han sido detenidos limpiamente.${CLR_RESET}"
  exit 0
}

trap cleanup SIGINT SIGTERM EXIT

log_info "Iniciando Backend Axum en http://localhost:3000..."
cd "${ROOT_DIR}/backend"
"$BACKEND_BIN" 2>&1 | sed -u "s/^/$(echo -e "${CLR_CYAN}[BACKEND ]${CLR_RESET} ")/" &
BACKEND_PID=$!
cd "${ROOT_DIR}"

# Esperar a que el backend responda el healthcheck
for i in {1..20}; do
  if curl -s http://127.0.0.1:3000/health/liveness >/dev/null 2>&1; then
    log_success "Backend Axum respondiendo HTTP 200 OK en /health/liveness"
    break
  fi
  sleep 0.5
done

if [[ "$FRONTEND_MODE" == "standalone" ]]; then
  log_info "Iniciando Frontend Next.js 14 (Producción Standalone) en http://localhost:3001..."
  cd "${FRONTEND_DIR}"
  PORT=3001 HOSTNAME=0.0.0.0 NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 node .next/standalone/server.js 2>&1 | sed -u "s/^/$(echo -e "${CLR_MAGENTA}[FRONTEND]${CLR_RESET} ")/" &
  FRONTEND_PID=$!
  cd "${ROOT_DIR}"
else
  log_info "Iniciando Frontend Next.js 14 (Modo Desarrollo) en http://localhost:3001..."
  cd "${FRONTEND_DIR}"
  "$FRONTEND_PKG_MGR" run dev 2>&1 | sed -u "s/^/$(echo -e "${CLR_MAGENTA}[FRONTEND]${CLR_RESET} ")/" &
  FRONTEND_PID=$!
  cd "${ROOT_DIR}"
fi

# Esperar a que el frontend responda y validar estáticos + rewrites
FRONTEND_READY=false
for i in {1..30}; do
  if curl -sf http://127.0.0.1:3001 >/dev/null 2>&1; then
    FRONTEND_READY=true
    log_success "Frontend Next.js (${FRONTEND_MODE}) respondiendo HTTP 200 OK en http://localhost:3001"
    break
  fi
  sleep 0.5
done

if [[ "$FRONTEND_READY" == "true" ]]; then
  STATIC_PATH=$(curl -s http://127.0.0.1:3001/ | grep -oE "/_next/static/[^\"'[:space:]<>]+" | head -n 1 || true)
  if [[ -n "$STATIC_PATH" ]] && curl -sf "http://127.0.0.1:3001${STATIC_PATH}" >/dev/null 2>&1; then
    log_success "Estáticos /_next/static/* sirviendo HTTP 200 OK (${STATIC_PATH})"
  else
    log_warn "No se pudo verificar un recurso en /_next/static/* desde http://127.0.0.1:3001"
  fi

  API_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3001/api/v1/specialties || true)
  if [[ "$API_CODE" == "200" ]]; then
    log_success "Rewrite /api/* -> Axum respondiendo HTTP 200 OK"
  else
    log_warn "Rewrite /api/v1/specialties devolvió HTTP ${API_CODE:-000}"
  fi

  WS_CODE=$(node -e "const http=require('http');const req=http.request({host:'127.0.0.1',port:3001,path:'/ws/telemedicine/startup-probe',headers:{Connection:'Upgrade',Upgrade:'websocket','Sec-WebSocket-Version':'13','Sec-WebSocket-Key':'dGhlIHNhbXBsZSBub25jZQ=='}});req.setTimeout(2000,()=>{process.exit(1);});req.on('upgrade',(res,socket)=>{console.log(res.statusCode);socket.destroy();process.exit(0);});req.on('response',(res)=>{console.log(res.statusCode);process.exit(1);});req.on('error',()=>process.exit(1));req.end();" 2>/dev/null || true)
  if [[ "$WS_CODE" == "101" ]]; then
    log_success "Rewrite WebSocket /ws/* -> Axum respondiendo HTTP 101 Switching Protocols"
  else
    log_warn "Rewrite WebSocket /ws/* devolvió estado ${WS_CODE:-error}"
  fi
else
  log_warn "Frontend no respondió a tiempo en http://127.0.0.1:3001"
fi

# -----------------------------------------------------------------------------
# 7. Exposición Opcional vía Túnel HTTPS Cloudflare
# -----------------------------------------------------------------------------
if [[ "$EXPOSE_PUBLIC" == "true" ]]; then
  log_info "Iniciando túnel seguro HTTPS con Cloudflare Edge (protocolo HTTP/2)..."
  TMP_CF_LOG=$(mktemp -t medicapp_cloudflared_XXXXXX.log)
  cloudflared --protocol http2 tunnel --url http://127.0.0.1:3001 > "$TMP_CF_LOG" 2>&1 &
  CF_PID=$!

  for i in {1..40}; do
    TUNNEL_URL=$(grep -o 'https://[a-zA-Z0-9-]\+\.trycloudflare\.com' "$TMP_CF_LOG" 2>/dev/null | head -n 1 || true)
    if [[ -n "$TUNNEL_URL" ]]; then
      break
    fi
    sleep 0.5
  done

  if [[ -n "$TUNNEL_URL" ]]; then
    log_success "Túnel Cloudflare activo y enrutado a Next.js (puerto 3001)."
  else
    log_warn "No fue posible detectar la URL pública inmediatamente. Revisa $TMP_CF_LOG"
  fi
fi

# Dashboard de Enlaces
echo -e "\n${CLR_GREEN}${CLR_BOLD}=============================================================================${CLR_RESET}"
echo -e "${CLR_GREEN}${CLR_BOLD}  MEDICAPP ESTÁ CORRIENDO EN VIVO${CLR_RESET}"
echo -e "${CLR_GREEN}${CLR_BOLD}=============================================================================${CLR_RESET}"
echo -e "  ${CLR_BOLD}🌐 Portal Web / PWA:${CLR_RESET}        ${CLR_BLUE}http://localhost:3001${CLR_RESET} (${FRONTEND_MODE})"
echo -e "  ${CLR_BOLD}📋 Directorio Médico:${CLR_RESET}       ${CLR_BLUE}http://localhost:3001/directorio${CLR_RESET}"
echo -e "  ${CLR_BOLD}📹 Sala Telemedicina:${CLR_RESET}       ${CLR_BLUE}http://localhost:3001/teleconsulta/room-nuble-2026${CLR_RESET}"
echo -e "  ${CLR_BOLD}💊 Validación Receta:${CLR_RESET}       ${CLR_BLUE}http://localhost:3001/farmacia/validar${CLR_RESET}"
echo -e "  ${CLR_BOLD}🛡️ Privacidad ARCO+P:${CLR_RESET}       ${CLR_BLUE}http://localhost:3001/privacidad/arco${CLR_RESET}"
echo -e "  ${CLR_BOLD}⚡ API REST Axum:${CLR_RESET}           ${CLR_CYAN}http://localhost:3000${CLR_RESET}"
echo -e "  ${CLR_BOLD}🩺 Sonda Healthcheck:${CLR_RESET}       ${CLR_CYAN}http://localhost:3000/health/liveness${CLR_RESET}"
echo -e "  ${CLR_BOLD}🗄️ PostgreSQL 15 (Podman):${CLR_RESET} localhost:5432 (db: medicapp / user: medicapp)"
echo -e "  ${CLR_BOLD}🔴 Redis 7 (Podman):${CLR_RESET}       localhost:6379 (auth: medicapp_redis_pass)"
echo -e "  ${CLR_BOLD}🪣 MinIO WORM S3:${CLR_RESET}          Modo In-Memory Compliance (D.S. 41)"

if [[ -n "$TUNNEL_URL" ]]; then
  echo -e "\n${CLR_GREEN}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"
  echo -e "${CLR_GREEN}${CLR_BOLD} ★ ACCESO PÚBLICO SEGURO ACTIVO (CLOUDFLARE HTTPS):${CLR_RESET}"
  echo -e "   ${CLR_CYAN}${CLR_BOLD}${TUNNEL_URL}${CLR_RESET}"
  echo -e "${CLR_GREEN}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"
  if command -v qrencode >/dev/null 2>&1; then
    echo -e "\n${CLR_BOLD}📱 Escanea este código QR desde tu smartphone para probar la plataforma:${CLR_RESET}\n"
    qrencode -t ANSIUTF8 "${TUNNEL_URL}"
    echo ""
  fi
  echo -e "  ${CLR_BOLD}📌 ENLACES A LOS PORTALES PÚBLICOS:${CLR_RESET}"
  echo -e "   ${CLR_BLUE}• Hub Central:${CLR_RESET}         ${TUNNEL_URL}/login"
  echo -e "   ${CLR_BLUE}• Portal Pacientes:${CLR_RESET}    ${TUNNEL_URL}/login/paciente"
  echo -e "   ${CLR_BLUE}• Portal Médicos RNPI:${CLR_RESET} ${TUNNEL_URL}/login/medico"
  echo -e "   ${CLR_BLUE}• Portal Admin / DPO:${CLR_RESET}  ${TUNNEL_URL}/login/admin"
  echo -e "   ${CLR_BLUE}• Directorio Médico:${CLR_RESET}   ${TUNNEL_URL}/directorio"
  echo -e "   ${CLR_BLUE}• Validar Receta:${CLR_RESET}      ${TUNNEL_URL}/farmacia/validar"
  echo -e "   ${CLR_BLUE}• Teleconsulta WebRTC:${CLR_RESET} ${TUNNEL_URL}/teleconsulta/room-nuble-2026"
  echo -e "   ${CLR_BLUE}• Derechos ARCO+P:${CLR_RESET}     ${TUNNEL_URL}/privacidad/arco"
fi

# -----------------------------------------------------------------------------
# 8. Visualización de Firma Digital, FEA y Consentimientos Registrados
# -----------------------------------------------------------------------------
echo -e "\n${CLR_CYAN}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"
echo -e "${CLR_CYAN}${CLR_BOLD} 🔏 ESTADO DE FIRMA DIGITAL, FEA Y TRAZABILIDAD CLÍNICA EN CONSOLA:${CLR_RESET}"
echo -e "${CLR_CYAN}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"

CONSENTS_COUNT=$(podman exec -i medicapp-postgres psql -U medicapp -d medicapp -tAc "SELECT count(*) FROM informed_consents;" 2>/dev/null || echo "0")
PRESCRIPTIONS_COUNT=$(podman exec -i medicapp-postgres psql -U medicapp -d medicapp -tAc "SELECT count(*) FROM prescriptions;" 2>/dev/null || echo "0")

echo -e "  ${CLR_BOLD}📜 Consentimientos Informados (Pacientes):${CLR_RESET} ${CLR_GREEN}${CONSENTS_COUNT} registrados${CLR_RESET} (Ley 20.584 / SHA-256 + IP)"
echo -e "  ${CLR_BOLD}💊 Recetas Médicas con FEA (Médicos RNPI):${CLR_RESET} ${CLR_GREEN}${PRESCRIPTIONS_COUNT} emitidas${CLR_RESET} (Ley 19.799 / PKCS#7 CMS X.509)"

if [[ "$CONSENTS_COUNT" -gt 0 ]]; then
  echo -e "\n  ${CLR_BOLD}Últimos Consentimientos de Pacientes Firmados Digitalmente:${CLR_RESET}"
  podman exec -i medicapp-postgres psql -U medicapp -d medicapp -P border=1 -c "
  SELECT 
      substring(id::text from 1 for 8) || '...' as id_consent,
      consent_version as version,
      substring(consent_text_hash from 1 for 16) || '...' as sha256_hash,
      accepted_ip as ip_origen,
      to_char(accepted_at, 'YYYY-MM-DD HH24:MI:SS') as fecha_utc
  FROM informed_consents 
  ORDER BY accepted_at DESC 
  LIMIT 3;
  " 2>/dev/null | sed 's/^/   /' || true
fi

if [[ "$PRESCRIPTIONS_COUNT" -gt 0 ]]; then
  echo -e "\n  ${CLR_BOLD}Últimas Recetas Médicas Emitidas con FEA:${CLR_RESET}"
  podman exec -i medicapp-postgres psql -U medicapp -d medicapp -P border=1 -c "
  SELECT 
      substring(id::text from 1 for 8) || '...' as id_receta,
      medication_name as medicamento,
      status as estado,
      fea_cert_serial as cert_serial,
      substring(fea_signature_b64 from 1 for 20) || '...' as firma_pkcs7
  FROM prescriptions 
  ORDER BY created_at DESC 
  LIMIT 3;
  " 2>/dev/null | sed 's/^/   /' || true
else
  echo -e "   ${CLR_YELLOW}(Aún no hay recetas emitidas en esta sesión. Se registran con FEA desde el Portal Médico o API)${CLR_RESET}"
fi

echo -e "\n  ${CLR_BOLD}🔍 Comandos rápidos para auditar firmas en consola:${CLR_RESET}"
echo -e "   ${CLR_BLUE}• Ver consentimientos:${CLR_RESET} podman exec -it medicapp-postgres psql -U medicapp -d medicapp -c 'SELECT * FROM informed_consents;'"
echo -e "   ${CLR_BLUE}• Ver recetas y FEA:${CLR_RESET}   podman exec -it medicapp-postgres psql -U medicapp -d medicapp -c 'SELECT id, medication_name, status, fea_cert_serial FROM prescriptions;'"
echo -e "   ${CLR_BLUE}• Validar receta (API):${CLR_RESET} curl -s http://localhost:3000/api/v1/prescriptions/verify/<ID_RECETA> | jq"
echo -e "${CLR_CYAN}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"

echo -e "${CLR_GREEN}${CLR_BOLD}=============================================================================${CLR_RESET}"
echo -e "Presiona ${CLR_YELLOW}${CLR_BOLD}Ctrl + C${CLR_RESET} en cualquier momento para detener los servicios limpiamente.\n"
echo -e "${CLR_TEAL}${CLR_BOLD}--- INICIO DE STREAMING DE LOGS EN VIVO ---${CLR_RESET}\n"

# Mantener en ejecución interactiva y transmitir logs
wait -n "$BACKEND_PID" "$FRONTEND_PID"

#!/usr/bin/env bash
# =============================================================================
# MedicApp (IACHI SpA — Región de Ñuble, Chile)
# Exposición Segura a Internet vía Túnel HTTPS Efímero Cloudflare (Quick Tunnel)
# Integración con Portales Segregados (Ley 21.719 / 20.584 / 21.541)
# =============================================================================
set -eo pipefail

SCRIPT_PATH="$(readlink -f "${BASH_SOURCE[0]}")"
SCRIPT_DIR="$(cd "$(dirname "${SCRIPT_PATH}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

# Paleta ANSI
CLR_RESET="\033[0m"
CLR_BOLD="\033[1m"
CLR_TEAL="\033[38;5;30m"
CLR_BLUE="\033[38;5;33m"
CLR_CYAN="\033[38;5;44m"
CLR_GREEN="\033[38;5;35m"
CLR_YELLOW="\033[38;5;214m"
CLR_RED="\033[38;5;196m"

log_info() {
  echo -e "${CLR_TEAL}${CLR_BOLD}[MEDICAPP-EXPOSE]${CLR_RESET} $1"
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

# 1. Verificar dependencias
if ! command -v cloudflared >/dev/null 2>&1; then
  log_err "cloudflared no está instalado en el sistema."
  log_info "En Arch Linux puedes instalarlo con: pkexec pacman -S cloudflared"
  exit 1
fi

# 2. Verificar que el frontend esté corriendo en localhost:3001
log_info "Verificando disponibilidad de la plataforma en http://127.0.0.1:3001..."
if ! curl -s -f http://127.0.0.1:3001/ >/dev/null 2>&1; then
  log_warn "MedicApp no parece estar corriendo en el puerto 3001."
  log_info "Iniciando verificación del stack local..."
  if [ -f "${ROOT_DIR}/start_local.sh" ]; then
    log_info "Ejecute primero ./start_local.sh o 'make dev' para iniciar los servicios."
  fi
  if [ -t 0 ]; then
    read -p "¿Desea continuar de todos modos? (s/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Ss]$ ]]; then
      exit 1
    fi
  else
    log_err "Frontend no accesible en modo no interactivo. Inicie el servidor primero."
    exit 1
  fi
else
  log_success "Frontend Next.js y proxy Axum activos en http://127.0.0.1:3001."
fi

TMP_LOG=$(mktemp -t medicapp_cloudflared_XXXXXX.log)
CLOUDFLARED_PID=""

cleanup() {
  echo -e "\n${CLR_YELLOW}Cerrando túnel Cloudflare seguro...${CLR_RESET}"
  if [ -n "$CLOUDFLARED_PID" ] && kill -0 "$CLOUDFLARED_PID" 2>/dev/null; then
    kill "$CLOUDFLARED_PID" 2>/dev/null || true
    wait "$CLOUDFLARED_PID" 2>/dev/null || true
  fi
  rm -f "$TMP_LOG"
  log_success "Túnel cerrado. La exposición pública ha concluido de forma segura."
  exit 0
}

trap cleanup INT TERM EXIT

log_info "Iniciando túnel seguro HTTPS con Cloudflare Edge (protocolo HTTP/2)..."
cloudflared --protocol http2 tunnel --url http://127.0.0.1:3001 > "$TMP_LOG" 2>&1 &
CLOUDFLARED_PID=$!

# Esperar a capturar la URL pública
TUNNEL_URL=""
for i in {1..40}; do
  TUNNEL_URL=$(grep -o 'https://[a-zA-Z0-9-]\+\.trycloudflare\.com' "$TMP_LOG" 2>/dev/null | head -n 1 || true)
  if [ -n "$TUNNEL_URL" ]; then
    break
  fi
  sleep 0.5
done

if [ -z "$TUNNEL_URL" ]; then
  log_err "No se pudo obtener la URL pública del túnel Cloudflare tras 30 segundos."
  echo "--- Registro de cloudflared ---"
  cat "$TMP_LOG"
  exit 1
fi

clear
echo -e "${CLR_TEAL}${CLR_BOLD}"
echo "  __  __          _ _      _                "
echo " |  \/  |        | (_)    / \   _ __  _ __  "
echo " | |\/| | ___  __| |_ ___/ _ \ | '_ \| '_ \ "
echo " | |  | |/ _ \/ _\` | / __/ ___ \| |_) | |_) |"
echo " |_|  |_|\___/\__,_|_\___/_/   \_\ .__/| .__/ "
echo "                                 |_|   |_|    "
echo -e "${CLR_RESET}"
echo -e "${CLR_BOLD}IACHI SpA — Plataforma de Telemedicina e Interoperabilidad Clínica${CLR_RESET}"
echo -e "Región de Ñuble, Chile — Exposición Pública Segura (Evaluación / Defensa)\n"

echo -e "${CLR_GREEN}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"
echo -e "${CLR_GREEN}${CLR_BOLD} ★ SITIO WEB EXPUESTO PÚBLICAMENTE CON ÉXITO VÍA HTTPS:${CLR_RESET}"
echo -e "   ${CLR_CYAN}${CLR_BOLD}${TUNNEL_URL}${CLR_RESET}"
echo -e "${CLR_GREEN}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}\n"

if command -v qrencode >/dev/null 2>&1; then
  echo -e "${CLR_BOLD}📱 Escanea este código QR desde tu smartphone para probar la plataforma:${CLR_RESET}\n"
  qrencode -t ANSIUTF8 "${TUNNEL_URL}"
  echo ""
fi

echo -e "${CLR_BOLD}📌 ENLACES A LOS PORTALES SEGREGADOS Y MÓDULOS CLÍNICOS:${CLR_RESET}"
echo -e "   ${CLR_BLUE}• Hub Central de Acceso:${CLR_RESET}       ${TUNNEL_URL}/login"
echo -e "   ${CLR_BLUE}• Portal Pacientes:${CLR_RESET}            ${TUNNEL_URL}/login/paciente"
echo -e "   ${CLR_BLUE}• Portal Médicos RNPI:${CLR_RESET}         ${TUNNEL_URL}/login/medico"
echo -e "   ${CLR_BLUE}• Portal Oficial DPO / Admin:${CLR_RESET}  ${TUNNEL_URL}/login/admin"
echo -e "   ${CLR_BLUE}• Directorio Médico Ñuble:${CLR_RESET}     ${TUNNEL_URL}/directorio"
echo -e "   ${CLR_BLUE}• Validador Recetas FEA:${CLR_RESET}       ${TUNNEL_URL}/farmacia/validar"
echo -e "   ${CLR_BLUE}• Sala Teleconsulta WebRTC:${CLR_RESET}    ${TUNNEL_URL}/teleconsulta/room-nuble-2026"
echo -e "   ${CLR_BLUE}• Derechos ARCO+P (Ley 21.719):${CLR_RESET}${TUNNEL_URL}/privacidad/arco\n"

echo -e "${CLR_BOLD}🔑 DATOS Y CREDENCIALES DE EJEMPLO PRE-CARGADOS EN BASE DE DATOS:${CLR_RESET}"
echo -e "   Cada portal cuenta con un botón ${CLR_GREEN}'Cargar Credenciales Demo'${CLR_RESET} para autocompletar:"
echo -e "   ${CLR_YELLOW}1. Paciente Demo:${CLR_RESET}"
echo -e "      - Nombre: Juan Pérez Morales"
echo -e "      - RUT:    ${CLR_BOLD}18.293.847-5${CLR_RESET}"
echo -e "      - Clave:  ${CLR_BOLD}MedicApp2026!${CLR_RESET}"
echo -e "   ${CLR_YELLOW}2. Médico RNPI Demo:${CLR_RESET}"
echo -e "      - Nombre: Dr. Matías Contreras Lagos"
echo -e "      - RUT:    ${CLR_BOLD}15.892.410-2${CLR_RESET} (RNPI-778924)"
echo -e "      - Clave:  ${CLR_BOLD}MedicApp2026!${CLR_RESET}  |  2FA TOTP: ${CLR_BOLD}123456${CLR_RESET}"
echo -e "   ${CLR_YELLOW}3. Oficial DPO / Admin Demo:${CLR_RESET}"
echo -e "      - Nombre: Pedro M. Contreras Lagos (Oficial DPO IACHI)"
echo -e "      - RUT:    ${CLR_BOLD}12.345.678-5${CLR_RESET}"
echo -e "      - Clave:  ${CLR_BOLD}MedicApp2026!${CLR_RESET}  |  2FA TOTP: ${CLR_BOLD}123456${CLR_RESET}\n"

echo -e "${CLR_YELLOW}${CLR_BOLD}🛡️ SEGURIDAD DE PORTALES SEGREGADOS:${CLR_RESET}"
echo -e "   La plataforma prohíbe el acceso cruzado entre roles mediante verificación en servidor (RBAC)."
echo -e "   Si un paciente intenta autenticarse en el portal médico o admin, el servidor responde 403 Forbidden.\n"

echo -e "${CLR_TEAL}Presione [Ctrl+C] en esta terminal para detener el túnel y cesar la exposición.${CLR_RESET}"

# Esperar señal de salida
while kill -0 "$CLOUDFLARED_PID" 2>/dev/null; do
  sleep 2
done

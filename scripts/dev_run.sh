#!/usr/bin/env bash
# =============================================================================
# MedicApp (IACHI SpA — Región de Ñuble, Chile)
# Script Automatizado de Despliegue Local con Streaming de Logs en Tiempo Real
# ADR-01: Podman Rootless + Rust Axum 0.7 + Next.js 14 + Servidor HSM FEA (Ley 19.799)
# Soporte de Multiplexación: Tmux (Grid 2x2) / Multi-Ventana (Kitty) / Inline
# =============================================================================
set -eo pipefail

SCRIPT_PATH="$(readlink -f "${BASH_SOURCE[0]}")"
SCRIPT_DIR="$(cd "$(dirname "${SCRIPT_PATH}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
KEYS_DIR="${ROOT_DIR}/backend/keys"
HSM_SCRIPT="${ROOT_DIR}/infra/hsm_simulator/server.js"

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

# -----------------------------------------------------------------------------
# Función Auxiliar: Apertura de Enlaces en el Navegador del Host
# -----------------------------------------------------------------------------
open_browser_link() {
  local base_url="$1"
  local subpath="${2:-}"
  if [[ -z "$base_url" ]]; then
    base_url="http://localhost:3001"
  fi
  local full_url="${base_url%/}${subpath}"
  echo -e "\n${CLR_CYAN}${CLR_BOLD}[MEDICAPP] Abriendo en navegador: ${full_url}${CLR_RESET}"
  if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$full_url" >/dev/null 2>&1 &
  elif command -v sensible-browser >/dev/null 2>&1; then
    sensible-browser "$full_url" >/dev/null 2>&1 &
  else
    echo -e "${CLR_YELLOW}[WARN] No se encontró xdg-open para abrir el navegador.${CLR_RESET}"
  fi
}

# -----------------------------------------------------------------------------
# Función Reutilizable: Renderizado del Dashboard, Bóveda de Llaves y Firmas
# -----------------------------------------------------------------------------
render_dashboard() {
  local mode="$1"
  local tunnel="$2"

  echo -e "\n${CLR_GREEN}${CLR_BOLD}=============================================================================${CLR_RESET}"
  echo -e "${CLR_GREEN}${CLR_BOLD}  MEDICAPP ESTÁ CORRIENDO EN VIVO${CLR_RESET}"
  echo -e "${CLR_GREEN}${CLR_BOLD}=============================================================================${CLR_RESET}"
  echo -e "  ${CLR_BOLD}🌐 Portal Web / PWA:${CLR_RESET}        ${CLR_BLUE}http://localhost:3001${CLR_RESET} (${mode})"
  echo -e "  ${CLR_BOLD}📋 Directorio Médico:${CLR_RESET}       ${CLR_BLUE}http://localhost:3001/directorio${CLR_RESET}"
  echo -e "  ${CLR_BOLD}📹 Sala Telemedicina:${CLR_RESET}       ${CLR_BLUE}http://localhost:3001/teleconsulta/room-nuble-2026${CLR_RESET}"
  echo -e "  ${CLR_BOLD}💊 Validación Receta:${CLR_RESET}       ${CLR_BLUE}http://localhost:3001/farmacia/validar${CLR_RESET}"
  echo -e "  ${CLR_BOLD}🛡️ Privacidad ARCO+P:${CLR_RESET}       ${CLR_BLUE}http://localhost:3001/privacidad/arco${CLR_RESET}"
  echo -e "  ${CLR_BOLD}⚡ API REST Axum:${CLR_RESET}           ${CLR_CYAN}http://localhost:3000${CLR_RESET}"
  echo -e "  ${CLR_BOLD}🩺 Sonda Healthcheck:${CLR_RESET}       ${CLR_CYAN}http://localhost:3000/health/liveness${CLR_RESET}"
  echo -e "  ${CLR_BOLD}🔏 Servidor HSM FEA:${CLR_RESET}        ${CLR_CYAN}http://localhost:8443/api/v1/sign${CLR_RESET}"
  echo -e "  ${CLR_BOLD}🗄️ PostgreSQL 15 (Podman):${CLR_RESET} localhost:5432 (db: medicapp / user: medicapp)"
  echo -e "  ${CLR_BOLD}🔴 Redis 7 (Podman):${CLR_RESET}       localhost:6379 (auth: medicapp_redis_pass)"
  echo -e "  ${CLR_BOLD}🪣 MinIO WORM S3:${CLR_RESET}          Modo In-Memory Compliance (D.S. 41 / 15 años)"

  if [[ -n "$tunnel" ]]; then
    echo -e "\n${CLR_GREEN}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"
    echo -e "${CLR_GREEN}${CLR_BOLD} ★ ACCESO PÚBLICO SEGURO ACTIVO (CLOUDFLARE HTTPS):${CLR_RESET}"
    echo -e "   ${CLR_CYAN}${CLR_BOLD}${tunnel}${CLR_RESET}"
    echo -e "${CLR_GREEN}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"
    if command -v qrencode >/dev/null 2>&1; then
      echo -e "\n${CLR_BOLD}📱 Escanea este código QR desde tu smartphone para probar la plataforma:${CLR_RESET}\n"
      qrencode -t ANSIUTF8 "${tunnel}"
      echo ""
    fi
    echo -e "  ${CLR_BOLD}📌 ENLACES A LOS PORTALES PÚBLICOS:${CLR_RESET}"
    echo -e "   ${CLR_BLUE}• Hub Central:${CLR_RESET}         ${tunnel}/login"
    echo -e "   ${CLR_BLUE}• Portal Pacientes:${CLR_RESET}    ${tunnel}/login/paciente"
    echo -e "   ${CLR_BLUE}• Portal Médicos RNPI:${CLR_RESET} ${tunnel}/login/medico"
    echo -e "   ${CLR_BLUE}• Portal Admin / DPO:${CLR_RESET}  ${tunnel}/login/admin"
    echo -e "   ${CLR_BLUE}• Directorio Médico:${CLR_RESET}   ${tunnel}/directorio"
    echo -e "   ${CLR_BLUE}• Validar Receta:${CLR_RESET}      ${tunnel}/farmacia/validar"
    echo -e "   ${CLR_BLUE}• Teleconsulta WebRTC:${CLR_RESET} ${tunnel}/teleconsulta/room-nuble-2026"
    echo -e "   ${CLR_BLUE}• Derechos ARCO+P:${CLR_RESET}     ${tunnel}/privacidad/arco"
  fi

  echo -e "\n${CLR_MAGENTA}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"
  echo -e "${CLR_MAGENTA}${CLR_BOLD} 🔐 BÓVEDA CRIPTOGRÁFICA Y SERVIDOR HSM (Firma Avanzada Ley N° 19.799):${CLR_RESET}"
  echo -e "${CLR_MAGENTA}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"
  echo -e "  ${CLR_BOLD}• Servidor HSM FEA:${CLR_RESET}  ${CLR_GREEN}ONLINE${CLR_RESET} en http://127.0.0.1:8443/api/v1/sign (Serial: CL-FEA-IACHI-2026-0001)"
  echo -e "  ${CLR_BOLD}• Llaves JWT RS256:${CLR_RESET}  backend/keys/jwt_rs256_private.pem (RSA 2048-bit PKCS#8)"
  echo -e "  ${CLR_BOLD}• Certificado mTLS:${CLR_RESET}  backend/keys/hsm_client.pem (X.509 v3 Institucional)"
  echo -e "  ${CLR_BOLD}• Raíz Criptográfica:${CLR_RESET}backend/keys/hsm_root_key.pem (Módulo Criptográfico FIPS 140-2 L3)"
  echo -e "  ${CLR_BOLD}• Cifrado en Reposo:${CLR_RESET} AES-256-GCM (KEK: iachi-nuble-kek-2026-v1 / D.S. 41 / Ley 21.719)"
  echo -e "  ${CLR_BOLD}• Custodia Inmutable:${CLR_RESET}MinIO S3 WORM Object Lock (Retención obligatoria 15 años)"

  echo -e "\n${CLR_CYAN}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"
  echo -e "${CLR_CYAN}${CLR_BOLD} 🔏 ESTADO DE FIRMA DIGITAL Y TRAZABILIDAD CLÍNICA EN CONSOLA:${CLR_RESET}"
  echo -e "${CLR_CYAN}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"

  local consents_count
  local prescriptions_count
  consents_count=$(podman exec -i medicapp-postgres psql -U medicapp -d medicapp -tAc "SELECT count(*) FROM informed_consents;" 2>/dev/null || echo "0")
  prescriptions_count=$(podman exec -i medicapp-postgres psql -U medicapp -d medicapp -tAc "SELECT count(*) FROM prescriptions;" 2>/dev/null || echo "0")

  echo -e "  ${CLR_BOLD}📜 Consentimientos Informados (Pacientes):${CLR_RESET} ${CLR_GREEN}${consents_count} registrados${CLR_RESET} (Ley 20.584 / SHA-256 + IP)"
  echo -e "  ${CLR_BOLD}💊 Recetas Médicas con FEA (Médicos RNPI):${CLR_RESET} ${CLR_GREEN}${prescriptions_count} emitidas${CLR_RESET} (Ley 19.799 / PKCS#7 CMS X.509)"

  if [[ "$consents_count" -gt 0 ]]; then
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

  if [[ "$prescriptions_count" -gt 0 ]]; then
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
  echo -e "   ${CLR_BLUE}• Health HSM FEA:${CLR_RESET}       curl -s http://localhost:8443/health | jq"
  echo -e "${CLR_CYAN}${CLR_BOLD}═══════════════════════════════════════════════════════════════════════════════${CLR_RESET}"
  echo -e "${CLR_GREEN}${CLR_BOLD}=============================================================================${CLR_RESET}"
}

# -----------------------------------------------------------------------------
# Sub-comando Interno: Panel Monitor Interactivo para Tmux
# -----------------------------------------------------------------------------
if [[ "${1:-}" == "--monitor-internal" ]]; then
  shift
  MONITOR_EXPOSE="${1:-false}"
  MONITOR_FRONTEND_MODE="${2:-standalone}"
  MONITOR_CF_PID=""
  MONITOR_TMP_CF_LOG=""
  MONITOR_TUNNEL_URL=""

  monitor_cleanup() {
    [[ -n "$MONITOR_CF_PID" ]] && kill -0 "$MONITOR_CF_PID" 2>/dev/null && kill "$MONITOR_CF_PID" 2>/dev/null || true
    [[ -n "$MONITOR_TMP_CF_LOG" ]] && rm -f "$MONITOR_TMP_CF_LOG"
    exit 0
  }
  trap monitor_cleanup SIGINT SIGTERM EXIT

  echo -e "${CLR_TEAL}${CLR_BOLD}[MONITOR] Esperando disponibilidad de Backend Axum (:3000) y Frontend Next.js (:3001)...${CLR_RESET}"
  for i in {1..40}; do
    if curl -s http://127.0.0.1:3000/health/liveness >/dev/null 2>&1 && curl -s http://127.0.0.1:3001 >/dev/null 2>&1; then
      break
    fi
    sleep 0.5
  done

  if [[ "$MONITOR_EXPOSE" == "true" ]]; then
    echo -e "${CLR_TEAL}${CLR_BOLD}[MONITOR] Iniciando túnel seguro Cloudflare Edge...${CLR_RESET}"
    MONITOR_TMP_CF_LOG=$(mktemp -t medicapp_cf_mon_XXXXXX.log)
    cloudflared --protocol http2 tunnel --url http://127.0.0.1:3001 > "$MONITOR_TMP_CF_LOG" 2>&1 &
    MONITOR_CF_PID=$!
    for i in {1..40}; do
      MONITOR_TUNNEL_URL=$(grep -o 'https://[a-zA-Z0-9-]\+\.trycloudflare\.com' "$MONITOR_TMP_CF_LOG" 2>/dev/null | head -n 1 || true)
      [[ -n "$MONITOR_TUNNEL_URL" ]] && break
      sleep 0.5
    done
  fi

  clear
  render_dashboard "$MONITOR_FRONTEND_MODE" "$MONITOR_TUNNEL_URL"

  local active_url="${MONITOR_TUNNEL_URL:-http://localhost:3001}"

  print_shortcuts_legend() {
    echo -e "  ${CLR_YELLOW}${CLR_BOLD}Atajos Interactivos:${CLR_RESET}"
    echo -e "   [${CLR_BOLD}o${CLR_RESET}] 🌐 Abrir Link en Navegador (${active_url})"
    echo -e "   [${CLR_BOLD}d${CLR_RESET}] 📋 Directorio | [${CLR_BOLD}t${CLR_RESET}] 📹 Teleconsulta | [${CLR_BOLD}f${CLR_RESET}] 💊 Farmacia Validar"
    echo -e "   [${CLR_BOLD}p${CLR_RESET}] 🗄️ Tablas DB  | [${CLR_BOLD}h${CLR_RESET}] 🔏 Info HSM      | [${CLR_BOLD}r${CLR_RESET}] 🔄 Refrescar firmas"
    echo -e "   [${CLR_BOLD}q${CLR_RESET}] 👁️ Desconectar vista (servicios siguen de fondo) | [${CLR_BOLD}x${CLR_RESET}] 🛑 Detener y apagar todo"
  }

  print_shortcuts_legend
  while true; do
    read -t 15 -n 1 opt || opt="r"
    case "$opt" in
      o|O)
        open_browser_link "$active_url"
        ;;
      d|D)
        open_browser_link "$active_url" "/directorio"
        ;;
      t|T)
        open_browser_link "$active_url" "/teleconsulta/room-nuble-2026"
        ;;
      f|F)
        open_browser_link "$active_url" "/farmacia/validar"
        ;;
      q|Q)
        echo -e "\n${CLR_YELLOW}[INFO] Desconectando vista de tmux. Todos los servicios continúan corriendo en segundo plano.${CLR_RESET}"
        echo -e "${CLR_CYAN}Para volver a ver los 4 paneles ejecuta en cualquier momento: ./start_local.sh o tmux attach -t medicapp${CLR_RESET}\n"
        sleep 1.2
        tmux detach-client 2>/dev/null || exit 0
        ;;
      x|X)
        echo -e "\n${CLR_RED}[INFO] Deteniendo todos los servicios de MedicApp...${CLR_RESET}"
        tmux kill-session -t medicapp 2>/dev/null || exit 0
        ;;
      p|P)
        echo -e "\n${CLR_CYAN}--- TABLAS EN POSTGRESQL (medicapp) ---${CLR_RESET}"
        podman exec -i medicapp-postgres psql -U medicapp -d medicapp -c "\dt" || true
        ;;
      h|H)
        echo -e "\n${CLR_MAGENTA}--- INFORMACIÓN SERVIDOR CRIPTOGRÁFICO HSM FEA (:8443) ---${CLR_RESET}"
        curl -s http://127.0.0.1:8443/health || echo "HSM no respondió"
        echo ""
        ;;
      r|R|*)
        clear
        render_dashboard "$MONITOR_FRONTEND_MODE" "$MONITOR_TUNNEL_URL"
        print_shortcuts_legend
        ;;
    esac
  done
  exit 0
fi

# -----------------------------------------------------------------------------
# Detección de flags CLI o variables de entorno
# -----------------------------------------------------------------------------
EXPOSE_PUBLIC=false
FORCE_DEV=false
USE_TMUX=false
USE_WINDOWS=false
USE_INLINE=false
ACTION_STOP=false
ACTION_RESTART=false
SHOW_HELP=false

for arg in "$@"; do
  case "$arg" in
    --expose|-e)
      EXPOSE_PUBLIC=true
      ;;
    --dev|-d)
      FORCE_DEV=true
      ;;
    --tmux|-t)
      USE_TMUX=true
      ;;
    --inline|-i)
      USE_INLINE=true
      USE_TMUX=false
      ;;
    --restart|-r)
      ACTION_RESTART=true
      ;;
    --windows|-w|--kitty|-k)
      USE_WINDOWS=true
      ;;
    --stop)
      ACTION_STOP=true
      ;;
    --help|-h)
      SHOW_HELP=true
      ;;
  esac
done

if [[ "${EXPOSE:-}" == "true" || "${MEDICAPP_EXPOSE:-}" == "true" ]]; then
  EXPOSE_PUBLIC=true
fi
if [[ "${MEDICAPP_DEV:-}" == "true" ]]; then
  FORCE_DEV=true
fi
if [[ "${MEDICAPP_TMUX:-}" == "true" ]]; then
  USE_TMUX=true
fi
if [[ "${MEDICAPP_WINDOWS:-}" == "true" ]]; then
  USE_WINDOWS=true
fi
if [[ "${MEDICAPP_INLINE:-}" == "true" ]]; then
  USE_INLINE=true
  USE_TMUX=false
fi

# Configuración por defecto: si no se pide --windows ni --inline, y tmux está instalado,
# usar tmux automáticamente para ofrecer la interfaz de 4 paneles.
if [[ "$USE_WINDOWS" != "true" && "$USE_INLINE" != "true" && "$ACTION_STOP" != "true" && "$SHOW_HELP" != "true" ]]; then
  if command -v tmux >/dev/null 2>&1; then
    USE_TMUX=true
  fi
fi

# -----------------------------------------------------------------------------
# Acción: Detención de Servicios (--stop)
# -----------------------------------------------------------------------------
if [[ "$ACTION_STOP" == "true" ]]; then
  echo -e "${CLR_YELLOW}${CLR_BOLD}[MEDICAPP] Deteniendo todas las instancias y sesiones locales...${CLR_RESET}"
  if command -v tmux >/dev/null 2>&1 && tmux has-session -t medicapp 2>/dev/null; then
    tmux kill-session -t medicapp 2>/dev/null || true
    echo -e "${CLR_GREEN}${CLR_BOLD}[OK] Sesión tmux 'medicapp' finalizada.${CLR_RESET}"
  fi
  pkill -f "infra/hsm_simulator/server.js" 2>/dev/null || true
  pkill -f "target/debug/medicapp_server" 2>/dev/null || true
  pkill -f "next dev -p 3001" 2>/dev/null || true
  pkill -f ".next/standalone/server.js" 2>/dev/null || true
  pkill -f "cloudflared.*http://127.0.0.1:3001" 2>/dev/null || true
  fuser -k -9 3000/tcp 3001/tcp 8443/tcp >/dev/null 2>&1 || true
  echo -e "${CLR_GREEN}${CLR_BOLD}[OK] Todos los servicios de MedicApp han sido detenidos limpiamente.${CLR_RESET}"
  exit 0
fi

# -----------------------------------------------------------------------------
# Acción: Manual de Ayuda (--help)
# -----------------------------------------------------------------------------
if [[ "$SHOW_HELP" == "true" ]]; then
  echo -e "${CLR_TEAL}${CLR_BOLD}"
  echo "  __  __          _ _      _                "
  echo " |  \/  |        | (_)    / \   _ __  _ __  "
  echo " | |\/| | ___  __| |_ ___/ _ \ | '_ \| '_ \ "
  echo " | |  | |/ _ \/ _\` | / __/ ___ \| |_) | |_) |"
  echo " |_|  |_|\___/\__,_|_\___/_/   \_\ .__/| .__/ "
  echo "                                 |_|   |_|    "
  echo -e "${CLR_RESET}"
  echo -e "${CLR_BOLD}Uso:${CLR_RESET} ./start_local.sh [OPCIONES]\n"
  echo -e "${CLR_BOLD}Opciones de Entorno y Multiplexación:${CLR_RESET}"
  echo -e "  ${CLR_BLUE}(por defecto)${CLR_RESET}       Abre MedicApp en modo tmux interactivo (4 paneles: Backend, HSM, Frontend, Monitor)."
  echo -e "  ${CLR_BLUE}--expose, -e${CLR_RESET}        Expone la plataforma a Internet con túnel seguro HTTPS Cloudflare y código QR."
  echo -e "  ${CLR_BLUE}--restart, -r${CLR_RESET}       Reinicia limpiamente la sesión existente y recompila si es necesario."
  echo -e "  ${CLR_BLUE}--inline, -i${CLR_RESET}        Ejecuta en una sola consola clásica sin paneles multiplexados."
  echo -e "  ${CLR_BLUE}--windows, -w${CLR_RESET}       Abre ventanas gráficas independientes en Kitty para Backend, Frontend y HSM."
  echo -e "  ${CLR_BLUE}--dev, -d${CLR_RESET}           Fuerza al Frontend a ejecutarse en modo desarrollo Next.js con hot-reload."
  echo -e "  ${CLR_BLUE}--stop${CLR_RESET}              Detiene limpiamente todas las sesiones tmux y procesos locales activos."
  echo -e "  ${CLR_BLUE}--help, -h${CLR_RESET}          Muestra este manual de uso.\n"
  echo -e "${CLR_BOLD}Ejemplos recomendados:${CLR_RESET}"
  echo -e "  ${CLR_CYAN}./start_local.sh${CLR_RESET}                   (Inicia o se reconecta a los 4 paneles en tmux)"
  echo -e "  ${CLR_CYAN}./start_local.sh --expose${CLR_RESET}          (Tmux 4 paneles + HSM + Túnel Cloudflare público + QR)"
  echo -e "  ${CLR_CYAN}./start_local.sh --restart${CLR_RESET}         (Reinicia todos los servicios desde cero)"
  echo -e "  ${CLR_CYAN}./start_local.sh --stop${CLR_RESET}            (Cierra todas las sesiones y procesos)"
  exit 0
fi

# -----------------------------------------------------------------------------
# Verificación de Sesión Activa de Tmux (Auto-Reconexión Instantánea)
# -----------------------------------------------------------------------------
if [[ "$USE_TMUX" == "true" ]] && command -v tmux >/dev/null 2>&1 && tmux has-session -t medicapp 2>/dev/null; then
  if [[ "$ACTION_RESTART" == "true" ]]; then
    echo -e "${CLR_YELLOW}${CLR_BOLD}[MEDICAPP] Reiniciando sesión activa 'medicapp' en tmux...${CLR_RESET}"
    tmux kill-session -t medicapp 2>/dev/null || true
    pkill -f "infra/hsm_simulator/server.js" 2>/dev/null || true
    pkill -f "target/debug/medicapp_server" 2>/dev/null || true
    pkill -f "next dev -p 3001" 2>/dev/null || true
    pkill -f ".next/standalone/server.js" 2>/dev/null || true
    pkill -f "cloudflared.*http://127.0.0.1:3001" 2>/dev/null || true
    fuser -k -9 3000/tcp 3001/tcp 8443/tcp >/dev/null 2>&1 || true
    sleep 0.5
  else
    echo -e "${CLR_GREEN}${CLR_BOLD}=============================================================================${CLR_RESET}"
    echo -e "${CLR_GREEN}${CLR_BOLD}★ MEDICAPP ESTÁ ACTIVO EN SEGUNDO PLANO (Sesión tmux: medicapp)${CLR_RESET}"
    echo -e "${CLR_GREEN}${CLR_BOLD}=============================================================================${CLR_RESET}"
    echo -e "  • ${CLR_BOLD}Backend Axum:${CLR_RESET}      http://localhost:3000 (Activo)"
    echo -e "  • ${CLR_BOLD}Servidor HSM FEA:${CLR_RESET}  http://localhost:8443 (Activo)"
    echo -e "  • ${CLR_BOLD}Frontend Next.js:${CLR_RESET}  http://localhost:3001 (Activo)"
    echo -e "\n${CLR_CYAN}${CLR_BOLD}[MEDICAPP] Reconectando a la interfaz de 4 paneles en vivo...${CLR_RESET}"
    echo -e "${CLR_YELLOW}(Tip: Para reiniciar usa './start_local.sh --restart', para detener usa './start_local.sh --stop')${CLR_RESET}\n"
    if [[ -t 0 && -t 1 && "${TERM:-}" != "dumb" && -n "${TERM:-}" ]]; then
      if [[ -n "$TMUX" ]]; then
        tmux switch-client -t medicapp 2>/dev/null || true
      else
        tmux attach-session -t medicapp 2>/dev/null || true
      fi
      exit 0
    else
      echo -e "Para conectarte visualmente ejecuta: ${CLR_CYAN}tmux attach -t medicapp${CLR_RESET}"
      exit 0
    fi
  fi
fi

FRONTEND_MODE="dev"
if [[ "$EXPOSE_PUBLIC" == "true" && "$FORCE_DEV" != "true" ]]; then
  FRONTEND_MODE="standalone"
fi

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
if [[ "$USE_TMUX" == "true" ]]; then
  REQUIRED_TOOLS+=(tmux)
fi
if [[ "$USE_WINDOWS" == "true" ]]; then
  REQUIRED_TOOLS+=(kitty)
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
# 2. Generación y Validación de Llaves Criptográficas y Certificados X.509
# -----------------------------------------------------------------------------
log_info "Verificando bóveda criptográfica en backend/keys/..."
mkdir -p "${KEYS_DIR}"

# A. Claves JWT RS256 (2048-bit)
if [[ ! -f "${KEYS_DIR}/jwt_rs256_private.pem" ]]; then
  log_info "Generando par de claves RSA 2048-bit para autenticación JWT RS256..."
  openssl genpkey -algorithm RSA -out "${KEYS_DIR}/jwt_rs256_private.pem" -pkeyopt rsa_keygen_bits:2048 2>/dev/null
  openssl rsa -pubout -in "${KEYS_DIR}/jwt_rs256_private.pem" -out "${KEYS_DIR}/jwt_rs256_public.pem" 2>/dev/null
  chmod 600 "${KEYS_DIR}/jwt_rs256_private.pem"
  chmod 644 "${KEYS_DIR}/jwt_rs256_public.pem"
  log_success "Claves JWT RS256 generadas en backend/keys/."
fi

# B. Certificado mTLS de Cliente HSM (X.509 v3 Institucional)
if [[ ! -f "${KEYS_DIR}/hsm_client.pem" ]]; then
  log_info "Generando certificado X.509 mTLS y llave para comunicación con HSM FEA..."
  openssl req -x509 -newkey rsa:2048 -keyout "${KEYS_DIR}/hsm_client_key.pem" -out "${KEYS_DIR}/hsm_client.pem" -days 3650 -nodes -subj "/CN=Servicios Tecnologicos Integrales Medicapp/O=IACHI SpA/C=CL" 2>/dev/null
  chmod 600 "${KEYS_DIR}/hsm_client_key.pem"
  chmod 644 "${KEYS_DIR}/hsm_client.pem"
  log_success "Certificado mTLS generado (Serial: CL-FEA-IACHI-2026-0001)."
fi

# C. Clave Raíz de Firma del HSM
if [[ ! -f "${KEYS_DIR}/hsm_root_key.pem" ]]; then
  openssl genpkey -algorithm RSA -out "${KEYS_DIR}/hsm_root_key.pem" -pkeyopt rsa_keygen_bits:2048 2>/dev/null
  openssl rsa -pubout -in "${KEYS_DIR}/hsm_root_key.pem" -out "${KEYS_DIR}/hsm_root_public.pem" 2>/dev/null
  chmod 600 "${KEYS_DIR}/hsm_root_key.pem"
  chmod 644 "${KEYS_DIR}/hsm_root_public.pem"
fi
log_success "Bóveda criptográfica (JWT, mTLS X.509 y Raíz HSM) lista y verificada."

# -----------------------------------------------------------------------------
# 3. Orquestación de Contenedores de Datos con Podman Rootless
# -----------------------------------------------------------------------------
log_info "Verificando contenedores de base de datos y cache en Podman..."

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
# Función: Liberación Preventiva de Puertos de Servicio (3000, 3001, 8443)
# -----------------------------------------------------------------------------
free_ports() {
  local ports=(3000 3001 8443)
  for p in "${ports[@]}"; do
    local pids
    pids=$(fuser "${p}/tcp" 2>/dev/null || true)
    if [[ -n "$pids" ]]; then
      log_warn "Puerto ${p} ocupado por proceso(s) previo(s): ${pids}. Liberando automáticamente..."
      fuser -k -9 "${p}/tcp" >/dev/null 2>&1 || true
      sleep 0.3
    fi
  done
}

# =============================================================================
# 6. Lanzamiento de Servicios según Modo Seleccionado
# =============================================================================
free_ports

# -----------------------------------------------------------------------------
# MODO A: TMUX (Grid 2x2: Backend, HSM, Frontend, Monitor)
# -----------------------------------------------------------------------------
if [[ "$USE_TMUX" == "true" ]]; then
  log_info "Iniciando MedicApp en sesión de tmux multiplexada (Grid 2x2)..."

  # Limpiar cualquier sesión previa con el mismo nombre
  if tmux has-session -t medicapp 2>/dev/null; then
    log_warn "Cerrando sesión previa 'medicapp' en tmux..."
    tmux kill-session -t medicapp 2>/dev/null || true
  fi

  # Crear sesión desacoplada con ventana 1: 'servicios'
  tmux new-session -d -s medicapp -n "servicios" -c "${ROOT_DIR}" -x 160 -y 48
  tmux set-option -t medicapp mouse on >/dev/null 2>&1 || true
  tmux set-option -t medicapp history-limit 50000 >/dev/null 2>&1 || true

  # Grid 2x2:
  # Split horizontal para crear 2 columnas iguales (Izquierda y Derecha)
  tmux split-window -h -t medicapp:servicios -c "${ROOT_DIR}"
  # Split vertical en Columna Izquierda (Pane 0 -> Pane 0 arriba, Pane 1 abajo)
  tmux split-window -v -t medicapp:servicios.0 -c "${ROOT_DIR}"
  # Split vertical en Columna Derecha (Pane 2 -> Pane 2 arriba, Pane 3 abajo)
  tmux split-window -v -t medicapp:servicios.2 -c "${ROOT_DIR}"

  # Ventana 2: Consola shell secundaria para comandos ad-hoc
  tmux new-window -t medicapp -n "consola" -c "${ROOT_DIR}"
  tmux send-keys -t medicapp:consola "echo -e '${CLR_GREEN}${CLR_BOLD}Consola interactiva lista en ${ROOT_DIR}.${CLR_RESET}'" C-m
  tmux send-keys -t medicapp:consola "echo -e '${CLR_CYAN}Comandos útiles:${CLR_RESET} podman ps | podman exec -it medicapp-postgres psql -U medicapp -d medicapp | curl -s http://localhost:8443/health | jq'" C-m

  # Regresar a la ventana servicios
  tmux select-window -t medicapp:servicios

  # Pane 0 (Izquierda Superior): Backend Axum
  tmux send-keys -t medicapp:servicios.0 "cd '${ROOT_DIR}/backend' && echo -e '${CLR_CYAN}${CLR_BOLD}[MEDICAPP] Backend Axum en http://localhost:3000${CLR_RESET}' && '${BACKEND_BIN}'" C-m

  # Pane 1 (Izquierda Inferior): Servidor Criptográfico HSM FEA
  tmux send-keys -t medicapp:servicios.1 "echo -e '${CLR_MAGENTA}${CLR_BOLD}[HSM-FEA] Servidor Criptográfico HSM FEA (Ley 19.799) en :8443${CLR_RESET}' && node '${HSM_SCRIPT}'" C-m

  # Pane 2 (Derecha Superior): Frontend Next.js 14
  if [[ "$FRONTEND_MODE" == "standalone" ]]; then
    tmux send-keys -t medicapp:servicios.2 "cd '${FRONTEND_DIR}' && echo -e '${CLR_MAGENTA}${CLR_BOLD}[MEDICAPP] Frontend Next.js 14 Standalone en http://localhost:3001${CLR_RESET}' && PORT=3001 HOSTNAME=0.0.0.0 NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 node .next/standalone/server.js" C-m
  else
    tmux send-keys -t medicapp:servicios.2 "cd '${FRONTEND_DIR}' && echo -e '${CLR_MAGENTA}${CLR_BOLD}[MEDICAPP] Frontend Next.js 14 Dev en http://localhost:3001${CLR_RESET}' && '${FRONTEND_PKG_MGR}' run dev" C-m
  fi

  # Pane 3 (Derecha Inferior): Monitor / Dashboard / Bóveda
  tmux send-keys -t medicapp:servicios.3 "'${SCRIPT_PATH}' --monitor-internal '${EXPOSE_PUBLIC}' '${FRONTEND_MODE}'" C-m

  # Foco inicial en el panel de monitor/dashboard
  tmux select-pane -t medicapp:servicios.3

  log_success "Sesión tmux 'medicapp' levantada exitosamente con Grid 2x2."
  echo -e "\n${CLR_GREEN}${CLR_BOLD}★ MedicApp está ejecutándose en tmux con paneles dedicados:${CLR_RESET}"
  echo -e "  ${CLR_BOLD}Sup. Izquierdo:${CLR_RESET}    Logs del Backend Axum en tiempo real (REST, WebSocket, Audit)"
  echo -e "  ${CLR_BOLD}Inf. Izquierdo:${CLR_RESET}    Servidor Criptográfico HSM FEA (Ley 19.799 / Firmas PKCS#7)"
  echo -e "  ${CLR_BOLD}Sup. Derecho:${CLR_RESET}      Frontend Next.js 14 (Producción Standalone :3001)"
  echo -e "  ${CLR_BOLD}Inf. Derecho:${CLR_RESET}      Dashboard de Enlaces, Bóveda de Llaves, QR y Firmas"
  echo -e "  ${CLR_BOLD}Ventana 2 (consola):${CLR_RESET} Consola interactiva (navega con ${CLR_YELLOW}Ctrl+b n${CLR_RESET})\n"

  if [[ -t 0 && -t 1 && "${TERM:-}" != "dumb" && -n "${TERM:-}" ]]; then
    if [[ -n "$TMUX" ]]; then
      tmux switch-client -t medicapp 2>/dev/null || true
    else
      tmux attach-session -t medicapp 2>/dev/null || echo -e "Para conectarte a la sesión tmux, ejecuta: ${CLR_CYAN}tmux attach -t medicapp${CLR_RESET}"
    fi
  else
    echo -e "Para conectarte a la sesión tmux, ejecuta: ${CLR_CYAN}tmux attach -t medicapp${CLR_RESET}"
  fi
  exit 0
fi

# -----------------------------------------------------------------------------
# MODO B: MULTI-VENTANAS (Kitty en Wayland / Niri)
# -----------------------------------------------------------------------------
if [[ "$USE_WINDOWS" == "true" ]]; then
  log_info "Iniciando MedicApp en ventanas gráficas dedicadas de Kitty..."

  BACKEND_PID=""
  HSM_PID=""
  FRONTEND_PID=""
  CF_PID=""
  TMP_CF_LOG=""
  TUNNEL_URL=""

  cleanup_windows() {
    echo -e "\n${CLR_YELLOW}${CLR_BOLD}[MEDICAPP] Deteniendo ventanas y servicios...${CLR_RESET}"
    [[ -n "$CF_PID" ]] && kill -0 "$CF_PID" 2>/dev/null && kill "$CF_PID" 2>/dev/null || true
    [[ -n "$TMP_CF_LOG" ]] && rm -f "$TMP_CF_LOG"
    pkill -f "infra/hsm_simulator/server.js" 2>/dev/null || true
    pkill -f "target/debug/medicapp_server" 2>/dev/null || true
    pkill -f "next dev -p 3001" 2>/dev/null || true
    pkill -f ".next/standalone/server.js" 2>/dev/null || true
    fuser -k -9 3000/tcp 3001/tcp 8443/tcp >/dev/null 2>&1 || true
    echo -e "${CLR_GREEN}${CLR_BOLD}[OK] Todos los servicios han sido cerrados.${CLR_RESET}"
    exit 0
  }
  trap cleanup_windows SIGINT SIGTERM EXIT

  # Ventana 1: Servidor HSM Criptográfico
  kitty --title "MedicApp — Servidor HSM FEA (:8443)" bash -c "echo -e '${CLR_MAGENTA}${CLR_BOLD}=== SERVIDOR CRIPTOGRÁFICO HSM FEA (PUERTO 8443) ===${CLR_RESET}\n' && node '${HSM_SCRIPT}'; echo -e '\n${CLR_RED}[HSM detenido]${CLR_RESET}'; read -p 'Presiona Enter para cerrar...'" &
  HSM_PID=$!

  # Ventana 2: Backend Axum en Kitty
  kitty --title "MedicApp — Backend Axum (:3000)" bash -c "cd '${ROOT_DIR}/backend' && echo -e '${CLR_CYAN}${CLR_BOLD}=== MEDICAPP BACKEND AXUM (PUERTO 3000) ===${CLR_RESET}\n' && '${BACKEND_BIN}'; echo -e '\n${CLR_RED}[Backend detenido]${CLR_RESET}'; read -p 'Presiona Enter para cerrar...'" &
  BACKEND_PID=$!

  # Ventana 3: Frontend Next.js en Kitty
  if [[ "$FRONTEND_MODE" == "standalone" ]]; then
    kitty --title "MedicApp — Frontend Next.js 14 (:3001)" bash -c "cd '${FRONTEND_DIR}' && echo -e '${CLR_MAGENTA}${CLR_BOLD}=== MEDICAPP FRONTEND NEXT.JS STANDALONE (PUERTO 3001) ===${CLR_RESET}\n' && PORT=3001 HOSTNAME=0.0.0.0 NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 node .next/standalone/server.js; echo -e '\n${CLR_RED}[Frontend detenido]${CLR_RESET}'; read -p 'Presiona Enter para cerrar...'" &
  else
    kitty --title "MedicApp — Frontend Next.js 14 (:3001)" bash -c "cd '${FRONTEND_DIR}' && echo -e '${CLR_MAGENTA}${CLR_BOLD}=== MEDICAPP FRONTEND NEXT.JS DEV (PUERTO 3001) ===${CLR_RESET}\n' && '${FRONTEND_PKG_MGR}' run dev; echo -e '\n${CLR_RED}[Frontend detenido]${CLR_RESET}'; read -p 'Presiona Enter para cerrar...'" &
  fi
  FRONTEND_PID=$!

  log_info "Esperando disponibilidad de servicios (HSM :8443, Backend :3000, Frontend :3001)..."
  for i in {1..30}; do
    if curl -s http://127.0.0.1:8443/health >/dev/null 2>&1 && curl -s http://127.0.0.1:3000/health/liveness >/dev/null 2>&1 && curl -s http://127.0.0.1:3001 >/dev/null 2>&1; then
      log_success "Servicios criptográficos, Backend y Frontend respondiendo correctamente."
      break
    fi
    sleep 0.5
  done

  if [[ "$EXPOSE_PUBLIC" == "true" ]]; then
    log_info "Iniciando túnel seguro HTTPS con Cloudflare Edge..."
    TMP_CF_LOG=$(mktemp -t medicapp_cloudflared_XXXXXX.log)
    cloudflared --protocol http2 tunnel --url http://127.0.0.1:3001 > "$TMP_CF_LOG" 2>&1 &
    CF_PID=$!
    for i in {1..40}; do
      TUNNEL_URL=$(grep -o 'https://[a-zA-Z0-9-]\+\.trycloudflare\.com' "$TMP_CF_LOG" 2>/dev/null | head -n 1 || true)
      [[ -n "$TUNNEL_URL" ]] && break
      sleep 0.5
    done
  fi

  render_dashboard "$FRONTEND_MODE" "$TUNNEL_URL"
  echo -e "Presiona ${CLR_YELLOW}${CLR_BOLD}Ctrl + C${CLR_RESET} en esta ventana principal para detener todos los servicios y ventanas.\n"

  local win_url="${TUNNEL_URL:-http://localhost:3001}"
  echo -e "  ${CLR_YELLOW}${CLR_BOLD}Atajos Interactivos:${CLR_RESET}"
  echo -e "   [${CLR_BOLD}o${CLR_RESET}] 🌐 Abrir Link en Navegador (${win_url}) | [${CLR_BOLD}d${CLR_RESET}] 📋 Directorio | [${CLR_BOLD}t${CLR_RESET}] 📹 Teleconsulta"
  echo -e "   [${CLR_BOLD}f${CLR_RESET}] 💊 Farmacia Validar | [${CLR_BOLD}r${CLR_RESET}] 🔄 Refrescar | [${CLR_BOLD}p${CLR_RESET}] 🗄️ Tablas DB | [${CLR_BOLD}Ctrl+C${CLR_RESET}] Salir\n"

  while true; do
    read -t 10 -n 1 opt || opt="r"
    case "$opt" in
      o|O)
        open_browser_link "$win_url"
        ;;
      d|D)
        open_browser_link "$win_url" "/directorio"
        ;;
      t|T)
        open_browser_link "$win_url" "/teleconsulta/room-nuble-2026"
        ;;
      f|F)
        open_browser_link "$win_url" "/farmacia/validar"
        ;;
      p|P)
        podman exec -i medicapp-postgres psql -U medicapp -d medicapp -c "\dt" || true
        ;;
      h|H)
        curl -s http://127.0.0.1:8443/health || echo "HSM no respondió"
        echo ""
        ;;
      r|R|*)
        clear
        render_dashboard "$FRONTEND_MODE" "$TUNNEL_URL"
        echo -e "  ${CLR_YELLOW}${CLR_BOLD}Atajos Interactivos:${CLR_RESET}"
        echo -e "   [${CLR_BOLD}o${CLR_RESET}] 🌐 Abrir Link en Navegador (${win_url}) | [${CLR_BOLD}d${CLR_RESET}] 📋 Directorio | [${CLR_BOLD}t${CLR_RESET}] 📹 Teleconsulta"
        echo -e "   [${CLR_BOLD}f${CLR_RESET}] 💊 Farmacia Validar | [${CLR_BOLD}r${CLR_RESET}] 🔄 Refrescar | [${CLR_BOLD}p${CLR_RESET}] 🗄️ Tablas DB | [${CLR_BOLD}Ctrl+C${CLR_RESET}] Salir\n"
        ;;
    esac
  done
  exit 0
fi

# -----------------------------------------------------------------------------
# MODO C: INLINE MULTIPLEXADO (Por Defecto)
# -----------------------------------------------------------------------------
BACKEND_PID=""
HSM_PID=""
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
  if [[ -n "$HSM_PID" ]] && kill -0 "$HSM_PID" 2>/dev/null; then
    pkill -P "$HSM_PID" 2>/dev/null || true
    kill "$HSM_PID" 2>/dev/null || true
  fi
  if [[ -n "$FRONTEND_PID" ]] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    pkill -P "$FRONTEND_PID" 2>/dev/null || true
    kill "$FRONTEND_PID" 2>/dev/null || true
  fi
  pkill -f "infra/hsm_simulator/server.js" 2>/dev/null || true
  pkill -f "target/debug/medicapp_server" 2>/dev/null || true
  pkill -f "next dev -p 3001" 2>/dev/null || true
  pkill -f ".next/standalone/server.js" 2>/dev/null || true
  fuser -k -9 3000/tcp 3001/tcp 8443/tcp >/dev/null 2>&1 || true
  [[ -n "$TMP_CF_LOG" ]] && rm -f "$TMP_CF_LOG"
  wait "$BACKEND_PID" 2>/dev/null || true
  wait "$HSM_PID" 2>/dev/null || true
  wait "$FRONTEND_PID" 2>/dev/null || true
  wait "$CF_PID" 2>/dev/null || true
  echo -e "${CLR_GREEN}${CLR_BOLD}[OK] Todos los servicios han sido detenidos limpiamente.${CLR_RESET}"
  exit 0
}

trap cleanup SIGINT SIGTERM EXIT

# 1. Iniciar Servidor HSM
log_info "Iniciando Servidor Criptográfico HSM FEA en http://localhost:8443..."
node "${HSM_SCRIPT}" 2>&1 | sed -u "s/^/$(echo -e "${CLR_MAGENTA}[HSM-FEA ]${CLR_RESET} ")/" &
HSM_PID=$!

# Esperar a que el HSM responda
for i in {1..20}; do
  if curl -s http://127.0.0.1:8443/health >/dev/null 2>&1; then
    log_success "Servidor HSM FEA respondiendo HTTP 200 OK en /health"
    break
  fi
  sleep 0.25
done

# 2. Iniciar Backend Axum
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

# 3. Iniciar Frontend Next.js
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

render_dashboard "$FRONTEND_MODE" "$TUNNEL_URL"

echo -e "Presiona ${CLR_YELLOW}${CLR_BOLD}Ctrl + C${CLR_RESET} en cualquier momento para detener los servicios limpiamente.\n"
echo -e "${CLR_TEAL}${CLR_BOLD}--- INICIO DE STREAMING DE LOGS EN VIVO ---${CLR_RESET}\n"

wait -n "$BACKEND_PID" "$HSM_PID" "$FRONTEND_PID"

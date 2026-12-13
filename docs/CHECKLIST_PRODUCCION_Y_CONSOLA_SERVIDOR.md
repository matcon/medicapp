# Guía Operacional de Producción, Consola de Logs en Vivo y Checklist Pre-Salida — MedicApp (IACHI SpA)

> **Ámbito**: Operación de la imagen Podman unificada (`localhost/medicapp-app:1.0.0`) y del stack endurecido Multi-Contenedor (`infra/podman/compose.yaml` + Systemd Quadlets) en servidores Linux (OCI `sa-santiago-1`, AlmaLinux/Rocky 9, Debian 12 o Ubuntu 24.04).

---

## 1. Consola de Producción con Logs en Vivo (Terminal / SSH)

El lanzador `scripts/podman_server_up.sh` (incluido también en la carpeta portable `Despliegue_Podman_Produccion/`) soporta tres modos de operación sin compilar Rust ni Node.js en el servidor destino:

| Modo | Comando desde el repositorio | Comando desde carpeta portable | Comportamiento |
| :--- | :--- | :--- | :--- |
| **Segundo plano (Daemon)** | `make server-up` o `./scripts/podman_server_up.sh` | `./podman_server_up.sh` | Importa `.oci.tar.zst` si falta, genera `.env.production` con secretos fuertes, levanta los 4 contenedores y espera `/health/readiness` (`HTTP 200`). |
| **Consola de Logs en Vivo** | `make server-console` o `./scripts/podman_server_up.sh --logs` | `./podman_server_up.sh --logs` | Muestra el tablero de estado/URLs y transmite en tiempo real con prefijos de color: `[APP/RUST/HSM]`, `[CADDY/EDGE]`, `[POSTGRES]` y `[REDIS]`. |
| **Tablero 2×2 en `tmux`** | `make server-tmux` o `./scripts/podman_server_up.sh --tmux` | `./podman_server_up.sh --tmux` | Abre 4 paneles simultáneos vía SSH: App/Rust/HSM, Caddy Edge, PostgreSQL y Monitor vivo cada 3s (`podman ps`, `/health/readiness` y consumo RAM RSS `/metrics`). |

### Seguridad de Operación al Salir del Visor
* En modo `--logs`, presionar **`Ctrl+C`** cierra únicamente el streaming de logs en pantalla; **los contenedores de producción siguen activos en segundo plano**.
* En modo `--tmux`, presionar **`Ctrl+b d`** desconecta la sesión SSH manteniendo el tablero vivo (`tmux attach -t medicapp-prod` para volver).
* Para detener explícitamente el stack manteniendo los volúmenes de PostgreSQL y Redis:
  ```bash
  make server-down
  # o en servidor portable:
  podman-compose -f compose.server.yaml --env-file .env.production down
  ```

---

## 2. Qué se Configura Automáticamente vs. Qué Debes Configurar Aparte

### 2.1 Resuelto automáticamente por el kit Podman
* Creación de credenciales aleatorias seguras (`openssl rand`) en `.env.production` (`chmod 600`).
* Ejecución automática e idempotente de las **7 migraciones SQL** (`001` a `007`, 12 tablas 3NF, índices parciales `uq_active_provider_slot` / `uq_active_patient_slot`, 5 roles RBAC y triggers de inmutabilidad `SQLSTATE P0001`).
* Enrutamiento directo en Caddy (`/ws/*`, `/api/*`, `/health/*` hacia Axum `:3000`; Web/PWA hacia Next.js `:3001`; bloqueo `HTTP 403` público sobre `/metrics`).
* Motor HSM RSA-2048 embebido en `127.0.0.1:8443` y telemetría Prometheus (`/metrics` interno con `process_resident_memory_bytes`, `http_requests_total` e histogramas de latencia).

### 2.2 Checklist Obligatorio de Configuración Externa para Producción Real

Antes de abrir la plataforma a pacientes reales, el administrador de infraestructura debe completar los siguientes 6 bloques:

#### Bloque 1 — Dominio DNS, Puertos 80/443 y HTTPS Automático (TLS 1.3)
1. Crear registro DNS `A` apuntando tu dominio (ej. `medicapp.iachi.cl`) hacia la IP pública del servidor (opcionalmente detrás de Cloudflare Pro).
2. Permitir que Podman Rootless publique los puertos privilegiados `80` y `443` (una sola vez por host):
   ```bash
   sudo sysctl -w net.ipv4.ip_unprivileged_port_start=80
   echo "net.ipv4.ip_unprivileged_port_start=80" | sudo tee /etc/sysctl.d/99-podman-ports.conf
   ```
3. Editar `.env.production` y reiniciar con `./podman_server_up.sh`:
   ```env
   APP_DOMAIN=medicapp.iachi.cl
   ACME_EMAIL=arquitectura@iachi.cl
   HTTP_PORT=80
   HTTPS_PORT=443
   APP_PUBLIC_BASE_URL=https://medicapp.iachi.cl
   CORS_ALLOWED_ORIGINS=https://medicapp.iachi.cl
   ```
   Caddy emitirá y renovará automáticamente el certificado TLS 1.3 vía Let's Encrypt.

#### Bloque 2 — Firewall del Sistema y Reglas de Seguridad Cloud (OCI / VPS)
* **Puertos públicos a abrir**:
  * `80/tcp`, `443/tcp`, `443/udp` → Caddy Edge (HTTPS / HTTP/3 / WSS).
  * `3478/tcp`, `3478/udp`, `49152-49500/udp` → solo si despliegas **Coturn STUN/TURN** para videoconsultas tras redes corporativas o 4G/CGNAT estricto.
* **Puertos que NUNCA deben exponerse a Internet**: `3000`, `3001`, `5432`, `6379`, `8443`, `9000`, `9090`.
* Ejemplo en AlmaLinux / Rocky Linux 9 (`firewalld`):
  ```bash
  sudo firewall-cmd --permanent --add-service=http --add-service=https
  sudo firewall-cmd --permanent --add-port=443/udp
  sudo firewall-cmd --permanent --add-port=3478/tcp --add-port=3478/udp --add-port=49152-49500/udp
  sudo firewall-cmd --reload
  ```

#### Bloque 3 — Persistencia de Llaves Criptográficas y Custodia WORM Real (D.S. 41)
1. **Llaves JWT RS256 persistentes**: en el kit rápido se autogeneran en `/tmp/medicapp-keys` al crear el contenedor. Para evitar cierre de sesiones al actualizar la imagen, genera el par en el host y móntalo en solo lectura:
   ```bash
   mkdir -p ~/medicapp-secrets && chmod 700 ~/medicapp-secrets
   openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out ~/medicapp-secrets/jwt_rs256_private.pem
   openssl rsa -pubout -in ~/medicapp-secrets/jwt_rs256_private.pem -out ~/medicapp-secrets/jwt_rs256_public.pem
   chmod 600 ~/medicapp-secrets/jwt_rs256_private.pem
   ```
2. **Respaldo de `CLINICAL_ENC_KEY_HEX`**: guarda esta clave de 256 bits en un gestor de secretos externo (OCI Vault / Bitwarden / KeePassXC cifrado). Sin ella no es posible descifrar las fichas clínicas `AES-256-GCM`.
3. **MinIO S3 WORM real (15 años — 5.475 días)**: el kit simplificado de 4 contenedores usa `MINIO_SIMULATION_MODE=true`. Para cumplimiento legal efectivo en disco del D.S. 41, utiliza el stack completo `infra/podman/compose.yaml` (que incluye `minio` + `minio-worm-init` con `COMPLIANCE 5475d`, `coturn`, `prometheus`, `grafana` y `caddy` con Coraza WAF OWASP CRS v4) configurando `MINIO_SIMULATION_MODE=false`.

#### Bloque 4 — Credenciales de Integraciones Comerciales y Estatales
| Servicio | Variables en `.env.production` | Requisito externo |
| :--- | :--- | :--- |
| **Flow / Webpay Plus** | `FLOW_SIMULATION_MODE=false`, `FLOW_API_URL=https://www.flow.cl/api`, `FLOW_API_KEY`, `FLOW_SECRET_KEY` | Contrato comercio activo en Flow.cl / Transbank. |
| **HSM FEA (Ley 19.799)** | `HSM_FEA_SIMULATION_MODE=false`, `HSM_FEA_ENDPOINT`, `HSM_FEA_CERT_SERIAL` | Convenio y certificado mTLS con prestador acreditado (e-certchile / Acepta). |
| **ClaveÚnica (OIDC 1.0)** | `CLAVEUNICA_CLIENT_ID`, `CLAVEUNICA_CLIENT_SECRET`, `CLAVEUNICA_REDIRECT_URI` | Registro de institución en Secretaría de Gobierno Digital. |
| **Coturn STUN/TURN** | `COTURN_STUN_URL`, `COTURN_TURN_URL`, `COTURN_SHARED_SECRET` | Coincidir `static-auth-secret` en `infra/coturn/turnserver.conf` con `COTURN_SHARED_SECRET` (firma `HMAC-SHA1`). |
| **RNPI Live** | `RNPI_REGISTRY_ENDPOINT` | Acceso API institucional a la Superintendencia de Salud. |

#### Bloque 5 — Arranque Automático tras Reinicio (Systemd Rootless)
1. Habilitar `linger` para el usuario rootless (evita que los contenedores mueran al cerrar la sesión SSH):
   ```bash
   loginctl enable-linger "$USER"
   ```
2. Para reinicio automático gestionado por `systemd` en servidores dedicados, instalar los archivos de `infra/quadlets/` en `~/.config/containers/systemd/` y ejecutar:
   ```bash
   systemctl --user daemon-reload
   systemctl --user enable --now medicapp-postgres.service medicapp-redis.service medicapp-minio.service medicapp-backend.service medicapp-frontend.service medicapp-caddy.service medicapp-coturn.service
   ```

#### Bloque 6 — Respaldos Automatizados (DRP) y Seguridad de Cuentas
1. **Respaldo diario cifrado de PostgreSQL** (ejemplo para `crontab -e` a las 03:00 AM):
   ```cron
   0 3 * * * podman exec medicapp-prod-postgres pg_dump -U medicapp medicapp | gzip | gpg --batch --yes --symmetric --cipher-algo AES256 --passphrase-file ~/.medicapp_backup_pass > ~/backups/medicapp_$(date +\%F).sql.gz.gpg
   ```
   Sincronizar `~/backups/` hacia almacenamiento externo (OCI Object Storage / S3) y verificar mensualmente una restauración de prueba.
2. **Higiene de credenciales antes del Go-Live**:
   * Reemplazar o desactivar los usuarios semilla con clave `MedicApp2026!`.
   * Activar **2FA TOTP** obligatorio (`POST /api/v1/auth/totp/setup`) en todas las cuentas `DOCTOR` y `ADMIN`.
   * Confirmar que `NEXT_PUBLIC_DEMO_FALLBACK=false` esté activo en el entorno de producción.

---

## 3. Verificación Rápida Post-Despliegue

```bash
# 1. Estado de contenedores y salud de BD/Redis
podman ps --filter "name=medicapp"
curl -s http://127.0.0.1:8080/health/readiness

# 2. Confirmar bloqueo externo de /metrics (debe retornar 403)
curl -s -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:8080/metrics

# 3. Inspeccionar métricas internas Prometheus (RSS RAM e histogramas)
podman exec medicapp-app curl --noproxy '*' -s http://127.0.0.1:3000/metrics
```

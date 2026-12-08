# Guía de Despliegue Rápido en Servidor con Imagen Podman (`medicapp-app:1.0.0`)

Esta guía describe los tres métodos oficiales para desplegar **MedicApp (IACHI SpA)** en cualquier servidor Linux (Oracle Cloud Infrastructure `sa-santiago-1`, VPS Ubuntu/Debian o Rocky/AlmaLinux 9) utilizando **Podman Rootless**.

---

## 1. Arquitectura de la Imagen Unificada (`localhost/medicapp-app:1.0.0`)

Para simplificar al máximo la puesta en marcha en servidores productivos o de demostración sin compilar Rust ni Node.js en el servidor destino, el proyecto provee [`infra/dockerfiles/Containerfile.app`](../infra/dockerfiles/Containerfile.app):

- **Multi-stage portable (`rust:1-slim-bookworm` + `node:20-bookworm-slim`)**: binario Rust release optimizado (`medicapp-backend`, puerto interno `127.0.0.1:3000`) y portal Next.js 14 standalone (`0.0.0.0:3001`) en un solo contenedor **non-root UID 1001**.
- **Enrutamiento unificado sin CORS**: los `rewrites` de Next.js encaminan `/api/*`, `/ws/*` y `/health/*` directamente al backend Rust interno sobre `127.0.0.1:3000`.
- **Migraciones y llaves automáticas**: al arrancar ejecuta automáticamente las 7 migraciones PostgreSQL (`001..007`, 12 tablas en 3NF + triggers WORM `P0001`) y genera un par RSA-2048 JWT si no se montan claves externas.
- **Healthcheck nativo**: sonda HTTP en `http://127.0.0.1:3001/health/readiness` validando conectividad real con PostgreSQL 15 y Redis 7.

---

## 2. Método A — Despliegue sin Compilar en el Servidor (Paquete Portable `.tar.zst`)

Ideal cuando ya construiste la imagen en tu equipo y quieres subirla a un servidor VPS/OCI en menos de 1 minuto.

### Paso 1: Construir y exportar en tu máquina local
```bash
make podman-export
# Genera la carpeta dist_podman/ (o Despliegue_Podman_Produccion/) con:
#   - medicapp-app-1.0.0.oci.tar.zst
#   - compose.server.yaml
#   - Caddyfile.standalone
#   - podman_server_up.sh
```

### Paso 2: Subir al servidor Linux y levantar en 1 comando
```bash
# 1. Instalar dependencias mínimas en el servidor destino (solo la primera vez)
# Rocky / AlmaLinux 9:
sudo dnf install -y podman podman-compose zstd openssl curl
# Ubuntu / Debian:
# sudo apt update && sudo apt install -y podman podman-compose zstd openssl curl

# 2. Copiar el paquete al servidor
scp -r dist_podman usuario@IP_DEL_SERVIDOR:~/medicapp-prod

# 3. Ingresar por SSH y levantar
ssh usuario@IP_DEL_SERVIDOR
cd ~/medicapp-prod
./podman_server_up.sh
```

El script `podman_server_up.sh`:
1. Importa automáticamente la imagen `medicapp-app-1.0.0.oci.tar.zst` en Podman (`podman load`).
2. Crea `.env.production` (permisos `600`) con contraseñas aleatorias de PostgreSQL/Redis y clave `AES-256-GCM` de 64 caracteres hexadecimales.
3. Levanta `postgres:15.4-alpine`, `redis:7.2-alpine`, `medicapp-app:1.0.0` y `caddy:2.7-alpine` y espera hasta confirmar `/health/readiness == 200 OK`.

---

## 3. Método B — Construir Directamente en el Servidor desde Git

```bash
git clone <URL_REPOSITORIO> medicapp_sdd
cd medicapp_sdd
make podman-build
make server-up
```

---

## 4. Activar HTTPS Automático con Dominio Real (Let's Encrypt TLS 1.3)

Por defecto, `Caddyfile.standalone` escucha en el puerto `8080` (`HTTP_PORT=8080`, `APP_DOMAIN=:80`) para operar inmediatamente por IP o detrás de un túnel Cloudflare.

Si cuentas con un dominio apuntando a la IP pública del servidor (por ejemplo `medicapp.iachi.cl`), edita `.env.production`:

```dotenv
APP_DOMAIN=medicapp.iachi.cl
ACME_EMAIL=arquitectura@iachi.cl
APP_PUBLIC_BASE_URL=https://medicapp.iachi.cl
CORS_ALLOWED_ORIGINS=https://medicapp.iachi.cl
HTTP_PORT=80
HTTPS_PORT=443
```

En Linux rootless, habilita puertos privilegiados (`80`/`443`) para el usuario sin root y reinicia:
```bash
echo "net.ipv4.ip_unprivileged_port_start=80" | sudo tee /etc/sysctl.d/99-podman-ports.conf
sudo sysctl --system
./podman_server_up.sh
```

---

## 5. Comandos Operacionales de Día 2

| Acción | Comando |
|---|---|
| Ver estado de contenedores | `podman ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"` |
| Ver logs en tiempo real | `make server-logs` (o `podman logs -f medicapp-app`) |
| Verificar salud completa | `curl -s http://127.0.0.1:8080/health/readiness` |
| Respaldo lógico PostgreSQL | `podman exec medicapp-prod-postgres pg_dump -U medicapp medicapp \| gzip > backup_$(date +%F).sql.gz` |
| Detener sin borrar datos | `make server-down` |
| Despliegue endurecido 9 Quadlets | Ver sección 3.3 de [`README.md`](../README.md) (`infra/quadlets/*.container`) |

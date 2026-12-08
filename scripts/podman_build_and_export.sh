#!/usr/bin/env bash
# =============================================================================
# MedicApp (IACHI SpA) — Constructor y Exportador de Imagen Podman para Servidor
# Genera la imagen OCI localhost/medicapp-app:1.0.0 y un paquete portable .tar.zst
# listo para copiar por scp/rsync a cualquier servidor Linux y levantar en 1 paso.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
IMAGE_TAG="${IMAGE_TAG:-localhost/medicapp-app:1.0.0}"
EXPORT_DIR="${EXPORT_DIR:-${ROOT_DIR}/dist_podman}"

echo "[MEDICAPP] Construyendo imagen unificada Podman: ${IMAGE_TAG}"
cd "${ROOT_DIR}"

BUILD_ARGS=(
  --network=host
  --format oci
  -f infra/dockerfiles/Containerfile.app
  -t "${IMAGE_TAG}"
)

# Compatibilidad automática con proxies TLS corporativos/académicos (sin incrustar CA en runtime)
if [[ -n "${SSL_CERT_FILE:-}" && -f "${SSL_CERT_FILE}" ]]; then
  BUILD_ARGS+=(
    -v "${SSL_CERT_FILE}:/tmp/host_proxy_ca.pem:ro"
    --build-arg "SSL_CERT_FILE=/tmp/host_proxy_ca.pem"
    --build-arg "CARGO_HTTP_CAINFO=/tmp/host_proxy_ca.pem"
    --build-arg "NODE_EXTRA_CA_CERTS=/tmp/host_proxy_ca.pem"
    --build-arg "npm_config_cafile=/tmp/host_proxy_ca.pem"
  )
fi

# Reutilizar caché de crates Cargo del host en modo overlay efímero si existe
if [[ -d "${HOME}/.cargo/registry" ]]; then
  BUILD_ARGS+=(-v "${HOME}/.cargo/registry:/usr/local/cargo/registry:O")
fi

podman build "${BUILD_ARGS[@]}" .

echo "[MEDICAPP] Imagen construida exitosamente:"
podman images "${IMAGE_TAG}"

if [[ "${SKIP_EXPORT:-false}" == "true" ]]; then
  exit 0
fi

mkdir -p "${EXPORT_DIR}"
ARCHIVE_PATH="${EXPORT_DIR}/medicapp-app-1.0.0.oci.tar.zst"

echo "[MEDICAPP] Exportando imagen comprimida a ${ARCHIVE_PATH}..."
if command -v zstd >/dev/null 2>&1; then
  podman save "${IMAGE_TAG}" | zstd -T0 -9 -f -o "${ARCHIVE_PATH}"
else
  ARCHIVE_PATH="${EXPORT_DIR}/medicapp-app-1.0.0.oci.tar.gz"
  podman save "${IMAGE_TAG}" | gzip -9 > "${ARCHIVE_PATH}"
fi

cp infra/podman/compose.server.yaml "${EXPORT_DIR}/compose.server.yaml"
cp infra/caddy/Caddyfile.standalone "${EXPORT_DIR}/Caddyfile.standalone"
cp scripts/podman_server_up.sh "${EXPORT_DIR}/podman_server_up.sh"
chmod +x "${EXPORT_DIR}/podman_server_up.sh"

cat > "${EXPORT_DIR}/INSTRUCCIONES_RAPIDAS_SERVIDOR.md" <<'EOF'
# Despliegue Rápido de MedicApp en Servidor Linux (Podman)

Esta carpeta contiene todo lo necesario para poner en marcha **MedicApp** en un servidor Linux sin instalar Rust ni Node.js y sin compilar nada en el servidor.

## 1. Requisitos en el Servidor Destino (Ubuntu / Debian / Rocky / AlmaLinux 9)
```bash
# En Rocky / AlmaLinux 9:
sudo dnf install -y podman podman-compose zstd openssl curl

# En Ubuntu / Debian:
sudo apt update && sudo apt install -y podman podman-compose zstd openssl curl
```

## 2. Subir esta carpeta al servidor y levantar en 1 comando
```bash
scp -r Despliegue_Podman_Produccion usuario@IP_DEL_SERVIDOR:~/medicapp-prod
ssh usuario@IP_DEL_SERVIDOR
cd ~/medicapp-prod
./podman_server_up.sh
```

## 3. Activar HTTPS Automático con Dominio Propio (Opcional)
Edite `.env.production` generado automáticamente:
```dotenv
APP_DOMAIN=medicapp.tudominio.cl
APP_PUBLIC_BASE_URL=https://medicapp.tudominio.cl
HTTP_PORT=80
HTTPS_PORT=443
```
Y reinicie el servicio:
```bash
./podman_server_up.sh
```
EOF

ls -lh "${EXPORT_DIR}"
echo "[MEDICAPP][OK] Paquete portable listo en: ${EXPORT_DIR}"

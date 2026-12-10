# syntax=docker/dockerfile:1.7
# =============================================================================
# MedicApp Platform All-in-One — Imagen Podman Unificada para Servidor Linux
# Combina: Backend Rust Axum/Tokio (:3000) + Frontend Next.js 14 Standalone (:3001)
# Ejecución Non-Root UID 1001 · Portable a OCI, Rocky/AlmaLinux 9, Debian y Ubuntu
# =============================================================================

# --- Stage 1: Compilación Release del Backend Rust (glibc Bookworm portable) ---
FROM docker.io/library/rust:1-slim-bookworm AS rust-builder

WORKDIR /build

RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config \
    libssl-dev \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY backend/Cargo.toml backend/Cargo.lock* ./
COPY backend/crates ./crates
COPY backend/migrations ./migrations

ENV SQLX_OFFLINE=true
ENV RUSTFLAGS="-C target-cpu=generic"
ARG SSL_CERT_FILE=""
ARG CARGO_HTTP_CAINFO=""

RUN cargo build --release --bin medicapp_server \
    && strip target/release/medicapp_server \
    && cp target/release/medicapp_server /usr/local/bin/medicapp-backend \
    && chmod 0555 /usr/local/bin/medicapp-backend

# --- Stage 2: Compilación Standalone del Frontend Next.js 14 ---
FROM docker.io/library/node:20-bookworm-slim AS web-builder

WORKDIR /web

ARG SSL_CERT_FILE=""
ARG NODE_EXTRA_CA_CERTS=""
ARG npm_config_cafile=""

COPY frontend/package.json frontend/package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY frontend/ ./

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
# Rewrites internos apuntando al proceso Rust local dentro del mismo contenedor
ENV BACKEND_INTERNAL_URL=http://127.0.0.1:3000
ENV NEXT_PUBLIC_DEMO_FALLBACK=false

RUN npm run build

# --- Stage 3: Runtime Unificado Endurecido (Non-Root UID 1001) ---
FROM docker.io/library/node:20-bookworm-slim AS runtime

LABEL org.opencontainers.image.title="medicapp-app" \
      org.opencontainers.image.vendor="IACHI SpA (Región de Ñuble, Chile)" \
      org.opencontainers.image.description="Plataforma Unificada MedicApp (Rust Axum + Next.js 14 Standalone) lista para servidor Podman" \
      org.opencontainers.image.version="1.0.0"

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    openssl \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 1001 medicapp \
    && useradd --system --uid 1001 --gid 1001 --home-dir /app --shell /usr/sbin/nologin medicapp

WORKDIR /app

COPY --from=rust-builder /usr/local/bin/medicapp-backend /usr/local/bin/medicapp-backend
COPY --from=rust-builder --chown=1001:1001 /build/migrations /app/migrations
COPY --from=web-builder --chown=1001:1001 /web/public /app/public
COPY --from=web-builder --chown=1001:1001 /web/.next/standalone /app
COPY --from=web-builder --chown=1001:1001 /web/.next/static /app/.next/static
COPY --chown=1001:1001 infra/hsm_simulator/server.js /app/hsm/server.js
COPY --chown=1001:1001 infra/dockerfiles/entrypoint-allinone.sh /usr/local/bin/entrypoint-allinone.sh

RUN chmod 0555 /usr/local/bin/medicapp-backend /usr/local/bin/entrypoint-allinone.sh /app/hsm/server.js

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3001 \
    SERVER_HOST=0.0.0.0 \
    SERVER_PORT=3000 \
    HSM_FEA_ENDPOINT=http://127.0.0.1:8443/api/v1/sign \
    HSM_FEA_SIMULATION_MODE=false \
    RUST_LOG=info,medicapp_api=info,sqlx=warn

EXPOSE 3001 3000

USER 1001:1001

HEALTHCHECK --interval=15s --timeout=5s --start-period=25s --retries=3 \
  CMD curl --noproxy '*' -sf http://127.0.0.1:3000/health/readiness >/dev/null || exit 1

ENTRYPOINT ["/usr/local/bin/entrypoint-allinone.sh"]

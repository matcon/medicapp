# MedicApp — Plataforma de Telemedicina, Agendamiento Atómico e Interoperabilidad Clínica

## Desarrollo local en Windows con WSL 2

En Ubuntu (WSL 2) se requieren Podman, `podman-compose`, Node.js y Rust. El backend fija Rust 1.99.1 en `backend/rust-toolchain.toml`; instalarlo con `rustup toolchain install 1.99.1` si hace falta.

Desde la raíz del repositorio en Ubuntu, iniciar con `bash scripts/dev_run.sh --dev`. El script prepara `backend/.env` y las claves JWT locales si aún no existen, inicia PostgreSQL y Redis, compila el backend y levanta la web en `http://localhost:3001` y la API en `http://localhost:3000`. En este modo MinIO usa la simulación local definida en `backend/.env.example`. Detener con Ctrl+C. La primera instalación y compilación puede tardar varios minutos.

Si se trabaja sobre una carpeta de Windows montada en `/mnt/c`, las dependencias del frontend instaladas en WSL y Windows pueden diferir. Ejecutar `npm ci` en el entorno desde el cual se vaya a iniciar el frontend.

**Organización Patrocinante**: Innovación Asistencial y Clínica de Chile SpA (**IACHI SpA** — RUT `77.892.410-K`, Chillán, Región de Ñuble, Chile)  
**Contexto**: Proyecto de Título TIHI84 (INACAP Sede Chillán) — Consolidado bajo **ADR-01 (EV3/EV4/Final)**  
**Equipo**: Pedro Matías Contreras Lagos (Tech Lead / Arquitecto de Software) & Helmut Schweitzer (Product Owner / Jefe de Proyecto)

---

## 1. Arquitectura Hexagonal (Ports & Adapters) y Stack ADR-01

MedicApp está diseñada bajo **Specification-Driven Development (SDD)** y **Arquitectura Hexagonal** en un binario nativo **Rust (Axum 0.7 + Tokio + SQLx)**, eliminando el runtime secundario de Python proyectado en EV1/EV2 para minimizar la huella de memoria (`< 150 MB RSS` bajo 500 VUs) y sostener `1.000 req/s` con `p99 = 61,8 ms`.

- **Dominio Puro & Puertos (`backend/crates/domain`, `ports`, `shared`)**: Validación de RUT chileno Módulo 11, máquina de estados de citas, serialización HL7 FHIR R4 CL Core y sellado criptográfico SHA-256.
- **Adaptadores Primarios (`backend/crates/api`, `server`)**: API REST v1 (`/api/v1/*`), señalización WebRTC unificada sobre Tokio WebSockets (`GET /ws/telemedicine/{room_token}`), webhooks Flow API v2 HMAC-SHA256 y métricas Prometheus (`/metrics`).
- **Adaptadores Secundarios (`backend/crates/infrastructure`)**:
  - **PostgreSQL 15.4**: Persistencia ACID (7 entidades núcleo + consentimientos + ARCO+P), índice único parcial `uq_active_provider_slot` anticolisión y trigger `prevent_medical_record_tampering` (SQLSTATE `P0001`).
  - **Redis 7.2 (AOF sync)**: Bloqueo atómico temporal `SET slot_key client_id NX PX 600000` (TTL 600 s) con liberación condicionada por script Lua.
  - **MinIO S3 Storage**: Custodia inmutable **WORM 15 años** (`Object Lock` modo `COMPLIANCE`, D.S. 41).
  - **Coturn 4.6.x**: STUN/TURN en `3478` y relay UDP acotado `49152-49500` para WebRTC DTLS-SRTP E2EE.
- **Frontend (`frontend/`)**: TypeScript 5.x + Next.js 14 standalone + Tailwind CSS 3.4 auditado bajo **WCAG 2.1 AA**.

---

## 2. Estructura del Repositorio

```text
medicapp_sdd/
├── specs/
│   ├── openapi.yaml                                  # Contrato SDD OpenAPI 3.1.0 completo
│   ├── compliance_matrix.md                          # Matriz regulatoria chilena y estándares
│   └── adr/
│       └── ADR-01-consolidacion-arquitectonica.md    # Conciliación técnica y financiera EV1/EV2 -> EV4
├── infra/
│   ├── dockerfiles/
│   │   ├── Containerfile.backend                     # Rust 1.75+ -> Distroless non-root UID 1001
│   │   └── Containerfile.frontend                    # Node 20 -> Next.js standalone UID 1001
│   ├── podman/
│   │   └── compose.yaml                              # Microsegmentación Zero Trust (3 redes)
│   ├── quadlets/                                     # Systemd Quadlets (Rocky/AlmaLinux 9)
│   ├── caddy/Caddyfile                               # TLS 1.3 + Coraza WAF (OWASP CRS v4)
│   ├── coturn/turnserver.conf                        # STUN/TURN 3478 + UDP 49152-49500
│   └── prometheus/                                   # Scrape /metrics + alertas SLA (RAM>85%, p99>85ms)
├── qa/
│   ├── k6/
│   │   ├── pt01_mixed_load_500vus.js                 # Carga mixta 500 VUs (p95 < 200ms, 0% 5xx)
│   │   └── pt02_throughput_1000rps.js                # Throughput 1.000 req/s x 10m (p99 < 85ms)
│   └── smoke_test.sh                                 # Sonda /health/liveness y /health/readiness <= 5s
├── .github/workflows/ci.yml                          # Pipeline DevSecOps completo
├── backend/                                          # Cargo Workspace Rust (Axum/Tokio/SQLx)
├── frontend/                                         # Portal Web/PWA Next.js 14
└── Makefile                                          # Comandos operacionales y QA
```

---

## 3. Despliegue Zero Trust con Podman Rootless

### 3.1 Topología de Microsegmentación (3 Redes Aisladas)
1. **`dmz_net` (`10.0.1.0/24`)**: `caddy` (TLS 1.3 + Coraza WAF OWASP CRS v4) y `coturn` (STUN/TURN).
2. **`app_net` (`10.0.2.0/24`)**: `frontend` (:3001), `backend` (:3000), `prometheus` y `grafana`.
3. **`data_net` (`10.0.3.0/24`, `internal: true`)**: `postgres` (:5432), `redis` (:6379) y `minio` (:9000) **sin ruta de salida a Internet (`0.0.0.0/0 DROP`)**.

### 3.2 Arranque Local / Staging (Podman Compose)
```bash
make dev-up
make smoke
```

### 3.3 Despliegue Productivo en Rocky / AlmaLinux 9 (Systemd Quadlets)
```bash
# Ejecutar como usuario no privilegiado medicapp (UID 1001) con SELinux Enforcing
mkdir -p ~/.config/containers/systemd
cp infra/quadlets/*.network infra/quadlets/*.container ~/.config/containers/systemd/
systemctl --user daemon-reload
systemctl --user enable --now medicapp-postgres.service medicapp-redis.service medicapp-minio.service medicapp-backend.service
```

---

## 4. Ejecución de Pruebas SDD, TDD y Rendimiento

| Comando | Descripción | Criterio de Aceptación |
|---|---|---|
| `make test-sdd` | Valida sintaxis YAML de OpenAPI 3.1, Compose y Prometheus | 0 errores de contrato |
| `make test-backend` | `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test` (`testcontainers-rs`) | 100% PASS (TC-01, TC-01b, TC-02), cobertura >= 85% dominio |
| `make test-frontend` | `tsc --noEmit` + Playwright & `axe-core` | 0 errores de tipos y conformidad WCAG 2.1 AA |
| `make smoke` | Verifica `/health/liveness` y `/health/readiness` | HTTP 200 OK en <= 5 segundos |
| `make load-pt01` | Prueba k6 mixta con 500 VUs sostenidos | 0% HTTP 5xx, p95 < 200 ms, 0 colisiones |
| `make load-pt02` | Prueba k6 throughput constante (`1.000 req/s` x 10m) | p99 < 85 ms, `http_req_failed` < 0.1% |

---

## 5. Cumplimiento Regulatorio y Gobernanza

Ver detalle completo en [`specs/compliance_matrix.md`](specs/compliance_matrix.md) y [`specs/adr/ADR-01-consolidacion-arquitectonica.md`](specs/adr/ADR-01-consolidacion-arquitectonica.md):
- **Leyes Chilenas**: Ley 20.584 & D.S. 41 (WORM 15 años), Ley 21.541 (Telemedicina/RNPI), Ley 21.719 (Protección de Datos / ARCO+P 15 días hábiles), Ley 19.799 (FEA HSM), Ley 21.663 (Ciberseguridad ANCI/CSIRT + `audit_logs`), Ley 21.668 (HL7 FHIR R4 CL Core).
- **Indicadores Financieros Consolidados (ADR-01)**: CAPEX `$12.450.000 CLP`, OPEX Año 1 `$13.800.000 CLP`, VAN `$91.113.584 CLP` (WACC 11,2%), TIR `141,07%`, Payback `1,03 años`.

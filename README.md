# MedicApp — Plataforma de Telemedicina, Agendamiento Atómico e Interoperabilidad Clínica

**Organización Patrocinante**: Innovación Asistencial y Clínica de Chile SpA (**IACHI SpA** — empresa en proceso de conformación, Chillán, Región de Ñuble, Chile)  
**Contexto**: Proyecto de Título TIHI84 (INACAP Sede Chillán) — Consolidado bajo **ADR-01 (EV3/EV4/Final)**  
**Equipo**: Pedro Matías Contreras Lagos (Tech Lead / Arquitecto de Software) & Helmut Schweitzer (Product Owner / Jefe de Proyecto)

---

## 1. Arquitectura Hexagonal (Ports & Adapters) y Stack ADR-01

MedicApp está diseñada bajo **Specification-Driven Development (SDD)** y **Arquitectura Hexagonal** en un binario nativo **Rust (Axum 0.7 + Tokio + SQLx)**, eliminando el runtime secundario de Python proyectado en EV1/EV2 para minimizar la huella de memoria (`< 150 MB RSS` bajo 500 VUs) y sostener `1.000 req/s` con `p99 = 61,8 ms`.

- **Dominio Puro & Puertos (`backend/crates/domain`, `ports`, `shared`)**: Validación de RUT chileno Módulo 11, máquina de estados de citas, serialización HL7 FHIR R4 CL Core y sellado criptográfico SHA-256.
- **Adaptadores Primarios (`backend/crates/api`, `server`)**: API REST v1 (`/api/v1/*`), señalización WebRTC unificada sobre Tokio WebSockets (`GET /ws/telemedicine/{room_token}`), webhooks Flow API v2 HMAC-SHA256 y métricas Prometheus (`/metrics`).
- **Adaptadores Secundarios (`backend/crates/infrastructure`)**:
  - **PostgreSQL 15.4**: Persistencia ACID (12 tablas en 3NF, 5 roles RBAC incluyendo `PHARMACIST`, federación `claveunica_sub`, `provider_schedules` y `appointment_waitlist` Anti-NSP), índices únicos parciales `uq_active_provider_slot` y `uq_active_patient_slot` anticolisión, y triggers `prevent_medical_record_tampering` (`SQLSTATE P0001`).
  - **Redis 7.2 (AOF sync)**: Bloqueo atómico temporal `SET slot_key client_id NX PX 600000` (TTL 600 s) con liberación condicionada por script Lua.
  - **MinIO S3 Storage**: Custodia inmutable **WORM 15 años** (`Object Lock` modo `COMPLIANCE`, D.S. 41).
  - **Coturn 4.6.x**: STUN/TURN en `3478` y relay UDP acotado `49152-49500` para WebRTC DTLS-SRTP E2EE.
- **Frontend (`frontend/`)**: TypeScript 5.x + Next.js 14 standalone + Tailwind CSS 3.4 + **PWA rural offline-ready** (`manifest.webmanifest` + `sw.js`), **codificador QR ISO/IEC 18004** en TypeScript puro (`qrCore.mjs`) con Receta Oficial imprimible (D.S. 58) y portal comercial B2B `/planes` con calculadora ROI Anti-NSP, auditado bajo **WCAG 2.1 AA**.

---

## 2. Estructura del Repositorio

```text
medicapp_sdd/
├── database/
│   ├── README.md                                     # Guía relacional de 12 tablas 3NF y ejecución SQL
│   ├── 01_schema_consolidado_postgresql15.sql        # DDL consolidado (migraciones 001..007 + triggers P0001)
│   ├── 02_seed_datos_demo_nuble.sql                  # Seed idempotente de 5 roles RBAC, DEIS, RNPI y lista de espera
│   └── 03_verificacion_integridad_worm_y_rbac.sql    # Script SQL de verificación transaccional ACID/WORM
├── specs/
│   ├── openapi.yaml                                  # Contrato SDD OpenAPI 3.1.0 completo
│   ├── compliance_matrix.md                          # Matriz regulatoria chilena, SLAs y URLs BCN verificadas
│   ├── gobernanza_comercial/                         # Autoevaluación CENS, Contrato DPA Ley 21.719 y Piloto Ñuble
│   └── adr/
│       └── ADR-01-consolidacion-arquitectonica.md    # Conciliación técnica y financiera EV1/EV2 -> EV4
├── infra/
│   ├── dockerfiles/
│   │   ├── Containerfile.backend                     # Rust 1.75+ -> Distroless non-root UID 1001
│   │   └── Containerfile.frontend                    # Node 20 -> Next.js standalone UID 1001
│   ├── podman/
│   │   └── compose.yaml                              # Microsegmentación Zero Trust (3 redes)
│   ├── quadlets/                                     # 9 unidades Systemd Quadlets + 3 redes (OCI sa-santiago-1)
│   ├── caddy/Caddyfile                               # TLS 1.3 + Coraza WAF (OWASP CRS v4)
│   ├── coturn/turnserver.conf                        # STUN/TURN 3478 + UDP 49152-49500
│   ├── grafana/                                      # Provisioning declarativo y dashboard SLA-01/02/03
│   └── prometheus/                                   # Scrape /metrics + alertas SLA (RAM>85%, p99>85ms)
├── qa/
│   ├── k6/
│   │   ├── pt01_mixed_load_500vus.js                 # Carga mixta 500 VUs (p95 < 200ms, 0% 5xx)
│   │   └── pt02_throughput_1000rps.js                # Throughput 1.000 req/s x 10m (p99 < 85ms)
│   └── smoke_test.sh                                 # Sonda /health/liveness y /health/readiness <= 5s
├── .github/workflows/ci.yml                          # Pipeline DevSecOps completo
├── backend/                                          # Cargo Workspace Rust (Axum/Tokio/SQLx)
├── frontend/                                         # Portal Web/PWA Next.js 14
├── docs/
│   ├── GUIA_DESPLIEGUE_PODMAN_SERVIDOR.md            # Guía de imagen unificada Podman (.oci.tar.zst)
│   └── CHECKLIST_PRODUCCION_Y_CONSOLA_SERVIDOR.md    # Consola en vivo y checklist pre-salida a producción
├── start_local.sh                                    # Lanzador desarrollo local con logs en vivo
├── start_prod.sh                                     # Lanzador producción Podman (daemon / --logs / --tmux)
└── Makefile                                          # Comandos operacionales y QA
```

---

## 3. Despliegue Zero Trust con Podman Rootless

### 3.1 Topología de Microsegmentación (3 Redes Aisladas)
1. **`dmz_net` (`10.0.1.0/24`)**: `caddy` (TLS 1.3 + Coraza WAF OWASP CRS v4) y `coturn` (STUN/TURN).
2. **`app_net` (`10.0.2.0/24`)**: `frontend` (:3001), `backend` (:3000), `prometheus` y `grafana`.
3. **`data_net` (`10.0.3.0/24`, `internal: true`)**: `postgres` (:5432), `redis` (:6379) y `minio` (:9000) **sin ruta de salida a Internet (`0.0.0.0/0 DROP`)**.

### 3.2 Despliegue Rápido en Servidor con Imagen Podman Unificada (`medicapp-app:1.0.0`)

Para levantar MedicApp en cualquier servidor Linux (OCI `sa-santiago-1`, VPS Ubuntu/Debian o Rocky/AlmaLinux 9) en **1 solo comando**, utiliza la imagen unificada [`infra/dockerfiles/Containerfile.app`](infra/dockerfiles/Containerfile.app) y [`infra/podman/compose.server.yaml`](infra/podman/compose.server.yaml):

```bash
# Opción 1: Arranque directo en producción desde la raíz del repositorio
./start_prod.sh          # Levanta en segundo plano y verifica /health/readiness
./start_prod.sh --logs   # Levanta y muestra logs en vivo con colores (Ctrl+C sale sin detener)
./start_prod.sh --tmux   # Tablero 2x2 en tmux (App/HSM, Caddy, Postgres y Monitor RAM/Readiness)

# Equivalentes con Makefile:
make podman-build        # Construye localhost/medicapp-app:1.0.0
make server-up           # Segundo plano
make server-console      # Logs en vivo con colores
make server-tmux         # Consola 2x2 tmux

# Opción 2: Exportar paquete portable .oci.tar.zst para subir por scp a un servidor sin compilar
make podman-export
# Luego en el servidor destino: ./podman_server_up.sh --logs
```

> Ver guías detalladas paso a paso:
> - Despliegue Podman portable y HTTPS Let's Encrypt: [`docs/GUIA_DESPLIEGUE_PODMAN_SERVIDOR.md`](docs/GUIA_DESPLIEGUE_PODMAN_SERVIDOR.md)
> - Consola en vivo y checklist de configuración externa pre-salida (DNS, firewalld, llaves JWT, MinIO WORM, Flow/FEA/ClaveÚnica, Systemd y respaldos): [`docs/CHECKLIST_PRODUCCION_Y_CONSOLA_SERVIDOR.md`](docs/CHECKLIST_PRODUCCION_Y_CONSOLA_SERVIDOR.md)

### 3.2.1 Arranque Multi-Contenedor Local / Staging (Podman Compose Zero Trust)
```bash
make dev-up
make smoke
```

### 3.3 Despliegue Productivo en OCI `sa-santiago-1` — Rocky / AlmaLinux 9 (Systemd Quadlets)
```bash
# Ejecutar como usuario no privilegiado medicapp (UID 1001) con SELinux Enforcing
mkdir -p ~/.config/containers/systemd
cp infra/quadlets/*.network infra/quadlets/*.container ~/.config/containers/systemd/
systemctl --user daemon-reload
systemctl --user enable --now \
  medicapp-postgres.service medicapp-redis.service medicapp-minio.service \
  medicapp-backend.service medicapp-frontend.service medicapp-caddy.service medicapp-coturn.service
```

---

## 4. Ejecución de Pruebas SDD, TDD y Rendimiento

| Comando | Descripción | Criterio de Aceptación |
|---|---|---|
| `make test-sdd` | Valida sintaxis YAML de OpenAPI 3.1, Compose y Prometheus | 0 errores de contrato |
| `make test-backend` | `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test` (`TC-01`..`TC-08`) | 100% PASS (19 unitarios + 5 compliance + integración ACID), cobertura >= 85% dominio |
| `make test-frontend` | `tsc --noEmit` + Playwright & `axe-core` | 0 errores de tipos y conformidad WCAG 2.1 AA |
| `make smoke` | Verifica `/health/liveness` y `/health/readiness` | HTTP 200 OK en <= 5 segundos |
| `make load-pt01` | Prueba k6 mixta con 500 VUs sostenidos | 0% HTTP 5xx, p95 < 200 ms, 0 colisiones |
| `make load-pt02` | Prueba k6 throughput constante (`1.000 req/s` x 10m) | p99 < 85 ms, `http_req_failed` < 0.1% |

---

## 5. Cumplimiento Regulatorio y Gobernanza

Ver detalle completo en [`specs/compliance_matrix.md`](specs/compliance_matrix.md) y [`specs/adr/ADR-01-consolidacion-arquitectonica.md`](specs/adr/ADR-01-consolidacion-arquitectonica.md):
- **Leyes Chilenas**: Ley 20.584 & D.S. 41 (WORM 15 años), Ley 21.541 (Telemedicina/RNPI), Ley 21.719 (Protección de Datos / ARCO+P 15 días hábiles), Ley 19.799 (FEA HSM), Ley 21.663 (Ciberseguridad ANCI/CSIRT + `audit_logs`), Ley 21.668 (HL7 FHIR R4 CL Core).
- **Indicadores Financieros Consolidados (ADR-01)**: BAC PMBOK `$22.935.000 CLP`, CAPEX `$12.450.000 CLP`, OPEX Año 1 `$13.800.000 CLP` (`$1.150.000/mes`); **Flujo Económico Puro (WACC 11,2%)**: VAN `$92.810.811 CLP`, TIR `139,11%`, Payback `1,05 años`, B/C `8,45`; **Flujo Financiero Apalancado 40% (Ke 13,5%)**: VAN `$86.318.113 CLP`, TIR `196,57%`, Payback `0,73 años`.

### Cuentas Demo de Verificación (Contraseña común: `MedicApp2026!`)

| Rol RBAC | RUT | Nombre | Portal |
|---|---|---|---|
| `PATIENT` | `18.293.847-5` | Juan Pérez Morales (o ClaveÚnica OIDC) | `/login/paciente` |
| `DOCTOR` | `15.892.410-2` | Dr. Matías Contreras Lagos (`RNPI-778924`) | `/login/medico` |
| `RECEPTIONIST` | `16.901.234-5` | Sofía Morales Vera | `/login/recepcion` |
| `PHARMACIST` | `17.456.891-K` | Q.F. Valeria Riquelme Soto | `/login/farmacia` |
| `ADMIN` | `12.345.678-5` | Pedro M. Contreras Lagos (DPO) | `/login/admin` |

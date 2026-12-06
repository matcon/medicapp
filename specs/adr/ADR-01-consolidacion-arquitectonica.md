# ADR-01: Consolidación Arquitectónica y Conciliación Técnica-Financiera (EV1/EV2 -> EV3/EV4/Final)

- **Estado**: Aceptado e Implementado
- **Fecha**: Noviembre 2026
- **Autores**: Pedro Matías Contreras Lagos (Tech Lead / Arquitecto de Software), Helmut Schweitzer (Product Owner / Jefe de Proyecto)
- **Organización**: Innovación Asistencial y Clínica de Chile SpA (IACHI SpA — RUT 77.892.410-K, Chillán, Región de Ñuble, Chile)
- **Contexto Académico**: Proyecto de Título TIHI84 — INACAP Sede Chillán (Docente Guía: Christopher Muñoz Parra)

---

## 1. Contexto y Problema

Durante la etapa de Formulación del Proyecto (**EV1 / EV2**), MedicApp fue proyectado originalmente con:
1. Despliegue gestionado en **AWS** (EC2/ECS, Amazon RDS Multi-AZ, ElastiCache Redis y S3 Object Lock en región `sa-east-1`).
2. Microservicios auxiliares en **Python** (`FastAPI WebSockets` para señalización WebRTC y `Celery` para recordatorios asíncronos).
3. Bloqueo temporal de agendamiento en **Redis con TTL de 900 segundos** (15 minutos) y restricción `EXCLUDE USING gist` sobre `TSRANGE` en PostgreSQL 15.
4. Modelo de inversión inicial con **CAPEX de $31.749.150 CLP** (incluyendo $18.025.000 CLP de *sweat equity* de socios y $11.846.750 CLP de capital de trabajo por desfase).

Al iniciar la construcción productiva y validar el modelo comercial como **Integrador de Soluciones Tecnológicas Sanitarias (B2B/B2B2C)** para centros ambulatorios y especialistas de la Región de Ñuble, se identificaron cuatro tensiones críticas:
- **Sobrecosto de nube gestionada en Fase Piloto**: Mantener RDS Multi-AZ, ECS y ElastiCache desde la marcha blanca elevaba innecesariamente el OPEX fijo.
- **Complejidad operativa y huella de memoria**: Sostener un segundo runtime (Python/FastAPI/Celery) junto al backend Rust duplicaba imágenes, dependencias de seguridad y consumo de RAM.
- **Riesgo de superficie de ataque por demonio root**: El uso tradicional de Docker Daemon con privilegios `root` aumentaba el riesgo de escalamiento de privilegios en custodia de datos sensibles de salud (Leyes 20.584, 21.663 y 21.719).
- **Optimización de conversión y concurrencia**: Un TTL de bloqueo de 15 minutos inmovilizaba cupos demasiado tiempo ante abandonos de checkout, mientras que un índice único parcial sobre bloques discretos simplificaba la defensa ACID ante webhooks tardíos.

---

## 2. Decisión Arquitectónica

Se formalizan cuatro decisiones vinculantes que rigen el repositorio SDD, el código productivo y el despliegue piloto (EV3/EV4/Final):

### 2.1 Infraestructura Soberana Zero Trust: OCI `sa-santiago-1` + Podman Rootless + Systemd Quadlets
- Se despliega la **Fase Piloto** en **Oracle Cloud Infrastructure (OCI) — Región Chile Central (`sa-santiago-1`, Santiago)** sobre una instancia dedicada endurecida (`VM.Standard.E4.Flex`, 4 OCPU AMD EPYC / 16 GB RAM ECC, 250 GB NVMe Block Volume cifrado, enlace 4 Gbps, RTT `< 25 ms` desde Chillán) ejecutando **Rocky Linux 9 / AlmaLinux 9** con **SELinux en modo Enforcing**.
- Todos los servicios corren como contenedores **Podman 4.9+ Rootless (UID 1001 `medicapp`)** sin demonio privilegiado, administrados de forma declarativa mediante **Systemd Quadlets**.
- Se aplica **microsegmentación Zero Trust** con `netavark` y `nftables` en tres redes aisladas:
  - `dmz_net` (`10.0.1.0/24`): Caddy 2.7 + Coraza WAF (OWASP CRS v4, TLS 1.3) y Coturn STUN/TURN (TCP/UDP 3478, relay UDP acotado `49152-49500`).
  - `app_net` (`10.0.2.0/24`): Frontend Next.js 14 standalone (puerto 3001) y monolito modular Rust Axum (puerto 3000) sin exposición directa a Internet.
  - `data_net` (`10.0.3.0/24`, `internal: true`, política `0.0.0.0/0 DROP`): PostgreSQL 15.4, Redis 7.2 (AOF sync) y MinIO S3 Storage con **Object Lock modo Compliance a 15 años** (D.S. 41).
- Se preserva una ruta de escalamiento transparente hacia **Fase Target HA Multi-Zona** (PostgreSQL Streaming Replication en AZ secundaria, clúster Redlock de 3 nodos y relay Coturn secundario con failover DNS Cloudflare).

### 2.2 Unificación de Señalización WebRTC y Tareas en Rust/Tokio (Eliminación de Python)
- Se elimina por completo el runtime secundario `workers_python/` (FastAPI WebSockets + Celery).
- La señalización WebRTC (`GET /ws/telemedicine/{room_token}`) y las tareas asíncronas de notificación se unifican dentro del binario nativo **Rust (Axum 0.7 + Tokio)** bajo Arquitectura Hexagonal (Ports & Adapters).
- El binario compilado con perfil Distroless mantiene un consumo de memoria **< 150 MB RSS bajo 500 VUs sostenidos**, logrando una latencia **p99 de 61,8 ms a 1.000 req/s** (meta KPI: `< 85 ms`).

### 2.3 Motor de Agendamiento Atómico: Redis TTL 600s + `uq_active_provider_slot`
- Se ajusta el TTL del bloqueo temporal distribuido en Redis de **900 s a 600 s (10 minutos)** mediante `SET slot_key client_id NX PX 600000`, con liberación condicionada por script atómico **Lua** (solo el propietario del lock puede liberarlo).
- Como segunda barrera inmutable a nivel ACID ante expiración del TTL o webhooks bancarios tardíos (caso de prueba **TC-01b**), PostgreSQL 15 aplica los índices únicos parciales sobre estados activos (incluyendo `CHECKED_IN` y la protección anticolisión por paciente de la migración 005):
  ```sql
  CREATE UNIQUE INDEX uq_active_provider_slot
  ON appointments (provider_id, slot_start)
  WHERE status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN');

  CREATE UNIQUE INDEX uq_active_patient_slot
  ON appointments (patient_id, slot_start)
  WHERE status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN');
  ```
- Asimismo, la tabla `provider_schedules` soporta la configuración de disponibilidad semanal (`UC-02`), y la migración `006` incorpora el rol `PHARMACIST` (`UC-08`), la columna `claveunica_sub` (`UC-10`) y la atribución forense `dispensed_by`/`dispensed_at` en `prescriptions`.
- Si un webhook tardío colisiona con una cita ya confirmada, PostgreSQL retorna SQLSTATE `23505` (`unique_violation`), el backend revierte la transacción y gatilla la compensación automática (`payment_status = 'REFUNDED'`).

### 2.4 Pasarela de Pagos y Bonos: Flow API v2 + Arquitectura Abierta a I-Med
- Se mantiene **Flow S.A. API v2 (Webpay Plus)** con validación criptográfica **HMAC-SHA256** e idempotencia transaccional para copagos particulares.
- El puerto hexagonal `PaymentGatewayPort` se diseña de forma agnóstica para incorporar el validador electrónico de bonos **I-Med (FONASA/Isapre)** sin alterar el núcleo de dominio.

---

## 3. Conciliación Técnica y Financiera (EV1/EV2 vs. EV3/EV4/Final)

### 3.1 Matriz de Evolución Arquitectónica

| Dimensión | Formulación (EV1 / EV2) | Implementación Consolidada (EV3 / EV4 / Final) | Justificación |
|---|---|---|---|
| **Infraestructura Piloto** | AWS ECS + RDS Multi-AZ + ElastiCache + S3 | Host Dedicado Rocky/AlmaLinux 9 + Podman Rootless + Quadlets + MinIO WORM | Optimización radical de TCO/OPEX, soberanía de datos y eliminación de demonio root |
| **Señalización WebRTC / Workers** | Python (FastAPI WebSockets + Celery) | Rust unificado (`Tokio WebSockets` + tareas nativas) | Menor latencia (p99 61,8 ms), < 150 MB RAM RSS y un solo binario auditable |
| **Bloqueo Redis** | `TTL 900s` (15 min) | `SET NX PX 600000` (TTL 600s / 10 min) + script Lua | Reduce retención de cupos abandonados y asegura liberación atómica |
| **Defensa ACID PostgreSQL** | `EXCLUDE USING gist` sobre `TSRANGE` | Índice único parcial `uq_active_provider_slot` + compensación `23505 -> REFUNDED` | Verificación determinista, menor overhead en índices y rollback probado en TC-01b |
| **Frontend** | HTML5 / CSS3 / Vanilla JS SPA | TypeScript 5.x + Next.js 14 standalone + Tailwind CSS 3.4 (WCAG 2.1 AA) | Tipado estricto alineado al contrato OpenAPI 3.1 y auditoría axe-core/Playwright |
| **Pagos y Bonos** | Flow API v2 | Flow API v2 (Webpay Plus) + puerto abierto a I-Med | Cobertura de pacientes particulares y beneficiarios FONASA/Isapre en Ñuble |

### 3.2 Conciliación Financiera (Evaluación Económica y Financiera a 5 Años, Impuesto 27%)

| Indicador Financiero | Formulación (EV1 / EV2) | Implementación Consolidada (EV3 / EV4 / Final) | Criterio de Conciliación Metodológica |
|---|---|---|---|
| **BAC PMBOK (Costo Total Proyecto)** | $31.749.150 CLP | **$22.935.000 CLP** | $18.000.000 HH desarrollo + $2.850.000 equipamiento/licencias + $2.085.000 contingencia (10%) |
| **Inversión Inicial Desembolsable (CAPEX)** | $31.749.150 CLP | **$12.450.000 CLP** | Excluye *sweat equity* de socios y focaliza caja real desembolsable para puesta en marcha |
| **OPEX Año 1** | Nubes gestionadas + estructura fija | **$13.800.000 CLP** ($1.150.000/mes) | OCI `sa-santiago-1`, HSM FEA `e-certchile`, Cloudflare, soporte y mantenimiento |
| **Flujo Económico Puro (WACC 11,2%)** | VAN $107.969.094 / TIR 59,22% | **VAN $92.810.811 CLP · TIR 139,11% · Payback 1,05 años · B/C 8,45** | Escenario sin deuda; supera ampliamente el costo de capital sectorial |
| **Flujo Financiero Apalancado 40% (Ke 13,5%)** | No evaluado en EV1/EV2 | **VAN $86.318.113 CLP · TIR 196,57% · Payback 0,73 años** | Financiamiento 40% deuda ($4.980.000 a 10,5% anual, 3 años) + 60% capital propio ($7.470.000) |

---

## 4. Consecuencias y Mitigaciones

- **Positivas (+)**:
  - Reducción drástica del OPEX cloud y CAPEX desembolsable, acelerando el Payback económico a 1,05 años (0,73 años apalancado).
  - Eliminación del demonio privilegiado Docker (`root`) mediante Podman Rootless (UID 1001) + SELinux Enforcing.
  - Desempeño verificado empíricamente: 0 colisiones bajo 100 hilos concurrentes (TC-01), p95 = 112,4 ms con 500 VUs (PT-01) y p99 = 61,8 ms a 1.000 req/s (PT-02).
- **Negativas (-) y Mitigación**:
  - Mayor responsabilidad operacional en el parchado del host OS y bases de datos durante la Fase Piloto -> **Mitigado** mediante automatización declarativa con Systemd Quadlets, archivado continuo de WAL cada 15 minutos hacia S3 externo (RPO <= 1 min), Full Backups diarios cifrados con GPG y alertas Prometheus/Grafana (RAM > 85%, p99 > 85 ms).
- **Alternativa Descartada**:
  - Desplegar AWS RDS Multi-AZ + ECS desde la marcha blanca (descartado por sobrecosto injustificado en Fase Piloto, manteniéndose la arquitectura preparada para escalar a Target HA Multi-Zona en Fase 3).

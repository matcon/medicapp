# Matriz de Cumplimiento Regulatorio y Estándares — MedicApp (IACHI SpA)

**Alcance**: Plataforma de Telemedicina, Agendamiento Atómico e Interoperabilidad Clínica (Región de Ñuble, Chile)  
**Versión**: 1.0 (Alineada a ADR-01 — EV3/EV4/Final)  
**Principio Rector**: *Security, Privacy & Compliance by Design*

---

## 1. Marco Regulatorio Chileno

| Norma / Ley | Organismo Fiscalizador | Obligación Legal Crítica | Control Técnico Implementado en MedicApp | Evidencia / Verificación QA & SDD |
|---|---|---|---|---|
| **Ley N° 20.584 y D.S. N° 41 (MINSAL)** | Ministerio de Salud / Superintendencia de Salud | Derechos y deberes del paciente; confidencialidad estricta de la ficha clínica y **custodia inmutable por un mínimo de 15 años**. | Cifrado en reposo **AES-256-GCM** (`enc_key_id`); hash canónico SHA-256 (`record_hash`); desnormalización probatoria (`patient_id`, `provider_id`); almacenamiento **MinIO S3 Object Lock en modo `COMPLIANCE` (WORM 15 años)**; trigger SQL `prevent_medical_record_tampering` (SQLSTATE `P0001`). | Test de integración **TC-02** (`test_clinical_record_worm_integrity`), `specs/openapi.yaml` (`/api/v1/clinical-records`), `infra/podman/compose.yaml` (MinIO). |
| **Ley N° 21.541 (y Ley N° 21.196)** | Congreso Nacional / MINSAL / Superintendencia de Salud | Habilitación legal de atenciones por telemedicina; exigencia de **prestadores inscritos en el RNPI** y consentimiento informado previo. | Campo único `rnpi_registration` y flag `telemedicine_enabled` en tabla `providers`; bloqueo de publicación de agenda a médicos no validados; firma electrónica de consentimiento informado (`POST /api/v1/consents`) con hash SHA-256 e IP; canal WebRTC P2P cifrado **DTLS-SRTP** sin grabación intermedia. | `specs/openapi.yaml` (`/api/v1/doctors`, `/api/v1/consents`, `/ws/telemedicine/{room_token}`), pruebas Alfa WebRTC Internals. |
| **Ley N° 21.719 (Protección de Datos Personales)** | Agencia de Protección de Datos Personales (ANPD) | Datos de salud clasificados como **Datos Sensibles**; derechos **ARCO+P** con plazo máximo de **15 días hábiles** (Art. 16); rol DPO (Art. 17); notificación de brechas < 72 h; multas hasta **20.000 UTM** (vigencia reprogramada al **15 de octubre de 2027**). | Privacidad desde el diseño y minimización de datos; hashing **Argon2id**; RBAC estricto con JWT RS256 (15 min); portal **ARCO+P** (`POST /api/v1/arco`) con cálculo automático de vencimiento a 15 días hábiles y exportación portable JSON/FHIR (`GET /api/v1/arco/{id}/export`). | `specs/openapi.yaml` (`/api/v1/arco`, `/api/v1/arco/{id}/export`), pruebas de autorización RBAC y flujo DPO. |
| **Ley N° 19.799 y D.S. N° 58/2020 (MINSAL)** | Ministerio de Economía / MINSAL / ISP | Validez jurídica de documentos electrónicos con **Firma Electrónica Avanzada (FEA)** en recetas médicas; prescripción obligatoria en **DCI** y control contra doble dispensación. | Generación de Bundle **HL7 FHIR R4 `MedicationRequest`** en DCI; firma asimétrica **PKCS#7 / CMS** vía módulo **HSM** acreditado (canal mTLS en `app_net`) + sello de tiempo TSA; custodia WORM 15 años; verificación pública QR (`GET /api/v1/prescriptions/verify/{id}`) y transición atómica `ACTIVE -> DISPENSED` (`POST /api/v1/prescriptions/{id}/dispense`). | `specs/openapi.yaml` (`/api/v1/prescriptions*`), tabla `prescriptions` (`fea_signature_b64`, `fea_cert_serial`, `validation_qr_url`). |
| **Ley N° 21.663 (Ley Marco de Ciberseguridad)** | Agencia Nacional de Ciberseguridad (ANCI) / CSIRT Nacional | Medidas preventivas de ciberseguridad, trazabilidad forense inmutable de accesos y reporte obligatorio de incidentes (**< 3 h preliminar**, **< 72 h definitivo**). | Tabla forense inmutable **`audit_logs`** (`actor_user_id`, `action`, `resource_affected`, `ip_address`, `payload_delta`, `payload_hash` SHA-256, `timestamp` UTC protegida por trigger anti-alteración); red `data_net` sin salida a Internet (`0.0.0.0/0 DROP`); alertas Prometheus/Grafana y runbook de escalamiento ITIL v4 (P1 <= 15/60 min). | `specs/openapi.yaml` (`/api/v1/audit-logs`), `infra/podman/compose.yaml` (`internal: true`), `infra/prometheus/prometheus.yml`. |
| **Ley N° 21.668 (Interoperabilidad de Fichas Clínicas)** | MINSAL / CENS / HL7 Chile | Interoperabilidad semántica y técnica de fichas clínicas y documentos sanitarios bajo estándar **HL7 FHIR R4 perfil CL Core**. | Serialización nativa de recursos FHIR R4 CL Core (`Patient`, `Practitioner`, `Encounter`, `Condition` con código DEIS CIE-10, `MedicationRequest`) en `GET /api/v1/clinical-records/{id}/fhir` y `fhir_bundle` JSONB en `prescriptions`; catálogo `specialties` con `code_deis`. | `specs/openapi.yaml` (`/api/v1/clinical-records/{id}/fhir`), validación de estructura FHIR R4 en pruebas unitarias Rust. |

---

## 2. Estándares Internacionales de Seguridad, Calidad y Accesibilidad

| Estándar / Marco | Organismo | Alcance en MedicApp | Controles Técnicos y Verificación |
|---|---|---|---|
| **WCAG 2.1 Nivel AA** | W3C / WAI | Accesibilidad web e inclusión digital (especialmente adultos mayores y población rural de Ñuble: 36,8%). | Contraste mínimo 4.5:1, navegación completa por teclado, etiquetas ARIA semánticas en Next.js/Tailwind; auditoría automatizada en CI con **Playwright + axe-core** y Lighthouse. |
| **OWASP Top 10 (2021) / OWASP ASVS** | OWASP Foundation | Protección perimetral, seguridad de APIs REST/WSS y desarrollo seguro (S-SDLC). | **A01**: RBAC + validación de propiedad en middleware Axum. **A02**: TLS 1.3, HSTS, AES-256-GCM, Argon2id, JWT RS256. **A03**: SQLx parametrizado en compilación. **WAF**: Caddy 2.7 + **Coraza WAF (OWASP CRS v4)**. **SAST/SCA**: `cargo clippy`, `cargo audit` en GitHub Actions. |
| **ISO/IEC 25010 & ISO/IEC/IEEE 29119** | ISO / IEC / IEEE | Atributos de calidad (latencia, concurrencia, fiabilidad) y pirámide formal de pruebas. | Pruebas unitarias (`cargo test`, cobertura >= 85% dominio), integración ACID (`testcontainers-rs`: TC-01, TC-01b, TC-02), carga mixta **PT-01** (500 VUs, p95 < 200 ms) y throughput **PT-02** (1.000 req/s, p99 < 85 ms). |
| **ISO/IEC 27001:2022** | ISO / IEC | Sistema de Gestión de Seguridad de la Información (SGSI). | Contenedores no-root (Podman Rootless UID 1001), imágenes Distroless, SELinux Enforcing, microsegmentación 3 redes (`dmz_net`, `app_net`, `data_net`), rotación de secretos y backups cifrados GPG. |
| **ITIL v4 & COBIT 2019** | AXELOS / ISACA | Gobierno TI, SLAs contractuales (`SLA-01`, `SLA-02`, `SLA-03`), CMDB, CAB y continuidad operativa. | **SLA-01 Fase Piloto Single-Node OCI (`sa-santiago-1`)**: disponibilidad >= 99,5% mensual (máx. 3,65 h/mes), RPO <= 5 min, RTO <= 30 min. **SLA-01 Target HA Multi-AZ**: disponibilidad >= 99,9% mensual (máx. 43,8 min/mes), RPO <= 1 min, RTO <= 15 min. **SLA-02 Telemedicina WebRTC**: latencia ICE <= 150 ms. **SLA-03 Receta FEA y Farmacia QR**: emisión `p95 <= 1.200 ms`, validación QR `p95 <= 400 ms`, disponibilidad >= 99,9%. |

---

## 2.1 Referencias Oficiales Biblioteca del Congreso Nacional (BCN)

- **Ley N° 19.799** (Documentos Electrónicos y FEA): `https://www.bcn.cl/leychile/navegar?idNorma=196640`
- **Ley N° 20.584** (Derechos y Deberes de los Pacientes): `https://www.bcn.cl/leychile/navegar?idNorma=1039348`
- **D.S. N° 41/2012 MINSAL** (Reglamento sobre Fichas Clínicas): `https://www.bcn.cl/leychile/navegar?idNorma=1046636`
- **Ley N° 21.541** (Atenciones de Salud mediante Telemedicina): `https://www.bcn.cl/leychile/navegar?idNorma=1190337`
- **Ley N° 21.663** (Ley Marco de Ciberseguridad): `https://www.bcn.cl/leychile/navegar?idNorma=1202434`
- **Ley N° 21.668** (Interoperabilidad de Fichas Clínicas): `https://www.bcn.cl/leychile/navegar?idNorma=1202866`
- **Ley N° 21.719** (Protección de Datos Personales y ARCO+P): `https://www.bcn.cl/leychile/navegar?idNorma=1209272`

---

## 3. Trazabilidad Rápida de Controles Críticos

1. **Integridad Probatoria (D.S. 41 + Ley 21.663)**: `medical_records` y `audit_logs` rechazan cualquier `UPDATE`/`DELETE` a nivel de motor PostgreSQL (`SQLSTATE P0001`), y los expedientes cifrados residen en MinIO con retención `COMPLIANCE` inalterable incluso por el administrador de infraestructura.
2. **Aislamiento de Red (Zero Trust)**: Ningún servicio en `data_net` (`10.0.3.0/24`) posee ruta hacia Internet (`internal: true`), bloqueando exfiltración directa de PHI/PII.
3. **Soberanía de Telemedicina (Ley 21.541)**: Los flujos multimedia viajan cifrados P2P vía **DTLS-SRTP** (con relay Coturn acotado a UDP `49152-49500`), sin almacenamiento ni interceptación de audio/video en servidores de terceros.

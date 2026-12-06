# Resumen de Ingesta Documental y Trazabilidad SDD

- **Fuentes consolidadas:** 5 informes previos del proyecto de título `TIHI84`
- **Stack ADR-01 consolidado:** Rust 1.75+ (Axum 0.7, Tokio, SQLx), TypeScript 5, Next.js 14, React 18, Tailwind CSS 3.4, PostgreSQL 15.4, Redis 7.2, MinIO S3 Object Lock WORM, Podman Rootless + Systemd Quadlets, Caddy 2.7 + Coraza WAF (OWASP CRS v4), Coturn 4.6 STUN/TURN (WebRTC DTLS-SRTP), Oracle Cloud Infrastructure (OCI `sa-santiago-1`), k6, Playwright, axe-core, Lighthouse, HL7 FHIR R4 CL Core
- **RF / RNF:** 10 RF (`RF-01`..`RF-10`), 8 RNF (`RNF-01`..`RNF-08`)
- **HU / UC:** 6 HU (`HU-01`..`HU-06`), 10 UC (`UC-01`..`UC-10`)
- **Casos de prueba (TC/PT):** `TC-01`, `TC-01b`, `TC-02`, `TC-03`, `TC-04`, `TC-05`, `TC-06`, `TC-07`, `TC-08`, `TC-09`, `PT-01`, `PT-02`
- **KPIs / SLAs:** `KPI-01`..`KPI-07`, `SLA-01` (Piloto 99,5% / Target HA 99,9%), `SLA-02`, `SLA-03`
- **Modelo de Datos:** 11 tablas en PostgreSQL 15.4 (`users`, `specialties`, `providers`, `provider_schedules`, `institutions`, `appointments`, `informed_consents`, `medical_records`, `prescriptions`, `arco_requests`, `audit_logs`)
- **Normativa:** Ley N° 20.584, D.S. N° 41/2012, Ley N° 21.541, Ley N° 19.799, D.S. N° 58/2020, Ley N° 21.663, Ley N° 21.668, Ley N° 21.719

## Antecedentes Documentales

- `specs/antecedentes/INFORME_EV1_TIHI84_MEDICAPP.pdf`
- `specs/antecedentes/INFORME_EV2_TIHI84_MEDICAPP.pdf`
- `specs/antecedentes/INFORME_EV3_TIHI84_MEDICAPP.pdf`
- `specs/antecedentes/INFORME_EV4_ES2_TIHI84_MEDICAPP.docx`
- `specs/antecedentes/INFORME_FINAL_TIHI84_MEDICAPP_IACHI.docx`

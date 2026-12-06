# Matriz de Trazabilidad SDD/TDD — MedicApp (TIHI84)

| Elemento Fuente | Tipo | Criterio SDD Asociado | Evidencia / Ciclo TDD |
| --- | --- | --- | --- |
| `RF-01` / `UC-01`, `UC-10` | Autenticación RUT, 2FA TOTP y ClaveÚnica OIDC | `CA-BE-01` | `TC-03` (`tc03_to_tc07_compliance_suite`) |
| `RF-02` / `UC-02`, `UC-03` | Disponibilidad `provider_schedules` y Lock Atómico Redis+PG | `CA-BE-01`, `CA-BE-02` | `TC-01`, `TC-01b` (`integration_atomic_lock`) |
| `RF-03` / `UC-04` | Pagos Flow API v2 (Webpay Plus) e I-Med | `CA-BE-01` | `TC-01b` (HMAC-SHA256 e idempotencia) |
| `RF-04` / `UC-05` | Telemedicina WebRTC E2EE + Coturn STUN/TURN | `CA-BE-02` | `TC-04` (credenciales ICE efímeras) |
| `RF-05`, `RF-06` | Catálogo DEIS y Directorio RNPI | `CA-FE-01`, `CA-FE-02` | `TC-08` (Playwright + axe-core) |
| `RF-07`, `RF-08` / `UC-06` | Consentimiento SHA-256 y Ficha Clínica WORM 15 años (D.S. 41) | `CA-BE-01`, `CA-BE-03` | `TC-02` (`SQLSTATE P0001` inmutabilidad) |
| `RF-09` / `UC-07`, `UC-08` | Receta HL7 FHIR R4 + FEA HSM y Dispensación `PHARMACIST` | `CA-BE-01` | `TC-05`, `TC-06` (anti-doble dispensación HTTP 409) |
| `RF-10` / `UC-09` | Portal ARCO+P (15 días hábiles) y Auditoría Forense DPO | `CA-BE-01`, `CA-FE-03` | `TC-07`, `TC-09` (RBAC + WCAG 2.1 AA) |
| `RNF-01`..`RNF-08` | Rendimiento k6, Seguridad Zero Trust, WCAG 2.1 AA | `CA-BE-02`, `CA-FE-03` | `PT-01` (500 VUs), `PT-02` (1.000 req/s), `axe-core` |

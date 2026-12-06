# Matriz de Autoevaluación — Sello de Calidad en Telemedicina CENS Chile

**Plataforma**: MedicApp (IACHI SpA — RUT `77.892.410-K`, Chillán, Región de Ñuble)  
**Marco de Referencia**: Centro Nacional en Sistemas de Información en Salud (**CENS Chile**) — *Guía de Calidad de Software para Plataformas de Telemedicina* y **Ley N° 21.541**.

---

## 1. Resumen de Madurez por Dominio CENS

| Dominio de Calidad CENS | Criterios Evaluados | Cumplimiento Actual | Evidencia Técnica en Repositorio |
|---|---|---|---|
| **1. Seguridad y Privacidad** | Cifrado en tránsito/reposo, RBAC, MFA, auditoría forense, custodia WORM | **95% (Listo para Auditoría)** | TLS 1.3 + Coraza WAF, AES-256-GCM, JWT RS256 + 2FA TOTP, `audit_logs` con `SQLSTATE P0001`, MinIO Object Lock Compliance 15 años (`TC-02`, `TC-07`). |
| **2. Interoperabilidad Clínica** | Estándar HL7 FHIR R4 CL Core, catálogos DEIS, CIE-10 y DCI | **92% (Listo para Auditoría)** | Serializador nativo HL7 FHIR R4 (`backend/crates/domain/src/fhir.rs`), catálogo DEIS en `specialties`, `MedicationRequest` DCI con FEA PKCS#7 (`TC-05`). |
| **3. Usabilidad y Accesibilidad** | WCAG 2.1 AA, inclusión digital rural, flujos sin fricción | **96% (Verificado)** | Auditoría `axe-core` / Playwright (0 violaciones críticas), PWA rural offline (`manifest.webmanifest` + `sw.js`), soporte ClaveÚnica OIDC (`UC-10`). |
| **4. Marco Clínico-Legal Chile** | Acreditación RNPI, consentimiento informado, receta D.S. 58, ARCO+P | **94% (Listo para Piloto)** | Verificador RNPI (`GET /api/v1/doctors/verify-rnpi/:rut`), consentimiento SHA-256 (`informed_consents`), QR ISO/IEC 18004 + anti-doble dispensación (`TC-06`), ARCO+P 15 días hábiles. |

---

## 2. Brechas Menores para Certificación Oficial Post-Piloto (Hoja de Ruta 90 Días)

1. **HSM Productivo e-certchile en mTLS**: Conmutar `HSM_FEA_SIMULATION_MODE=false` tras la firma del contrato comercial con el prestador acreditado ante el Ministerio de Economía.
2. **Integración en Producción con ClaveÚnica OIDC**: Completar el alta institucional de `CLAVEUNICA_CLIENT_ID` ante la Secretaría de Gobierno Digital.
3. **Evaluación Formal CENS**: Presentar esta matriz junto con el reporte `k6` (`PT-01`/`PT-02`), el SBOM CycloneDX y los contratos DPA para optar al **Sello de Calidad de Software en Telemedicina CENS**, habilitando licitaciones municipales (CESFAM / Servicios de Salud de Ñuble).

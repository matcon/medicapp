# Scripts de Base de Datos — MedicApp (PostgreSQL 15.4)

Este directorio consolida los scripts SQL oficiales del modelo relacional de **MedicApp (IACHI SpA — Región de Ñuble, Chile)**, en estricta correspondencia con el **Diccionario de Datos (Anexo A)** del Informe Técnico Final y las migraciones incrementales ejecutadas automáticamente por `sqlx::migrate!` en [`backend/migrations/`](../backend/migrations/).

## 1. Arquitectura Relacional (12 Tablas en 3NF)

| # | Tabla | Propósito Funcional y Normativo |
|---|---|---|
| 1 | `institutions` | Soporte multi-sede B2B y configuración del modo *"Solo Agendamiento"* vs *"Suite Completa"*. |
| 2 | `users` | Gestión centralizada de identidades (RUT Módulo 11, Argon2id, 2FA TOTP, federación `claveunica_sub` y 5 roles RBAC: `PATIENT`, `DOCTOR`, `RECEPTIONIST`, `PHARMACIST`, `ADMIN`). |
| 3 | `specialties` | Catálogo oficial de especialidades médicas codificadas según estándar **DEIS / FONASA**. |
| 4 | `providers` | Prestadores individuales de salud acreditados en el **RNPI** (Superintendencia de Salud, Ley 21.541). |
| 5 | `provider_schedules` | Disponibilidad horaria semanal por facultativo (`day_of_week`, `start_time`, `end_time`, `slot_minutes`, modalidad). Soporta `UC-02`. |
| 6 | `appointments` | Motor transaccional ACID de agendamiento con doble barrera anticolisión: `uq_active_provider_slot` y `uq_active_patient_slot` sobre estados activos (`RESERVED`, `CONFIRMED`, `CHECKED_IN`). |
| 7 | `informed_consents` | Registro probatorio del consentimiento informado de telemedicina con sello criptográfico `SHA-256` e IP de aceptación (Ley 20.584 / Ley 21.541). |
| 8 | `medical_records` | Ficha clínica electrónica inmutable (**WORM**) cifrada con AES-256-GCM y custodiada por 15 años en MinIO Object Lock Compliance (D.S. 41). Protegida por trigger `trg_medical_records_immutable` (`SQLSTATE P0001`). |
| 9 | `prescriptions` | Receta médica electrónica HL7 FHIR R4 (`MedicationRequest`) en DCI con Firma Electrónica Avanzada PKCS#7/CMS (Ley 19.799 / D.S. 58/2020) y trazabilidad nominativa de dispensación única (`dispensed_by`, `dispensed_at`). |
| 10 | `arco_requests` | Solicitudes ciudadanas de derechos **ARCO+P** con cálculo automático de plazo fatal de 15 días hábiles (Art. 16 Ley 21.719). |
| 11 | `audit_logs` | Bitácora forense inmutable de accesos y mutaciones clínicas con `payload_hash` SHA-256 (Ley 21.663). Protegida por trigger `trg_audit_logs_immutable` (`SQLSTATE P0001`). |
| 12 | `appointment_waitlist` | Lista de espera inteligente priorizada para reasignación automática de bloques liberados por el motor Anti-NSP (`28% -> < 8%`). |

## 2. Orden de Ejecución Manual (PostgreSQL 15.4)

```bash
# 1. Crear el esquema consolidado (11 tablas, índices parciales, GIN pg_trgm y triggers WORM)
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/01_schema_consolidado_postgresql15.sql

# 2. Cargar datos iniciales de demostración para la Región de Ñuble (idempotente)
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/02_seed_datos_demo_nuble.sql

# 3. Verificar integridad ACID, roles RBAC (incluyendo PHARMACIST) e inmutabilidad WORM (P0001)
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f database/03_verificacion_integridad_worm_y_rbac.sql
```

> **Nota operacional**: Cuando el backend Rust se despliega mediante Podman Compose o Systemd Quadlets, el servicio `medicapp-postgres` monta automáticamente `backend/migrations/` (`001` a `007`) de forma idempotente, produciendo exactamente el mismo esquema final aquí consolidado.

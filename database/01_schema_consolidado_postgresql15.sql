-- =============================================================================
-- MedicApp (IACHI SpA — Región de Ñuble, Chile)
-- Script 01: Esquema Físico Consolidado PostgreSQL 15.4 (12 Tablas en 3NF)
-- Consolidación íntegra de migraciones 001..007 (ADR-01 / Anexo A)
-- Cumplimiento: Ley 20.584, D.S. 41, Ley 21.541, Ley 19.799, D.S. 58,
--               Ley 21.663, Ley 21.668 y Ley 21.719
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- -----------------------------------------------------------------------------
-- 1. Tabla institutions (Soporte Multi-Sede B2B y Modo "Solo Agendamiento")
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS institutions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    rut VARCHAR(12) NOT NULL UNIQUE
        CHECK (rut ~ '^[0-9]{7,8}-[0-9kK]{1}$'),
    commune VARCHAR(80) NOT NULL DEFAULT 'Chillan',
    address VARCHAR(200),
    scheduling_only BOOLEAN NOT NULL DEFAULT false,
    telemedicine_enabled BOOLEAN NOT NULL DEFAULT true,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE institutions IS 'Establecimientos o prestadores institucionales de salud suscritos a MedicApp.';

-- -----------------------------------------------------------------------------
-- 2. Tabla users (Identidades, 5 Roles RBAC, 2FA TOTP y ClaveÚnica OIDC)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rut VARCHAR(12) NOT NULL UNIQUE
        CHECK (rut ~ '^[0-9]{7,8}-[0-9kK]{1}$'),
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE
        CHECK (email ~* '^.+@.+\..+$'),
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL
        CHECK (role IN ('PATIENT', 'DOCTOR', 'RECEPTIONIST', 'PHARMACIST', 'ADMIN')),
    is_2fa_enabled BOOLEAN NOT NULL DEFAULT false,
    totp_secret VARCHAR(128),
    claveunica_sub VARCHAR(128) UNIQUE,
    institution_id UUID REFERENCES institutions(id),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE users IS 'Usuarios autenticados bajo RBAC estricto (PATIENT, DOCTOR, RECEPTIONIST, PHARMACIST, ADMIN).';
COMMENT ON COLUMN users.claveunica_sub IS 'Identificador federado OIDC emitido por ClaveÚnica (Secretaría de Gobierno Digital).';

-- -----------------------------------------------------------------------------
-- 3. Tabla specialties (Catálogo Oficial FONASA / DEIS — RF-06)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS specialties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    code_deis VARCHAR(20) NOT NULL UNIQUE
);
COMMENT ON TABLE specialties IS 'Catálogo normalizado de especialidades médicas según codificación DEIS/MINSAL.';

-- -----------------------------------------------------------------------------
-- 4. Tabla providers (Prestadores Individuales Acreditados RNPI — Ley 21.541)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id),
    rnpi_registration VARCHAR(50) NOT NULL UNIQUE,
    specialty_id UUID NOT NULL REFERENCES specialties(id),
    institution_id UUID REFERENCES institutions(id),
    telemedicine_enabled BOOLEAN NOT NULL DEFAULT true,
    consultation_fee_clp NUMERIC(10, 2) NOT NULL DEFAULT 25000.00
        CHECK (consultation_fee_clp >= 0),
    rnpi_verified BOOLEAN NOT NULL DEFAULT true,
    bio TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE providers IS 'Facultativos con inscripción verificada en el Registro Nacional de Prestadores Individuales (RNPI).';

-- -----------------------------------------------------------------------------
-- 5. Tabla provider_schedules (Bloques y Turnos Configurables — UC-02)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS provider_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL CHECK (end_time > start_time),
    slot_minutes SMALLINT NOT NULL DEFAULT 30 CHECK (slot_minutes IN (15, 20, 30, 45, 60)),
    modality VARCHAR(20) NOT NULL DEFAULT 'BOTH'
        CHECK (modality IN ('IN_PERSON', 'TELEMEDICINE', 'BOTH')),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (provider_id, day_of_week)
);
COMMENT ON TABLE provider_schedules IS 'Disponibilidad horaria semanal por médico (1=Lunes .. 6=Sábado) para generación de bloques.';

-- -----------------------------------------------------------------------------
-- 6. Tabla appointments (Agendamiento Atómico Concurrente — RF-02 / RF-03)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES users(id),
    provider_id UUID NOT NULL REFERENCES providers(id),
    institution_id UUID REFERENCES institutions(id),
    slot_start TIMESTAMPTZ NOT NULL,
    slot_end TIMESTAMPTZ NOT NULL CHECK (slot_end > slot_start),
    status VARCHAR(20) NOT NULL DEFAULT 'RESERVED'
        CHECK (status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'COMPLETED', 'NO_SHOW')),
    payment_status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (payment_status IN ('PENDING', 'PAID', 'REFUNDED')),
    modality VARCHAR(20) NOT NULL DEFAULT 'TELEMEDICINE'
        CHECK (modality IN ('TELEMEDICINE', 'IN_PERSON')),
    payment_method VARCHAR(30) NOT NULL DEFAULT 'FLOW'
        CHECK (payment_method IN ('FLOW', 'WEBPAY', 'CASH', 'DEBIT_CARD', 'CREDIT_CARD', 'TRANSFER', 'FONASA_BONO')),
    copay_amount NUMERIC(10, 2) NOT NULL CHECK (copay_amount >= 0),
    platform_fee_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (platform_fee_amount >= 0),
    provider_net_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (provider_net_amount >= 0),
    payment_reference VARCHAR(128) UNIQUE,
    payment_receipt_number VARCHAR(80),
    payment_recorded_by UUID REFERENCES users(id),
    payment_notes TEXT,
    paid_at TIMESTAMPTZ,
    patient_confirmed_at TIMESTAMPTZ,
    reminder_24h_sent_at TIMESTAMPTZ,
    reminder_channel VARCHAR(20)
        CHECK (reminder_channel IN ('WHATSAPP', 'EMAIL', 'SMS')),
    webrtc_room_token VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE appointments IS 'Reservas médicas presenciales y de telemedicina protegidas contra double-booking ACID.';

-- Barrera ACID #1: impide que dos pacientes reserven el mismo bloque del mismo médico
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_provider_slot
    ON appointments (provider_id, slot_start)
    WHERE status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN');

-- Barrera ACID #2: impide que un mismo paciente tenga dos citas activas en el mismo bloque
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_patient_slot
    ON appointments (patient_id, slot_start)
    WHERE status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN');

-- -----------------------------------------------------------------------------
-- 7. Tabla informed_consents (Consentimiento Informado Telemedicina — RF-08)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS informed_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID NOT NULL UNIQUE REFERENCES appointments(id),
    patient_id UUID NOT NULL REFERENCES users(id),
    consent_version VARCHAR(32) NOT NULL DEFAULT 'v1.0-ley20584',
    consent_text_hash CHAR(64) NOT NULL,
    accepted_ip INET NOT NULL,
    user_agent TEXT,
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE informed_consents IS 'Evidencia criptográfica SHA-256 de consentimiento informado previo a videoconsulta.';

-- -----------------------------------------------------------------------------
-- 8. Tabla medical_records (Ficha Clínica Digital Inmutable — D.S. 41 / TC-02)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medical_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID NOT NULL UNIQUE REFERENCES appointments(id),
    patient_id UUID NOT NULL REFERENCES users(id),
    provider_id UUID NOT NULL REFERENCES providers(id),
    anamnesis TEXT NOT NULL,
    physical_exam TEXT,
    cie10_code VARCHAR(10) NOT NULL,
    indications TEXT NOT NULL,
    record_hash CHAR(64) NOT NULL,
    signature_cms BYTEA,
    signature_cert_serial VARCHAR(128),
    worm_object_key VARCHAR(512) NOT NULL UNIQUE,
    worm_object_version_id VARCHAR(128),
    enc_key_id VARCHAR(64) NOT NULL,
    registered_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE medical_records IS 'Ficha clínica electrónica inmutable con custodia WORM 15 años (Ley 20.584 / D.S. 41).';

-- -----------------------------------------------------------------------------
-- 9. Tabla prescriptions (Receta Electrónica HL7 FHIR + FEA — Ley 19.799)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS prescriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    record_id UUID NOT NULL REFERENCES medical_records(id),
    medication_name VARCHAR(200) NOT NULL,
    dosage_instructions TEXT NOT NULL,
    fhir_bundle JSONB NOT NULL,
    fea_signature_b64 TEXT NOT NULL,
    fea_cert_serial VARCHAR(128) NOT NULL,
    validation_qr_url VARCHAR(255) NOT NULL,
    valid_until DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'DISPENSED', 'EXPIRED')),
    dispensed_by UUID REFERENCES users(id),
    dispensed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE prescriptions IS 'Recetas electrónicas firmadas con FEA PKCS#7/CMS y control anti-doble dispensación.';
COMMENT ON COLUMN prescriptions.dispensed_by IS 'UUID del usuario PHARMACIST/ADMIN que registró el despacho único en farmacia.';

-- -----------------------------------------------------------------------------
-- 10. Tabla audit_logs (Bitácora Forense Inmutable — Ley 21.663)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id UUID NOT NULL REFERENCES users(id),
    action VARCHAR(50) NOT NULL,
    resource_affected VARCHAR(100) NOT NULL,
    ip_address INET NOT NULL,
    payload_delta JSONB,
    payload_hash VARCHAR(64) NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE audit_logs IS 'Pista de auditoría forense append-only protegida contra mutación (SQLSTATE P0001).';

-- -----------------------------------------------------------------------------
-- 11. Tabla arco_requests (Portal de Derechos ARCO+P — Ley 21.719 / RF-10)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS arco_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_code VARCHAR(32) NOT NULL UNIQUE,
    patient_id UUID NOT NULL REFERENCES users(id),
    request_type VARCHAR(20) NOT NULL
        CHECK (request_type IN ('ACCESS', 'RECTIFICATION', 'CANCELLATION', 'OPPOSITION', 'PORTABILITY')),
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'IN_REVIEW', 'COMPLETED', 'REJECTED')),
    reason TEXT NOT NULL,
    due_date DATE NOT NULL,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE arco_requests IS 'Gestión de derechos ARCO+P con vencimiento estatutario de 15 días hábiles (Ley 21.719).';

-- -----------------------------------------------------------------------------
-- 12. Tabla appointment_waitlist (Lista de Espera Anti-NSP — Migración 007)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointment_waitlist (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES users(id),
    specialty_id UUID NOT NULL REFERENCES specialties(id),
    preferred_provider_id UUID REFERENCES providers(id),
    modality VARCHAR(20) NOT NULL DEFAULT 'BOTH'
        CHECK (modality IN ('IN_PERSON', 'TELEMEDICINE', 'BOTH')),
    commune VARCHAR(80) NOT NULL DEFAULT 'Chillan',
    contact_phone VARCHAR(20) NOT NULL,
    priority_score SMALLINT NOT NULL DEFAULT 50 CHECK (priority_score BETWEEN 1 AND 100),
    status VARCHAR(20) NOT NULL DEFAULT 'WAITING'
        CHECK (status IN ('WAITING', 'NOTIFIED', 'ASSIGNED', 'EXPIRED')),
    assigned_appointment_id UUID REFERENCES appointments(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE appointment_waitlist IS 'Cola priorizada para reasignación automática de horas liberadas (reducción NSP 28% -> <8%).';

-- -----------------------------------------------------------------------------
-- Triggers de Inmutabilidad Forense WORM (D.S. 41 & Ley 21.663 — TC-02)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION prevent_medical_record_tampering()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'tampering_detected'
        USING ERRCODE = 'P0001',
              DETAIL = format('Operación %s prohibida sobre tabla inmutable %s (D.S. 41 / Ley 21.663)', TG_OP, TG_TABLE_NAME);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_medical_records_immutable ON medical_records;
CREATE TRIGGER trg_medical_records_immutable
    BEFORE UPDATE OR DELETE ON medical_records
    FOR EACH ROW
    EXECUTE FUNCTION prevent_medical_record_tampering();

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION prevent_medical_record_tampering();

-- -----------------------------------------------------------------------------
-- Índices de Rendimiento (Búsqueda < 20 ms — RF-06 / RNF-01)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_specialties_name_trgm
    ON specialties USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_users_first_name_trgm
    ON users USING gin (first_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_users_last_name_trgm
    ON users USING gin (last_name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_providers_specialty_id
    ON providers (specialty_id);

CREATE INDEX IF NOT EXISTS idx_provider_schedules_provider
    ON provider_schedules (provider_id, day_of_week);

CREATE INDEX IF NOT EXISTS idx_appointments_patient_id
    ON appointments (patient_id, slot_start DESC);

CREATE INDEX IF NOT EXISTS idx_appointments_provider_slot
    ON appointments (provider_id, slot_start);

CREATE INDEX IF NOT EXISTS idx_appointments_institution_slot
    ON appointments (institution_id, slot_start DESC);

CREATE INDEX IF NOT EXISTS idx_medical_records_patient_id
    ON medical_records (patient_id, registered_at DESC);

CREATE INDEX IF NOT EXISTS idx_prescriptions_record_id
    ON prescriptions (record_id);

CREATE INDEX IF NOT EXISTS idx_prescriptions_dispensed_by
    ON prescriptions (dispensed_by, dispensed_at DESC)
    WHERE dispensed_by IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp
    ON audit_logs (timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor
    ON audit_logs (actor_user_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_arco_requests_patient
    ON arco_requests (patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_waitlist_specialty_priority
    ON appointment_waitlist (specialty_id, priority_score DESC, created_at ASC)
    WHERE status = 'WAITING';

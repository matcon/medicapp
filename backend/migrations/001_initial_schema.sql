-- =============================================================================
-- MedicApp (IACHI SpA — Región de Ñuble, Chile)
-- Migración Inicial 001: Esquema Físico PostgreSQL 15 (Anexo A EV3/EV4 + ADR-01)
-- Cumplimiento: Ley 20.584, D.S. 41, Ley 21.541, Ley 19.799, Ley 21.663, Ley 21.719
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- -----------------------------------------------------------------------------
-- 1. Tabla users (Gestión Centralizada de Identidad y Autenticación — RF-01)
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
        CHECK (role IN ('PATIENT', 'DOCTOR', 'ADMIN')),
    is_2fa_enabled BOOLEAN NOT NULL DEFAULT false,
    totp_secret VARCHAR(128),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------------------------------------
-- 2. Tabla specialties (Catálogo Oficial FONASA / DEIS — RF-06)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS specialties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    code_deis VARCHAR(20) NOT NULL UNIQUE
);

-- Seed inicial de especialidades FONASA/DEIS prioritarias en la Región de Ñuble
INSERT INTO specialties (name, code_deis) VALUES
    ('Medicina General', 'DEIS-01-001'),
    ('Medicina Interna', 'DEIS-02-001'),
    ('Pediatría', 'DEIS-03-001'),
    ('Dermatología', 'DEIS-04-001'),
    ('Psiquiatría Adulto', 'DEIS-05-001'),
    ('Neurología', 'DEIS-06-001'),
    ('Cardiología', 'DEIS-07-001'),
    ('Ginecología y Obstetricia', 'DEIS-08-001'),
    ('Traumatología y Ortopedia', 'DEIS-09-001'),
    ('Nutrición Clínica', 'DEIS-10-001'),
    ('Oftalmología', 'DEIS-11-001'),
    ('Otorrinolaringología', 'DEIS-12-001')
ON CONFLICT (code_deis) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. Tabla providers (Registro de Médicos y Profesionales RNPI — RF-05 / Ley 21.541)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id),
    rnpi_registration VARCHAR(50) NOT NULL UNIQUE,
    specialty_id UUID NOT NULL REFERENCES specialties(id),
    telemedicine_enabled BOOLEAN NOT NULL DEFAULT true,
    consultation_fee_clp NUMERIC(10, 2) NOT NULL DEFAULT 25000.00
        CHECK (consultation_fee_clp >= 0),
    rnpi_verified BOOLEAN NOT NULL DEFAULT true,
    bio TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------------------------------------
-- 4. Tabla appointments (Agendamiento Atómico Concurrente — RF-02 / RF-03)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id UUID NOT NULL REFERENCES users(id),
    provider_id UUID NOT NULL REFERENCES providers(id),
    slot_start TIMESTAMPTZ NOT NULL,
    slot_end TIMESTAMPTZ NOT NULL CHECK (slot_end > slot_start),
    status VARCHAR(20) NOT NULL DEFAULT 'RESERVED'
        CHECK (status IN ('RESERVED', 'CONFIRMED', 'CANCELLED', 'COMPLETED')),
    payment_status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (payment_status IN ('PENDING', 'PAID', 'REFUNDED')),
    copay_amount NUMERIC(10, 2) NOT NULL CHECK (copay_amount >= 0),
    platform_fee_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (platform_fee_amount >= 0),
    provider_net_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00 CHECK (provider_net_amount >= 0),
    payment_reference VARCHAR(128) UNIQUE,
    webrtc_room_token VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Restricción Exclusiva Anticolisión (Segunda barrera ACID — TC-01 / TC-01b)
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_provider_slot
    ON appointments (provider_id, slot_start)
    WHERE status IN ('RESERVED', 'CONFIRMED');

-- -----------------------------------------------------------------------------
-- 5. Tabla informed_consents (Consentimiento Informado Telemedicina — RF-08)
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

-- -----------------------------------------------------------------------------
-- 6. Tabla medical_records (Ficha Clínica Digital Inmutable — D.S. 41 / TC-02)
-- Desnormalización controlada de patient_id y provider_id por soberanía probatoria.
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

-- -----------------------------------------------------------------------------
-- 7. Tabla prescriptions (Receta Médica Electrónica con FEA — Ley 19.799 / RF-09)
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
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------------------------------------
-- 8. Tabla audit_logs (Pista de Auditoría Forense Inmutable — Ley 21.663)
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

-- -----------------------------------------------------------------------------
-- 9. Tabla arco_requests (Portal de Derechos ARCO+P — Ley 21.719 / RF-10)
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

-- -----------------------------------------------------------------------------
-- Disparador de Inmutabilidad Forense (D.S. 41 & Ley 21.663 — TC-02)
-- Bloquea cualquier UPDATE o DELETE en medical_records y audit_logs con P0001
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

CREATE INDEX IF NOT EXISTS idx_appointments_patient_id
    ON appointments (patient_id, slot_start DESC);

CREATE INDEX IF NOT EXISTS idx_appointments_provider_slot
    ON appointments (provider_id, slot_start);

CREATE INDEX IF NOT EXISTS idx_medical_records_patient_id
    ON medical_records (patient_id, registered_at DESC);

CREATE INDEX IF NOT EXISTS idx_prescriptions_record_id
    ON prescriptions (record_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp
    ON audit_logs (timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor
    ON audit_logs (actor_user_id, timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_arco_requests_patient
    ON arco_requests (patient_id, created_at DESC);

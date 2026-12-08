-- =============================================================================
-- MedicApp (IACHI SpA — Región de Ñuble, Chile)
-- Migración 007: Motor Activo Anti-Inasistencia (NSP 28% -> < 8%),
-- Confirmación Preventiva 24h y Lista de Espera Inteligente Rural
-- =============================================================================

-- 1. Trazabilidad de confirmación preventiva del paciente y recordatorios 24h/2h
ALTER TABLE appointments
    ADD COLUMN IF NOT EXISTS patient_confirmed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS reminder_24h_sent_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS reminder_channel VARCHAR(20)
        CHECK (reminder_channel IN ('WHATSAPP', 'EMAIL', 'SMS'));

-- 2. Tabla appointment_waitlist (12ª tabla 3NF — Reasignación inmediata de cupos liberados)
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

CREATE INDEX IF NOT EXISTS idx_waitlist_specialty_priority
    ON appointment_waitlist (specialty_id, priority_score DESC, created_at ASC)
    WHERE status = 'WAITING';

-- 3. Seed idempotente de candidatos en lista de espera (comunas rurales de Ñuble)
INSERT INTO appointment_waitlist (
    id, patient_id, specialty_id, preferred_provider_id, modality, commune,
    contact_phone, priority_score, status
)
SELECT
    'aa111111-1111-4111-8111-111111111111',
    (SELECT id FROM users WHERE rut = '19482910-8'),
    (SELECT id FROM specialties WHERE code_deis = 'DEIS-02-001'),
    (SELECT id FROM providers WHERE rnpi_registration = 'RNPI-482910'),
    'TELEMEDICINE',
    'Coihueco',
    '+56984120933',
    92,
    'WAITING'
WHERE NOT EXISTS (SELECT 1 FROM appointment_waitlist WHERE id = 'aa111111-1111-4111-8111-111111111111');

INSERT INTO appointment_waitlist (
    id, patient_id, specialty_id, preferred_provider_id, modality, commune,
    contact_phone, priority_score, status
)
SELECT
    'aa222222-2222-4222-8222-222222222222',
    (SELECT id FROM users WHERE rut = '18293847-5'),
    (SELECT id FROM specialties WHERE code_deis = 'DEIS-01-001'),
    (SELECT id FROM providers WHERE rnpi_registration = 'RNPI-778924'),
    'BOTH',
    'San Carlos',
    '+56973215504',
    85,
    'WAITING'
WHERE NOT EXISTS (SELECT 1 FROM appointment_waitlist WHERE id = 'aa222222-2222-4222-8222-222222222222');

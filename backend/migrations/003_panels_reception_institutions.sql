-- =============================================================================
-- MedicApp (IACHI SpA — Región de Ñuble, Chile)
-- Migración 003: Instituciones (Solo Agendamiento / Suite Completa),
-- Rol Recepción/Secretaría, Horarios de Médicos y Pagos Presenciales en Mesón
-- =============================================================================

-- 1. Ampliar roles RBAC para incorporar RECEPTIONIST (Secretaría / Recepción Institucional)
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('PATIENT', 'DOCTOR', 'RECEPTIONIST', 'ADMIN'));

-- 2. Tabla institutions (Soporte Multi-Tenant B2B y Modo "Solo Agendamiento")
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

-- Institución base piloto Región de Ñuble
INSERT INTO institutions (id, name, rut, commune, address, scheduling_only, telemedicine_enabled, active)
VALUES (
    'e1111111-1111-4111-8111-111111111111',
    'Centro Medico IACHI Chillan',
    '77892410-K',
    'Chillan',
    'Av. Libertad 540, Chillan, Region de Nuble',
    false,
    true,
    true
)
ON CONFLICT (rut) DO NOTHING;

-- Vincular usuarios (secretaría/admin) y prestadores a institución
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS institution_id UUID REFERENCES institutions(id);

ALTER TABLE providers
    ADD COLUMN IF NOT EXISTS institution_id UUID REFERENCES institutions(id);

UPDATE providers
SET institution_id = 'e1111111-1111-4111-8111-111111111111'
WHERE institution_id IS NULL;

-- 3. Tabla provider_schedules (Bloques y turnos configurables por médico)
CREATE TABLE IF NOT EXISTS provider_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 6), -- 1=Lunes .. 6=Sábado
    start_time TIME NOT NULL,
    end_time TIME NOT NULL CHECK (end_time > start_time),
    slot_minutes SMALLINT NOT NULL DEFAULT 30 CHECK (slot_minutes IN (15, 20, 30, 45, 60)),
    modality VARCHAR(20) NOT NULL DEFAULT 'BOTH'
        CHECK (modality IN ('IN_PERSON', 'TELEMEDICINE', 'BOTH')),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (provider_id, day_of_week)
);

-- Seed de horarios base Lunes a Viernes (09:00 - 18:00) para todos los médicos demo
INSERT INTO provider_schedules (provider_id, day_of_week, start_time, end_time, slot_minutes, modality, active)
SELECT p.id, d.dow, '09:00'::TIME, '18:00'::TIME, 30, 'BOTH', true
FROM providers p
CROSS JOIN (VALUES (1), (2), (3), (4), (5)) AS d(dow)
ON CONFLICT (provider_id, day_of_week) DO NOTHING;

-- 4. Extender tabla appointments con modalidad, pago presencial y estados clínicos de sala
ALTER TABLE appointments DROP CONSTRAINT IF EXISTS appointments_status_check;
ALTER TABLE appointments ADD CONSTRAINT appointments_status_check
    CHECK (status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'COMPLETED', 'NO_SHOW'));

ALTER TABLE appointments
    ADD COLUMN IF NOT EXISTS modality VARCHAR(20) NOT NULL DEFAULT 'TELEMEDICINE'
        CHECK (modality IN ('TELEMEDICINE', 'IN_PERSON')),
    ADD COLUMN IF NOT EXISTS payment_method VARCHAR(30) NOT NULL DEFAULT 'FLOW'
        CHECK (payment_method IN ('FLOW', 'WEBPAY', 'CASH', 'DEBIT_CARD', 'CREDIT_CARD', 'TRANSFER', 'FONASA_BONO')),
    ADD COLUMN IF NOT EXISTS payment_receipt_number VARCHAR(80),
    ADD COLUMN IF NOT EXISTS payment_recorded_by UUID REFERENCES users(id),
    ADD COLUMN IF NOT EXISTS payment_notes TEXT,
    ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS institution_id UUID REFERENCES institutions(id);

-- Actualizar índice único parcial anti-colisión para incluir CHECKED_IN
DROP INDEX IF EXISTS uq_active_provider_slot;
CREATE UNIQUE INDEX uq_active_provider_slot
    ON appointments (provider_id, slot_start)
    WHERE status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN');

-- 5. Usuario demo de Secretaría / Recepción (Contraseña: MedicApp2026!)
INSERT INTO users (id, rut, first_name, last_name, email, password_hash, role, is_2fa_enabled, active, institution_id)
VALUES (
    'f1111111-1111-4111-8111-111111111111',
    '16901234-5',
    'Sofia',
    'Morales Vera',
    'recepcion@iachi.cl',
    '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY',
    'RECEPTIONIST',
    false,
    true,
    'e1111111-1111-4111-8111-111111111111'
)
ON CONFLICT (rut) DO NOTHING;

-- 6. Citas presenciales demo registradas en recepción (Efectivo y Tarjeta Débito)
INSERT INTO appointments (
    id, patient_id, provider_id, slot_start, slot_end, status, payment_status,
    copay_amount, platform_fee_amount, provider_net_amount, payment_reference,
    modality, payment_method, payment_receipt_number, payment_recorded_by,
    payment_notes, paid_at, institution_id
)
SELECT
    'd3333333-3333-4333-8333-333333333333',
    (SELECT id FROM users WHERE rut = '19482910-8'),
    (SELECT id FROM providers WHERE rnpi_registration = 'RNPI-778924'),
    CURRENT_TIMESTAMP + INTERVAL '30 minutes',
    CURRENT_TIMESTAMP + INTERVAL '1 hour',
    'CHECKED_IN',
    'PAID',
    25000.00,
    1750.00,
    23250.00,
    'MESON-BOL-2026-0041',
    'IN_PERSON',
    'DEBIT_CARD',
    'POS-TBK-88412',
    'f1111111-1111-4111-8111-111111111111',
    'Pago presencial con tarjeta debito en meson Chillan.',
    CURRENT_TIMESTAMP - INTERVAL '10 minutes',
    'e1111111-1111-4111-8111-111111111111'
WHERE NOT EXISTS (SELECT 1 FROM appointments WHERE id = 'd3333333-3333-4333-8333-333333333333');

INSERT INTO appointments (
    id, patient_id, provider_id, slot_start, slot_end, status, payment_status,
    copay_amount, platform_fee_amount, provider_net_amount, payment_reference,
    modality, payment_method, payment_receipt_number, payment_recorded_by,
    payment_notes, paid_at, institution_id
)
SELECT
    'd4444444-4444-4444-8444-444444444444',
    (SELECT id FROM users WHERE rut = '18293847-5'),
    (SELECT id FROM providers WHERE rnpi_registration = 'RNPI-482910'),
    CURRENT_TIMESTAMP + INTERVAL '2 hours',
    CURRENT_TIMESTAMP + INTERVAL '2 hours 30 minutes',
    'CONFIRMED',
    'PAID',
    28000.00,
    1960.00,
    26040.00,
    'MESON-EFEC-2026-0042',
    'IN_PERSON',
    'CASH',
    'REC-EF-0042',
    'f1111111-1111-4111-8111-111111111111',
    'Pago presencial en efectivo registrado por recepcion.',
    CURRENT_TIMESTAMP - INTERVAL '25 minutes',
    'e1111111-1111-4111-8111-111111111111'
WHERE NOT EXISTS (SELECT 1 FROM appointments WHERE id = 'd4444444-4444-4444-8444-444444444444');

CREATE INDEX IF NOT EXISTS idx_provider_schedules_provider
    ON provider_schedules (provider_id, day_of_week);

CREATE INDEX IF NOT EXISTS idx_appointments_institution_slot
    ON appointments (institution_id, slot_start DESC);

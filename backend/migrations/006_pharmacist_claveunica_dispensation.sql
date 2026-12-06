-- =============================================================================
-- MedicApp (IACHI SpA — Región de Ñuble, Chile)
-- Migración 006: Rol PHARMACIST (UC-08), Federación ClaveÚnica OIDC
-- y Trazabilidad Forense de Dispensación Única (D.S. 58/2020 MINSAL)
-- =============================================================================

-- 1. Ampliar restricción CHECK de roles RBAC en users incorporando PHARMACIST
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('PATIENT', 'DOCTOR', 'RECEPTIONIST', 'PHARMACIST', 'ADMIN'));

-- 2. Soporte de identidad federada ClaveÚnica OIDC (Secretaría de Gobierno Digital)
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS claveunica_sub VARCHAR(128) UNIQUE;

-- 3. Atribución forense del Químico Farmacéutico en dispensación única de recetas (UC-08)
ALTER TABLE prescriptions
    ADD COLUMN IF NOT EXISTS dispensed_by UUID REFERENCES users(id),
    ADD COLUMN IF NOT EXISTS dispensed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_prescriptions_dispensed_by
    ON prescriptions (dispensed_by, dispensed_at DESC)
    WHERE dispensed_by IS NOT NULL;

-- 4. Usuario semilla verificado para rol PHARMACIST (Contraseña demo: MedicApp2026!)
-- RUT 17456891-K validado algorítmicamente mediante Módulo 11
INSERT INTO users (id, rut, first_name, last_name, email, password_hash, role, is_2fa_enabled, active, institution_id)
VALUES (
    'f2222222-2222-4222-8222-222222222222',
    '17456891-K',
    'Valeria',
    'Riquelme Soto',
    'farmacia@iachi.cl',
    '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY',
    'PHARMACIST',
    false,
    true,
    'e1111111-1111-4111-8111-111111111111'
)
ON CONFLICT (rut) DO NOTHING;

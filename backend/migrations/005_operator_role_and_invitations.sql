-- =============================================================================
-- MedicApp (IACHI SpA) — Migración 005
-- Rol OPERATOR (operador global Medicap) + tabla institution_invitations
-- =============================================================================

-- 1. Ampliar CHECK de roles para incluir OPERATOR
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('PATIENT', 'DOCTOR', 'RECEPTIONIST', 'ADMIN', 'OPERATOR'));

-- 2. Tabla de invitaciones de un solo uso para onboarding de clínicas
CREATE TABLE IF NOT EXISTS institution_invitations (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institution_id UUID NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
    token_hash  VARCHAR(64) NOT NULL UNIQUE,  -- SHA-256 hex del token enviado
    role        VARCHAR(20) NOT NULL DEFAULT 'ADMIN'
                    CHECK (role IN ('ADMIN', 'RECEPTIONIST', 'DOCTOR')),
    email       VARCHAR(254) NOT NULL,
    created_by  UUID NOT NULL REFERENCES users(id),
    used_at     TIMESTAMPTZ,
    expires_at  TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '72 hours'),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_invitations_token ON institution_invitations(token_hash);
CREATE INDEX IF NOT EXISTS idx_invitations_institution ON institution_invitations(institution_id);

-- 3. Tabla de solicitudes comerciales del sitio público
CREATE TABLE IF NOT EXISTS demo_requests (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        VARCHAR(150) NOT NULL,
    clinic_name VARCHAR(150) NOT NULL,
    email       VARCHAR(254) NOT NULL,
    phone       VARCHAR(20),
    goal        TEXT,
    status      VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                    CHECK (status IN ('PENDING', 'CONTACTED', 'DEMO_DONE', 'CLOSED')),
    notes       TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_demo_requests_status ON demo_requests(status);
CREATE INDEX IF NOT EXISTS idx_demo_requests_email ON demo_requests(lower(email));

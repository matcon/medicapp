-- =============================================================================
-- MedicApp (IACHI SpA — Región de Ñuble, Chile)
-- Script 02: Seed Consolidado e Idempotente de Datos de Demostración
-- Incluye: Institución IACHI SpA, 12 Especialidades DEIS, 5 Roles RBAC
--          (PATIENT, DOCTOR, RECEPTIONIST, PHARMACIST, ADMIN), Prestadores
--          RNPI, Horarios Semanales (provider_schedules) y Citas Demo.
-- =============================================================================
-- Contraseña común de entorno demo: MedicApp2026!
-- Hash Argon2id: $argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY

-- 1. Institución Piloto Región de Ñuble
INSERT INTO institutions (id, name, rut, commune, address, scheduling_only, telemedicine_enabled, active)
VALUES (
    'e1111111-1111-4111-8111-111111111111',
    'Servicios Tecnologicos Integrales Medicapp',
    '77892410-K',
    'Chillan',
    'Av. Libertad 540, Chillan, Region de Nuble',
    false,
    true,
    true
)
ON CONFLICT (rut) DO NOTHING;

-- 2. Catálogo de Especialidades Médicas DEIS / FONASA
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

-- 3. Usuarios Demo de los 5 Roles RBAC
INSERT INTO users (id, rut, first_name, last_name, email, password_hash, role, is_2fa_enabled, active, institution_id)
VALUES
    -- Médicos (DOCTOR)
    ('a1111111-1111-4111-8111-111111111111', '16345892-6', 'Marcela', 'Gonzalez Rojas', 'mgonzalez@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'DOCTOR', false, true, 'e1111111-1111-4111-8111-111111111111'),
    ('a2222222-2222-4222-8222-222222222222', '17456912-6', 'Camila', 'Sepulveda Soto', 'csepulveda@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'DOCTOR', false, true, 'e1111111-1111-4111-8111-111111111111'),
    ('a3333333-3333-4333-8333-333333333333', '14567890-0', 'Rodrigo', 'Fuentes Valdes', 'rfuentes@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'DOCTOR', false, true, 'e1111111-1111-4111-8111-111111111111'),
    ('a4444444-4444-4444-8444-444444444444', '15678901-1', 'Valentina', 'Soto Parra', 'vsoto@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'DOCTOR', false, true, 'e1111111-1111-4111-8111-111111111111'),
    ('a5555555-5555-4555-8555-555555555555', '13789012-7', 'Andres', 'Munoz Carrasco', 'amunoz@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'DOCTOR', false, true, 'e1111111-1111-4111-8111-111111111111'),
    ('a6666666-6666-4666-8666-666666666666', '15892410-2', 'Matias', 'Contreras Lagos', 'mcontreras@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'DOCTOR', false, true, 'e1111111-1111-4111-8111-111111111111'),
    -- Pacientes (PATIENT)
    ('b1111111-1111-4111-8111-111111111111', '19482910-8', 'Maria Ignacia', 'Sanhueza Rivas', 'maria.sanhueza@gmail.com', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'PATIENT', false, true, NULL),
    ('b2222222-2222-4222-8222-222222222222', '18293847-5', 'Juan', 'Perez Morales', 'juan.perez@nuble.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'PATIENT', false, true, NULL),
    -- Secretaría / Recepción (RECEPTIONIST)
    ('f1111111-1111-4111-8111-111111111111', '16901234-5', 'Sofia', 'Morales Vera', 'recepcion@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'RECEPTIONIST', false, true, 'e1111111-1111-4111-8111-111111111111'),
    -- Químico Farmacéutico (PHARMACIST — UC-08)
    ('f2222222-2222-4222-8222-222222222222', '17456891-K', 'Valeria', 'Riquelme Soto', 'farmacia@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'PHARMACIST', false, true, 'e1111111-1111-4111-8111-111111111111'),
    -- Administrador / Oficial DPO (ADMIN)
    ('c1111111-1111-4111-8111-111111111111', '12345678-5', 'Pedro M.', 'Contreras Lagos', 'dpo@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'ADMIN', false, true, 'e1111111-1111-4111-8111-111111111111')
ON CONFLICT (rut) DO NOTHING;

-- 4. Prestadores Médicos Acreditados RNPI
INSERT INTO providers (id, user_id, rnpi_registration, specialty_id, institution_id, telemedicine_enabled, consultation_fee_clp, rnpi_verified, bio)
VALUES
    ('b1010101-1010-4101-8101-101010101010', 'a1111111-1111-4111-8111-111111111111', 'RNPI-482910', (SELECT id FROM specialties WHERE code_deis = 'DEIS-02-001'), 'e1111111-1111-4111-8111-111111111111', true, 28000.00, true, 'Especialista en Medicina Interna y manejo integral de enfermedades cronicas en Chillan.'),
    ('b2020202-2020-4202-8202-202020202020', 'a2222222-2222-4222-8222-222222222222', 'RNPI-603218', (SELECT id FROM specialties WHERE code_deis = 'DEIS-03-001'), 'e1111111-1111-4111-8111-111111111111', true, 26000.00, true, 'Pediatra certificada, atencion integral infantil y control de nino sano en Chillan Viejo.'),
    ('b3030303-3030-4303-8303-303030303030', 'a3333333-3333-4333-8333-333333333333', 'RNPI-519044', (SELECT id FROM specialties WHERE code_deis = 'DEIS-04-001'), 'e1111111-1111-4111-8111-111111111111', true, 32000.00, true, 'Dermatologo clinico con tele-diagnostico de lesiones cutaneas en San Carlos.'),
    ('b4040404-4040-4404-8404-404040404040', 'a4444444-4444-4444-8444-444444444444', 'RNPI-654321', (SELECT id FROM specialties WHERE code_deis = 'DEIS-06-001'), 'e1111111-1111-4111-8111-111111111111', true, 35000.00, true, 'Neurologa clinica, atencion de cefaleas, epilepsia y trastornos del sueno en Nuble.'),
    ('b5050505-5050-4505-8505-505050505050', 'a5555555-5555-4555-8555-555555555555', 'RNPI-390112', (SELECT id FROM specialties WHERE code_deis = 'DEIS-05-001'), 'e1111111-1111-4111-8111-111111111111', true, 38000.00, true, 'Psiquiatra de adultos, tele-salud mental comunitaria en Bulnes.'),
    ('b6060606-6060-4606-8606-606060606060', 'a6666666-6666-4666-8666-666666666666', 'RNPI-778924', (SELECT id FROM specialties WHERE code_deis = 'DEIS-01-001'), 'e1111111-1111-4111-8111-111111111111', true, 25000.00, true, 'Medico Cirujano General, atencion presencial y telemedicina integral en Chillan.')
ON CONFLICT (rnpi_registration) DO NOTHING;

-- 5. Bloques Horarios Semanales (Lunes a Viernes 09:00 - 18:00, bloques de 30 min)
INSERT INTO provider_schedules (provider_id, day_of_week, start_time, end_time, slot_minutes, modality, active)
SELECT p.id, d.dow, '09:00'::TIME, '18:00'::TIME, 30, 'BOTH', true
FROM providers p
CROSS JOIN (VALUES (1), (2), (3), (4), (5)) AS d(dow)
ON CONFLICT (provider_id, day_of_week) DO NOTHING;

-- 6. Citas de Demostración (Telemedicina y Presencial en Mesón)
INSERT INTO appointments (id, patient_id, provider_id, institution_id, slot_start, slot_end, status, payment_status, copay_amount, provider_net_amount, webrtc_room_token)
SELECT
    'd1111111-1111-4111-8111-111111111111',
    (SELECT id FROM users WHERE rut = '18293847-5'),
    (SELECT id FROM providers WHERE rnpi_registration = 'RNPI-778924'),
    'e1111111-1111-4111-8111-111111111111',
    CURRENT_TIMESTAMP + INTERVAL '1 hour',
    CURRENT_TIMESTAMP + INTERVAL '1 hour 30 minutes',
    'CONFIRMED',
    'PAID',
    25000.00,
    23250.00,
    'room-nuble-2026'
WHERE NOT EXISTS (SELECT 1 FROM appointments WHERE id = 'd1111111-1111-4111-8111-111111111111');

INSERT INTO appointments (
    id, patient_id, provider_id, institution_id, slot_start, slot_end, status, payment_status,
    copay_amount, platform_fee_amount, provider_net_amount, payment_reference,
    modality, payment_method, payment_receipt_number, payment_recorded_by,
    payment_notes, paid_at
)
SELECT
    'd3333333-3333-4333-8333-333333333333',
    (SELECT id FROM users WHERE rut = '19482910-8'),
    (SELECT id FROM providers WHERE rnpi_registration = 'RNPI-778924'),
    'e1111111-1111-4111-8111-111111111111',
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
    CURRENT_TIMESTAMP - INTERVAL '10 minutes'
WHERE NOT EXISTS (SELECT 1 FROM appointments WHERE id = 'd3333333-3333-4333-8333-333333333333');

-- 7. Candidatos en Lista de Espera Rural (Motor Anti-NSP Ñuble)
INSERT INTO appointment_waitlist (
    id, patient_id, specialty_id, preferred_provider_id, modality, commune,
    contact_phone, priority_score, status
)
SELECT
    'w1111111-1111-4111-8111-111111111111',
    (SELECT id FROM users WHERE rut = '19482910-8'),
    (SELECT id FROM specialties WHERE code_deis = 'DEIS-02-001'),
    (SELECT id FROM providers WHERE rnpi_registration = 'RNPI-482910'),
    'TELEMEDICINE',
    'Coihueco',
    '+56984120933',
    92,
    'WAITING'
WHERE NOT EXISTS (SELECT 1 FROM appointment_waitlist WHERE id = 'w1111111-1111-4111-8111-111111111111');

INSERT INTO appointment_waitlist (
    id, patient_id, specialty_id, preferred_provider_id, modality, commune,
    contact_phone, priority_score, status
)
SELECT
    'w2222222-2222-4222-8222-222222222222',
    (SELECT id FROM users WHERE rut = '18293847-5'),
    (SELECT id FROM specialties WHERE code_deis = 'DEIS-01-001'),
    (SELECT id FROM providers WHERE rnpi_registration = 'RNPI-778924'),
    'BOTH',
    'San Carlos',
    '+56973215504',
    85,
    'WAITING'
WHERE NOT EXISTS (SELECT 1 FROM appointment_waitlist WHERE id = 'w2222222-2222-4222-8222-222222222222');

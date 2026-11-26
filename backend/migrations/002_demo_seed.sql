-- =============================================================================
-- MedicApp (IACHI SpA — Región de Ñuble, Chile)
-- Migración 002: Seed de Datos de Demostración para Exposición / Defensa
-- Médicos RNPI, Pacientes, Citas en Varios Estados y Auditoría
-- =============================================================================

-- Contraseña para todos los usuarios demo: MedicApp2026!
-- Hash Argon2id verificado: $argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY

-- 1. Usuarios Médicos
INSERT INTO users (id, rut, first_name, last_name, email, password_hash, role, is_2fa_enabled, active)
VALUES
    ('a1111111-1111-4111-8111-111111111111', '16345892-6', 'Marcela', 'Gonzalez Rojas', 'mgonzalez@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'DOCTOR', false, true),
    ('a2222222-2222-4222-8222-222222222222', '17456912-6', 'Camila', 'Sepulveda Soto', 'csepulveda@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'DOCTOR', false, true),
    ('a3333333-3333-4333-8333-333333333333', '14567890-0', 'Rodrigo', 'Fuentes Valdes', 'rfuentes@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'DOCTOR', false, true),
    ('a4444444-4444-4444-8444-444444444444', '15678901-1', 'Valentina', 'Soto Parra', 'vsoto@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'DOCTOR', false, true),
    ('a5555555-5555-4555-8555-555555555555', '13789012-7', 'Andres', 'Munoz Carrasco', 'amunoz@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'DOCTOR', false, true),
    ('a6666666-6666-4666-8666-666666666666', '15892410-2', 'Matias', 'Contreras Lagos', 'mcontreras@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'DOCTOR', false, true)
ON CONFLICT (rut) DO NOTHING;

-- 2. Usuarios Pacientes y Admin
INSERT INTO users (id, rut, first_name, last_name, email, password_hash, role, is_2fa_enabled, active)
VALUES
    ('b1111111-1111-4111-8111-111111111111', '19482910-8', 'Maria Ignacia', 'Sanhueza Rivas', 'maria.sanhueza@gmail.com', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'PATIENT', false, true),
    ('b2222222-2222-4222-8222-222222222222', '18293847-5', 'Juan', 'Perez Morales', 'juan.perez@nuble.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'PATIENT', false, true),
    ('c1111111-1111-4111-8111-111111111111', '12345678-5', 'Pedro M.', 'Contreras Lagos', 'dpo@iachi.cl', '$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY', 'ADMIN', false, true)
ON CONFLICT (rut) DO NOTHING;

-- 3. Prestadores Médicos RNPI
INSERT INTO providers (id, user_id, rnpi_registration, specialty_id, telemedicine_enabled, consultation_fee_clp, rnpi_verified, bio)
VALUES
    ('b1010101-1010-4101-8101-101010101010', 'a1111111-1111-4111-8111-111111111111', 'RNPI-482910', (SELECT id FROM specialties WHERE code_deis = 'DEIS-02-001'), true, 28000.00, true, 'Especialista en Medicina Interna y manejo integral de enfermedades cronicas en Chillan.'),
    ('b2020202-2020-4202-8202-202020202020', 'a2222222-2222-4222-8222-222222222222', 'RNPI-603218', (SELECT id FROM specialties WHERE code_deis = 'DEIS-03-001'), true, 26000.00, true, 'Pediatra certificada, atencion integral infantil y control de nino sano en Chillan Viejo.'),
    ('b3030303-3030-4303-8303-303030303030', 'a3333333-3333-4333-8333-333333333333', 'RNPI-519044', (SELECT id FROM specialties WHERE code_deis = 'DEIS-04-001'), true, 32000.00, true, 'Dermatologo clinico con tele-diagnostico de lesiones cutaneas en San Carlos.'),
    ('b4040404-4040-4404-8404-404040404040', 'a4444444-4444-4444-8444-444444444444', 'RNPI-654321', (SELECT id FROM specialties WHERE code_deis = 'DEIS-06-001'), true, 35000.00, true, 'Neurologa clinica, atencion de cefaleas, epilepsia y trastornos del sueno en Nuble.'),
    ('b5050505-5050-4505-8505-505050505050', 'a5555555-5555-4555-8555-555555555555', 'RNPI-390112', (SELECT id FROM specialties WHERE code_deis = 'DEIS-05-001'), true, 38000.00, true, 'Psiquiatra de adultos, tele-salud mental comunitaria en Bulnes.'),
    ('b6060606-6060-4606-8606-606060606060', 'a6666666-6666-4666-8666-666666666666', 'RNPI-778924', (SELECT id FROM specialties WHERE code_deis = 'DEIS-01-001'), true, 25000.00, true, 'Medico Cirujano General, atencion presencial y telemedicina integral en Chillan.')
ON CONFLICT (rnpi_registration) DO NOTHING;

-- 4. Citas de Ejemplo
-- Cita 1: Telemedicina CONFIRMED para hoy con room token oficial
INSERT INTO appointments (id, patient_id, provider_id, slot_start, slot_end, status, payment_status, copay_amount, provider_net_amount, webrtc_room_token)
SELECT
    'd1111111-1111-4111-8111-111111111111',
    (SELECT id FROM users WHERE rut = '18293847-5'),
    (SELECT id FROM providers WHERE rnpi_registration = 'RNPI-778924'),
    CURRENT_TIMESTAMP + INTERVAL '1 hour',
    CURRENT_TIMESTAMP + INTERVAL '1 hour 30 minutes',
    'CONFIRMED',
    'PAID',
    25000.00,
    23250.00,
    'room-nuble-2026'
WHERE NOT EXISTS (SELECT 1 FROM appointments WHERE id = 'd1111111-1111-4111-8111-111111111111');

-- Cita 2: Cita COMPLETED
INSERT INTO appointments (id, patient_id, provider_id, slot_start, slot_end, status, payment_status, copay_amount, provider_net_amount, webrtc_room_token)
SELECT
    'd2222222-2222-4222-8222-222222222222',
    (SELECT id FROM users WHERE rut = '18293847-5'),
    (SELECT id FROM providers WHERE rnpi_registration = 'RNPI-482910'),
    CURRENT_TIMESTAMP - INTERVAL '2 days',
    CURRENT_TIMESTAMP - INTERVAL '2 days' + INTERVAL '30 minutes',
    'COMPLETED',
    'PAID',
    28000.00,
    26040.00,
    'room-prev-4829'
WHERE NOT EXISTS (SELECT 1 FROM appointments WHERE id = 'd2222222-2222-4222-8222-222222222222');

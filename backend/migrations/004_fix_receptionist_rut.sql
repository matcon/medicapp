-- 004_fix_receptionist_rut.sql
-- Corrección de RUT demo de recepción a formato válido módulo 11 (16901234-2)

UPDATE users
SET rut = '16901234-2'
WHERE id = 'f1111111-1111-4111-8111-111111111111' OR rut = '16901234-5';

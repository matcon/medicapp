-- =============================================================================
-- MedicApp (IACHI SpA — Región de Ñuble, Chile)
-- Script 03: Verificación Transaccional de Integridad ACID, RBAC y WORM (P0001)
-- Ejecuta aserciones dentro de un bloque transaccional con ROLLBACK limpio.
-- =============================================================================

BEGIN;

DO $$
DECLARE
    v_table_count INTEGER;
    v_pharmacist_exists BOOLEAN;
    v_worm_blocked BOOLEAN := false;
    v_slot_blocked BOOLEAN := false;
    v_patient_id UUID;
    v_provider_id UUID;
    v_appt_id UUID := gen_random_uuid();
    v_record_id UUID := gen_random_uuid();
    v_slot TIMESTAMPTZ := date_trunc('hour', CURRENT_TIMESTAMP + INTERVAL '10 days');
BEGIN
    -- 1. Verificar existencia de las 12 tablas del modelo relacional 3NF
    SELECT COUNT(*) INTO v_table_count
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN (
          'institutions', 'users', 'specialties', 'providers',
          'provider_schedules', 'appointments', 'informed_consents',
          'medical_records', 'prescriptions', 'arco_requests', 'audit_logs',
          'appointment_waitlist'
      );

    IF v_table_count <> 12 THEN
        RAISE EXCEPTION 'Faltan tablas en el esquema: encontradas %, esperadas 12', v_table_count;
    END IF;

    -- 2. Verificar presencia del rol PHARMACIST (UC-08)
    SELECT EXISTS(SELECT 1 FROM users WHERE role = 'PHARMACIST') INTO v_pharmacist_exists;
    IF NOT v_pharmacist_exists THEN
        RAISE EXCEPTION 'No existe usuario semilla con rol PHARMACIST';
    END IF;

    SELECT id INTO v_patient_id FROM users WHERE role = 'PATIENT' LIMIT 1;
    SELECT id INTO v_provider_id FROM providers LIMIT 1;

    -- 3. Verificar índice único parcial anti-colisión uq_active_provider_slot (TC-01)
    INSERT INTO appointments (id, patient_id, provider_id, slot_start, slot_end, status, payment_status, copay_amount)
    VALUES (v_appt_id, v_patient_id, v_provider_id, v_slot, v_slot + INTERVAL '30 minutes', 'RESERVED', 'PENDING', 25000.00);

    BEGIN
        INSERT INTO appointments (patient_id, provider_id, slot_start, slot_end, status, payment_status, copay_amount)
        VALUES (v_patient_id, v_provider_id, v_slot, v_slot + INTERVAL '30 minutes', 'RESERVED', 'PENDING', 25000.00);
    EXCEPTION WHEN unique_violation THEN
        v_slot_blocked := true;
    END;

    IF NOT v_slot_blocked THEN
        RAISE EXCEPTION 'FALLO CRITICO: uq_active_provider_slot no bloqueo doble reserva concurrente';
    END IF;

    -- 4. Verificar inmutabilidad WORM en medical_records (SQLSTATE P0001 — TC-02 / D.S. 41)
    INSERT INTO medical_records (
        id, appointment_id, patient_id, provider_id, anamnesis, cie10_code,
        indications, record_hash, worm_object_key, enc_key_id
    ) VALUES (
        v_record_id, v_appt_id, v_patient_id, v_provider_id,
        'Control preventivo de verificacion WORM', 'Z00.0', 'Sin indicaciones',
        repeat('a', 64), 'worm/verify/' || v_record_id::TEXT || '.enc.json', 'iachi-nuble-kek-2026-v1'
    );

    BEGIN
        UPDATE medical_records SET anamnesis = 'INTENTO DE ALTERACION' WHERE id = v_record_id;
    EXCEPTION WHEN SQLSTATE 'P0001' THEN
        v_worm_blocked := true;
    END;

    IF NOT v_worm_blocked THEN
        RAISE EXCEPTION 'FALLO CRITICO: trg_medical_records_immutable no bloqueo UPDATE con P0001';
    END IF;

    RAISE NOTICE 'OK: 12 tablas verificadas, rol PHARMACIST activo, uq_active_provider_slot=PASS, WORM P0001=PASS';
END $$;

ROLLBACK;

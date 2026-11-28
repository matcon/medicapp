-- =============================================================================
-- MedicApp — Migración 005: Prevención ACID de doble reserva del mismo paciente
-- Impide que un mismo paciente reserve dos citas activas en el mismo bloque horario
-- aunque correspondan a especialistas distintos.
-- =============================================================================

-- 1. Sanear duplicados históricos manteniendo la cita más reciente por (patient_id, slot_start)
WITH ranked AS (
    SELECT
        id,
        ROW_NUMBER() OVER (
            PARTITION BY patient_id, slot_start
            ORDER BY created_at DESC, id DESC
        ) AS rn
    FROM appointments
    WHERE status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN')
)
UPDATE appointments
SET status = 'CANCELLED'
WHERE id IN (SELECT id FROM ranked WHERE rn > 1);

-- 2. Índice único parcial ACID por paciente y bloque horario activo
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_patient_slot
    ON appointments (patient_id, slot_start)
    WHERE status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN');

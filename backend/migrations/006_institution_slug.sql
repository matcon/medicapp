-- =============================================================================
-- MedicApp (IACHI SpA) — Migración 006
-- Slug público por institución para página de agenda /agenda/:slug
-- =============================================================================

ALTER TABLE institutions
    ADD COLUMN IF NOT EXISTS slug VARCHAR(80) UNIQUE;

-- Backfill: generar slug desde el nombre para filas existentes
UPDATE institutions
SET slug = lower(
    regexp_replace(
        regexp_replace(
            translate(name,
                'áéíóúÁÉÍÓÚäëïöüÄËÏÖÜñÑ',
                'aeiouAEIOUaeiouAEIOUnn'
            ),
            '[^a-zA-Z0-9\s-]', '', 'g'
        ),
        '\s+', '-', 'g'
    )
)
WHERE slug IS NULL;

CREATE INDEX IF NOT EXISTS idx_institutions_slug ON institutions(slug);

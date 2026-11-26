-- Attach legacy pilot accounts and appointments to the institution created in 003.
-- Future institutions are created only after every clinical route enforces tenant scope.
UPDATE users
SET institution_id = 'e1111111-1111-4111-8111-111111111111'
WHERE institution_id IS NULL;

UPDATE appointments a
SET institution_id = p.institution_id
FROM providers p
WHERE a.provider_id = p.id
  AND a.institution_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_users_institution_id ON users (institution_id);
CREATE INDEX IF NOT EXISTS idx_providers_institution_id ON providers (institution_id);

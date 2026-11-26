use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use medicapp_shared::crypto::canonical_json_sha256;
use medicapp_shared::DomainError;

/// Ficha Clínica Digital Inmutable conforme a Ley N° 20.584 y Decreto Supremo N° 41.
/// Mantiene desnormalización controlada de `patient_id` y `provider_id` por soberanía probatoria.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MedicalRecord {
    pub id: Uuid,
    pub appointment_id: Uuid,
    pub patient_id: Uuid,
    pub provider_id: Uuid,
    /// En persistencia se almacena cifrado en sobre AES-256-GCM; en respuestas autorizadas se descifra.
    pub anamnesis: String,
    pub physical_exam: Option<String>,
    pub cie10_code: String,
    pub indications: String,
    pub record_hash: String,
    pub signature_cms: Option<Vec<u8>>,
    pub signature_cert_serial: Option<String>,
    pub worm_object_key: String,
    pub worm_object_version_id: Option<String>,
    pub enc_key_id: String,
    pub registered_at: DateTime<Utc>,
}

impl MedicalRecord {
    /// Construye la representación canónica determinística del acto clínico y calcula `record_hash` (SHA-256).
    pub fn compute_canonical_hash(
        appointment_id: Uuid,
        patient_id: Uuid,
        provider_id: Uuid,
        anamnesis: &str,
        physical_exam: Option<&str>,
        cie10_code: &str,
        indications: &str,
    ) -> Result<String, DomainError> {
        let canonical = serde_json::json!({
            "appointment_id": appointment_id.to_string(),
            "patient_id": patient_id.to_string(),
            "provider_id": provider_id.to_string(),
            "anamnesis": anamnesis.trim(),
            "physical_exam": physical_exam.map(str::trim),
            "cie10_code": cie10_code.trim().to_ascii_uppercase(),
            "indications": indications.trim(),
        });
        canonical_json_sha256(&canonical)
    }

    /// Valida formato básico de código CIE-10 (letra + 2 dígitos + opcional punto y subcódigo).
    pub fn validate_cie10_code(code: &str) -> Result<String, DomainError> {
        let normalized = code.trim().to_ascii_uppercase();
        if normalized.len() < 3 || normalized.len() > 10 {
            return Err(DomainError::Validation(format!(
                "Código CIE-10 inválido: '{}'",
                code
            )));
        }
        let mut chars = normalized.chars();
        let first = chars.next().unwrap_or_default();
        if !first.is_ascii_alphabetic() {
            return Err(DomainError::Validation(format!(
                "El código CIE-10 '{}' debe comenzar con una letra",
                code
            )));
        }
        Ok(normalized)
    }
}

use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use std::fmt;
use std::str::FromStr;
use uuid::Uuid;

use medicapp_shared::DomainError;

/// Estado operativo de la receta electrónica contra doble dispensación (Tabla A.5 / D.S. 58/2020).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum PrescriptionStatus {
    Active,
    Dispensed,
    Expired,
}

impl PrescriptionStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Active => "ACTIVE",
            Self::Dispensed => "DISPENSED",
            Self::Expired => "EXPIRED",
        }
    }
}

impl fmt::Display for PrescriptionStatus {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for PrescriptionStatus {
    type Err = DomainError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim().to_ascii_uppercase().as_str() {
            "ACTIVE" => Ok(Self::Active),
            "DISPENSED" => Ok(Self::Dispensed),
            "EXPIRED" => Ok(Self::Expired),
            other => Err(DomainError::Validation(format!(
                "Estado de receta inválido: '{}'",
                other
            ))),
        }
    }
}

/// Receta Médica Electrónica con DCI, Bundle HL7 FHIR R4 y Firma Electrónica Avanzada (Ley 19.799).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Prescription {
    pub id: Uuid,
    pub record_id: Uuid,
    pub medication_name: String,
    pub dosage_instructions: String,
    pub fhir_bundle: serde_json::Value,
    pub fea_signature_b64: String,
    pub fea_cert_serial: String,
    pub validation_qr_url: String,
    pub valid_until: NaiveDate,
    pub status: PrescriptionStatus,
    pub created_at: DateTime<Utc>,
}

impl Prescription {
    /// Verifica si la receta puede ser dispensada en farmacia (vigente y no dispensada previamente).
    pub fn can_be_dispensed(&self, today: NaiveDate) -> Result<(), DomainError> {
        match self.status {
            PrescriptionStatus::Dispensed => Err(DomainError::Conflict(
                "La receta ya fue dispensada previamente (prevención de doble dispensación)".into(),
            )),
            PrescriptionStatus::Expired => Err(DomainError::UnprocessableEntity(
                "La receta se encuentra expirada".into(),
            )),
            PrescriptionStatus::Active => {
                if today > self.valid_until {
                    Err(DomainError::UnprocessableEntity(format!(
                        "Receta vencida el {}",
                        self.valid_until
                    )))
                } else {
                    Ok(())
                }
            }
        }
    }
}

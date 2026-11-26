use chrono::{DateTime, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Catálogo oficial de especialidades FONASA / DEIS (Tabla `specialties`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Specialty {
    pub id: Uuid,
    pub name: String,
    pub code_deis: String,
}

/// Prestador clínico individual acreditado en el Registro RNPI (Ley 21.541 / Tabla `providers`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Provider {
    pub id: Uuid,
    pub user_id: Uuid,
    pub rnpi_registration: String,
    pub specialty_id: Uuid,
    pub telemedicine_enabled: bool,
    pub consultation_fee_clp: Decimal,
    pub rnpi_verified: bool,
    pub bio: Option<String>,
    pub created_at: DateTime<Utc>,
}

impl Provider {
    /// Verifica si el facultativo está habilitado para brindar telemedicina conforme a Ley 21.541.
    pub fn can_practice_telemedicine(&self) -> bool {
        self.rnpi_verified && self.telemedicine_enabled && !self.rnpi_registration.trim().is_empty()
    }
}

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use medicapp_shared::crypto::sha256_hex;

/// Consentimiento informado de telemedicina firmado electrónicamente con hash SHA-256 e IP (RF-08 / Ley 20.584).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InformedConsent {
    pub id: Uuid,
    pub appointment_id: Uuid,
    pub patient_id: Uuid,
    pub consent_version: String,
    pub consent_text_hash: String,
    pub accepted_ip: String,
    pub user_agent: Option<String>,
    pub accepted_at: DateTime<Utc>,
}

impl InformedConsent {
    pub fn sign(
        appointment_id: Uuid,
        patient_id: Uuid,
        consent_version: String,
        consent_text: &str,
        accepted_ip: String,
        user_agent: Option<String>,
    ) -> Self {
        let consent_text_hash = sha256_hex(consent_text.trim().as_bytes());
        Self {
            id: Uuid::new_v4(),
            appointment_id,
            patient_id,
            consent_version,
            consent_text_hash,
            accepted_ip,
            user_agent,
            accepted_at: Utc::now(),
        }
    }
}

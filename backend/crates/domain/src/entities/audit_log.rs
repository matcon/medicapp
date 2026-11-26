use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use medicapp_shared::crypto::canonical_json_sha256;
use medicapp_shared::DomainError;

/// Evento inmutable de pista de auditoría forense conforme a Ley N° 21.663 (Tabla A.6).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AuditLog {
    pub id: Uuid,
    pub actor_user_id: Uuid,
    pub action: String,
    pub resource_affected: String,
    pub ip_address: String,
    pub payload_delta: Option<serde_json::Value>,
    pub payload_hash: String,
    pub timestamp: DateTime<Utc>,
}

impl AuditLog {
    pub fn build(
        actor_user_id: Uuid,
        action: impl Into<String>,
        resource_affected: impl Into<String>,
        ip_address: impl Into<String>,
        payload_delta: Option<serde_json::Value>,
    ) -> Result<Self, DomainError> {
        let id = Uuid::new_v4();
        let action = action.into();
        let resource_affected = resource_affected.into();
        let ip_address = ip_address.into();
        let timestamp = Utc::now();

        let hash_input = serde_json::json!({
            "id": id.to_string(),
            "actor_user_id": actor_user_id.to_string(),
            "action": &action,
            "resource_affected": &resource_affected,
            "ip_address": &ip_address,
            "payload_delta": &payload_delta,
            "timestamp": timestamp.to_rfc3339(),
        });

        let payload_hash = canonical_json_sha256(&hash_input)?;

        Ok(Self {
            id,
            actor_user_id,
            action,
            resource_affected,
            ip_address,
            payload_delta,
            payload_hash,
            timestamp,
        })
    }
}

use axum::{
    async_trait,
    extract::{FromRef, FromRequestParts},
    http::{header, request::Parts, HeaderMap},
};
use std::str::FromStr;
use uuid::Uuid;
use sqlx::Row;

use medicapp_domain::entities::user::UserRole;
use medicapp_shared::DomainError;

use crate::AppState;

/// Extractor autenticado JWT RS256 para handlers Axum (RF-01 / OWASP A01).
#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: Uuid,
    pub rut: String,
    pub role: UserRole,
    pub institution_id: Option<Uuid>,
}

impl AuthUser {
    /// Guardia RBAC que restringe el acceso a los roles autorizados.
    pub fn require_roles(&self, allowed: &[UserRole]) -> Result<(), DomainError> {
        if allowed.contains(&self.role) {
            Ok(())
        } else {
            Err(DomainError::Forbidden(format!(
                "El rol '{}' no está autorizado para esta operación",
                self.role.as_str()
            )))
        }
    }

    /// Clinic scope is loaded from the database on each request, so a moved or
    /// disabled account cannot keep using a stale tenant claim in its JWT.
    pub fn require_institution(&self) -> Result<Uuid, DomainError> {
        self.institution_id.ok_or_else(|| {
            DomainError::Forbidden("La cuenta no pertenece a una clínica activa".into())
        })
    }
}

#[async_trait]
impl<S> FromRequestParts<S> for AuthUser
where
    AppState: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = DomainError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> {
        let app_state = AppState::from_ref(state);
        let auth_header = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| DomainError::Unauthorized("Cabecera Authorization ausente".into()))?;

        let token = auth_header
            .strip_prefix("Bearer ")
            .or_else(|| auth_header.strip_prefix("bearer "))
            .ok_or_else(|| {
                DomainError::Unauthorized("Formato esperado: Authorization: Bearer <token>".into())
            })?;

        let claims = app_state.jwt_service.verify_token(token)?;
        let role = UserRole::from_str(&claims.role)?;

        let row = sqlx::query(
            "SELECT u.institution_id, u.role, u.rut FROM users u LEFT JOIN institutions i ON i.id = u.institution_id WHERE u.id = $1 AND u.active = true AND (u.institution_id IS NULL OR i.active = true)",
        )
        .bind(claims.sub)
        .fetch_optional(app_state.pg_adapter.pool())
        .await
        .map_err(|e| DomainError::Infrastructure(format!("Error verificando cuenta: {}", e)))?
        .ok_or_else(|| DomainError::Unauthorized("Cuenta inactiva o institución deshabilitada".into()))?;
        let current_role: String = row.try_get("role").map_err(|e| DomainError::Infrastructure(e.to_string()))?;
        let current_rut: String = row.try_get("rut").map_err(|e| DomainError::Infrastructure(e.to_string()))?;
        if current_role != role.as_str() || current_rut != claims.rut {
            return Err(DomainError::Unauthorized("La sesión ya no coincide con la cuenta".into()));
        }

        Ok(Self {
            user_id: claims.sub,
            rut: claims.rut,
            role,
            institution_id: row.try_get("institution_id").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        })
    }
}

/// Extrae la IP real del cliente respetando `X-Forwarded-For` / `CF-Connecting-IP` detrás de Caddy/Cloudflare.
pub fn extract_client_ip(headers: &HeaderMap) -> String {
    if let Some(cf_ip) = headers
        .get("cf-connecting-ip")
        .and_then(|v| v.to_str().ok())
    {
        return cf_ip.trim().to_string();
    }
    if let Some(xff) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
        if let Some(first) = xff.split(',').next() {
            let trimmed = first.trim();
            if !trimmed.is_empty() {
                return trimmed.to_string();
            }
        }
    }
    "127.0.0.1".to_string()
}

/// Extrae `User-Agent` para trazabilidad forense y consentimientos informados.
pub fn extract_user_agent(headers: &HeaderMap) -> Option<String> {
    headers
        .get(header::USER_AGENT)
        .and_then(|v| v.to_str().ok())
        .map(|s| s.to_string())
}

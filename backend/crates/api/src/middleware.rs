use axum::{
    async_trait,
    extract::{FromRef, FromRequestParts},
    http::{header, request::Parts, HeaderMap},
};
use std::str::FromStr;
use uuid::Uuid;

use medicapp_domain::entities::user::UserRole;
use medicapp_shared::DomainError;

use crate::AppState;

/// Extractor autenticado JWT RS256 para handlers Axum (RF-01 / OWASP A01).
#[derive(Debug, Clone)]
pub struct AuthUser {
    pub user_id: Uuid,
    pub rut: String,
    pub role: UserRole,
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

        Ok(Self {
            user_id: claims.sub,
            rut: claims.rut,
            role,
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

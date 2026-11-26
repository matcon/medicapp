use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::Serialize;
use thiserror::Error;

pub type AppResult<T> = Result<T, DomainError>;

/// Errores de dominio e infraestructura mapeados limpiamente a códigos HTTP estándar.
#[derive(Debug, Error)]
pub enum DomainError {
    #[error("RUT chileno inválido: {0}")]
    InvalidRut(String),

    #[error("Error de validación: {0}")]
    Validation(String),

    #[error("No autenticado: {0}")]
    Unauthorized(String),

    #[error("Acceso denegado (RBAC): {0}")]
    Forbidden(String),

    #[error("Recurso no encontrado: {0}")]
    NotFound(String),

    #[error("Conflicto de concurrencia en bloque horario: {0}")]
    SlotConflict(String),

    #[error("Conflicto de estado o recurso duplicado: {0}")]
    Conflict(String),

    #[error("Regla de negocio incumplida: {0}")]
    UnprocessableEntity(String),

    #[error("Intento de alteración detectado sobre registro inmutable (P0001): {0}")]
    TamperingDetected(String),

    #[error("Error criptográfico: {0}")]
    CryptoError(String),

    #[error("Error de infraestructura externa: {0}")]
    Infrastructure(String),

    #[error("Error interno del servidor: {0}")]
    Internal(String),
}

#[derive(Debug, Serialize)]
struct ErrorEnvelope {
    code: &'static str,
    message: String,
}

impl DomainError {
    pub fn status_code(&self) -> StatusCode {
        match self {
            Self::InvalidRut(_) | Self::Validation(_) => StatusCode::BAD_REQUEST,
            Self::Unauthorized(_) => StatusCode::UNAUTHORIZED,
            Self::Forbidden(_) => StatusCode::FORBIDDEN,
            Self::NotFound(_) => StatusCode::NOT_FOUND,
            Self::SlotConflict(_) | Self::Conflict(_) => StatusCode::CONFLICT,
            Self::UnprocessableEntity(_) | Self::TamperingDetected(_) => {
                StatusCode::UNPROCESSABLE_ENTITY
            }
            Self::CryptoError(_) | Self::Infrastructure(_) | Self::Internal(_) => {
                StatusCode::INTERNAL_SERVER_ERROR
            }
        }
    }

    pub fn error_code(&self) -> &'static str {
        match self {
            Self::InvalidRut(_) => "INVALID_RUT",
            Self::Validation(_) => "VALIDATION_ERROR",
            Self::Unauthorized(_) => "UNAUTHORIZED",
            Self::Forbidden(_) => "FORBIDDEN",
            Self::NotFound(_) => "NOT_FOUND",
            Self::SlotConflict(_) => "SLOT_CONFLICT",
            Self::Conflict(_) => "CONFLICT",
            Self::UnprocessableEntity(_) => "UNPROCESSABLE_ENTITY",
            Self::TamperingDetected(_) => "TAMPERING_DETECTED_P0001",
            Self::CryptoError(_) => "CRYPTO_ERROR",
            Self::Infrastructure(_) => "INFRASTRUCTURE_ERROR",
            Self::Internal(_) => "INTERNAL_SERVER_ERROR",
        }
    }
}

impl IntoResponse for DomainError {
    fn into_response(self) -> Response {
        let status = self.status_code();
        let body = ErrorEnvelope {
            code: self.error_code(),
            message: self.to_string(),
        };
        (status, Json(body)).into_response()
    }
}

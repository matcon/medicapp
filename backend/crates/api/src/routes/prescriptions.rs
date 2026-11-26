use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use uuid::Uuid;

use medicapp_domain::entities::{prescription::Prescription, user::UserRole};
use medicapp_shared::{
    dto::{CreatePrescriptionRequest, PrescriptionVerificationDto},
    AppResult, DomainError,
};

use crate::{
    middleware::{extract_client_ip, AuthUser},
    AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/prescriptions", post(create_prescription))
        .route("/api/v1/prescriptions/verify/:id", get(verify_prescription))
        .route(
            "/api/v1/prescriptions/:id/dispense",
            post(dispense_prescription),
        )
}

async fn create_prescription(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Json(payload): Json<CreatePrescriptionRequest>,
) -> AppResult<(StatusCode, Json<Prescription>)> {
    auth.require_roles(&[UserRole::Doctor])?;
    state.pg_adapter.require_record_institution(payload.record_id, auth.require_institution()?).await?;
    let ip = extract_client_ip(&headers);
    let rx = state
        .prescription_service
        .issue_prescription(auth.user_id, payload, &ip)
        .await?;
    Ok((StatusCode::CREATED, Json(rx)))
}

/// Endpoint público para validación en farmacias mediante lectura del código QR (UC-08).
async fn verify_prescription(
    State(state): State<AppState>,
    Path(id_str): Path<String>,
) -> AppResult<Json<PrescriptionVerificationDto>> {
    let id = match Uuid::parse_str(&id_str) {
        Ok(uuid) => uuid,
        Err(_) => {
            return Err(DomainError::NotFound(format!(
                "Receta electrónica '{}' no encontrada",
                id_str
            ))
            .into());
        }
    };
    let result = state.prescription_service.verify_prescription(id).await?;
    Ok(Json(result))
}

async fn dispense_prescription(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Path(id_str): Path<String>,
) -> AppResult<Json<Prescription>> {
    auth.require_roles(&[UserRole::Doctor, UserRole::Admin])?;
    let id = match Uuid::parse_str(&id_str) {
        Ok(uuid) => uuid,
        Err(_) => {
            return Err(DomainError::NotFound(format!(
                "Receta electrónica '{}' no encontrada",
                id_str
            ))
            .into());
        }
    };
    state.pg_adapter.require_prescription_institution(id, auth.require_institution()?).await?;
    let ip = extract_client_ip(&headers);
    let dispensed = state
        .prescription_service
        .dispense_prescription(id, auth.user_id, &ip)
        .await?;
    Ok(Json(dispensed))
}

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
    let ip = extract_client_ip(&headers);
    let rx = state
        .prescription_service
        .issue_prescription(auth.user_id, payload, &ip)
        .await?;
    tracing::info!(
        rx_id = %rx.id,
        medication = %rx.medication_name,
        cert_serial = %rx.fea_cert_serial,
        valid_until = %rx.valid_until,
        "🔏 [FEA / LEY 19.799] Receta médica emitida y firmada con Firma Electrónica Avanzada (PKCS#7 CMS)"
    );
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
    tracing::info!(
        rx_id = %result.id,
        status = %result.status,
        signature_valid = result.signature_valid,
        "🔍 [VALIDACION RECETA] Consulta de integridad de receta médica desde Farmacia/QR"
    );
    Ok(Json(result))
}

async fn dispense_prescription(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Path(id_str): Path<String>,
) -> AppResult<Json<Prescription>> {
    // UC-08 «include» UC-01: Solo un Químico Farmacéutico (PHARMACIST) o Administrador autenticado puede registrar la dispensación única
    auth.require_roles(&[UserRole::Pharmacist, UserRole::Admin])?;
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
    let ip = extract_client_ip(&headers);
    let dispensed = state
        .prescription_service
        .dispense_prescription(id, auth.user_id, &ip)
        .await?;
    tracing::info!(
        rx_id = %dispensed.id,
        status = %dispensed.status,
        "💊 [DISPENSACION RECETA] Receta marcada como DISPENSADA (prevención de doble dispensación D.S. 58/2020)"
    );
    Ok(Json(dispensed))
}

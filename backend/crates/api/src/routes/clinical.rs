use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use uuid::Uuid;

use medicapp_domain::entities::{
    consent::InformedConsent, medical_record::MedicalRecord, user::UserRole,
};
use medicapp_shared::{
    dto::{CreateClinicalRecordRequest, CreateConsentRequest},
    AppResult,
};

use crate::{
    middleware::{extract_client_ip, extract_user_agent, AuthUser},
    AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/consents", post(create_consent))
        .route("/api/v1/clinical-records", post(create_clinical_record))
        .route("/api/v1/clinical-records/:id", get(get_clinical_record))
        .route(
            "/api/v1/clinical-records/:id/fhir",
            get(get_clinical_record_fhir),
        )
}

async fn create_consent(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Json(payload): Json<CreateConsentRequest>,
) -> AppResult<(StatusCode, Json<InformedConsent>)> {
    auth.require_roles(&[UserRole::Patient])?;
    let appointment_id = Uuid::parse_str(&payload.appointment_id)
        .map_err(|_| medicapp_shared::DomainError::Validation("Identificador de cita inválido".into()))?;
    state.pg_adapter.require_appointment_institution(appointment_id, auth.require_institution()?).await?;
    let ip = extract_client_ip(&headers);
    let ua = extract_user_agent(&headers);
    let consent = state
        .clinical_service
        .register_consent(auth.user_id, payload, &ip, ua)
        .await?;
    Ok((StatusCode::CREATED, Json(consent)))
}

async fn create_clinical_record(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Json(payload): Json<CreateClinicalRecordRequest>,
) -> AppResult<(StatusCode, Json<MedicalRecord>)> {
    auth.require_roles(&[UserRole::Doctor])?;
    state.pg_adapter.require_appointment_institution(payload.appointment_id, auth.require_institution()?).await?;
    let ip = extract_client_ip(&headers);
    let record = state
        .clinical_service
        .create_clinical_record(auth.user_id, payload, &ip)
        .await?;
    Ok((StatusCode::CREATED, Json(record)))
}

async fn get_clinical_record(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<MedicalRecord>> {
    state.pg_adapter.require_record_institution(id, auth.require_institution()?).await?;
    let ip = extract_client_ip(&headers);
    let record = state
        .clinical_service
        .get_clinical_record(id, auth.user_id, auth.role, &ip)
        .await?;
    Ok(Json(record))
}

async fn get_clinical_record_fhir(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<serde_json::Value>> {
    state.pg_adapter.require_record_institution(id, auth.require_institution()?).await?;
    let ip = extract_client_ip(&headers);
    let bundle = state
        .clinical_service
        .export_record_fhir(id, auth.user_id, auth.role, &ip)
        .await?;
    Ok(Json(bundle))
}

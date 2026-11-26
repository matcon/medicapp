use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    routing::{get, patch, post},
    Json, Router,
};
use serde::Deserialize;
use std::str::FromStr;
use uuid::Uuid;

use medicapp_domain::entities::{
    appointment::AppointmentStatus, audit_log::AuditLog, user::UserRole,
};
use medicapp_infrastructure::postgres::reception_repo::{
    CreateInPersonAppointmentParams, EnrichedAppointmentDto, InstitutionDto,
    ProviderScheduleDayDto, RecordInPersonPaymentParams,
};
use medicapp_shared::AppResult;

use crate::{
    middleware::{extract_client_ip, AuthUser},
    AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/institutions/current", get(get_current_institution))
        .route(
            "/api/v1/institutions/current/mode",
            patch(update_institution_mode),
        )
        .route(
            "/api/v1/reception/appointments",
            get(list_enriched_appointments).post(create_in_person_appointment),
        )
        .route(
            "/api/v1/appointments/:id/status",
            patch(update_appointment_status),
        )
        .route(
            "/api/v1/appointments/:id/payment/in-person",
            post(record_in_person_payment),
        )
        .route(
            "/api/v1/doctors/:provider_id/schedule",
            get(get_provider_schedule).put(upsert_provider_schedule),
        )
}

#[derive(Debug, Deserialize)]
struct UpdateInstitutionModeRequest {
    scheduling_only: bool,
}

#[derive(Debug, Deserialize)]
struct ReceptionAppointmentsQuery {
    provider_id: Option<Uuid>,
}

#[derive(Debug, Deserialize)]
struct UpdateAppointmentStatusRequest {
    status: String,
}

#[derive(Debug, Deserialize)]
struct UpsertScheduleRequest {
    days: Vec<ProviderScheduleDayDto>,
}

async fn get_current_institution(State(state): State<AppState>, auth: AuthUser) -> AppResult<Json<InstitutionDto>> {
    let inst = state.pg_adapter.get_current_institution(auth.require_institution()?).await?;
    Ok(Json(inst))
}

async fn update_institution_mode(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Json(payload): Json<UpdateInstitutionModeRequest>,
) -> AppResult<Json<InstitutionDto>> {
    auth.require_roles(&[UserRole::Receptionist, UserRole::Admin])?;
    let updated = state
        .pg_adapter
        .update_institution_mode(auth.require_institution()?, payload.scheduling_only)
        .await?;

    let ip = extract_client_ip(&headers);
    let audit = AuditLog::build(
        auth.user_id,
        "UPDATE_INSTITUTION_MODE",
        format!("institutions/{}", updated.id),
        &ip,
        Some(serde_json::json!({
            "scheduling_only": updated.scheduling_only,
            "telemedicine_enabled": updated.telemedicine_enabled,
        })),
    )?;
    let _ = state.audit_repo.append(&audit).await;

    Ok(Json(updated))
}

async fn list_enriched_appointments(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<ReceptionAppointmentsQuery>,
) -> AppResult<Json<Vec<EnrichedAppointmentDto>>> {
    let (provider_filter, patient_filter) = match auth.role {
        UserRole::Receptionist | UserRole::Admin | UserRole::Operator => (query.provider_id, None),
        UserRole::Doctor => {
            let provider = state.doctor_repo.find_by_user_id(auth.user_id).await?;
            match provider {
                Some(p) => (Some(p.id), None),
                None => return Ok(Json(Vec::new())),
            }
        }
        UserRole::Patient => (None, Some(auth.user_id)),
    };

    let list = state
        .pg_adapter
        .list_enriched_appointments(auth.require_institution()?, provider_filter, patient_filter)
        .await?;
    Ok(Json(list))
}

async fn create_in_person_appointment(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Json(payload): Json<CreateInPersonAppointmentParams>,
) -> AppResult<(StatusCode, Json<EnrichedAppointmentDto>)> {
    auth.require_roles(&[UserRole::Receptionist, UserRole::Admin])?;

    let created = state
        .pg_adapter
        .create_in_person_appointment(auth.require_institution()?, auth.user_id, payload)
        .await?;

    let ip = extract_client_ip(&headers);
    let audit = AuditLog::build(
        auth.user_id,
        "RECEPTION_BOOKING_CREATED",
        format!("appointments/{}", created.id),
        &ip,
        Some(serde_json::json!({
            "patient_rut": &created.patient_rut,
            "provider_id": created.provider_id,
            "modality": &created.modality,
            "payment_method": &created.payment_method,
            "payment_status": &created.payment_status,
            "payment_receipt_number": &created.payment_receipt_number,
            "copay_amount": created.copay_amount,
        })),
    )?;
    let _ = state.audit_repo.append(&audit).await;

    Ok((StatusCode::CREATED, Json(created)))
}

async fn update_appointment_status(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateAppointmentStatusRequest>,
) -> AppResult<Json<EnrichedAppointmentDto>> {
    auth.require_roles(&[UserRole::Receptionist, UserRole::Doctor, UserRole::Admin])?;
    let next_status = AppointmentStatus::from_str(&payload.status)?;
    let updated = state
        .pg_adapter
        .update_appointment_status_enriched(id, auth.require_institution()?, next_status)
        .await?;

    let ip = extract_client_ip(&headers);
    let audit = AuditLog::build(
        auth.user_id,
        "APPOINTMENT_STATUS_UPDATED",
        format!("appointments/{}", id),
        &ip,
        Some(serde_json::json!({
            "new_status": next_status.as_str(),
            "actor_role": auth.role.as_str(),
        })),
    )?;
    let _ = state.audit_repo.append(&audit).await;

    Ok(Json(updated))
}

async fn record_in_person_payment(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(payload): Json<RecordInPersonPaymentParams>,
) -> AppResult<Json<EnrichedAppointmentDto>> {
    auth.require_roles(&[UserRole::Receptionist, UserRole::Admin])?;
    let updated = state
        .pg_adapter
        .record_in_person_payment(id, auth.require_institution()?, auth.user_id, payload)
        .await?;

    let ip = extract_client_ip(&headers);
    let audit = AuditLog::build(
        auth.user_id,
        "IN_PERSON_PAYMENT_RECORDED",
        format!("appointments/{}", id),
        &ip,
        Some(serde_json::json!({
            "payment_method": &updated.payment_method,
            "payment_receipt_number": &updated.payment_receipt_number,
            "copay_amount": updated.copay_amount,
            "recorded_by": auth.user_id,
        })),
    )?;
    let _ = state.audit_repo.append(&audit).await;

    Ok(Json(updated))
}

async fn get_provider_schedule(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(provider_id): Path<Uuid>,
) -> AppResult<Json<Vec<ProviderScheduleDayDto>>> {
    state.pg_adapter.require_provider_institution(provider_id, auth.require_institution()?).await?;
    let schedule = state.pg_adapter.get_provider_schedule(provider_id).await?;
    Ok(Json(schedule))
}

async fn upsert_provider_schedule(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Path(provider_id): Path<Uuid>,
    Json(payload): Json<UpsertScheduleRequest>,
) -> AppResult<Json<Vec<ProviderScheduleDayDto>>> {
    auth.require_roles(&[UserRole::Doctor, UserRole::Receptionist, UserRole::Admin])?;
    if auth.role == UserRole::Doctor {
        let provider = state.doctor_repo.find_by_user_id(auth.user_id).await?;
        if provider.map(|p| p.id) != Some(provider_id) {
            return Err(medicapp_shared::DomainError::Forbidden("Solo puedes cambiar tu propio horario".into()));
        }
    }
    let updated = state
        .pg_adapter
        .upsert_provider_schedule(provider_id, auth.require_institution()?, payload.days)
        .await?;

    let ip = extract_client_ip(&headers);
    let audit = AuditLog::build(
        auth.user_id,
        "PROVIDER_SCHEDULE_UPDATED",
        format!("providers/{}/schedule", provider_id),
        &ip,
        Some(serde_json::json!({
            "days_updated": updated.len(),
        })),
    )?;
    let _ = state.audit_repo.append(&audit).await;

    Ok(Json(updated))
}

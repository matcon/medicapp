use axum::{
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use std::sync::atomic::Ordering;
use uuid::Uuid;

use medicapp_domain::entities::{appointment::Appointment, user::UserRole};
use medicapp_shared::{
    dto::{
        AttendanceConfirmationRequest, AttendanceConfirmationResponse, LockSlotRequest,
        LockSlotResponse, ReleaseToWaitlistResponse, WaitlistCandidateDto,
    },
    AppResult, DomainError,
};

use crate::{
    middleware::{extract_client_ip, AuthUser},
    AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/appointments/lock", post(lock_slot))
        .route("/api/v1/appointments", get(list_appointments))
        .route(
            "/api/v1/appointments/:id/confirm-attendance",
            post(confirm_attendance),
        )
        .route(
            "/api/v1/appointments/:id/release-to-waitlist",
            post(release_to_waitlist),
        )
        .route("/api/v1/waitlist", get(list_waitlist))
}

/// Endpoint crítico de agendamiento atómico (TC-01):
/// Devuelve HTTP 200 OK si adquiere el lock atómico o HTTP 409 Conflict ante colisión concurrente.
async fn lock_slot(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Json(payload): Json<LockSlotRequest>,
) -> AppResult<(StatusCode, Json<LockSlotResponse>)> {
    state.metrics_requests_total.fetch_add(1, Ordering::Relaxed);
    auth.require_roles(&[UserRole::Patient, UserRole::Receptionist, UserRole::Admin])?;

    let ip = extract_client_ip(&headers);
    match state
        .appointment_service
        .lock_slot(auth.user_id, payload, &ip)
        .await
    {
        Ok(resp) => Ok((StatusCode::OK, Json(resp))),
        Err(DomainError::SlotConflict(msg)) => {
            state
                .metrics_slot_conflicts_total
                .fetch_add(1, Ordering::Relaxed);
            Err(DomainError::SlotConflict(msg))
        }
        Err(e) => Err(e),
    }
}

async fn list_appointments(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<Vec<Appointment>>> {
    let list = match auth.role {
        UserRole::Doctor => {
            if let Some(provider) = state.doctor_repo.find_by_user_id(auth.user_id).await? {
                state
                    .appointment_service
                    .list_for_provider(provider.id)
                    .await?
            } else {
                Vec::new()
            }
        }
        UserRole::Patient | UserRole::Receptionist | UserRole::Admin => {
            state
                .appointment_service
                .list_for_patient(auth.user_id)
                .await?
        }
        UserRole::Pharmacist => Vec::new(),
    };
    Ok(Json(list))
}

/// Confirmación preventiva 24h/2h antes de la consulta (Motor Anti-NSP 28% -> < 8%).
async fn confirm_attendance(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(appointment_id): Path<Uuid>,
    payload: Option<Json<AttendanceConfirmationRequest>>,
) -> AppResult<Json<AttendanceConfirmationResponse>> {
    auth.require_roles(&[UserRole::Patient, UserRole::Receptionist, UserRole::Admin])?;
    let channel = payload
        .and_then(|Json(p)| p.channel)
        .unwrap_or_else(|| "WHATSAPP".to_string());
    let resp = state
        .pg_adapter
        .confirm_attendance(appointment_id, &channel)
        .await?;
    Ok(Json(resp))
}

/// Liberación anticipada de cupo con recuperación automática desde Lista de Espera Rural.
async fn release_to_waitlist(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(appointment_id): Path<Uuid>,
) -> AppResult<Json<ReleaseToWaitlistResponse>> {
    auth.require_roles(&[UserRole::Patient, UserRole::Receptionist, UserRole::Admin])?;
    let resp = state.pg_adapter.release_to_waitlist(appointment_id).await?;
    Ok(Json(resp))
}

/// Lista la cola priorizada de pacientes en espera para reasignación rápida en recepción.
async fn list_waitlist(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<Vec<WaitlistCandidateDto>>> {
    auth.require_roles(&[UserRole::Receptionist, UserRole::Doctor, UserRole::Admin])?;
    let list = state.pg_adapter.list_waitlist().await?;
    Ok(Json(list))
}

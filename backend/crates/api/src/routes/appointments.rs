use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use std::sync::atomic::Ordering;

use medicapp_domain::entities::{appointment::Appointment, user::UserRole};
use medicapp_shared::{
    dto::{LockSlotRequest, LockSlotResponse},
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
    auth.require_roles(&[UserRole::Patient, UserRole::Receptionist])?;
    state.pg_adapter.require_provider_institution(payload.provider_id, auth.require_institution()?).await?;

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
    let (provider_id, patient_id) = match auth.role {
        UserRole::Doctor => {
            if let Some(provider) = state.doctor_repo.find_by_user_id(auth.user_id).await? {
                (Some(provider.id), None)
            } else {
                return Ok(Json(Vec::new()));
            }
        }
        UserRole::Patient => (None, Some(auth.user_id)),
        UserRole::Receptionist => (None, None),
        UserRole::Admin | UserRole::Operator => return Err(DomainError::Forbidden("Este rol no tiene acceso a la agenda clínica".into())),
    };
    let list = state.pg_adapter.list_appointments_for_institution(auth.require_institution()?, provider_id, patient_id).await?;
    Ok(Json(list))
}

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

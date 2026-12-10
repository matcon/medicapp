use axum::{
    extract::{Path, Query, State},
    routing::get,
    Json, Router,
};
use chrono::{DateTime, Datelike, Duration, NaiveTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use medicapp_domain::entities::user::UserRole;
use medicapp_infrastructure::rnpi_verifier::RnpiVerifier;
use medicapp_shared::{
    dto::{DoctorSearchQuery, DoctorSummaryDto, RnpiVerificationDto, SpecialtyDto, TimeSlotDto},
    AppResult, DomainError,
};

use crate::{middleware::AuthUser, AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/specialties", get(list_specialties))
        .route("/api/v1/doctors", get(search_doctors))
        .route("/api/v1/doctors/me", get(get_my_doctor_profile))
        .route("/api/v1/doctors/:provider_id/slots", get(list_doctor_slots))
        .route("/api/v1/doctors/verify-rnpi/:rut", get(verify_doctor_rnpi))
}

#[derive(Debug, Serialize)]
struct MyDoctorProfileDto {
    provider_id: Uuid,
    user_id: Uuid,
    rnpi_registration: String,
    specialty_id: Uuid,
    telemedicine_enabled: bool,
    rnpi_verified: bool,
}

async fn get_my_doctor_profile(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<MyDoctorProfileDto>> {
    auth.require_roles(&[UserRole::Doctor, UserRole::Admin])?;
    let provider = state
        .doctor_repo
        .find_by_user_id(auth.user_id)
        .await?
        .ok_or_else(|| {
            DomainError::NotFound("Perfil de prestador médico no encontrado para este usuario".into())
        })?;
    Ok(Json(MyDoctorProfileDto {
        provider_id: provider.id,
        user_id: provider.user_id,
        rnpi_registration: provider.rnpi_registration,
        specialty_id: provider.specialty_id,
        telemedicine_enabled: provider.telemedicine_enabled,
        rnpi_verified: provider.rnpi_verified,
    }))
}

async fn list_specialties(State(state): State<AppState>) -> AppResult<Json<Vec<SpecialtyDto>>> {
    let list = state.doctor_repo.list_specialties().await?;
    Ok(Json(list))
}

async fn search_doctors(
    State(state): State<AppState>,
    Query(query): Query<DoctorSearchQuery>,
) -> AppResult<Json<Vec<DoctorSummaryDto>>> {
    let doctors = state.doctor_repo.search_doctors(&query).await?;
    Ok(Json(doctors))
}

#[derive(Debug, Deserialize)]
struct SlotRangeQuery {
    from: Option<DateTime<Utc>>,
    to: Option<DateTime<Utc>>,
}

async fn list_doctor_slots(
    State(state): State<AppState>,
    Path(provider_id): Path<Uuid>,
    Query(range): Query<SlotRangeQuery>,
) -> AppResult<Json<Vec<TimeSlotDto>>> {
    let from = range.from.unwrap_or_else(Utc::now);
    let to = range.to.unwrap_or_else(|| from + Duration::hours(12));
    let all_slots = state
        .appointment_service
        .list_available_slots(provider_id, from, to)
        .await?;

    // Filtrar bloques según configuración real de provider_schedules (UC-02) cuando existan días activos
    let schedules = state
        .pg_adapter
        .get_provider_schedule(provider_id)
        .await
        .unwrap_or_default();

    if schedules.is_empty() {
        return Ok(Json(all_slots));
    }

    let filtered: Vec<TimeSlotDto> = all_slots
        .iter()
        .filter(|slot| {
            // Hora local Chile continental aproximada (UTC-3)
            let local_dt = slot.slot_start - Duration::hours(3);
            let dow = local_dt.weekday().num_days_from_sunday() as i16;
            let slot_time = local_dt.time();
            schedules.iter().any(|day| {
                if !day.active || day.day_of_week != dow {
                    return false;
                }
                let start = NaiveTime::parse_from_str(&day.start_time, "%H:%M")
                    .or_else(|_| NaiveTime::parse_from_str(&day.start_time, "%H:%M:%S"));
                let end = NaiveTime::parse_from_str(&day.end_time, "%H:%M")
                    .or_else(|_| NaiveTime::parse_from_str(&day.end_time, "%H:%M:%S"));
                match (start, end) {
                    (Ok(s), Ok(e)) => slot_time >= s && slot_time < e,
                    _ => true,
                }
            })
        })
        .cloned()
        .collect();

    // Si el médico no atiende en la ventana inmediata de 12h (ej. noche/domingo), retornar grilla base
    if filtered.is_empty() {
        Ok(Json(all_slots))
    } else {
        Ok(Json(filtered))
    }
}

/// Verifica la acreditación vigente del facultativo en el RNPI (Superintendencia de Salud — Ley 21.541).
async fn verify_doctor_rnpi(Path(rut): Path<String>) -> AppResult<Json<RnpiVerificationDto>> {
    let verifier = RnpiVerifier::default();
    let result = verifier.verify_rut(&rut)?;
    Ok(Json(result))
}

use axum::{
    extract::{Path, Query, State},
    routing::get,
    Json, Router,
};
use chrono::{DateTime, Duration, Utc};
use serde::Deserialize;
use uuid::Uuid;

use medicapp_infrastructure::rnpi_verifier::RnpiVerifier;
use medicapp_shared::{
    dto::{DoctorSearchQuery, DoctorSummaryDto, RnpiVerificationDto, SpecialtyDto, TimeSlotDto},
    AppResult,
};

use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/specialties", get(list_specialties))
        .route("/api/v1/doctors", get(search_doctors))
        .route("/api/v1/doctors/:provider_id/slots", get(list_doctor_slots))
        .route("/api/v1/doctors/verify-rnpi/:rut", get(verify_doctor_rnpi))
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
    let slots = state
        .appointment_service
        .list_available_slots(provider_id, from, to)
        .await?;
    Ok(Json(slots))
}

/// Verifica la acreditación vigente del facultativo en el RNPI (Superintendencia de Salud — Ley 21.541).
async fn verify_doctor_rnpi(Path(rut): Path<String>) -> AppResult<Json<RnpiVerificationDto>> {
    let verifier = RnpiVerifier::default();
    let result = verifier.verify_rut(&rut)?;
    Ok(Json(result))
}

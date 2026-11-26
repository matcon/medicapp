use axum::{
    extract::{Path, State},
    routing::get,
    Json, Router,
};
use serde::Serialize;
use sqlx::Row;

use medicapp_shared::{AppResult, DomainError};

use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/agenda/:slug", get(get_agenda))
}

// ---------------------------------------------------------------------------
// Respuesta pública de agenda
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize)]
pub struct AgendaClinicDto {
    pub id: String,
    pub name: String,
    pub commune: String,
    pub address: Option<String>,
    pub telemedicine_enabled: bool,
    pub slug: String,
    pub doctors: Vec<AgendaDoctorDto>,
}

#[derive(Debug, Serialize)]
pub struct AgendaDoctorDto {
    pub provider_id: String,
    pub full_name: String,
    pub specialty: String,
    pub telemedicine_enabled: bool,
    pub consultation_fee_clp: Option<i64>,
}

// ---------------------------------------------------------------------------
// GET /api/v1/agenda/:slug  — público, sin auth
// ---------------------------------------------------------------------------

async fn get_agenda(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> AppResult<Json<AgendaClinicDto>> {
    // 1. Buscar clínica por slug
    let inst_row = sqlx::query(
        "SELECT id, name, commune, address, telemedicine_enabled, slug
         FROM institutions
         WHERE slug = $1 AND active = true",
    )
    .bind(&slug)
    .fetch_optional(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?
    .ok_or_else(|| DomainError::NotFound(format!("Clínica '{}' no encontrada", slug)))?;

    let inst_id: uuid::Uuid = inst_row.try_get("id")
        .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    // 2. Médicos activos de esa clínica
    let doctor_rows = sqlx::query(
        "SELECT p.id AS provider_id,
                u.first_name || ' ' || u.last_name AS full_name,
                s.name AS specialty,
                p.telemedicine_enabled,
                p.consultation_fee_clp
         FROM providers p
         JOIN users u ON u.id = p.user_id
         LEFT JOIN specialties s ON s.id = p.specialty_id
         WHERE p.institution_id = $1
           AND u.active = true
         ORDER BY u.last_name",
    )
    .bind(inst_id)
    .fetch_all(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    let doctors = doctor_rows
        .iter()
        .map(|r| {
            Ok(AgendaDoctorDto {
                provider_id: r.try_get::<uuid::Uuid, _>("provider_id")?.to_string(),
                full_name: r.try_get("full_name")?,
                specialty: r.try_get::<Option<String>, _>("specialty")?.unwrap_or_default(),
                telemedicine_enabled: r.try_get("telemedicine_enabled")?,
                consultation_fee_clp: r.try_get("consultation_fee_clp")?,
            })
        })
        .collect::<Result<Vec<_>, sqlx::Error>>()
        .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    Ok(Json(AgendaClinicDto {
        id: inst_id.to_string(),
        name: inst_row.try_get("name").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        commune: inst_row.try_get("commune").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        address: inst_row.try_get("address").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        telemedicine_enabled: inst_row.try_get("telemedicine_enabled").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        slug: inst_row.try_get("slug").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        doctors,
    }))
}

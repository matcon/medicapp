use axum::{
    extract::{Path, State},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use serde::Serialize;
use sqlx::Row;
use uuid::Uuid;

use medicapp_shared::{
    dto::{PublicBookingRequest, PublicBookingResponse},
    AppResult, DomainError,
};

use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/agenda/:slug", get(get_agenda))
        .route("/api/v1/agenda/book", post(public_book))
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

// ---------------------------------------------------------------------------
// POST /api/v1/agenda/book  — reserva pública sin auth (MVP: pago simulado)
// ---------------------------------------------------------------------------

async fn public_book(
    State(state): State<AppState>,
    Json(payload): Json<PublicBookingRequest>,
) -> AppResult<(StatusCode, Json<PublicBookingResponse>)> {
    // 1. Buscar o crear paciente por email
    let existing = sqlx::query(
        "SELECT id FROM users WHERE email = $1 AND role = 'PATIENT' LIMIT 1",
    )
    .bind(&payload.patient_email)
    .fetch_optional(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    let patient_id = if let Some(row) = existing {
        row.try_get::<Uuid, _>("id")
            .map_err(|e| DomainError::Infrastructure(e.to_string()))?
    } else {
        let new_id = Uuid::new_v4();
        let name_parts: Vec<&str> = payload.patient_name.splitn(2, ' ').collect();
        let first = name_parts.first().copied().unwrap_or(&payload.patient_name);
        let last = name_parts.get(1).copied().unwrap_or("Paciente");
        // RUT placeholder sintéticamente válido (formato requerido por constraint)
        let uid_hex = new_id.to_string().replace('-', "");
        let digits: String = uid_hex.chars().filter(|c| c.is_ascii_digit()).take(8).collect();
        let digits = if digits.len() < 8 { format!("{:0>8}", digits) } else { digits };
        let rut_placeholder = format!("{}-0", digits);
        sqlx::query(
            "INSERT INTO users (id, rut, first_name, last_name, email, password_hash, role, active)
             VALUES ($1, $2, $3, $4, $5, 'NO_PASSWORD', 'PATIENT', true)
             ON CONFLICT (email) DO NOTHING",
        )
        .bind(new_id)
        .bind(&rut_placeholder)
        .bind(first)
        .bind(last)
        .bind(&payload.patient_email)
        .execute(state.pg_adapter.pool())
        .await
        .map_err(|e| DomainError::Infrastructure(e.to_string()))?;
        new_id
    };

    // 2. Verificar disponibilidad (barrera PostgreSQL)
    let conflict: bool = sqlx::query_scalar(
        "SELECT EXISTS(
            SELECT 1 FROM appointments
            WHERE provider_id = $1 AND slot_start = $2
            AND status IN ('RESERVED', 'CONFIRMED')
        )",
    )
    .bind(payload.provider_id)
    .bind(payload.slot_start)
    .fetch_one(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    if conflict {
        return Err(DomainError::SlotConflict(
            "Esta hora ya está reservada. Elige otro horario.".into(),
        ));
    }

    // 3. Generar room token y crear cita CONFIRMED (pago simulado)
    let appointment_id = Uuid::new_v4();
    let room_token = format!("room-{}", &appointment_id.to_string()[..8]);

    // Obtener nombre del médico
    let provider_name: String = sqlx::query_scalar(
        "SELECT u.first_name || ' ' || u.last_name FROM providers p
         JOIN users u ON u.id = p.user_id WHERE p.id = $1",
    )
    .bind(payload.provider_id)
    .fetch_optional(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?
    .unwrap_or_else(|| "Médico".to_string());

    sqlx::query(
        "INSERT INTO appointments (id, patient_id, provider_id, slot_start, slot_end,
            status, payment_status, copay_amount, platform_fee_amount, provider_net_amount,
            modality, webrtc_room_token)
         VALUES ($1, $2, $3, $4, $5, 'CONFIRMED', 'PENDING', $6, 0, $6, 'TELEMEDICINE', $7)",
    )
    .bind(appointment_id)
    .bind(patient_id)
    .bind(payload.provider_id)
    .bind(payload.slot_start)
    .bind(payload.slot_end)
    .bind(payload.copay_amount)
    .bind(&room_token)
    .execute(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    Ok((
        StatusCode::CREATED,
        Json(PublicBookingResponse {
            appointment_id,
            webrtc_room_token: room_token,
            slot_start: payload.slot_start,
            slot_end: payload.slot_end,
            provider_name,
        }),
    ))
}

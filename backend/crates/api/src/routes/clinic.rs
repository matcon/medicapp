#[allow(unused_imports)]
use axum::{
    extract::State,
    http::StatusCode,
    routing::{get, patch, post},
    Json, Router,
};
use chrono::Utc;
use sha2::{Digest, Sha256};
use sqlx::Row;
use uuid::Uuid;

use medicapp_domain::entities::user::UserRole;
use medicapp_shared::{
    dto::{InstitutionDto, InvitationDto, UpdateClinicConfigRequest, StaffMemberDto},
    AppResult, DomainError,
};

use crate::{middleware::AuthUser, AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/clinic/config", get(get_config).patch(update_config))
        .route("/api/v1/clinic/staff", get(list_staff))
        .route("/api/v1/clinic/invitations", post(create_invitation))
}

// ---------------------------------------------------------------------------
// GET /api/v1/clinic/config
// ---------------------------------------------------------------------------

async fn get_config(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<InstitutionDto>> {
    auth.require_roles(&[UserRole::Admin])?;
    let inst_id = auth.require_institution()?;

    let row = sqlx::query(
        "SELECT id, name, rut, commune, address, scheduling_only, telemedicine_enabled, active, created_at
         FROM institutions WHERE id = $1 AND active = true",
    )
    .bind(inst_id)
    .fetch_optional(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?
    .ok_or_else(|| DomainError::NotFound("Institución no encontrada".into()))?;

    Ok(Json(InstitutionDto {
        id: row.try_get("id").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        name: row.try_get("name").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        rut: row.try_get("rut").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        commune: row.try_get("commune").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        address: row.try_get("address").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        scheduling_only: row.try_get("scheduling_only").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        telemedicine_enabled: row.try_get("telemedicine_enabled").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        active: row.try_get("active").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        created_at: row.try_get("created_at").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
    }))
}

// ---------------------------------------------------------------------------
// PATCH /api/v1/clinic/config
// ---------------------------------------------------------------------------

async fn update_config(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<UpdateClinicConfigRequest>,
) -> AppResult<Json<InstitutionDto>> {
    auth.require_roles(&[UserRole::Admin])?;
    let inst_id = auth.require_institution()?;

    let row = sqlx::query(
        "UPDATE institutions
         SET name                 = COALESCE($1, name),
             commune              = COALESCE($2, commune),
             address              = COALESCE($3, address),
             telemedicine_enabled = COALESCE($4, telemedicine_enabled),
             scheduling_only      = COALESCE($5, scheduling_only)
         WHERE id = $6 AND active = true
         RETURNING id, name, rut, commune, address, scheduling_only, telemedicine_enabled, active, created_at",
    )
    .bind(&payload.name)
    .bind(&payload.commune)
    .bind(&payload.address)
    .bind(payload.telemedicine_enabled)
    .bind(payload.scheduling_only)
    .bind(inst_id)
    .fetch_optional(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?
    .ok_or_else(|| DomainError::NotFound("Institución no encontrada".into()))?;

    Ok(Json(InstitutionDto {
        id: row.try_get("id").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        name: row.try_get("name").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        rut: row.try_get("rut").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        commune: row.try_get("commune").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        address: row.try_get("address").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        scheduling_only: row.try_get("scheduling_only").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        telemedicine_enabled: row.try_get("telemedicine_enabled").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        active: row.try_get("active").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        created_at: row.try_get("created_at").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
    }))
}

// ---------------------------------------------------------------------------
// GET /api/v1/clinic/staff
// ---------------------------------------------------------------------------

async fn list_staff(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<Vec<StaffMemberDto>>> {
    auth.require_roles(&[UserRole::Admin])?;
    let inst_id = auth.require_institution()?;

    let rows = sqlx::query(
        "SELECT id, rut, first_name, last_name, email, role, active
         FROM users
         WHERE institution_id = $1
           AND role NOT IN ('PATIENT', 'OPERATOR')
         ORDER BY role, last_name",
    )
    .bind(inst_id)
    .fetch_all(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    let list = rows
        .iter()
        .map(|r| {
            Ok(StaffMemberDto {
                id: r.try_get("id")?,
                rut: r.try_get("rut")?,
                first_name: r.try_get("first_name")?,
                last_name: r.try_get("last_name")?,
                email: r.try_get("email")?,
                role: r.try_get("role")?,
                active: r.try_get("active")?,
            })
        })
        .collect::<Result<Vec<_>, sqlx::Error>>()
        .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    Ok(Json(list))
}

// ---------------------------------------------------------------------------
// POST /api/v1/clinic/invitations
// ---------------------------------------------------------------------------

async fn create_invitation(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<ClinicInvitationRequest>,
) -> AppResult<(StatusCode, Json<InvitationDto>)> {
    auth.require_roles(&[UserRole::Admin])?;
    let inst_id = auth.require_institution()?;

    // ADMIN solo puede invitar RECEPTIONIST o DOCTOR (no ADMIN — evita escalación)
    if !["RECEPTIONIST", "DOCTOR"].contains(&payload.role.as_str()) {
        return Err(DomainError::Validation(
            "Solo se puede invitar con rol RECEPTIONIST o DOCTOR".into(),
        ));
    }

    let raw_token = Uuid::new_v4().to_string();
    let hash = format!("{:x}", Sha256::digest(raw_token.as_bytes()));
    let expires_at = Utc::now() + chrono::Duration::hours(72);

    let row = sqlx::query(
        "INSERT INTO institution_invitations (institution_id, token_hash, role, email, created_by, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, institution_id, email, role, expires_at, used_at",
    )
    .bind(inst_id)
    .bind(&hash)
    .bind(&payload.role)
    .bind(&payload.email)
    .bind(auth.user_id)
    .bind(expires_at)
    .fetch_one(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    let dto = InvitationDto {
        id: row.try_get("id").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        institution_id: row.try_get("institution_id").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        email: row.try_get("email").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        role: row.try_get("role").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        expires_at: row.try_get("expires_at").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        used: row.try_get::<Option<chrono::DateTime<Utc>>, _>("used_at")
            .map(|v| v.is_some())
            .unwrap_or(false),
        token: Some(raw_token),
    };

    Ok((StatusCode::CREATED, Json(dto)))
}

// ---------------------------------------------------------------------------
// Local DTO (no necesita institution_id — se toma del token)
// ---------------------------------------------------------------------------

#[derive(Debug, serde::Deserialize)]
struct ClinicInvitationRequest {
    pub email: String,
    pub role: String,
}

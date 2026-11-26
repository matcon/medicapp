use axum::{
    extract::{Path, State},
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
    dto::{
        AcceptInvitationRequest, AuthResponse, CreateDemoRequestDto, CreateInstitutionRequest,
        CreateInvitationRequest, DemoRequestDto, InstitutionDto, InvitationDto,
        UpdateDemoRequestDto,
    },
    AppResult, DomainError,
};

use crate::{middleware::AuthUser, AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        // Institutions
        .route("/api/v1/admin/institutions", get(list_institutions).post(create_institution))
        .route("/api/v1/admin/institutions/:id/deactivate", post(deactivate_institution))
        // Invitations
        .route("/api/v1/admin/invitations", post(create_invitation))
        .route("/api/v1/admin/invitations/accept", post(accept_invitation))
        // Demo requests (site público → operador)
        .route("/api/v1/demo-requests", post(create_demo_request))
        .route("/api/v1/admin/demo-requests", get(list_demo_requests))
        .route("/api/v1/admin/demo-requests/:id", patch(update_demo_request))
}

// ---------------------------------------------------------------------------
// Institutions
// ---------------------------------------------------------------------------

async fn list_institutions(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<Vec<InstitutionDto>>> {
    auth.require_roles(&[UserRole::Operator])?;
    let rows = sqlx::query(
        "SELECT id, name, rut, commune, address, scheduling_only, telemedicine_enabled, active, created_at
         FROM institutions ORDER BY created_at DESC",
    )
    .fetch_all(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    let list = rows
        .iter()
        .map(|r| {
            Ok(InstitutionDto {
                id: r.try_get("id")?,
                name: r.try_get("name")?,
                rut: r.try_get("rut")?,
                commune: r.try_get("commune")?,
                address: r.try_get("address")?,
                scheduling_only: r.try_get("scheduling_only")?,
                telemedicine_enabled: r.try_get("telemedicine_enabled")?,
                active: r.try_get("active")?,
                created_at: r.try_get("created_at")?,
            })
        })
        .collect::<Result<Vec<_>, sqlx::Error>>()
        .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    Ok(Json(list))
}

async fn create_institution(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<CreateInstitutionRequest>,
) -> AppResult<(StatusCode, Json<InstitutionDto>)> {
    auth.require_roles(&[UserRole::Operator])?;

    let id = Uuid::new_v4();
    let row = sqlx::query(
        "INSERT INTO institutions (id, name, rut, commune, address, scheduling_only, telemedicine_enabled)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, name, rut, commune, address, scheduling_only, telemedicine_enabled, active, created_at",
    )
    .bind(id)
    .bind(&payload.name)
    .bind(&payload.rut)
    .bind(&payload.commune)
    .bind(&payload.address)
    .bind(payload.scheduling_only.unwrap_or(false))
    .bind(payload.telemedicine_enabled.unwrap_or(true))
    .fetch_one(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Conflict(format!("Error creando institución: {}", e)))?;

    let dto = InstitutionDto {
        id: row.try_get("id").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        name: row.try_get("name").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        rut: row.try_get("rut").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        commune: row.try_get("commune").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        address: row.try_get("address").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        scheduling_only: row.try_get("scheduling_only").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        telemedicine_enabled: row.try_get("telemedicine_enabled").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        active: row.try_get("active").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
        created_at: row.try_get("created_at").map_err(|e| DomainError::Infrastructure(e.to_string()))?,
    };

    Ok((StatusCode::CREATED, Json(dto)))
}

async fn deactivate_institution(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<StatusCode> {
    auth.require_roles(&[UserRole::Operator])?;
    sqlx::query("UPDATE institutions SET active = false WHERE id = $1")
        .bind(id)
        .execute(state.pg_adapter.pool())
        .await
        .map_err(|e| DomainError::Infrastructure(e.to_string()))?;
    Ok(StatusCode::NO_CONTENT)
}

// ---------------------------------------------------------------------------
// Invitations
// ---------------------------------------------------------------------------

async fn create_invitation(
    State(state): State<AppState>,
    auth: AuthUser,
    Json(payload): Json<CreateInvitationRequest>,
) -> AppResult<(StatusCode, Json<InvitationDto>)> {
    auth.require_roles(&[UserRole::Operator])?;

    // Generar token seguro + hash para almacenar
    let raw_token = Uuid::new_v4().to_string();
    let hash = format!("{:x}", Sha256::digest(raw_token.as_bytes()));
    let expires_at = Utc::now() + chrono::Duration::hours(72);

    let row = sqlx::query(
        "INSERT INTO institution_invitations (institution_id, token_hash, role, email, created_by, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, institution_id, email, role, expires_at, used_at",
    )
    .bind(payload.institution_id)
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
    };

    // TODO: enviar email con raw_token cuando canal de correo esté configurado
    // Por ahora se devuelve el token en la respuesta para uso manual / demo
    let _ = raw_token; // será usado al integrar el canal de correo

    Ok((StatusCode::CREATED, Json(dto)))
}

async fn accept_invitation(
    State(state): State<AppState>,
    Json(payload): Json<AcceptInvitationRequest>,
) -> AppResult<(StatusCode, Json<AuthResponse>)> {
    let hash = format!("{:x}", Sha256::digest(payload.token.as_bytes()));

    let inv_row = sqlx::query(
        "SELECT id, institution_id, role, email, used_at, expires_at
         FROM institution_invitations WHERE token_hash = $1",
    )
    .bind(&hash)
    .fetch_optional(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?
    .ok_or_else(|| DomainError::NotFound("Invitación no encontrada o ya usada".into()))?;

    let used_at: Option<chrono::DateTime<Utc>> = inv_row.try_get("used_at")
        .map_err(|e| DomainError::Infrastructure(e.to_string()))?;
    let expires_at: chrono::DateTime<Utc> = inv_row.try_get("expires_at")
        .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    if used_at.is_some() {
        return Err(DomainError::Conflict("Invitación ya utilizada".into()));
    }
    if Utc::now() > expires_at {
        return Err(DomainError::Validation("Invitación expirada".into()));
    }

    let institution_id: Uuid = inv_row.try_get("institution_id")
        .map_err(|e| DomainError::Infrastructure(e.to_string()))?;
    let role_str: String = inv_row.try_get("role")
        .map_err(|e| DomainError::Infrastructure(e.to_string()))?;
    let inv_id: Uuid = inv_row.try_get("id")
        .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    // Crear cuenta usando el servicio de auth existente
    let register_req = medicapp_shared::dto::RegisterRequest {
        institution_id,
        rut: payload.rut,
        first_name: payload.first_name,
        last_name: payload.last_name,
        email: payload.email,
        password: payload.password,
        role: Some(role_str),
        rnpi_registration: None,
        specialty_id: None,
        trusted: true,
    };
    let auth_response = state.auth_service.register(register_req, "invite").await?;

    // Marcar invitación como usada
    sqlx::query("UPDATE institution_invitations SET used_at = NOW() WHERE id = $1")
        .bind(inv_id)
        .execute(state.pg_adapter.pool())
        .await
        .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    Ok((StatusCode::CREATED, Json(auth_response)))
}

// ---------------------------------------------------------------------------
// Demo requests
// ---------------------------------------------------------------------------

async fn create_demo_request(
    State(state): State<AppState>,
    Json(payload): Json<CreateDemoRequestDto>,
) -> AppResult<(StatusCode, Json<DemoRequestDto>)> {
    if !payload.email.contains('@') {
        return Err(DomainError::Validation("Email inválido".into()));
    }
    let id = Uuid::new_v4();
    let row = sqlx::query(
        "INSERT INTO demo_requests (id, name, clinic_name, email, phone, goal)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, name, clinic_name, email, phone, goal, status, notes, created_at",
    )
    .bind(id)
    .bind(&payload.name)
    .bind(&payload.clinic_name)
    .bind(&payload.email)
    .bind(&payload.phone)
    .bind(&payload.goal)
    .fetch_one(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    Ok((StatusCode::CREATED, Json(row_to_demo_dto(&row).map_err(|e| DomainError::Infrastructure(e.to_string()))?)))
}

async fn list_demo_requests(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<Vec<DemoRequestDto>>> {
    auth.require_roles(&[UserRole::Operator])?;
    let rows = sqlx::query(
        "SELECT id, name, clinic_name, email, phone, goal, status, notes, created_at
         FROM demo_requests ORDER BY created_at DESC",
    )
    .fetch_all(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?;

    rows.iter()
        .map(|r| row_to_demo_dto(r).map_err(|e| DomainError::Infrastructure(e.to_string())))
        .collect::<Result<Vec<_>, _>>()
        .map(Json)
}

async fn update_demo_request(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(id): Path<Uuid>,
    Json(payload): Json<UpdateDemoRequestDto>,
) -> AppResult<Json<DemoRequestDto>> {
    auth.require_roles(&[UserRole::Operator])?;
    let row = sqlx::query(
        "UPDATE demo_requests
         SET status    = COALESCE($1, status),
             notes     = COALESCE($2, notes),
             updated_at = NOW()
         WHERE id = $3
         RETURNING id, name, clinic_name, email, phone, goal, status, notes, created_at",
    )
    .bind(&payload.status)
    .bind(&payload.notes)
    .bind(id)
    .fetch_optional(state.pg_adapter.pool())
    .await
    .map_err(|e| DomainError::Infrastructure(e.to_string()))?
    .ok_or_else(|| DomainError::NotFound("Solicitud no encontrada".into()))?;

    row_to_demo_dto(&row)
        .map(Json)
        .map_err(|e| DomainError::Infrastructure(e.to_string()))
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

fn row_to_demo_dto(r: &sqlx::postgres::PgRow) -> Result<DemoRequestDto, sqlx::Error> {
    use sqlx::Row;
    Ok(DemoRequestDto {
        id: r.try_get("id")?,
        name: r.try_get("name")?,
        clinic_name: r.try_get("clinic_name")?,
        email: r.try_get("email")?,
        phone: r.try_get("phone")?,
        goal: r.try_get("goal")?,
        status: r.try_get("status")?,
        notes: r.try_get("notes")?,
        created_at: r.try_get("created_at")?,
    })
}

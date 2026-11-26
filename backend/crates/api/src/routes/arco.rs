use axum::{
    extract::{Path, Query, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use uuid::Uuid;

use medicapp_domain::entities::{arco::ArcoRequest, audit_log::AuditLog, user::UserRole};
use medicapp_shared::{dto::CreateArcoRequestDto, AppResult};

use crate::{
    middleware::{extract_client_ip, AuthUser},
    AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/arco", post(create_arco_request).get(list_my_arco_requests))
        .route("/api/v1/arco/:id/export", get(export_arco_dossier))
        .route("/api/v1/audit-logs", get(list_audit_logs))
}

async fn create_arco_request(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Json(payload): Json<CreateArcoRequestDto>,
) -> AppResult<(StatusCode, Json<ArcoRequest>)> {
    auth.require_roles(&[UserRole::Patient, UserRole::Admin])?;
    let ip = extract_client_ip(&headers);
    let created = state
        .arco_service
        .submit_request(auth.user_id, payload, &ip)
        .await?;
    Ok((StatusCode::CREATED, Json(created)))
}

async fn list_my_arco_requests(
    State(state): State<AppState>,
    auth: AuthUser,
) -> AppResult<Json<Vec<ArcoRequest>>> {
    let list = state
        .arco_service
        .list_patient_requests(auth.user_id)
        .await?;
    Ok(Json(list))
}

async fn export_arco_dossier(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
    Path(id): Path<Uuid>,
) -> AppResult<Json<serde_json::Value>> {
    let ip = extract_client_ip(&headers);
    let dossier = state
        .arco_service
        .export_patient_dossier(id, auth.user_id, auth.role, &ip)
        .await?;
    Ok(Json(dossier))
}

#[derive(Debug, Deserialize)]
struct AuditQuery {
    limit: Option<i64>,
}

async fn list_audit_logs(
    State(state): State<AppState>,
    auth: AuthUser,
    Query(query): Query<AuditQuery>,
) -> AppResult<Json<Vec<AuditLog>>> {
    auth.require_roles(&[UserRole::Admin])?;
    let logs = state
        .audit_repo
        .list_recent(query.limit.unwrap_or(100))
        .await?;
    Ok(Json(logs))
}

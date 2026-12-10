use axum::{
    extract::State,
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};

use medicapp_shared::{
    dto::{
        AuthResponse, ClaveUnicaCallbackRequest, LoginRequest, RegisterRequest, TotpSetupResponse,
        UserProfileDto,
    },
    AppResult, DomainError,
};

use crate::{
    middleware::{extract_client_ip, AuthUser},
    AppState,
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/auth/register", post(register))
        .route("/api/v1/auth/login", post(login))
        .route(
            "/api/v1/auth/claveunica/callback",
            post(claveunica_callback),
        )
        .route("/api/v1/auth/totp/setup", post(setup_totp))
        .route("/api/v1/auth/me", get(me))
}

async fn register(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<RegisterRequest>,
) -> AppResult<(StatusCode, Json<AuthResponse>)> {
    if let Some(ref role) = payload.role {
        let upper = role.trim().to_ascii_uppercase();
        if matches!(upper.as_str(), "ADMIN" | "RECEPTIONIST") {
            return Err(DomainError::Forbidden(
                "Los roles privilegiados (ADMIN, RECEPTIONIST) solo pueden ser aprovisionados por administración interna".into(),
            ));
        }
    }
    let ip = extract_client_ip(&headers);
    let response = state.auth_service.register(payload, &ip).await?;
    Ok((StatusCode::CREATED, Json(response)))
}

async fn login(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<LoginRequest>,
) -> AppResult<Json<AuthResponse>> {
    let ip = extract_client_ip(&headers);
    let response = state.auth_service.login(payload, &ip).await?;
    Ok(Json(response))
}

async fn claveunica_callback(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<ClaveUnicaCallbackRequest>,
) -> AppResult<Json<AuthResponse>> {
    let ip = extract_client_ip(&headers);
    let response = state
        .auth_service
        .login_with_claveunica(payload, &ip)
        .await?;
    Ok(Json(response))
}

async fn setup_totp(
    State(state): State<AppState>,
    headers: HeaderMap,
    auth: AuthUser,
) -> AppResult<Json<TotpSetupResponse>> {
    let ip = extract_client_ip(&headers);
    let resp = state.auth_service.setup_totp(auth.user_id, &ip).await?;
    Ok(Json(resp))
}

async fn me(State(state): State<AppState>, auth: AuthUser) -> AppResult<Json<UserProfileDto>> {
    let profile = state.auth_service.get_profile(auth.user_id).await?;
    Ok(Json(profile))
}

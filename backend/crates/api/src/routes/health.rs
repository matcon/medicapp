use axum::{
    extract::State,
    http::StatusCode,
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use serde_json::json;
use std::sync::atomic::Ordering;

use crate::AppState;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/health/liveness", get(liveness))
        .route("/health/readiness", get(readiness))
        .route("/metrics", get(metrics))
}

async fn liveness() -> impl IntoResponse {
    (
        StatusCode::OK,
        Json(json!({
            "status": "alive",
            "service": "medicapp-backend",
            "organization": "IACHI SpA — Región de Ñuble"
        })),
    )
}

async fn readiness(State(state): State<AppState>) -> impl IntoResponse {
    let pg_ok = state.pg_adapter.ping().await.is_ok();
    let redis_ok = state.redis_lock.ping().await.is_ok();

    if pg_ok && redis_ok {
        (
            StatusCode::OK,
            Json(json!({
                "status": "ready",
                "postgres": "up",
                "redis": "up"
            })),
        )
    } else {
        (
            StatusCode::SERVICE_UNAVAILABLE,
            Json(json!({
                "status": "degraded",
                "postgres": if pg_ok { "up" } else { "down" },
                "redis": if redis_ok { "up" } else { "down" }
            })),
        )
    }
}

/// Endpoint de métricas en formato texto Prometheus (KPI-02 / Observabilidad).
async fn metrics(State(state): State<AppState>) -> impl IntoResponse {
    let total_reqs = state.metrics_requests_total.load(Ordering::Relaxed);
    let slot_conflicts = state.metrics_slot_conflicts_total.load(Ordering::Relaxed);
    let active_rooms = state.signaling_rooms.read().await.len();

    let body = format!(
        "# HELP medicapp_http_requests_total Total HTTP requests handled\n\
         # TYPE medicapp_http_requests_total counter\n\
         medicapp_http_requests_total {total_reqs}\n\
         # HELP medicapp_slot_conflicts_total Total HTTP 409 slot lock conflicts prevented\n\
         # TYPE medicapp_slot_conflicts_total counter\n\
         medicapp_slot_conflicts_total {slot_conflicts}\n\
         # HELP medicapp_webrtc_active_rooms Active WebRTC telemedicine signaling rooms\n\
         # TYPE medicapp_webrtc_active_rooms gauge\n\
         medicapp_webrtc_active_rooms {active_rooms}\n"
    );

    (
        StatusCode::OK,
        [(
            axum::http::header::CONTENT_TYPE,
            "text/plain; version=0.0.4; charset=utf-8",
        )],
        body,
    )
}

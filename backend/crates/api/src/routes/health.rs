use axum::{extract::State, http::StatusCode, response::IntoResponse, routing::get, Json, Router};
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

fn read_process_rss_bytes() -> u64 {
    if let Ok(statm) = std::fs::read_to_string("/proc/self/statm") {
        if let Some(rss_pages) = statm
            .split_whitespace()
            .nth(1)
            .and_then(|v| v.parse::<u64>().ok())
        {
            return rss_pages * 4096;
        }
    }
    0
}

/// Endpoint de métricas en formato texto Prometheus (KPI-04 / SLA-01 / alerts.yml).
async fn metrics(State(state): State<AppState>) -> impl IntoResponse {
    let total_reqs = state.metrics_requests_total.load(Ordering::Relaxed);
    let slot_conflicts = state.metrics_slot_conflicts_total.load(Ordering::Relaxed);
    let active_rooms = state.signaling_rooms.read().await.len();
    let rss_bytes = read_process_rss_bytes();

    let req_2xx = state.http_metrics.requests_2xx.load(Ordering::Relaxed);
    let req_4xx = state.http_metrics.requests_4xx.load(Ordering::Relaxed);
    let req_5xx = state.http_metrics.requests_5xx.load(Ordering::Relaxed);
    let dur_count = state.http_metrics.duration_count.load(Ordering::Relaxed);
    let dur_sum_secs =
        (state.http_metrics.duration_sum_us.load(Ordering::Relaxed) as f64) / 1_000_000.0;

    let mut bucket_lines = String::new();
    for (idx, le) in crate::HttpMetrics::BUCKET_BOUNDS_SECS.iter().enumerate() {
        let count = state.http_metrics.buckets[idx].load(Ordering::Relaxed);
        bucket_lines.push_str(&format!(
            "http_request_duration_seconds_bucket{{le=\"{le}\"}} {count}\n"
        ));
    }
    bucket_lines.push_str(&format!(
        "http_request_duration_seconds_bucket{{le=\"+Inf\"}} {dur_count}\n"
    ));

    let body = format!(
        "# HELP process_resident_memory_bytes Resident memory size in bytes.\n\
         # TYPE process_resident_memory_bytes gauge\n\
         process_resident_memory_bytes {rss_bytes}\n\
         # HELP http_requests_total Total HTTP requests by status class\n\
         # TYPE http_requests_total counter\n\
         http_requests_total{{status=\"200\"}} {req_2xx}\n\
         http_requests_total{{status=\"400\"}} {req_4xx}\n\
         http_requests_total{{status=\"500\"}} {req_5xx}\n\
         # HELP http_request_duration_seconds HTTP request latency histogram\n\
         # TYPE http_request_duration_seconds histogram\n\
         {bucket_lines}\
         http_request_duration_seconds_sum {dur_sum_secs:.6}\n\
         http_request_duration_seconds_count {dur_count}\n\
         # HELP medicapp_http_requests_total Total HTTP requests handled\n\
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

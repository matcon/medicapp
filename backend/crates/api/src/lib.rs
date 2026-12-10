pub mod middleware;
pub mod routes;

use axum::{
    extract::{Request, State},
    http::{header, HeaderValue, Method},
    middleware::{self as axum_mw, Next},
    response::Response,
    Router,
};
use std::collections::HashMap;
use std::sync::{
    atomic::{AtomicU64, Ordering},
    Arc,
};
use std::time::Instant;
use tokio::sync::{broadcast, RwLock};
use tower_http::{cors::CorsLayer, trace::TraceLayer};

use medicapp_domain::{
    ports::{AuditLogRepository, DoctorRepository},
    services::{
        appointment_service::AppointmentService, arco_service::ArcoService,
        auth_service::AuthService, clinical_service::ClinicalService,
        prescription_service::PrescriptionService,
    },
};
use medicapp_infrastructure::{postgres::PostgresSqlxAdapter, redis_lock::RedisLockAdapter};
use medicapp_shared::crypto::JwtService;

/// Configuración Coturn STUN/TURN para generación de credenciales efímeras WebRTC (UDP 49152–49500).
#[derive(Clone)]
pub struct CoturnConfig {
    pub stun_url: String,
    pub turn_url: String,
    pub shared_secret: String,
    pub credential_ttl_secs: u64,
}

/// Contadores e histograma Prometheus compatibles con `infra/prometheus/alerts.yml` (SLA-01 / KPI-04).
pub struct HttpMetrics {
    pub requests_2xx: AtomicU64,
    pub requests_4xx: AtomicU64,
    pub requests_5xx: AtomicU64,
    pub duration_sum_us: AtomicU64,
    pub duration_count: AtomicU64,
    /// Buckets acumulativos (en ms): 5, 10, 25, 50, 85, 150, 500, 1000
    pub buckets: [AtomicU64; 8],
}

impl Default for HttpMetrics {
    fn default() -> Self {
        Self {
            requests_2xx: AtomicU64::new(0),
            requests_4xx: AtomicU64::new(0),
            requests_5xx: AtomicU64::new(0),
            duration_sum_us: AtomicU64::new(0),
            duration_count: AtomicU64::new(0),
            buckets: std::array::from_fn(|_| AtomicU64::new(0)),
        }
    }
}

impl HttpMetrics {
    pub const BUCKET_BOUNDS_SECS: [&'static str; 8] = [
        "0.005", "0.01", "0.025", "0.05", "0.085", "0.15", "0.5", "1.0",
    ];
    const BUCKET_BOUNDS_US: [u64; 8] = [
        5_000, 10_000, 25_000, 50_000, 85_000, 150_000, 500_000, 1_000_000,
    ];

    pub fn observe(&self, status_code: u16, elapsed_us: u64) {
        if status_code >= 500 {
            self.requests_5xx.fetch_add(1, Ordering::Relaxed);
        } else if status_code >= 400 {
            self.requests_4xx.fetch_add(1, Ordering::Relaxed);
        } else {
            self.requests_2xx.fetch_add(1, Ordering::Relaxed);
        }
        self.duration_sum_us.fetch_add(elapsed_us, Ordering::Relaxed);
        self.duration_count.fetch_add(1, Ordering::Relaxed);
        for (idx, bound) in Self::BUCKET_BOUNDS_US.iter().enumerate() {
            if elapsed_us <= *bound {
                self.buckets[idx].fetch_add(1, Ordering::Relaxed);
            }
        }
    }
}

/// Estado compartido de la aplicación Axum (inyección de dependencias hexagonal).
#[derive(Clone)]
pub struct AppState {
    pub auth_service: Arc<AuthService>,
    pub appointment_service: Arc<AppointmentService>,
    pub clinical_service: Arc<ClinicalService>,
    pub prescription_service: Arc<PrescriptionService>,
    pub arco_service: Arc<ArcoService>,
    pub doctor_repo: Arc<dyn DoctorRepository>,
    pub audit_repo: Arc<dyn AuditLogRepository>,
    pub jwt_service: Arc<JwtService>,
    pub pg_adapter: PostgresSqlxAdapter,
    pub redis_lock: RedisLockAdapter,
    pub coturn: CoturnConfig,
    pub signaling_rooms: Arc<RwLock<HashMap<String, broadcast::Sender<String>>>>,
    pub metrics_requests_total: Arc<AtomicU64>,
    pub metrics_slot_conflicts_total: Arc<AtomicU64>,
    pub http_metrics: Arc<HttpMetrics>,
}

async fn track_http_metrics(
    State(state): State<AppState>,
    req: Request,
    next: Next,
) -> Response {
    let start = Instant::now();
    let path = req.uri().path().to_string();
    let response = next.run(req).await;
    if path != "/metrics" {
        let elapsed_us = start.elapsed().as_micros() as u64;
        state.metrics_requests_total.fetch_add(1, Ordering::Relaxed);
        state
            .http_metrics
            .observe(response.status().as_u16(), elapsed_us);
    }
    response
}

/// Construye el Router Axum completo con CORS, trazabilidad HTTP y todos los módulos de rutas.
pub fn build_router(state: AppState, cors_origins: &[String]) -> Router {
    let cors = if cors_origins.is_empty() {
        CorsLayer::permissive()
    } else {
        let origins: Vec<HeaderValue> = cors_origins
            .iter()
            .filter_map(|o| HeaderValue::from_str(o.trim()).ok())
            .collect();
        CorsLayer::new()
            .allow_origin(origins)
            .allow_methods([
                Method::GET,
                Method::POST,
                Method::PUT,
                Method::PATCH,
                Method::DELETE,
                Method::OPTIONS,
            ])
            .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE, header::ACCEPT])
    };

    Router::new()
        .merge(routes::health::router())
        .merge(routes::auth::router())
        .merge(routes::doctors::router())
        .merge(routes::appointments::router())
        .merge(routes::payments::router())
        .merge(routes::clinical::router())
        .merge(routes::prescriptions::router())
        .merge(routes::arco::router())
        .merge(routes::reception::router())
        .merge(routes::signaling::router())
        .layer(axum_mw::from_fn_with_state(
            state.clone(),
            track_http_metrics,
        ))
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

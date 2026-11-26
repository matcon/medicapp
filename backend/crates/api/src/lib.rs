pub mod middleware;
pub mod routes;

use axum::{
    http::{header, HeaderValue, Method},
    Router,
};
use std::collections::HashMap;
use std::sync::{
    atomic::AtomicU64,
    Arc,
};
use tokio::sync::{broadcast, RwLock};
use tower_http::{
    cors::CorsLayer,
    trace::TraceLayer,
};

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
        .merge(routes::admin::router())
        .merge(routes::agenda::router())
        .merge(routes::auth::router())
        .merge(routes::doctors::router())
        .merge(routes::appointments::router())
        .merge(routes::payments::router())
        .merge(routes::clinical::router())
        .merge(routes::prescriptions::router())
        .merge(routes::arco::router())
        .merge(routes::reception::router())
        .merge(routes::clinic::router())
        .merge(routes::signaling::router())
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

use anyhow::{Context, Result};
use sqlx::postgres::PgPoolOptions;
use std::collections::HashMap;
use std::env;
use std::fs;
use std::net::SocketAddr;
use std::sync::{atomic::AtomicU64, Arc};
use std::time::Duration;
use tokio::signal;
use tokio::sync::RwLock;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

use medicapp_api::{build_router, AppState, CoturnConfig};
use medicapp_domain::services::{
    appointment_service::AppointmentService, arco_service::ArcoService,
    auth_service::AuthService, clinical_service::ClinicalService,
    prescription_service::PrescriptionService,
};
use medicapp_infrastructure::{
    flow_gateway::FlowPaymentGateway,
    hsm_fea::HsmFeaAdapter,
    minio_worm::MinioS3WormAdapter,
    password::Argon2TotpAdapter,
    postgres::{PostgresAuditRepository, PostgresSqlxAdapter},
    redis_lock::RedisLockAdapter,
};
use medicapp_shared::crypto::{Aes256GcmCipher, JwtService};

/// Composition Root del monolito modular MedicApp (IACHI SpA — ADR-01).
#[tokio::main]
async fn main() -> Result<()> {
    dotenvy::dotenv().ok();

    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,medicapp_api=debug,medicapp_domain=debug".into()),
        )
        .with(tracing_subscriber::fmt::layer().json())
        .init();

    tracing::info!("Iniciando MedicApp Backend (IACHI SpA — Región de Ñuble, Chile)");

    let host = env::var("SERVER_HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
    let port: u16 = env::var("SERVER_PORT")
        .unwrap_or_else(|_| "3000".to_string())
        .parse()
        .context("SERVER_PORT debe ser un puerto TCP válido")?;

    let database_url = env::var("DATABASE_URL")
        .context("DATABASE_URL es obligatorio para iniciar PostgreSQL 15")?;
    let max_conns: u32 = env::var("DATABASE_MAX_CONNECTIONS")
        .unwrap_or_else(|_| "25".to_string())
        .parse()
        .unwrap_or(25);

    let pool = PgPoolOptions::new()
        .max_connections(max_conns)
        .acquire_timeout(Duration::from_secs(10))
        .connect(&database_url)
        .await
        .context("No se pudo conectar a PostgreSQL 15")?;

    // Ejecución automática de migraciones SQL (Diccionario de Datos Anexo A + Triggers P0001)
    sqlx::migrate!("../../migrations")
        .run(&pool)
        .await
        .context("Error ejecutando migraciones PostgreSQL")?;
    tracing::info!("Migraciones PostgreSQL 15 verificadas exitosamente");

    let redis_url = env::var("REDIS_URL").context("REDIS_URL es obligatorio")?;
    let slot_lock_ttl_ms: u64 = env::var("SLOT_LOCK_TTL_MS")
        .unwrap_or_else(|_| "600000".to_string())
        .parse()
        .unwrap_or(600_000);
    let redis_lock = RedisLockAdapter::connect(&redis_url)
        .await
        .map_err(|e| anyhow::anyhow!(e.to_string()))?;

    // Claves JWT RS256 (24 horas TTL en desarrollo / configurable)
    let jwt_private_pem = load_pem_from_env_or_path("JWT_PRIVATE_KEY_PEM", "JWT_PRIVATE_KEY_PEM_PATH")?;
    let jwt_public_pem = load_pem_from_env_or_path("JWT_PUBLIC_KEY_PEM", "JWT_PUBLIC_KEY_PEM_PATH")?;
    let jwt_issuer = env::var("JWT_ISSUER").unwrap_or_else(|_| "https://medicapp.iachi.cl".into());
    let jwt_ttl_secs: i64 = env::var("JWT_TTL_SECONDS")
        .unwrap_or_else(|_| "86400".to_string())
        .parse()
        .unwrap_or(86400);
    let jwt_service = Arc::new(
        JwtService::from_rsa_pem(&jwt_private_pem, &jwt_public_pem, jwt_issuer, jwt_ttl_secs)
            .map_err(|e| anyhow::anyhow!(e.to_string()))?,
    );

    // Cifrado en reposo AES-256-GCM (D.S. 41 / Ley 21.719)
    let enc_key_id =
        env::var("CLINICAL_ENC_KEY_ID").unwrap_or_else(|_| "iachi-nuble-kek-2026-v1".into());
    let enc_key_hex = env::var("CLINICAL_ENC_KEY_HEX")
        .context("CLINICAL_ENC_KEY_HEX (64 hex chars / 32 bytes) es obligatorio")?;
    let cipher = Arc::new(
        Aes256GcmCipher::from_hex(enc_key_id, &enc_key_hex)
            .map_err(|e| anyhow::anyhow!(e.to_string()))?,
    );

    // MinIO S3 WORM (Object Lock Compliance 15 años)
    let minio_bucket =
        env::var("MINIO_BUCKET").unwrap_or_else(|_| "medicapp-clinical-worm".into());
    let minio_sim = env::var("MINIO_SIMULATION_MODE")
        .map(|v| v.eq_ignore_ascii_case("true"))
        .unwrap_or(true);
    let worm_adapter = if minio_sim {
        tracing::warn!("MinIO S3 WORM iniciado en modo simulado local (MINIO_SIMULATION_MODE=true)");
        Arc::new(MinioS3WormAdapter::new_simulated(minio_bucket))
    } else {
        let endpoint = env::var("MINIO_ENDPOINT").context("MINIO_ENDPOINT requerido")?;
        let region = env::var("MINIO_REGION").unwrap_or_else(|_| "cl-nuble-1".into());
        let access_key = env::var("MINIO_ACCESS_KEY").context("MINIO_ACCESS_KEY requerido")?;
        let secret_key = env::var("MINIO_SECRET_KEY").context("MINIO_SECRET_KEY requerido")?;
        Arc::new(MinioS3WormAdapter::new_s3(
            &endpoint,
            &region,
            minio_bucket,
            &access_key,
            &secret_key,
        ))
    };

    // Pasarela Flow API v2 (Webpay Plus)
    let public_base_url =
        env::var("APP_PUBLIC_BASE_URL").unwrap_or_else(|_| "https://medicapp.iachi.cl".into());
    let flow_gateway = Arc::new(FlowPaymentGateway::new(
        env::var("FLOW_API_URL").unwrap_or_else(|_| "https://sandbox.flow.cl/api".into()),
        env::var("FLOW_API_KEY").unwrap_or_else(|_| "pilot_api_key".into()),
        env::var("FLOW_SECRET_KEY").unwrap_or_else(|_| "pilot_hmac_secret".into()),
        public_base_url.clone(),
        env::var("FLOW_SIMULATION_MODE")
            .map(|v| v.eq_ignore_ascii_case("true"))
            .unwrap_or(true),
    ));

    // HSM Firma Electrónica Avanzada (Ley 19.799)
    let fea_adapter = Arc::new(HsmFeaAdapter::new(
        env::var("HSM_FEA_ENDPOINT").unwrap_or_else(|_| "https://hsm.local/sign".into()),
        env::var("HSM_FEA_CERT_SERIAL").unwrap_or_else(|_| "CL-FEA-IACHI-2026-0001".into()),
        env::var("FLOW_SECRET_KEY").unwrap_or_else(|_| "pilot_fea_secret".into()),
        env::var("HSM_FEA_SIMULATION_MODE")
            .map(|v| v.eq_ignore_ascii_case("true"))
            .unwrap_or(true),
    ));

    // Adaptadores de persistencia y seguridad
    let pg_adapter = PostgresSqlxAdapter::new(pool.clone());
    let pg_arc = Arc::new(pg_adapter.clone());
    let audit_repo = Arc::new(PostgresAuditRepository::new(pool.clone()));
    let credentials = Arc::new(Argon2TotpAdapter::new("MedicApp IACHI"));
    let redis_arc = Arc::new(redis_lock.clone());

    // Servicios de dominio puros (Inversión de dependencias)
    let auth_service = Arc::new(AuthService::new(
        pg_arc.clone(),
        pg_arc.clone(),
        audit_repo.clone(),
        credentials,
        jwt_service.clone(),
        jwt_ttl_secs,
    ));

    let appointment_service = Arc::new(AppointmentService::new(
        pg_arc.clone(),
        pg_arc.clone(),
        pg_arc.clone(),
        redis_arc,
        flow_gateway,
        audit_repo.clone(),
        Duration::from_millis(slot_lock_ttl_ms),
    ));

    let clinical_service = Arc::new(ClinicalService::new(
        pg_arc.clone(),
        pg_arc.clone(),
        pg_arc.clone(),
        pg_arc.clone(),
        worm_adapter.clone(),
        fea_adapter.clone(),
        audit_repo.clone(),
        cipher.clone(),
    ));

    let prescription_service = Arc::new(PrescriptionService::new(
        pg_arc.clone(),
        pg_arc.clone(),
        pg_arc.clone(),
        pg_arc.clone(),
        fea_adapter,
        worm_adapter,
        audit_repo.clone(),
        public_base_url,
    ));

    let arco_service = Arc::new(ArcoService::new(
        pg_arc.clone(),
        pg_arc.clone(),
        pg_arc.clone(),
        pg_arc.clone(),
        pg_arc.clone(),
        audit_repo.clone(),
        cipher,
    ));

    let coturn = CoturnConfig {
        stun_url: env::var("COTURN_STUN_URL")
            .unwrap_or_else(|_| "stun:turn.medicapp.iachi.cl:3478".into()),
        turn_url: env::var("COTURN_TURN_URL")
            .unwrap_or_else(|_| "turn:turn.medicapp.iachi.cl:3478".into()),
        shared_secret: env::var("COTURN_SHARED_SECRET")
            .unwrap_or_else(|_| "pilot_coturn_secret".into()),
        credential_ttl_secs: env::var("COTURN_CREDENTIAL_TTL_SECS")
            .unwrap_or_else(|_| "3600".into())
            .parse()
            .unwrap_or(3600),
    };

    let state = AppState {
        auth_service,
        appointment_service,
        clinical_service,
        prescription_service,
        arco_service,
        doctor_repo: pg_arc,
        audit_repo,
        jwt_service,
        pg_adapter,
        redis_lock,
        coturn,
        signaling_rooms: Arc::new(RwLock::new(HashMap::new())),
        metrics_requests_total: Arc::new(AtomicU64::new(0)),
        metrics_slot_conflicts_total: Arc::new(AtomicU64::new(0)),
    };

    let cors_origins: Vec<String> = env::var("CORS_ALLOWED_ORIGINS")
        .unwrap_or_default()
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(String::from)
        .collect();

    let app = build_router(state, &cors_origins);
    let addr: SocketAddr = format!("{}:{}", host, port)
        .parse()
        .context("Dirección SERVER_HOST:SERVER_PORT inválida")?;

    tracing::info!(%addr, "Servidor HTTP/WebSocket Axum escuchando");
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;

    tracing::info!("Apagado limpio (graceful shutdown) completado");
    Ok(())
}

fn load_pem_from_env_or_path(inline_var: &str, path_var: &str) -> Result<Vec<u8>> {
    if let Ok(inline) = env::var(inline_var) {
        if !inline.trim().is_empty() {
            return Ok(inline.replace("\\n", "\n").into_bytes());
        }
    }
    let path = env::var(path_var)
        .with_context(|| format!("Debe definir {} o {} para JWT RS256", inline_var, path_var))?;
    fs::read(&path).with_context(|| format!("No se pudo leer archivo PEM '{}'", path))
}

async fn shutdown_signal() {
    let ctrl_c = async {
        signal::ctrl_c()
            .await
            .expect("No se pudo instalar manejador Ctrl+C");
    };

    #[cfg(unix)]
    let terminate = async {
        signal::unix::signal(signal::unix::SignalKind::terminate())
            .expect("No se pudo instalar manejador SIGTERM")
            .recv()
            .await;
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {},
        _ = terminate => {},
    }
    tracing::info!("Señal de término recibida; drenando conexiones activas...");
}

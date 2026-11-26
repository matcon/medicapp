//! Suite de pruebas de integración con `testcontainers-rs` (Anexo B EV3/EV4):
//! - TC-01: `test_lock_atomic_concurrency_100_threads` (1x200 OK, 99x409 Conflict)
//! - TC-01b: `test_lock_ttl_expiration_and_late_webhook` (SQLSTATE 23505 -> REFUNDED)
//! - TC-02: `test_clinical_record_worm_integrity` (SHA-256 + AES-256-GCM + MinIO WORM + trigger P0001)

use chrono::{Duration as ChronoDuration, Utc};
use rust_decimal::Decimal;
use sqlx::postgres::PgPoolOptions;
use sqlx::PgPool;
use std::sync::Arc;
use std::time::Duration;
use testcontainers::{clients::Cli, core::WaitFor, GenericImage};
use testcontainers_modules::{postgres::Postgres, redis::Redis};
use tokio::sync::Barrier;
use uuid::Uuid;

use medicapp_domain::{
    entities::{
        appointment::{AppointmentStatus, PaymentStatus},
        provider::Provider,
        user::{User, UserRole},
    },
    ports::{AppointmentRepository, DoctorRepository, LockManager, UserRepository},
    services::{appointment_service::AppointmentService, clinical_service::ClinicalService},
};
use medicapp_infrastructure::{
    flow_gateway::FlowPaymentGateway,
    hsm_fea::HsmFeaAdapter,
    minio_worm::MinioS3WormAdapter,
    postgres::{PostgresAuditRepository, PostgresSqlxAdapter},
    redis_lock::RedisLockAdapter,
};
use medicapp_shared::{
    crypto::{hmac_sha256_hex, Aes256GcmCipher},
    dto::{CreateClinicalRecordRequest, FlowWebhookPayload, LockSlotRequest},
    DomainError,
};

async fn bootstrap_postgres(pool: &PgPool) {
    sqlx::migrate!("../../migrations")
        .run(pool)
        .await
        .expect("Las migraciones SQL deben aplicarse sin errores");
}

/// Two institutions may coexist without exposing reception appointments or
/// allowing an appointment status change across tenant boundaries.
#[tokio::test]
async fn test_reception_isolated_between_institutions() {
    let docker = Cli::default();
    let container = docker.run(
        GenericImage::new("postgres", "15.4-alpine")
            .with_env_var("POSTGRES_DB", "postgres")
            .with_env_var("POSTGRES_USER", "postgres")
            .with_env_var("POSTGRES_PASSWORD", "postgres")
            .with_wait_for(WaitFor::message_on_stderr("database system is ready to accept connections")),
    );
    let url = format!(
        "postgres://postgres:postgres@127.0.0.1:{}/postgres",
        container.get_host_port_ipv4(5432)
    );
    let pool = PgPoolOptions::new().connect(&url).await.expect("PostgreSQL efímero");
    bootstrap_postgres(&pool).await;
    let pg = PostgresSqlxAdapter::new(pool.clone());
    let pilot_id = Uuid::parse_str("e1111111-1111-4111-8111-111111111111").unwrap();
    let other_id = Uuid::new_v4();
    sqlx::query("INSERT INTO institutions (id, name, rut, commune) VALUES ($1, 'Clínica B', '12345678-5', 'Concepción')")
        .bind(other_id).execute(&pool).await.unwrap();

    let patient_id: Uuid = sqlx::query_scalar("SELECT id FROM users WHERE role = 'PATIENT' LIMIT 1")
        .fetch_one(&pool).await.unwrap();
    let original_provider: Uuid = sqlx::query_scalar("SELECT id FROM providers LIMIT 1")
        .fetch_one(&pool).await.unwrap();
    let other_doctor = Uuid::new_v4();
    let other_provider = Uuid::new_v4();
    let specialty_id: Uuid = sqlx::query_scalar("SELECT id FROM specialties LIMIT 1")
        .fetch_one(&pool).await.unwrap();
    sqlx::query("INSERT INTO users (id, rut, first_name, last_name, email, password_hash, role, institution_id) VALUES ($1, '22222222-2', 'Doctor', 'B', 'doctor.b@example.cl', 'test-hash', 'DOCTOR', $2)")
        .bind(other_doctor).bind(other_id).execute(&pool).await.unwrap();
    sqlx::query("INSERT INTO providers (id, user_id, rnpi_registration, specialty_id, institution_id) VALUES ($1, $2, 'RNPI-OTHER-CLINIC', $3, $4)")
        .bind(other_provider).bind(other_doctor).bind(specialty_id).bind(other_id)
        .execute(&pool).await.unwrap();
    let pilot_appointment = Uuid::new_v4();
    let other_appointment = Uuid::new_v4();
    for (id, provider_id, institution_id) in [(pilot_appointment, original_provider, pilot_id), (other_appointment, other_provider, other_id)] {
        sqlx::query(
            "INSERT INTO appointments (id, patient_id, provider_id, slot_start, slot_end, status, payment_status, copay_amount, platform_fee_amount, provider_net_amount, institution_id) VALUES ($1, $2, $3, CURRENT_TIMESTAMP + INTERVAL '7 days', CURRENT_TIMESTAMP + INTERVAL '7 days 30 minutes', 'CONFIRMED', 'PAID', 1000, 70, 930, $4)"
        )
        .bind(id).bind(patient_id).bind(provider_id).bind(institution_id)
        .execute(&pool).await.unwrap();
    }

    let pilot = pg.list_enriched_appointments(pilot_id, None, None).await.unwrap();
    assert!(pilot.iter().any(|a| a.id == pilot_appointment));
    assert!(!pilot.iter().any(|a| a.id == other_appointment));
    let other = pg.list_enriched_appointments(other_id, None, None).await.unwrap();
    assert!(!other.iter().any(|a| a.id == pilot_appointment));
    assert!(other.iter().any(|a| a.id == other_appointment));
    let pilot_core = pg.list_appointments_for_institution(pilot_id, None, None).await.unwrap();
    assert!(pilot_core.iter().any(|a| a.id == pilot_appointment));
    assert!(!pilot_core.iter().any(|a| a.id == other_appointment));
    let other_core = pg.list_appointments_for_institution(other_id, None, None).await.unwrap();
    assert!(other_core.iter().any(|a| a.id == other_appointment));
    assert!(!other_core.iter().any(|a| a.id == pilot_appointment));
    assert!(matches!(
        pg.require_appointment_institution(other_appointment, pilot_id).await,
        Err(DomainError::NotFound(_))
    ));
    assert!(matches!(
        pg.update_appointment_status_enriched(other_appointment, pilot_id, AppointmentStatus::Cancelled).await,
        Err(DomainError::NotFound(_))
    ));
}

async fn seed_doctor_and_patients(
    pg: &PostgresSqlxAdapter,
    patient_count: usize,
) -> (Provider, Vec<User>) {
    let specialties = pg.list_specialties().await.expect("Seed de especialidades");
    let specialty_id = specialties[0].id;

    let doctor_user = User {
        id: Uuid::new_v4(),
        rut: "12345678-5".to_string(),
        first_name: "Marcela".to_string(),
        last_name: "González".to_string(),
        email: format!("dra.{}@iachi.cl", Uuid::new_v4().simple()),
        password_hash: "$argon2id$v=19$m=19456,t=2,p=1$stub$stub".to_string(),
        role: UserRole::Doctor,
        is_2fa_enabled: false,
        totp_secret: None,
        active: true,
        created_at: Utc::now(),
    };
    pg.create(&doctor_user).await.expect("Crear usuario médico");

    let provider = Provider {
        id: Uuid::new_v4(),
        user_id: doctor_user.id,
        rnpi_registration: format!("RNPI-16-{}", Uuid::new_v4().simple()),
        specialty_id,
        telemedicine_enabled: true,
        consultation_fee_clp: Decimal::new(25000, 0),
        rnpi_verified: true,
        bio: Some("Especialista Ñuble".to_string()),
        created_at: Utc::now(),
    };
    let provider = pg.create_provider(&provider).await.expect("Crear prestador");

    let mut patients = Vec::with_capacity(patient_count);
    for i in 0..patient_count {
        let base_num = 10_000_000 + i as u32;
        let dv = medicapp_shared::rut::compute_verification_digit(&base_num.to_string()).unwrap();
        let patient = User {
            id: Uuid::new_v4(),
            rut: format!("{}-{}", base_num, dv),
            first_name: format!("Paciente{}", i),
            last_name: "Ñuble".to_string(),
            email: format!("paciente.{}.{}@example.cl", i, Uuid::new_v4().simple()),
            password_hash: "$argon2id$v=19$m=19456,t=2,p=1$stub$stub".to_string(),
            role: UserRole::Patient,
            is_2fa_enabled: false,
            totp_secret: None,
            active: true,
            created_at: Utc::now(),
        };
        patients.push(pg.create(&patient).await.expect("Crear paciente"));
    }

    (provider, patients)
}

/// TC-01: 100 hilos concurrentes compitiendo por el mismo bloque horario.
/// Resultado esperado: exactamente 1 éxito (HTTP 200 OK) y 99 rechazos `SlotConflict` (HTTP 409 Conflict).
#[tokio::test]
async fn test_lock_atomic_concurrency_100_threads() {
    let docker = Cli::default();
    let pg_container = docker.run(Postgres::default());
    let redis_container = docker.run(Redis::default());

    let pg_url = format!(
        "postgres://postgres:postgres@127.0.0.1:{}/postgres",
        pg_container.get_host_port_ipv4(5432)
    );
    let redis_url = format!(
        "redis://127.0.0.1:{}/0",
        redis_container.get_host_port_ipv4(6379)
    );

    let pool = PgPoolOptions::new()
        .max_connections(30)
        .connect(&pg_url)
        .await
        .expect("Conectar PostgreSQL efímero");
    bootstrap_postgres(&pool).await;

    let pg = Arc::new(PostgresSqlxAdapter::new(pool.clone()));
    let audit_repo = Arc::new(PostgresAuditRepository::new(pool.clone()));
    let redis_lock = Arc::new(RedisLockAdapter::connect(&redis_url).await.unwrap());
    let flow = Arc::new(FlowPaymentGateway::new(
        "https://sandbox.flow.cl/api",
        "key",
        "secret_tc01",
        "https://medicapp.iachi.cl",
        true,
    ));

    let (provider, patients) = seed_doctor_and_patients(&pg, 100).await;

    let service = Arc::new(AppointmentService::new(
        pg.clone(),
        pg.clone(),
        pg.clone(),
        redis_lock,
        flow,
        audit_repo,
        Duration::from_secs(600),
    ));

    let slot_start = Utc::now() + ChronoDuration::hours(24);
    let slot_end = slot_start + ChronoDuration::minutes(30);
    let barrier = Arc::new(Barrier::new(100));

    let mut handles = Vec::with_capacity(100);
    for patient in patients {
        let svc = service.clone();
        let bar = barrier.clone();
        let pid = provider.id;
        handles.push(tokio::spawn(async move {
            bar.wait().await;
            svc.lock_slot(
                patient.id,
                LockSlotRequest {
                    provider_id: pid,
                    slot_start,
                    slot_end,
                    copay_amount: Decimal::new(25000, 0),
                },
                "127.0.0.1",
            )
            .await
        }));
    }

    let mut ok_count = 0usize;
    let mut conflict_count = 0usize;
    for h in handles {
        match h.await.expect("Task join") {
            Ok(_) => ok_count += 1,
            Err(DomainError::SlotConflict(_)) => conflict_count += 1,
            Err(other) => panic!("Error inesperado bajo concurrencia: {:?}", other),
        }
    }

    assert_eq!(ok_count, 1, "Exactamente 1 hilo debe adquirir el lock (200 OK)");
    assert_eq!(
        conflict_count, 99,
        "Exactamente 99 hilos deben recibir 409 Conflict"
    );
}

/// TC-01b: Expiración de TTL en Redis + webhook bancario tardío del Paciente A.
/// PostgreSQL bloquea la colisión con SQLSTATE 23505 (`uq_active_provider_slot`) y el servicio compensa marcando `REFUNDED`.
#[tokio::test]
async fn test_lock_ttl_expiration_and_late_webhook() {
    let docker = Cli::default();
    let pg_container = docker.run(Postgres::default());
    let redis_container = docker.run(Redis::default());

    let pg_url = format!(
        "postgres://postgres:postgres@127.0.0.1:{}/postgres",
        pg_container.get_host_port_ipv4(5432)
    );
    let redis_url = format!(
        "redis://127.0.0.1:{}/0",
        redis_container.get_host_port_ipv4(6379)
    );

    let pool = PgPoolOptions::new()
        .max_connections(10)
        .connect(&pg_url)
        .await
        .unwrap();
    bootstrap_postgres(&pool).await;

    let pg = Arc::new(PostgresSqlxAdapter::new(pool.clone()));
    let audit_repo = Arc::new(PostgresAuditRepository::new(pool.clone()));
    let redis_lock = Arc::new(RedisLockAdapter::connect(&redis_url).await.unwrap());
    let flow_secret = "secret_tc01b_hmac";
    let flow = Arc::new(FlowPaymentGateway::new(
        "https://sandbox.flow.cl/api",
        "key",
        flow_secret,
        "https://medicapp.iachi.cl",
        true,
    ));

    let (provider, patients) = seed_doctor_and_patients(&pg, 2).await;
    let patient_a = &patients[0];
    let patient_b = &patients[1];

    // TTL ultra-corto (150 ms) para simular expiración de 10 minutos en test rápido
    let service = AppointmentService::new(
        pg.clone(),
        pg.clone(),
        pg.clone(),
        redis_lock.clone(),
        flow.clone(),
        audit_repo,
        Duration::from_millis(150),
    );

    let slot_start = Utc::now() + ChronoDuration::hours(48);
    let slot_end = slot_start + ChronoDuration::minutes(30);

    // 1. Paciente A adquiere lock y crea reserva temporal
    let lock_a = service
        .lock_slot(
            patient_a.id,
            LockSlotRequest {
                provider_id: provider.id,
                slot_start,
                slot_end,
                copay_amount: Decimal::new(25000, 0),
            },
            "10.0.2.10",
        )
        .await
        .expect("Paciente A adquiere lock inicial");

    // 2. Simulación de expiración de TTL (el lock expira y la reserva vencida se cancela)
    tokio::time::sleep(Duration::from_millis(250)).await;
    assert!(
        !redis_lock
            .is_slot_locked(provider.id, slot_start.timestamp())
            .await
            .unwrap(),
        "El lock de Redis debe haber expirado"
    );
    pg.update_status(lock_a.appointment_id, AppointmentStatus::Cancelled)
        .await
        .unwrap();

    // 3. Paciente B adquiere el slot liberado y lo confirma exitosamente
    let lock_b = service
        .lock_slot(
            patient_b.id,
            LockSlotRequest {
                provider_id: provider.id,
                slot_start,
                slot_end,
                copay_amount: Decimal::new(25000, 0),
            },
            "10.0.2.11",
        )
        .await
        .expect("Paciente B adquiere el slot tras expiración");

    let canonical_b = format!(
        "appointment_id={}&commerce_order={}&amount_clp={}&status=PAID",
        lock_b.appointment_id,
        lock_b.payment_reference,
        Decimal::new(25000, 0)
    );
    let sig_b = hmac_sha256_hex(flow_secret, canonical_b.as_bytes()).unwrap();

    let resp_b = service
        .handle_payment_webhook(
            canonical_b.as_bytes(),
            FlowWebhookPayload {
                token: lock_b.lock_token.clone(),
                commerce_order: lock_b.payment_reference.clone(),
                appointment_id: lock_b.appointment_id,
                provider_id: provider.id,
                patient_id: patient_b.id,
                slot_start,
                slot_end,
                amount_clp: Decimal::new(25000, 0),
                status: "PAID".to_string(),
                signature: sig_b,
            },
            "10.0.2.11",
        )
        .await
        .expect("Webhook de Paciente B debe confirmar la cita");
    assert_eq!(resp_b.appointment_status, "CONFIRMED");
    assert!(!resp_b.refunded);

    // 4. Llega el webhook bancario tardío del Paciente A -> SQLSTATE 23505 -> compensación REFUNDED
    let canonical_a = format!(
        "appointment_id={}&commerce_order={}&amount_clp={}&status=PAID",
        lock_a.appointment_id,
        lock_a.payment_reference,
        Decimal::new(25000, 0)
    );
    let sig_a = hmac_sha256_hex(flow_secret, canonical_a.as_bytes()).unwrap();

    let resp_a = service
        .handle_payment_webhook(
            canonical_a.as_bytes(),
            FlowWebhookPayload {
                token: lock_a.lock_token.clone(),
                commerce_order: lock_a.payment_reference.clone(),
                appointment_id: lock_a.appointment_id,
                provider_id: provider.id,
                patient_id: patient_a.id,
                slot_start,
                slot_end,
                amount_clp: Decimal::new(25000, 0),
                status: "PAID".to_string(),
                signature: sig_a,
            },
            "10.0.2.10",
        )
        .await
        .expect("Webhook tardío debe ejecutar compensación controlada");

    assert!(resp_a.refunded);
    assert_eq!(resp_a.payment_status, "REFUNDED");
    assert_eq!(resp_a.appointment_status, "CANCELLED");

    let persisted_a = AppointmentRepository::find_by_id(pg.as_ref(), lock_a.appointment_id).await.unwrap().unwrap();
    assert_eq!(persisted_a.payment_status, PaymentStatus::Refunded);
    assert!(
        flow.recorded_refunds()
            .await
            .contains(&lock_a.payment_reference),
        "Debe haberse instruido el reembolso automático al Paciente A"
    );
}

/// TC-02: Ficha clínica inmutable — SHA-256 + AES-256-GCM + firma FEA CMS + MinIO WORM + trigger P0001.
#[tokio::test]
async fn test_clinical_record_worm_integrity() {
    let docker = Cli::default();
    let pg_container = docker.run(Postgres::default());
    let pg_url = format!(
        "postgres://postgres:postgres@127.0.0.1:{}/postgres",
        pg_container.get_host_port_ipv4(5432)
    );

    let pool = PgPoolOptions::new()
        .max_connections(10)
        .connect(&pg_url)
        .await
        .unwrap();
    bootstrap_postgres(&pool).await;

    let pg = Arc::new(PostgresSqlxAdapter::new(pool.clone()));
    let audit_repo = Arc::new(PostgresAuditRepository::new(pool.clone()));
    let worm = Arc::new(MinioS3WormAdapter::new_simulated("medicapp-clinical-worm"));
    let fea = Arc::new(HsmFeaAdapter::new(
        "https://hsm.local/sign",
        "CL-FEA-IACHI-2026-0001",
        "pilot_fea_secret",
        true,
    ));
    let cipher = Arc::new(
        Aes256GcmCipher::from_hex(
            "iachi-nuble-kek-2026-v1",
            "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
        )
        .unwrap(),
    );

    let (provider, patients) = seed_doctor_and_patients(&pg, 1).await;
    let patient = &patients[0];

    // Crear cita confirmada asociada
    let mut appt = medicapp_domain::entities::appointment::Appointment::new_reserved(
        patient.id,
        provider.id,
        Utc::now() + ChronoDuration::hours(1),
        Utc::now() + ChronoDuration::hours(2),
        Decimal::new(25000, 0),
        format!("ORD-{}", Uuid::new_v4().simple()),
    )
    .unwrap();
    appt.status = AppointmentStatus::Confirmed;
    appt.payment_status = PaymentStatus::Paid;
    pg.create_appointment(&appt).await.unwrap();

    let clinical_service = ClinicalService::new(
        pg.clone(),
        pg.clone(),
        pg.clone(),
        pg.clone(),
        worm.clone(),
        fea,
        audit_repo,
        cipher,
    );

    let record = clinical_service
        .create_clinical_record(
            provider.user_id,
            CreateClinicalRecordRequest {
                appointment_id: appt.id,
                patient_id: patient.id,
                anamnesis: "Paciente presenta hipertensión arterial controlada".to_string(),
                physical_exam: Some("PA 125/80 mmHg en telemonitoreo".to_string()),
                cie10_code: "I10".to_string(),
                indications: "Mantener dieta hiposódica y control en 30 días".to_string(),
            },
            "10.0.2.20",
        )
        .await
        .expect("Registro clínico inmutable debe persistirse correctamente");

    assert_eq!(record.record_hash.len(), 64);
    assert!(record.signature_cms.is_some());
    assert!(!record.worm_object_key.is_empty());

    // 1. Verificar bloqueo WORM ante intento de borrado en MinIO
    let worm_delete = worm.try_delete_object(&record.worm_object_key).await;
    assert!(
        matches!(worm_delete, Err(DomainError::TamperingDetected(_))),
        "El objeto WORM debe rechazar eliminación"
    );

    // 2. Verificar que el trigger PostgreSQL `prevent_medical_record_tampering` rechaza UPDATE con código P0001
    let update_err = sqlx::query("UPDATE medical_records SET cie10_code = 'Z00.0' WHERE id = $1")
        .bind(record.id)
        .execute(&pool)
        .await
        .expect_err("UPDATE sobre medical_records debe ser rechazado por trigger P0001");

    let mapped_update = medicapp_infrastructure::postgres::map_sqlx_error(update_err);
    assert!(
        matches!(mapped_update, DomainError::TamperingDetected(ref m) if m.contains("tampering_detected")),
        "Esperado código P0001 tampering_detected en UPDATE, obtenido: {:?}",
        mapped_update
    );

    // 3. Verificar que DELETE también es rechazado con P0001
    let delete_err = sqlx::query("DELETE FROM medical_records WHERE id = $1")
        .bind(record.id)
        .execute(&pool)
        .await
        .expect_err("DELETE sobre medical_records debe ser rechazado por trigger P0001");

    let mapped_delete = medicapp_infrastructure::postgres::map_sqlx_error(delete_err);
    assert!(
        matches!(mapped_delete, DomainError::TamperingDetected(ref m) if m.contains("tampering_detected")),
        "Esperado código P0001 tampering_detected en DELETE, obtenido: {:?}",
        mapped_delete
    );
}

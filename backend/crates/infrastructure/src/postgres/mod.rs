pub mod audit_repo;
pub mod reception_repo;

use async_trait::async_trait;
use chrono::{DateTime, NaiveDate, Utc};
use ipnetwork::IpNetwork;
use rust_decimal::Decimal;
use sqlx::{PgPool, Row};
use std::net::IpAddr;
use std::str::FromStr;
use uuid::Uuid;

use medicapp_domain::{
    entities::{
        appointment::{Appointment, AppointmentStatus, PaymentStatus},
        arco::{ArcoRequest, ArcoRequestType, ArcoStatus},
        consent::InformedConsent,
        medical_record::MedicalRecord,
        prescription::{Prescription, PrescriptionStatus},
        provider::Provider,
        user::{User, UserRole},
    },
    ports::{
        AppointmentRepository, ArcoRepository, ClinicalRecordRepository, DoctorRepository,
        PrescriptionRepository, UserRepository,
    },
};
use medicapp_shared::{
    dto::{DoctorSearchQuery, DoctorSummaryDto, SpecialtyDto},
    DomainError,
};

pub use audit_repo::PostgresAuditRepository;

/// Adaptador de persistencia ACID en PostgreSQL 15 mediante SQLx con consultas parametrizadas.
#[derive(Clone)]
pub struct PostgresSqlxAdapter {
    pool: PgPool,
}

impl PostgresSqlxAdapter {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    pub fn pool(&self) -> &PgPool {
        &self.pool
    }

    pub async fn ping(&self) -> Result<(), DomainError> {
        sqlx::query("SELECT 1")
            .execute(&self.pool)
            .await
            .map(|_| ())
            .map_err(|e| DomainError::Infrastructure(format!("PostgreSQL healthcheck falló: {}", e)))
    }
}

/// Mapea errores SQLx de PostgreSQL preservando códigos críticos (`23505` y `P0001`).
pub fn map_sqlx_error(err: sqlx::Error) -> DomainError {
    if let sqlx::Error::Database(db_err) = &err {
        let code = db_err.code().map(|c| c.to_string()).unwrap_or_default();
        let constraint = db_err.constraint().unwrap_or_default();

        if code == "23505" {
            if constraint == "uq_active_provider_slot" {
                return DomainError::SlotConflict(
                    "Restricción uq_active_provider_slot violada (SQLSTATE 23505): bloque ya ocupado"
                        .into(),
                );
            }
            return DomainError::Conflict(format!(
                "Registro duplicado en restricción '{}' (SQLSTATE 23505)",
                constraint
            ));
        }

        if code == "P0001" {
            return DomainError::TamperingDetected(db_err.message().to_string());
        }

        if code == "23503" {
            return DomainError::Validation(format!(
                "Violación de integridad referencial: {}",
                db_err.message()
            ));
        }
    }
    DomainError::Infrastructure(format!("Error de base de datos PostgreSQL: {}", err))
}

fn parse_ip_network(raw: &str) -> IpNetwork {
    let parsed_ip = raw
        .parse::<IpAddr>()
        .unwrap_or(IpAddr::V4(std::net::Ipv4Addr::LOCALHOST));
    IpNetwork::from(parsed_ip)
}

fn row_to_user(row: &sqlx::postgres::PgRow) -> Result<User, DomainError> {
    let role_str: String = row.try_get("role").map_err(map_sqlx_error)?;
    Ok(User {
        id: row.try_get("id").map_err(map_sqlx_error)?,
        rut: row.try_get("rut").map_err(map_sqlx_error)?,
        first_name: row.try_get("first_name").map_err(map_sqlx_error)?,
        last_name: row.try_get("last_name").map_err(map_sqlx_error)?,
        email: row.try_get("email").map_err(map_sqlx_error)?,
        password_hash: row.try_get("password_hash").map_err(map_sqlx_error)?,
        role: UserRole::from_str(&role_str)?,
        is_2fa_enabled: row.try_get("is_2fa_enabled").map_err(map_sqlx_error)?,
        totp_secret: row.try_get("totp_secret").map_err(map_sqlx_error)?,
        active: row.try_get("active").map_err(map_sqlx_error)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_error)?,
    })
}

fn row_to_appointment(row: &sqlx::postgres::PgRow) -> Result<Appointment, DomainError> {
    let status_str: String = row.try_get("status").map_err(map_sqlx_error)?;
    let pay_str: String = row.try_get("payment_status").map_err(map_sqlx_error)?;
    Ok(Appointment {
        id: row.try_get("id").map_err(map_sqlx_error)?,
        patient_id: row.try_get("patient_id").map_err(map_sqlx_error)?,
        provider_id: row.try_get("provider_id").map_err(map_sqlx_error)?,
        slot_start: row.try_get("slot_start").map_err(map_sqlx_error)?,
        slot_end: row.try_get("slot_end").map_err(map_sqlx_error)?,
        status: AppointmentStatus::from_str(&status_str)?,
        payment_status: PaymentStatus::from_str(&pay_str)?,
        copay_amount: row.try_get("copay_amount").map_err(map_sqlx_error)?,
        platform_fee_amount: row.try_get("platform_fee_amount").map_err(map_sqlx_error)?,
        provider_net_amount: row.try_get("provider_net_amount").map_err(map_sqlx_error)?,
        payment_reference: row.try_get("payment_reference").map_err(map_sqlx_error)?,
        webrtc_room_token: row.try_get("webrtc_room_token").map_err(map_sqlx_error)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_error)?,
    })
}

fn row_to_medical_record(row: &sqlx::postgres::PgRow) -> Result<MedicalRecord, DomainError> {
    let raw_hash: String = row.try_get("record_hash").map_err(map_sqlx_error)?;
    Ok(MedicalRecord {
        id: row.try_get("id").map_err(map_sqlx_error)?,
        appointment_id: row.try_get("appointment_id").map_err(map_sqlx_error)?,
        patient_id: row.try_get("patient_id").map_err(map_sqlx_error)?,
        provider_id: row.try_get("provider_id").map_err(map_sqlx_error)?,
        anamnesis: row.try_get("anamnesis").map_err(map_sqlx_error)?,
        physical_exam: row.try_get("physical_exam").map_err(map_sqlx_error)?,
        cie10_code: row.try_get("cie10_code").map_err(map_sqlx_error)?,
        indications: row.try_get("indications").map_err(map_sqlx_error)?,
        record_hash: raw_hash.trim().to_string(),
        signature_cms: row.try_get("signature_cms").map_err(map_sqlx_error)?,
        signature_cert_serial: row.try_get("signature_cert_serial").map_err(map_sqlx_error)?,
        worm_object_key: row.try_get("worm_object_key").map_err(map_sqlx_error)?,
        worm_object_version_id: row.try_get("worm_object_version_id").map_err(map_sqlx_error)?,
        enc_key_id: row.try_get("enc_key_id").map_err(map_sqlx_error)?,
        registered_at: row.try_get("registered_at").map_err(map_sqlx_error)?,
    })
}

fn row_to_prescription(row: &sqlx::postgres::PgRow) -> Result<Prescription, DomainError> {
    let status_str: String = row.try_get("status").map_err(map_sqlx_error)?;
    Ok(Prescription {
        id: row.try_get("id").map_err(map_sqlx_error)?,
        record_id: row.try_get("record_id").map_err(map_sqlx_error)?,
        medication_name: row.try_get("medication_name").map_err(map_sqlx_error)?,
        dosage_instructions: row.try_get("dosage_instructions").map_err(map_sqlx_error)?,
        fhir_bundle: row.try_get("fhir_bundle").map_err(map_sqlx_error)?,
        fea_signature_b64: row.try_get("fea_signature_b64").map_err(map_sqlx_error)?,
        fea_cert_serial: row.try_get("fea_cert_serial").map_err(map_sqlx_error)?,
        validation_qr_url: row.try_get("validation_qr_url").map_err(map_sqlx_error)?,
        valid_until: row.try_get("valid_until").map_err(map_sqlx_error)?,
        status: PrescriptionStatus::from_str(&status_str)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_error)?,
    })
}

fn row_to_arco(row: &sqlx::postgres::PgRow) -> Result<ArcoRequest, DomainError> {
    let type_str: String = row.try_get("request_type").map_err(map_sqlx_error)?;
    let status_str: String = row.try_get("status").map_err(map_sqlx_error)?;
    Ok(ArcoRequest {
        id: row.try_get("id").map_err(map_sqlx_error)?,
        ticket_code: row.try_get("ticket_code").map_err(map_sqlx_error)?,
        patient_id: row.try_get("patient_id").map_err(map_sqlx_error)?,
        request_type: ArcoRequestType::from_str(&type_str)?,
        status: ArcoStatus::from_str(&status_str)?,
        reason: row.try_get("reason").map_err(map_sqlx_error)?,
        due_date: row.try_get::<NaiveDate, _>("due_date").map_err(map_sqlx_error)?,
        resolved_at: row.try_get("resolved_at").map_err(map_sqlx_error)?,
        created_at: row.try_get("created_at").map_err(map_sqlx_error)?,
    })
}

#[async_trait]
impl UserRepository for PostgresSqlxAdapter {
    async fn create(&self, user: &User) -> Result<User, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO users (id, rut, first_name, last_name, email, password_hash, role, is_2fa_enabled, totp_secret, active, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            RETURNING id, rut, first_name, last_name, email, password_hash, role, is_2fa_enabled, totp_secret, active, created_at
            "#,
        )
        .bind(user.id)
        .bind(&user.rut)
        .bind(&user.first_name)
        .bind(&user.last_name)
        .bind(&user.email)
        .bind(&user.password_hash)
        .bind(user.role.as_str())
        .bind(user.is_2fa_enabled)
        .bind(&user.totp_secret)
        .bind(user.active)
        .bind(user.created_at)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row_to_user(&row)
    }

    async fn find_by_id(&self, id: Uuid) -> Result<Option<User>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, rut, first_name, last_name, email, password_hash, role, is_2fa_enabled, totp_secret, active, created_at
            FROM users WHERE id = $1
            "#,
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row.as_ref().map(row_to_user).transpose()
    }

    async fn find_by_email(&self, email: &str) -> Result<Option<User>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, rut, first_name, last_name, email, password_hash, role, is_2fa_enabled, totp_secret, active, created_at
            FROM users WHERE lower(email) = lower($1)
            "#,
        )
        .bind(email)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row.as_ref().map(row_to_user).transpose()
    }

    async fn find_by_rut(&self, rut: &str) -> Result<Option<User>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, rut, first_name, last_name, email, password_hash, role, is_2fa_enabled, totp_secret, active, created_at
            FROM users WHERE rut = $1
            "#,
        )
        .bind(rut)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row.as_ref().map(row_to_user).transpose()
    }

    async fn assign_institution(&self, user_id: Uuid, institution_id: Uuid) -> Result<(), DomainError> {
        sqlx::query("UPDATE users SET institution_id = $1 WHERE id = $2")
            .bind(institution_id)
            .bind(user_id)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_error)?;
        Ok(())
    }

    async fn update_totp_secret(
        &self,
        user_id: Uuid,
        totp_secret: &str,
        enabled: bool,
    ) -> Result<(), DomainError> {
        sqlx::query("UPDATE users SET totp_secret = $1, is_2fa_enabled = $2 WHERE id = $3")
            .bind(totp_secret)
            .bind(enabled)
            .bind(user_id)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_error)?;
        Ok(())
    }
}

#[async_trait]
impl DoctorRepository for PostgresSqlxAdapter {
    async fn list_specialties(&self) -> Result<Vec<SpecialtyDto>, DomainError> {
        let rows = sqlx::query("SELECT id, name, code_deis FROM specialties ORDER BY name ASC")
            .fetch_all(&self.pool)
            .await
            .map_err(map_sqlx_error)?;

        rows.into_iter()
            .map(|r| {
                Ok(SpecialtyDto {
                    id: r.try_get("id").map_err(map_sqlx_error)?,
                    name: r.try_get("name").map_err(map_sqlx_error)?,
                    code_deis: r.try_get("code_deis").map_err(map_sqlx_error)?,
                })
            })
            .collect()
    }

    async fn create_provider(&self, provider: &Provider) -> Result<Provider, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO providers (id, user_id, rnpi_registration, specialty_id, telemedicine_enabled, consultation_fee_clp, rnpi_verified, bio, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING id, user_id, rnpi_registration, specialty_id, telemedicine_enabled, consultation_fee_clp, rnpi_verified, bio, created_at
            "#,
        )
        .bind(provider.id)
        .bind(provider.user_id)
        .bind(&provider.rnpi_registration)
        .bind(provider.specialty_id)
        .bind(provider.telemedicine_enabled)
        .bind(provider.consultation_fee_clp)
        .bind(provider.rnpi_verified)
        .bind(&provider.bio)
        .bind(provider.created_at)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        Ok(Provider {
            id: row.try_get("id").map_err(map_sqlx_error)?,
            user_id: row.try_get("user_id").map_err(map_sqlx_error)?,
            rnpi_registration: row.try_get("rnpi_registration").map_err(map_sqlx_error)?,
            specialty_id: row.try_get("specialty_id").map_err(map_sqlx_error)?,
            telemedicine_enabled: row.try_get("telemedicine_enabled").map_err(map_sqlx_error)?,
            consultation_fee_clp: row.try_get("consultation_fee_clp").map_err(map_sqlx_error)?,
            rnpi_verified: row.try_get("rnpi_verified").map_err(map_sqlx_error)?,
            bio: row.try_get("bio").map_err(map_sqlx_error)?,
            created_at: row.try_get("created_at").map_err(map_sqlx_error)?,
        })
    }

    async fn find_by_id(&self, provider_id: Uuid) -> Result<Option<Provider>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, user_id, rnpi_registration, specialty_id, telemedicine_enabled, consultation_fee_clp, rnpi_verified, bio, created_at
            FROM providers WHERE id = $1
            "#,
        )
        .bind(provider_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row.map(|r| {
            Ok(Provider {
                id: r.try_get("id").map_err(map_sqlx_error)?,
                user_id: r.try_get("user_id").map_err(map_sqlx_error)?,
                rnpi_registration: r.try_get("rnpi_registration").map_err(map_sqlx_error)?,
                specialty_id: r.try_get("specialty_id").map_err(map_sqlx_error)?,
                telemedicine_enabled: r.try_get("telemedicine_enabled").map_err(map_sqlx_error)?,
                consultation_fee_clp: r.try_get("consultation_fee_clp").map_err(map_sqlx_error)?,
                rnpi_verified: r.try_get("rnpi_verified").map_err(map_sqlx_error)?,
                bio: r.try_get("bio").map_err(map_sqlx_error)?,
                created_at: r.try_get("created_at").map_err(map_sqlx_error)?,
            })
        })
        .transpose()
    }

    async fn find_by_user_id(&self, user_id: Uuid) -> Result<Option<Provider>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, user_id, rnpi_registration, specialty_id, telemedicine_enabled, consultation_fee_clp, rnpi_verified, bio, created_at
            FROM providers WHERE user_id = $1
            "#,
        )
        .bind(user_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row.map(|r| {
            Ok(Provider {
                id: r.try_get("id").map_err(map_sqlx_error)?,
                user_id: r.try_get("user_id").map_err(map_sqlx_error)?,
                rnpi_registration: r.try_get("rnpi_registration").map_err(map_sqlx_error)?,
                specialty_id: r.try_get("specialty_id").map_err(map_sqlx_error)?,
                telemedicine_enabled: r.try_get("telemedicine_enabled").map_err(map_sqlx_error)?,
                consultation_fee_clp: r.try_get("consultation_fee_clp").map_err(map_sqlx_error)?,
                rnpi_verified: r.try_get("rnpi_verified").map_err(map_sqlx_error)?,
                bio: r.try_get("bio").map_err(map_sqlx_error)?,
                created_at: r.try_get("created_at").map_err(map_sqlx_error)?,
            })
        })
        .transpose()
    }

    async fn search_doctors(
        &self,
        query: &DoctorSearchQuery,
    ) -> Result<Vec<DoctorSummaryDto>, DomainError> {
        let specialty_filter = query
            .specialty
            .as_deref()
            .map(|s| format!("%{}%", s.trim()));
        let text_filter = query.q.as_deref().map(|s| format!("%{}%", s.trim()));
        let telemed = query.telemedicine_only;
        let max_fee: Option<Decimal> = query.max_fee_clp;
        let specialty_id_filter: Option<Uuid> = query.specialty_id;

        let rows = sqlx::query(
            r#"
            SELECT
                p.id AS provider_id,
                p.user_id,
                u.first_name || ' ' || u.last_name AS full_name,
                p.rnpi_registration,
                p.specialty_id,
                s.name AS specialty_name,
                s.code_deis,
                p.telemedicine_enabled,
                p.consultation_fee_clp,
                p.rnpi_verified,
                p.bio
            FROM providers p
            INNER JOIN users u ON u.id = p.user_id
            INNER JOIN specialties s ON s.id = p.specialty_id
            WHERE u.active = true
              AND p.rnpi_verified = true
              AND ($1::text IS NULL OR s.name ILIKE $1)
              AND ($2::text IS NULL OR u.first_name ILIKE $2 OR u.last_name ILIKE $2 OR s.name ILIKE $2)
              AND ($3::boolean IS NULL OR p.telemedicine_enabled = $3)
              AND ($4::numeric IS NULL OR p.consultation_fee_clp <= $4)
              AND ($5::uuid IS NULL OR p.specialty_id = $5)
            ORDER BY p.consultation_fee_clp ASC, u.last_name ASC
            LIMIT 100
            "#,
        )
        .bind(specialty_filter)
        .bind(text_filter)
        .bind(telemed)
        .bind(max_fee)
        .bind(specialty_id_filter)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        rows.into_iter()
            .map(|r| {
                Ok(DoctorSummaryDto {
                    provider_id: r.try_get("provider_id").map_err(map_sqlx_error)?,
                    user_id: r.try_get("user_id").map_err(map_sqlx_error)?,
                    full_name: r.try_get("full_name").map_err(map_sqlx_error)?,
                    rnpi_registration: r.try_get("rnpi_registration").map_err(map_sqlx_error)?,
                    specialty_id: r.try_get("specialty_id").map_err(map_sqlx_error)?,
                    specialty_name: r.try_get("specialty_name").map_err(map_sqlx_error)?,
                    code_deis: r.try_get("code_deis").map_err(map_sqlx_error)?,
                    telemedicine_enabled: r.try_get("telemedicine_enabled").map_err(map_sqlx_error)?,
                    consultation_fee_clp: r.try_get("consultation_fee_clp").map_err(map_sqlx_error)?,
                    rnpi_verified: r.try_get("rnpi_verified").map_err(map_sqlx_error)?,
                    bio: r.try_get("bio").map_err(map_sqlx_error)?,
                })
            })
            .collect()
    }
}

#[async_trait]
impl AppointmentRepository for PostgresSqlxAdapter {
    async fn find_by_id(&self, id: Uuid) -> Result<Option<Appointment>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, patient_id, provider_id, slot_start, slot_end, status, payment_status,
                   copay_amount, platform_fee_amount, provider_net_amount, payment_reference,
                   webrtc_room_token, created_at
            FROM appointments WHERE id = $1
            "#,
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row.as_ref().map(row_to_appointment).transpose()
    }

    async fn find_by_token_or_prefix(&self, token: &str) -> Result<Option<Appointment>, DomainError> {
        let clean = token.trim();
        if let Ok(id) = Uuid::parse_str(clean) {
            if let Some(app) = AppointmentRepository::find_by_id(self, id).await? {
                return Ok(Some(app));
            }
        }

        let row = sqlx::query(
            r#"
            SELECT id, patient_id, provider_id, slot_start, slot_end, status, payment_status,
                   copay_amount, platform_fee_amount, provider_net_amount, payment_reference,
                   webrtc_room_token, created_at
            FROM appointments WHERE webrtc_room_token = $1
            ORDER BY created_at DESC
            LIMIT 1
            "#,
        )
        .bind(clean)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        if let Some(r) = row {
            return row_to_appointment(&r).map(Some);
        }

        let hex_prefix = clean.strip_prefix("room-").unwrap_or(clean);
        if hex_prefix.len() >= 6 && hex_prefix.chars().all(|c| c.is_ascii_hexdigit()) {
            let row_prefix = sqlx::query(
                r#"
                SELECT id, patient_id, provider_id, slot_start, slot_end, status, payment_status,
                       copay_amount, platform_fee_amount, provider_net_amount, payment_reference,
                       webrtc_room_token, created_at
                FROM appointments WHERE id::text LIKE $1 || '%'
                ORDER BY created_at DESC
                LIMIT 1
                "#,
            )
            .bind(hex_prefix)
            .fetch_optional(&self.pool)
            .await
            .map_err(map_sqlx_error)?;

            if let Some(r) = row_prefix {
                return row_to_appointment(&r).map(Some);
            }
        }

        Ok(None)
    }

    async fn create_appointment(&self, appointment: &Appointment) -> Result<Appointment, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO appointments (
                id, patient_id, provider_id, slot_start, slot_end, status, payment_status,
                copay_amount, platform_fee_amount, provider_net_amount, payment_reference,
                webrtc_room_token, created_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
            RETURNING id, patient_id, provider_id, slot_start, slot_end, status, payment_status,
                      copay_amount, platform_fee_amount, provider_net_amount, payment_reference,
                      webrtc_room_token, created_at
            "#,
        )
        .bind(appointment.id)
        .bind(appointment.patient_id)
        .bind(appointment.provider_id)
        .bind(appointment.slot_start)
        .bind(appointment.slot_end)
        .bind(appointment.status.as_str())
        .bind(appointment.payment_status.as_str())
        .bind(appointment.copay_amount)
        .bind(appointment.platform_fee_amount)
        .bind(appointment.provider_net_amount)
        .bind(&appointment.payment_reference)
        .bind(&appointment.webrtc_room_token)
        .bind(appointment.created_at)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row_to_appointment(&row)
    }

    async fn confirm_appointment(
        &self,
        id: Uuid,
        webrtc_room_token: &str,
    ) -> Result<Appointment, DomainError> {
        let row = sqlx::query(
            r#"
            UPDATE appointments
            SET status = 'CONFIRMED', payment_status = 'PAID', webrtc_room_token = $1
            WHERE id = $2
            RETURNING id, patient_id, provider_id, slot_start, slot_end, status, payment_status,
                      copay_amount, platform_fee_amount, provider_net_amount, payment_reference,
                      webrtc_room_token, created_at
            "#,
        )
        .bind(webrtc_room_token)
        .bind(id)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row_to_appointment(&row)
    }

    async fn mark_refunded(&self, id: Uuid) -> Result<(), DomainError> {
        sqlx::query(
            "UPDATE appointments SET status = 'CANCELLED', payment_status = 'REFUNDED' WHERE id = $1",
        )
        .bind(id)
        .execute(&self.pool)
        .await
        .map_err(map_sqlx_error)?;
        Ok(())
    }

    async fn update_status(&self, id: Uuid, status: AppointmentStatus) -> Result<(), DomainError> {
        sqlx::query("UPDATE appointments SET status = $1 WHERE id = $2")
            .bind(status.as_str())
            .bind(id)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_error)?;
        Ok(())
    }

    async fn update_payment_status(
        &self,
        id: Uuid,
        status: PaymentStatus,
    ) -> Result<(), DomainError> {
        sqlx::query("UPDATE appointments SET payment_status = $1 WHERE id = $2")
            .bind(status.as_str())
            .bind(id)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_error)?;
        Ok(())
    }

    async fn list_by_patient(&self, patient_id: Uuid) -> Result<Vec<Appointment>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT id, patient_id, provider_id, slot_start, slot_end, status, payment_status,
                   copay_amount, platform_fee_amount, provider_net_amount, payment_reference,
                   webrtc_room_token, created_at
            FROM appointments
            WHERE patient_id = $1
            ORDER BY slot_start DESC
            "#,
        )
        .bind(patient_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        rows.iter().map(row_to_appointment).collect()
    }

    async fn list_by_provider(&self, provider_id: Uuid) -> Result<Vec<Appointment>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT id, patient_id, provider_id, slot_start, slot_end, status, payment_status,
                   copay_amount, platform_fee_amount, provider_net_amount, payment_reference,
                   webrtc_room_token, created_at
            FROM appointments
            WHERE provider_id = $1
            ORDER BY slot_start DESC
            "#,
        )
        .bind(provider_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        rows.iter().map(row_to_appointment).collect()
    }

    async fn list_booked_slots(
        &self,
        provider_id: Uuid,
        from: DateTime<Utc>,
        to: DateTime<Utc>,
    ) -> Result<Vec<DateTime<Utc>>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT slot_start
            FROM appointments
            WHERE provider_id = $1
              AND status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN')
              AND slot_start >= $2
              AND slot_start < $3
            "#,
        )
        .bind(provider_id)
        .bind(from)
        .bind(to)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        rows.into_iter()
            .map(|r| r.try_get("slot_start").map_err(map_sqlx_error))
            .collect()
    }
}

#[async_trait]
impl ClinicalRecordRepository for PostgresSqlxAdapter {
    async fn save_consent(&self, consent: &InformedConsent) -> Result<InformedConsent, DomainError> {
        let ip_net = parse_ip_network(&consent.accepted_ip);
        let row = sqlx::query(
            r#"
            INSERT INTO informed_consents (id, appointment_id, patient_id, consent_version, consent_text_hash, accepted_ip, user_agent, accepted_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (appointment_id) DO UPDATE
            SET consent_version = EXCLUDED.consent_version
            RETURNING id, appointment_id, patient_id, consent_version, consent_text_hash, accepted_ip, user_agent, accepted_at
            "#,
        )
        .bind(consent.id)
        .bind(consent.appointment_id)
        .bind(consent.patient_id)
        .bind(&consent.consent_version)
        .bind(&consent.consent_text_hash)
        .bind(ip_net)
        .bind(&consent.user_agent)
        .bind(consent.accepted_at)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        let returned_ip: IpNetwork = row.try_get("accepted_ip").map_err(map_sqlx_error)?;
        let hash: String = row.try_get("consent_text_hash").map_err(map_sqlx_error)?;

        Ok(InformedConsent {
            id: row.try_get("id").map_err(map_sqlx_error)?,
            appointment_id: row.try_get("appointment_id").map_err(map_sqlx_error)?,
            patient_id: row.try_get("patient_id").map_err(map_sqlx_error)?,
            consent_version: row.try_get("consent_version").map_err(map_sqlx_error)?,
            consent_text_hash: hash.trim().to_string(),
            accepted_ip: returned_ip.ip().to_string(),
            user_agent: row.try_get("user_agent").map_err(map_sqlx_error)?,
            accepted_at: row.try_get("accepted_at").map_err(map_sqlx_error)?,
        })
    }

    async fn find_consent_by_appointment(
        &self,
        appointment_id: Uuid,
    ) -> Result<Option<InformedConsent>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, appointment_id, patient_id, consent_version, consent_text_hash, accepted_ip, user_agent, accepted_at
            FROM informed_consents WHERE appointment_id = $1
            "#,
        )
        .bind(appointment_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row.map(|r| {
            let returned_ip: IpNetwork = r.try_get("accepted_ip").map_err(map_sqlx_error)?;
            let hash: String = r.try_get("consent_text_hash").map_err(map_sqlx_error)?;
            Ok(InformedConsent {
                id: r.try_get("id").map_err(map_sqlx_error)?,
                appointment_id: r.try_get("appointment_id").map_err(map_sqlx_error)?,
                patient_id: r.try_get("patient_id").map_err(map_sqlx_error)?,
                consent_version: r.try_get("consent_version").map_err(map_sqlx_error)?,
                consent_text_hash: hash.trim().to_string(),
                accepted_ip: returned_ip.ip().to_string(),
                user_agent: r.try_get("user_agent").map_err(map_sqlx_error)?,
                accepted_at: r.try_get("accepted_at").map_err(map_sqlx_error)?,
            })
        })
        .transpose()
    }

    async fn create_record(&self, record: &MedicalRecord) -> Result<MedicalRecord, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO medical_records (
                id, appointment_id, patient_id, provider_id, anamnesis, physical_exam,
                cie10_code, indications, record_hash, signature_cms, signature_cert_serial,
                worm_object_key, worm_object_version_id, enc_key_id, registered_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
            RETURNING id, appointment_id, patient_id, provider_id, anamnesis, physical_exam,
                      cie10_code, indications, record_hash, signature_cms, signature_cert_serial,
                      worm_object_key, worm_object_version_id, enc_key_id, registered_at
            "#,
        )
        .bind(record.id)
        .bind(record.appointment_id)
        .bind(record.patient_id)
        .bind(record.provider_id)
        .bind(&record.anamnesis)
        .bind(&record.physical_exam)
        .bind(&record.cie10_code)
        .bind(&record.indications)
        .bind(&record.record_hash)
        .bind(&record.signature_cms)
        .bind(&record.signature_cert_serial)
        .bind(&record.worm_object_key)
        .bind(&record.worm_object_version_id)
        .bind(&record.enc_key_id)
        .bind(record.registered_at)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row_to_medical_record(&row)
    }

    async fn find_record_by_id(&self, id: Uuid) -> Result<Option<MedicalRecord>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, appointment_id, patient_id, provider_id, anamnesis, physical_exam,
                   cie10_code, indications, record_hash, signature_cms, signature_cert_serial,
                   worm_object_key, worm_object_version_id, enc_key_id, registered_at
            FROM medical_records WHERE id = $1
            "#,
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row.as_ref().map(row_to_medical_record).transpose()
    }

    async fn list_records_by_patient(
        &self,
        patient_id: Uuid,
    ) -> Result<Vec<MedicalRecord>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT id, appointment_id, patient_id, provider_id, anamnesis, physical_exam,
                   cie10_code, indications, record_hash, signature_cms, signature_cert_serial,
                   worm_object_key, worm_object_version_id, enc_key_id, registered_at
            FROM medical_records
            WHERE patient_id = $1
            ORDER BY registered_at DESC
            "#,
        )
        .bind(patient_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        rows.iter().map(row_to_medical_record).collect()
    }
}

#[async_trait]
impl PrescriptionRepository for PostgresSqlxAdapter {
    async fn create(&self, rx: &Prescription) -> Result<Prescription, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO prescriptions (
                id, record_id, medication_name, dosage_instructions, fhir_bundle,
                fea_signature_b64, fea_cert_serial, validation_qr_url, valid_until, status, created_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            RETURNING id, record_id, medication_name, dosage_instructions, fhir_bundle,
                      fea_signature_b64, fea_cert_serial, validation_qr_url, valid_until, status, created_at
            "#,
        )
        .bind(rx.id)
        .bind(rx.record_id)
        .bind(&rx.medication_name)
        .bind(&rx.dosage_instructions)
        .bind(&rx.fhir_bundle)
        .bind(&rx.fea_signature_b64)
        .bind(&rx.fea_cert_serial)
        .bind(&rx.validation_qr_url)
        .bind(rx.valid_until)
        .bind(rx.status.as_str())
        .bind(rx.created_at)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row_to_prescription(&row)
    }

    async fn find_by_id(&self, id: Uuid) -> Result<Option<Prescription>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, record_id, medication_name, dosage_instructions, fhir_bundle,
                   fea_signature_b64, fea_cert_serial, validation_qr_url, valid_until, status, created_at
            FROM prescriptions WHERE id = $1
            "#,
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row.as_ref().map(row_to_prescription).transpose()
    }

    async fn update_status(
        &self,
        id: Uuid,
        status: PrescriptionStatus,
    ) -> Result<Prescription, DomainError> {
        let row = sqlx::query(
            r#"
            UPDATE prescriptions SET status = $1 WHERE id = $2
            RETURNING id, record_id, medication_name, dosage_instructions, fhir_bundle,
                      fea_signature_b64, fea_cert_serial, validation_qr_url, valid_until, status, created_at
            "#,
        )
        .bind(status.as_str())
        .bind(id)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row_to_prescription(&row)
    }

    async fn list_by_patient(&self, patient_id: Uuid) -> Result<Vec<Prescription>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT p.id, p.record_id, p.medication_name, p.dosage_instructions, p.fhir_bundle,
                   p.fea_signature_b64, p.fea_cert_serial, p.validation_qr_url, p.valid_until, p.status, p.created_at
            FROM prescriptions p
            INNER JOIN medical_records mr ON mr.id = p.record_id
            WHERE mr.patient_id = $1
            ORDER BY p.created_at DESC
            "#,
        )
        .bind(patient_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        rows.iter().map(row_to_prescription).collect()
    }
}

#[async_trait]
impl ArcoRepository for PostgresSqlxAdapter {
    async fn create(&self, req: &ArcoRequest) -> Result<ArcoRequest, DomainError> {
        let row = sqlx::query(
            r#"
            INSERT INTO arco_requests (id, ticket_code, patient_id, request_type, status, reason, due_date, resolved_at, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING id, ticket_code, patient_id, request_type, status, reason, due_date, resolved_at, created_at
            "#,
        )
        .bind(req.id)
        .bind(&req.ticket_code)
        .bind(req.patient_id)
        .bind(req.request_type.as_str())
        .bind(req.status.as_str())
        .bind(&req.reason)
        .bind(req.due_date)
        .bind(req.resolved_at)
        .bind(req.created_at)
        .fetch_one(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row_to_arco(&row)
    }

    async fn find_by_id(&self, id: Uuid) -> Result<Option<ArcoRequest>, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, ticket_code, patient_id, request_type, status, reason, due_date, resolved_at, created_at
            FROM arco_requests WHERE id = $1
            "#,
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        row.as_ref().map(row_to_arco).transpose()
    }

    async fn list_by_patient(&self, patient_id: Uuid) -> Result<Vec<ArcoRequest>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT id, ticket_code, patient_id, request_type, status, reason, due_date, resolved_at, created_at
            FROM arco_requests WHERE patient_id = $1 ORDER BY created_at DESC
            "#,
        )
        .bind(patient_id)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        rows.iter().map(row_to_arco).collect()
    }

    async fn mark_completed(&self, id: Uuid, resolved_at: DateTime<Utc>) -> Result<(), DomainError> {
        sqlx::query("UPDATE arco_requests SET status = 'COMPLETED', resolved_at = $1 WHERE id = $2")
            .bind(resolved_at)
            .bind(id)
            .execute(&self.pool)
            .await
            .map_err(map_sqlx_error)?;
        Ok(())
    }
}

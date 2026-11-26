use async_trait::async_trait;
use chrono::{DateTime, NaiveDate, Utc};
use rust_decimal::Decimal;
use std::time::Duration;
use uuid::Uuid;

use medicapp_shared::{
    dto::{DoctorSearchQuery, DoctorSummaryDto, SpecialtyDto},
    DomainError,
};

use crate::entities::{
    appointment::{Appointment, AppointmentStatus, PaymentStatus},
    arco::ArcoRequest,
    audit_log::AuditLog,
    consent::InformedConsent,
    medical_record::MedicalRecord,
    prescription::{Prescription, PrescriptionStatus},
    provider::Provider,
    user::User,
};

/// Resultado de creación de orden de pago en pasarela externa (Flow / I-Med).
#[derive(Debug, Clone)]
pub struct PaymentOrderResult {
    pub payment_reference: String,
    pub payment_url: String,
}

/// Resultado de carga inmutable en almacenamiento WORM S3 (MinIO Object Lock Compliance 15 años).
#[derive(Debug, Clone)]
pub struct WormObjectMetadata {
    pub object_key: String,
    pub version_id: Option<String>,
    pub retention_until: DateTime<Utc>,
}

/// Resultado de firma electrónica avanzada HSM (Ley 19.799 / PKCS#7 CMS).
#[derive(Debug, Clone)]
pub struct FeaSignatureResult {
    pub signature_cms: Vec<u8>,
    pub signature_b64: String,
    pub cert_serial: String,
}

// =============================================================================
// Puertos Secundarios (Outbound Ports — Arquitectura Hexagonal)
// =============================================================================

#[async_trait]
pub trait UserRepository: Send + Sync {
    async fn create(&self, user: &User) -> Result<User, DomainError>;
    async fn assign_institution(&self, user_id: Uuid, institution_id: Uuid) -> Result<(), DomainError>;
    async fn find_by_id(&self, id: Uuid) -> Result<Option<User>, DomainError>;
    async fn find_by_email(&self, email: &str) -> Result<Option<User>, DomainError>;
    async fn find_by_rut(&self, rut: &str) -> Result<Option<User>, DomainError>;
    async fn update_totp_secret(
        &self,
        user_id: Uuid,
        totp_secret: &str,
        enabled: bool,
    ) -> Result<(), DomainError>;
}

#[async_trait]
pub trait DoctorRepository: Send + Sync {
    async fn list_specialties(&self) -> Result<Vec<SpecialtyDto>, DomainError>;
    async fn create_provider(&self, provider: &Provider) -> Result<Provider, DomainError>;
    async fn find_by_id(&self, provider_id: Uuid) -> Result<Option<Provider>, DomainError>;
    async fn find_by_user_id(&self, user_id: Uuid) -> Result<Option<Provider>, DomainError>;
    async fn search_doctors(&self, query: &DoctorSearchQuery) -> Result<Vec<DoctorSummaryDto>, DomainError>;
}

#[async_trait]
pub trait AppointmentRepository: Send + Sync {
    async fn find_by_id(&self, id: Uuid) -> Result<Option<Appointment>, DomainError>;
    async fn find_by_token_or_prefix(&self, token: &str) -> Result<Option<Appointment>, DomainError>;
    async fn create_appointment(&self, appointment: &Appointment) -> Result<Appointment, DomainError>;
    async fn confirm_appointment(
        &self,
        id: Uuid,
        webrtc_room_token: &str,
    ) -> Result<Appointment, DomainError>;
    async fn mark_refunded(&self, id: Uuid) -> Result<(), DomainError>;
    async fn update_status(&self, id: Uuid, status: AppointmentStatus) -> Result<(), DomainError>;
    async fn update_payment_status(&self, id: Uuid, status: PaymentStatus) -> Result<(), DomainError>;
    async fn list_by_patient(&self, patient_id: Uuid) -> Result<Vec<Appointment>, DomainError>;
    async fn list_by_provider(&self, provider_id: Uuid) -> Result<Vec<Appointment>, DomainError>;
    async fn list_booked_slots(
        &self,
        provider_id: Uuid,
        from: DateTime<Utc>,
        to: DateTime<Utc>,
    ) -> Result<Vec<DateTime<Utc>>, DomainError>;
}

/// Puerto de Bloqueos Atómicos Distribuidos (Redis SET NX PX 600000 + Lua Unlock).
#[async_trait]
pub trait LockManager: Send + Sync {
    async fn acquire_slot_lock(
        &self,
        provider_id: Uuid,
        slot_timestamp: i64,
        client_id: &str,
        ttl: Duration,
    ) -> Result<bool, DomainError>;

    async fn release_slot_lock(
        &self,
        provider_id: Uuid,
        slot_timestamp: i64,
        client_id: &str,
    ) -> Result<bool, DomainError>;

    async fn is_slot_locked(
        &self,
        provider_id: Uuid,
        slot_timestamp: i64,
    ) -> Result<bool, DomainError>;
}

/// Puerto de Pasarela de Pagos (Flow API v2 Webpay Plus, extensible a I-Med).
#[async_trait]
pub trait PaymentGateway: Send + Sync {
    async fn create_payment_order(
        &self,
        appointment_id: Uuid,
        amount_clp: Decimal,
        payer_email: &str,
        subject: &str,
    ) -> Result<PaymentOrderResult, DomainError>;

    fn verify_webhook_signature(&self, payload: &[u8], signature_hex: &str) -> bool;

    async fn refund_payment(
        &self,
        payment_reference: &str,
        amount_clp: Decimal,
        reason: &str,
    ) -> Result<(), DomainError>;
}

/// Puerto de Almacenamiento Inmutable WORM (MinIO S3 Object Lock Compliance 15 años — D.S. 41).
#[async_trait]
pub trait WormStoragePort: Send + Sync {
    async fn put_immutable_object(
        &self,
        object_key: &str,
        encrypted_bytes: Vec<u8>,
        retention_years: u32,
    ) -> Result<WormObjectMetadata, DomainError>;

    async fn get_object(&self, object_key: &str) -> Result<Vec<u8>, DomainError>;
}

/// Puerto de Firma Electrónica Avanzada HSM (Ley 19.799 / PKCS#7 CMS).
#[async_trait]
pub trait FeaSignaturePort: Send + Sync {
    async fn sign_digest(
        &self,
        digest_hex: &str,
        signer_rnpi: &str,
        pin_otp: &str,
    ) -> Result<FeaSignatureResult, DomainError>;

    async fn verify_signature(&self, digest_hex: &str, signature_b64: &str) -> Result<bool, DomainError>;
}

#[async_trait]
pub trait ClinicalRecordRepository: Send + Sync {
    async fn save_consent(&self, consent: &InformedConsent) -> Result<InformedConsent, DomainError>;
    async fn find_consent_by_appointment(
        &self,
        appointment_id: Uuid,
    ) -> Result<Option<InformedConsent>, DomainError>;
    async fn create_record(&self, record: &MedicalRecord) -> Result<MedicalRecord, DomainError>;
    async fn find_record_by_id(&self, id: Uuid) -> Result<Option<MedicalRecord>, DomainError>;
    async fn list_records_by_patient(&self, patient_id: Uuid) -> Result<Vec<MedicalRecord>, DomainError>;
}

#[async_trait]
pub trait PrescriptionRepository: Send + Sync {
    async fn create(&self, prescription: &Prescription) -> Result<Prescription, DomainError>;
    async fn find_by_id(&self, id: Uuid) -> Result<Option<Prescription>, DomainError>;
    async fn update_status(
        &self,
        id: Uuid,
        status: PrescriptionStatus,
    ) -> Result<Prescription, DomainError>;
    async fn list_by_patient(&self, patient_id: Uuid) -> Result<Vec<Prescription>, DomainError>;
}

#[async_trait]
pub trait AuditLogRepository: Send + Sync {
    async fn append(&self, log: &AuditLog) -> Result<(), DomainError>;
    async fn list_recent(&self, limit: i64) -> Result<Vec<AuditLog>, DomainError>;
}

#[async_trait]
pub trait ArcoRepository: Send + Sync {
    async fn create(&self, request: &ArcoRequest) -> Result<ArcoRequest, DomainError>;
    async fn find_by_id(&self, id: Uuid) -> Result<Option<ArcoRequest>, DomainError>;
    async fn list_by_patient(&self, patient_id: Uuid) -> Result<Vec<ArcoRequest>, DomainError>;
    async fn mark_completed(&self, id: Uuid, resolved_at: DateTime<Utc>) -> Result<(), DomainError>;
}

/// Puerto de seguridad de credenciales (Argon2id OWASP y verificación TOTP 2FA).
pub trait CredentialSecurityPort: Send + Sync {
    fn hash_password(&self, plain_password: &str) -> Result<String, DomainError>;
    fn verify_password(&self, plain_password: &str, password_hash: &str) -> Result<bool, DomainError>;
    fn generate_totp_secret(&self, account_email: &str) -> Result<(String, String), DomainError>;
    fn verify_totp_code(&self, secret_base32: &str, code: &str) -> Result<bool, DomainError>;
}

/// Auxiliar para consultar vencimiento de recetas.
pub fn default_prescription_expiry(days: i64) -> NaiveDate {
    let clamped = days.clamp(1, 180);
    (Utc::now() + chrono::Duration::days(clamped)).date_naive()
}

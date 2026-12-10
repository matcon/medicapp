use chrono::{DateTime, NaiveDate, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

// =============================================================================
// Auth DTOs (RF-01)
// =============================================================================

#[derive(Debug, Clone, Deserialize)]
pub struct RegisterRequest {
    pub rut: String,
    pub first_name: String,
    pub last_name: String,
    pub email: String,
    pub password: String,
    pub role: Option<String>,
    pub rnpi_registration: Option<String>,
    pub specialty_id: Option<Uuid>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LoginRequest {
    #[serde(alias = "rut", alias = "identifier")]
    pub email: String,
    pub password: String,
    pub totp_code: Option<String>,
    pub role_hint: Option<String>,
}

fn default_claveunica_pilot_rut() -> String {
    "18293847-5".to_string()
}

/// Callback de federación de identidad OIDC 1.0 ClaveÚnica (Secretaría de Gobierno Digital).
#[derive(Debug, Clone, Deserialize)]
pub struct ClaveUnicaCallbackRequest {
    pub code: String,
    pub state: String,
    #[serde(default = "default_claveunica_pilot_rut")]
    pub rut: String,
    pub first_name: Option<String>,
    pub last_name: Option<String>,
    pub email: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AuthResponse {
    pub access_token: String,
    pub token_type: String,
    pub expires_in: i64,
    pub user: UserProfileDto,
}

#[derive(Debug, Clone, Serialize)]
pub struct UserProfileDto {
    pub id: Uuid,
    pub rut: String,
    pub first_name: String,
    pub last_name: String,
    pub email: String,
    pub role: String,
    pub is_2fa_enabled: bool,
    pub active: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize)]
pub struct TotpSetupResponse {
    pub secret_base32: String,
    pub otpauth_url: String,
}

// =============================================================================
// Doctors & Specialties DTOs (RF-05 / RF-06)
// =============================================================================

#[derive(Debug, Clone, Deserialize)]
pub struct DoctorSearchQuery {
    pub specialty: Option<String>,
    pub specialty_id: Option<Uuid>,
    pub q: Option<String>,
    #[serde(alias = "telemedicine")]
    pub telemedicine_only: Option<bool>,
    pub max_fee_clp: Option<Decimal>,
}

#[derive(Debug, Clone, Serialize)]
pub struct SpecialtyDto {
    pub id: Uuid,
    pub name: String,
    pub code_deis: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DoctorSummaryDto {
    pub provider_id: Uuid,
    pub user_id: Uuid,
    pub full_name: String,
    pub rnpi_registration: String,
    pub specialty_id: Uuid,
    pub specialty_name: String,
    pub code_deis: String,
    pub telemedicine_enabled: bool,
    pub consultation_fee_clp: Decimal,
    pub rnpi_verified: bool,
    pub bio: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct TimeSlotDto {
    pub slot_start: DateTime<Utc>,
    pub slot_end: DateTime<Utc>,
    pub available: bool,
}

// =============================================================================
// Appointments & Payments DTOs (RF-02 / RF-03)
// =============================================================================

fn default_copay_amount() -> Decimal {
    Decimal::new(25000, 0)
}

#[derive(Debug, Clone, Deserialize)]
pub struct LockSlotRequest {
    pub provider_id: Uuid,
    pub slot_start: DateTime<Utc>,
    pub slot_end: DateTime<Utc>,
    #[serde(default = "default_copay_amount")]
    pub copay_amount: Decimal,
}

#[derive(Debug, Clone, Serialize)]
pub struct LockSlotResponse {
    pub lock_key: String,
    pub lock_token: String,
    pub ttl_seconds: u64,
    pub appointment_id: Uuid,
    pub payment_url: String,
    pub payment_reference: String,
    pub platform_fee_clp: Decimal,
    pub provider_net_clp: Decimal,
}

#[derive(Debug, Clone, Deserialize)]
pub struct FlowWebhookPayload {
    pub token: String,
    pub commerce_order: String,
    pub appointment_id: Uuid,
    pub provider_id: Uuid,
    pub patient_id: Uuid,
    pub slot_start: DateTime<Utc>,
    pub slot_end: DateTime<Utc>,
    pub amount_clp: Decimal,
    pub status: String,
    pub signature: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct PaymentWebhookResponse {
    pub appointment_id: Uuid,
    pub appointment_status: String,
    pub payment_status: String,
    pub refunded: bool,
    pub message: String,
}

// =============================================================================
// Clinical Records & Consents DTOs (RF-08 / D.S. 41)
// =============================================================================

#[derive(Debug, Clone, Deserialize)]
pub struct CreateConsentRequest {
    #[serde(alias = "room_id", alias = "room_token")]
    pub appointment_id: String,
    pub consent_version: Option<String>,
    #[serde(default = "default_consent_text")]
    pub consent_text: String,
    pub patient_rut: Option<String>,
    pub accepted_terms: Option<bool>,
    pub telemedicine_law_21541: Option<bool>,
}

fn default_consent_text() -> String {
    "Consentimiento informado para atención por telemedicina según Ley 21.541 y resguardo de datos según Ley 21.719 y D.S. 41.".to_string()
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateClinicalRecordRequest {
    pub appointment_id: Uuid,
    pub patient_id: Uuid,
    pub anamnesis: String,
    pub physical_exam: Option<String>,
    pub cie10_code: String,
    pub indications: String,
}

// =============================================================================
// Prescriptions DTOs (RF-09 / Ley 19.799)
// =============================================================================

fn default_dci_code() -> String {
    "DCI-MINSAL".to_string()
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreatePrescriptionRequest {
    pub record_id: Uuid,
    pub medication_name: String,
    #[serde(default = "default_dci_code")]
    pub dci_code: String,
    pub dosage_instructions: String,
    pub valid_days: Option<i64>,
    pub fea_pin_otp: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct PrescriptionVerificationDto {
    pub id: Uuid,
    pub medication_name: String,
    pub dosage_instructions: String,
    pub fea_cert_serial: String,
    pub valid_until: NaiveDate,
    pub status: String,
    pub signature_valid: bool,
}

// =============================================================================
// ARCO+P & Audit DTOs (RF-10 / Ley 21.719 / Ley 21.663)
// =============================================================================

#[derive(Debug, Clone, Deserialize)]
pub struct CreateArcoRequestDto {
    #[serde(alias = "right_type")]
    pub request_type: String,
    #[serde(alias = "details")]
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct IceServerDto {
    pub urls: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub username: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub credential: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct IceServersResponse {
    pub appointment_id: Uuid,
    pub room_token: String,
    pub ttl_seconds: u64,
    pub ice_servers: Vec<IceServerDto>,
}

// =============================================================================
// DTOs Motor Anti-Inasistencia (NSP 28% -> < 8%) y Lista de Espera Rural
// =============================================================================

#[derive(Debug, Clone, Deserialize)]
pub struct AttendanceConfirmationRequest {
    pub channel: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct AttendanceConfirmationResponse {
    pub appointment_id: Uuid,
    pub confirmed_at: DateTime<Utc>,
    pub channel: String,
    pub nsp_risk_mitigated: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WaitlistCandidateDto {
    pub id: Uuid,
    pub patient_name: String,
    pub patient_rut: String,
    pub specialty_name: String,
    pub commune: String,
    pub modality: String,
    pub contact_phone: String,
    pub priority_score: i16,
    pub status: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ReleaseToWaitlistResponse {
    pub released_appointment_id: Uuid,
    pub new_status: String,
    pub slot_recovered: bool,
    pub next_candidate: Option<WaitlistCandidateDto>,
    pub message: String,
}

// =============================================================================
// DTO Verificación RNPI (Superintendencia de Salud — Ley N° 21.541)
// =============================================================================

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RnpiVerificationDto {
    pub rut: String,
    pub verified: bool,
    pub rnpi_registration: Option<String>,
    pub full_name: Option<String>,
    pub specialty_deis: Option<String>,
    pub title: Option<String>,
    pub source: String,
    pub checked_at: DateTime<Utc>,
}

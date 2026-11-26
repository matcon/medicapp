use chrono::{DateTime, NaiveDate, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

// =============================================================================
// Auth DTOs (RF-01)
// =============================================================================

#[derive(Debug, Clone, Deserialize)]
pub struct RegisterRequest {
    pub institution_id: Uuid,
    pub rut: String,
    pub first_name: String,
    pub last_name: String,
    pub email: String,
    pub password: String,
    pub role: Option<String>,
    pub rnpi_registration: Option<String>,
    pub specialty_id: Option<Uuid>,
    /// true = registro interno vía invitación; omitido/false = endpoint público (solo PATIENT)
    #[serde(default)]
    pub trusted: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LoginRequest {
    #[serde(alias = "rut", alias = "identifier")]
    pub email: String,
    pub password: String,
    pub totp_code: Option<String>,
    pub role_hint: Option<String>,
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

#[derive(Debug, Clone, Deserialize)]
pub struct PublicBookingRequest {
    pub provider_id: Uuid,
    pub slot_start: DateTime<Utc>,
    pub slot_end: DateTime<Utc>,
    pub patient_name: String,
    pub patient_email: String,
    #[serde(default = "default_copay_zero")]
    pub copay_amount: Decimal,
}

fn default_copay_zero() -> Decimal {
    Decimal::new(0, 0)
}

#[derive(Debug, Clone, Serialize)]
pub struct PublicBookingResponse {
    pub appointment_id: Uuid,
    pub webrtc_room_token: String,
    pub slot_start: DateTime<Utc>,
    pub slot_end: DateTime<Utc>,
    pub provider_name: String,
}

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

#[derive(Debug, Clone, Deserialize)]
pub struct CreatePrescriptionRequest {
    pub record_id: Uuid,
    pub medication_name: String,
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
// =============================================================================
// Operator / Admin panel DTOs
// =============================================================================

#[derive(Debug, Clone, Deserialize)]
pub struct CreateInstitutionRequest {
    pub name: String,
    pub rut: String,
    pub commune: String,
    pub address: Option<String>,
    pub scheduling_only: Option<bool>,
    pub telemedicine_enabled: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
pub struct InstitutionDto {
    pub id: Uuid,
    pub name: String,
    pub rut: String,
    pub commune: String,
    pub address: Option<String>,
    pub scheduling_only: bool,
    pub telemedicine_enabled: bool,
    pub active: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateInvitationRequest {
    pub institution_id: Uuid,
    pub email: String,
    pub role: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct InvitationDto {
    pub id: Uuid,
    pub institution_id: Uuid,
    pub email: String,
    pub role: String,
    pub expires_at: DateTime<Utc>,
    pub used: bool,
    /// Token en texto plano — solo se devuelve al crear (simulación envío correo)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub token: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct AcceptInvitationRequest {
    pub token: String,
    pub first_name: String,
    pub last_name: String,
    pub rut: String,
    pub email: String,
    pub password: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateDemoRequestDto {
    pub name: String,
    pub clinic_name: String,
    pub email: String,
    pub phone: Option<String>,
    pub goal: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct DemoRequestDto {
    pub id: Uuid,
    pub name: String,
    pub clinic_name: String,
    pub email: String,
    pub phone: Option<String>,
    pub goal: Option<String>,
    pub status: String,
    pub notes: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateDemoRequestDto {
    pub status: Option<String>,
    pub notes: Option<String>,
}

// =============================================================================
// Clinic admin DTOs (panel /panel/admin — rol ADMIN de clínica)
// =============================================================================

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateClinicConfigRequest {
    pub name: Option<String>,
    pub commune: Option<String>,
    pub address: Option<String>,
    pub telemedicine_enabled: Option<bool>,
    pub scheduling_only: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
pub struct StaffMemberDto {
    pub id: Uuid,
    pub rut: String,
    pub first_name: String,
    pub last_name: String,
    pub email: String,
    pub role: String,
    pub active: bool,
}

// =============================================================================
// ARCO+P & Audit DTOs (RF-10 / Ley 21.719 / Ley 21.663)
// =============================================================================

#[derive(Debug, Clone, Deserialize)]
pub struct CreateArcoRequestDto {
    pub request_type: String,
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

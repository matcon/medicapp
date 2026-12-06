use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use std::fmt;
use std::str::FromStr;
use uuid::Uuid;

use medicapp_shared::{dto::UserProfileDto, DomainError};

/// Roles RBAC soportados por MedicApp (RF-01 / Tabla A.1 + Recepción B2B + Farmacia UC-08).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum UserRole {
    Patient,
    Doctor,
    Receptionist,
    Pharmacist,
    Admin,
}

impl UserRole {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Patient => "PATIENT",
            Self::Doctor => "DOCTOR",
            Self::Receptionist => "RECEPTIONIST",
            Self::Pharmacist => "PHARMACIST",
            Self::Admin => "ADMIN",
        }
    }

    /// Según RF-01 y UC-01, médicos y administradores exigen autenticación multifactor (2FA TOTP).
    pub fn requires_mfa(&self) -> bool {
        matches!(self, Self::Doctor | Self::Admin)
    }
}

impl fmt::Display for UserRole {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for UserRole {
    type Err = DomainError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim().to_ascii_uppercase().as_str() {
            "PATIENT" => Ok(Self::Patient),
            "DOCTOR" => Ok(Self::Doctor),
            "RECEPTIONIST" | "SECRETARY" | "INSTITUTION" => Ok(Self::Receptionist),
            "PHARMACIST" | "FARMACEUTICO" | "FARMACÉUTICO" => Ok(Self::Pharmacist),
            "ADMIN" => Ok(Self::Admin),
            other => Err(DomainError::Validation(format!(
                "Rol de usuario inválido: '{}'. Esperado PATIENT, DOCTOR, RECEPTIONIST, PHARMACIST o ADMIN",
                other
            ))),
        }
    }
}

/// Entidad de dominio `User` (Gestión Centralizada de Identidad — Argon2id + 2FA TOTP).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct User {
    pub id: Uuid,
    pub rut: String,
    pub first_name: String,
    pub last_name: String,
    pub email: String,
    #[serde(skip_serializing)]
    pub password_hash: String,
    pub role: UserRole,
    pub is_2fa_enabled: bool,
    #[serde(skip_serializing)]
    pub totp_secret: Option<String>,
    pub active: bool,
    pub created_at: DateTime<Utc>,
}

impl User {
    pub fn full_name(&self) -> String {
        format!("{} {}", self.first_name, self.last_name)
    }

    pub fn to_profile_dto(&self) -> UserProfileDto {
        UserProfileDto {
            id: self.id,
            rut: self.rut.clone(),
            first_name: self.first_name.clone(),
            last_name: self.last_name.clone(),
            email: self.email.clone(),
            role: self.role.as_str().to_string(),
            is_2fa_enabled: self.is_2fa_enabled,
            active: self.active,
            created_at: self.created_at,
        }
    }
}

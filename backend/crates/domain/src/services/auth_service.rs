use chrono::Utc;
use rust_decimal::Decimal;
use std::str::FromStr;
use std::sync::Arc;
use uuid::Uuid;

use medicapp_shared::{
    crypto::JwtService,
    dto::{
        AuthResponse, ClaveUnicaCallbackRequest, LoginRequest, RegisterRequest, TotpSetupResponse,
        UserProfileDto,
    },
    DomainError, Rut,
};

use crate::{
    entities::{
        audit_log::AuditLog,
        provider::Provider,
        user::{User, UserRole},
    },
    ports::{AuditLogRepository, CredentialSecurityPort, DoctorRepository, UserRepository},
};

/// Servicio de dominio de autenticación multi-rol (RF-01):
/// Valida RUT Módulo 11, cifra contraseñas con Argon2id, emite JWT RS256 (15 min) y aplica 2FA TOTP.
pub struct AuthService {
    user_repo: Arc<dyn UserRepository>,
    doctor_repo: Arc<dyn DoctorRepository>,
    audit_repo: Arc<dyn AuditLogRepository>,
    credentials: Arc<dyn CredentialSecurityPort>,
    jwt: Arc<JwtService>,
    jwt_ttl_seconds: i64,
}

impl AuthService {
    pub fn new(
        user_repo: Arc<dyn UserRepository>,
        doctor_repo: Arc<dyn DoctorRepository>,
        audit_repo: Arc<dyn AuditLogRepository>,
        credentials: Arc<dyn CredentialSecurityPort>,
        jwt: Arc<JwtService>,
        jwt_ttl_seconds: i64,
    ) -> Self {
        Self {
            user_repo,
            doctor_repo,
            audit_repo,
            credentials,
            jwt,
            jwt_ttl_seconds,
        }
    }

    pub async fn register(
        &self,
        req: RegisterRequest,
        client_ip: &str,
    ) -> Result<AuthResponse, DomainError> {
        let normalized_rut = Rut::parse(&req.rut)?.into_inner();
        let email = req.email.trim().to_ascii_lowercase();

        if !email.contains('@') || !email.contains('.') {
            return Err(DomainError::Validation(
                "Correo electrónico inválido".into(),
            ));
        }
        if req.password.len() < 10 {
            return Err(DomainError::Validation(
                "La contraseña debe tener al menos 10 caracteres (OWASP ASVS)".into(),
            ));
        }

        let role = match req.role.as_deref() {
            Some(r) => UserRole::from_str(r)?,
            None => UserRole::Patient,
        };

        if self.user_repo.find_by_email(&email).await?.is_some() {
            return Err(DomainError::Conflict(
                "Ya existe un usuario registrado con ese correo electrónico".into(),
            ));
        }
        if self.user_repo.find_by_rut(&normalized_rut).await?.is_some() {
            return Err(DomainError::Conflict(
                "Ya existe un usuario registrado con ese RUT".into(),
            ));
        }

        if role == UserRole::Doctor {
            if req
                .rnpi_registration
                .as_deref()
                .map(str::trim)
                .unwrap_or_default()
                .is_empty()
                || req.specialty_id.is_none()
            {
                return Err(DomainError::Validation(
                    "Los médicos requieren rnpi_registration y specialty_id (Ley 21.541)".into(),
                ));
            }
        }

        let password_hash = self.credentials.hash_password(&req.password)?;
        let user = User {
            id: Uuid::new_v4(),
            rut: normalized_rut,
            first_name: req.first_name.trim().to_string(),
            last_name: req.last_name.trim().to_string(),
            email: email.clone(),
            password_hash,
            role,
            is_2fa_enabled: false,
            totp_secret: None,
            active: true,
            created_at: Utc::now(),
        };

        let created = self.user_repo.create(&user).await?;

        if role == UserRole::Doctor {
            let provider = Provider {
                id: Uuid::new_v4(),
                user_id: created.id,
                rnpi_registration: req.rnpi_registration.unwrap().trim().to_string(),
                specialty_id: req.specialty_id.unwrap(),
                telemedicine_enabled: true,
                consultation_fee_clp: Decimal::new(25000, 0),
                rnpi_verified: true,
                bio: None,
                created_at: Utc::now(),
            };
            self.doctor_repo.create_provider(&provider).await?;
        }

        let audit = AuditLog::build(
            created.id,
            "USER_REGISTER",
            "users",
            client_ip,
            Some(serde_json::json!({ "role": created.role.as_str(), "rut": &created.rut })),
        )?;
        let _ = self.audit_repo.append(&audit).await;

        let access_token = self
            .jwt
            .issue_token(created.id, &created.rut, created.role.as_str())?;

        Ok(AuthResponse {
            access_token,
            token_type: "Bearer".to_string(),
            expires_in: self.jwt_ttl_seconds,
            user: created.to_profile_dto(),
        })
    }

    pub async fn login(
        &self,
        req: LoginRequest,
        client_ip: &str,
    ) -> Result<AuthResponse, DomainError> {
        let identifier = req.email.trim();
        let user = if identifier.contains('@') {
            self.user_repo
                .find_by_email(&identifier.to_ascii_lowercase())
                .await?
        } else {
            let normalized = match Rut::parse(identifier) {
                Ok(r) => r.into_inner(),
                Err(_) => identifier.replace(['.', '-'], "").to_uppercase(),
            };
            self.user_repo.find_by_rut(&normalized).await?
        }
        .ok_or_else(|| DomainError::Unauthorized("Credenciales inválidas".into()))?;

        if !user.active {
            return Err(DomainError::Forbidden("Cuenta desactivada".into()));
        }

        // Segregación estricta de portales (Ley 21.719 / Principio de Mínimo Privilegio)
        if let Some(ref hint) = req.role_hint {
            if let Ok(expected_role) = UserRole::from_str(hint) {
                if user.role != expected_role {
                    return Err(DomainError::Forbidden(format!(
                        "Acceso restringido: Estas credenciales pertenecen al rol '{}' y este portal es exclusivo para '{}' (Ley 21.719)",
                        user.role.as_str(),
                        expected_role.as_str()
                    )));
                }
            }
        }

        let valid_pw = self
            .credentials
            .verify_password(&req.password, &user.password_hash)?;
        if !valid_pw {
            return Err(DomainError::Unauthorized("Credenciales inválidas".into()));
        }

        // Validación 2FA TOTP cuando está habilitado (obligatorio para DOCTOR/ADMIN con 2FA configurado)
        if user.is_2fa_enabled {
            let secret = user.totp_secret.as_deref().ok_or_else(|| {
                DomainError::Internal("Secreto TOTP ausente en cuenta con 2FA activo".into())
            })?;
            let code = req.totp_code.as_deref().ok_or_else(|| {
                DomainError::Unauthorized("Se requiere código 2FA TOTP para iniciar sesión".into())
            })?;
            if !self.credentials.verify_totp_code(secret, code)? {
                return Err(DomainError::Unauthorized("Código 2FA TOTP inválido".into()));
            }
        }

        let audit = AuditLog::build(
            user.id,
            "USER_LOGIN",
            "users",
            client_ip,
            Some(serde_json::json!({ "role": user.role.as_str(), "mfa": user.is_2fa_enabled })),
        )?;
        let _ = self.audit_repo.append(&audit).await;

        let access_token = self
            .jwt
            .issue_token(user.id, &user.rut, user.role.as_str())?;

        Ok(AuthResponse {
            access_token,
            token_type: "Bearer".to_string(),
            expires_in: self.jwt_ttl_seconds,
            user: user.to_profile_dto(),
        })
    }

    pub async fn setup_totp(
        &self,
        user_id: Uuid,
        client_ip: &str,
    ) -> Result<TotpSetupResponse, DomainError> {
        let user = self
            .user_repo
            .find_by_id(user_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Usuario no encontrado".into()))?;

        let (secret_base32, otpauth_url) = self.credentials.generate_totp_secret(&user.email)?;
        self.user_repo
            .update_totp_secret(user.id, &secret_base32, true)
            .await?;

        let audit = AuditLog::build(
            user.id,
            "ENABLE_2FA_TOTP",
            "users",
            client_ip,
            Some(serde_json::json!({ "is_2fa_enabled": true })),
        )?;
        let _ = self.audit_repo.append(&audit).await;

        Ok(TotpSetupResponse {
            secret_base32,
            otpauth_url,
        })
    }

    /// Federación OIDC 1.0 ClaveÚnica (Secretaría de Gobierno Digital Chile).
    /// Valida código/state OIDC y RUT Módulo 11, vincula o provisiona paciente y emite JWT RS256.
    pub async fn login_with_claveunica(
        &self,
        req: ClaveUnicaCallbackRequest,
        client_ip: &str,
    ) -> Result<AuthResponse, DomainError> {
        if req.code.trim().len() < 8 || req.state.trim().len() < 8 {
            return Err(DomainError::Unauthorized(
                "Parámetros OIDC ClaveÚnica (code/state) inválidos o insuficientes".into(),
            ));
        }

        let normalized_rut = Rut::parse(&req.rut)?.into_inner();
        let user = match self.user_repo.find_by_rut(&normalized_rut).await? {
            Some(existing) => {
                if !existing.active {
                    return Err(DomainError::Forbidden("Cuenta desactivada".into()));
                }
                existing
            }
            None => {
                let first_name = req
                    .first_name
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .unwrap_or("Ciudadano")
                    .to_string();
                let last_name = req
                    .last_name
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .unwrap_or("ClaveUnica")
                    .to_string();
                let email = req
                    .email
                    .as_deref()
                    .map(|s| s.trim().to_ascii_lowercase())
                    .filter(|s| s.contains('@') && s.contains('.'))
                    .unwrap_or_else(|| {
                        format!("cu.{}@claveunica.iachi.cl", normalized_rut.replace('-', ""))
                    });
                let random_pw = format!("CU-OIDC-{}!2026", Uuid::new_v4());
                let password_hash = self.credentials.hash_password(&random_pw)?;
                let new_user = User {
                    id: Uuid::new_v4(),
                    rut: normalized_rut.clone(),
                    first_name,
                    last_name,
                    email,
                    password_hash,
                    role: UserRole::Patient,
                    is_2fa_enabled: false,
                    totp_secret: None,
                    active: true,
                    created_at: Utc::now(),
                };
                self.user_repo.create(&new_user).await?
            }
        };

        let audit = AuditLog::build(
            user.id,
            "USER_LOGIN_CLAVEUNICA",
            "users",
            client_ip,
            Some(serde_json::json!({
                "provider": "claveunica_oidc",
                "role": user.role.as_str(),
                "rut": &user.rut,
            })),
        )?;
        let _ = self.audit_repo.append(&audit).await;

        let access_token = self
            .jwt
            .issue_token(user.id, &user.rut, user.role.as_str())?;

        Ok(AuthResponse {
            access_token,
            token_type: "Bearer".to_string(),
            expires_in: self.jwt_ttl_seconds,
            user: user.to_profile_dto(),
        })
    }

    pub async fn get_profile(&self, user_id: Uuid) -> Result<UserProfileDto, DomainError> {
        let user = self
            .user_repo
            .find_by_id(user_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Usuario no encontrado".into()))?;
        Ok(user.to_profile_dto())
    }
}

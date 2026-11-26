use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Algorithm, Argon2, Params, Version,
};
use totp_rs::{Algorithm as TotpAlgorithm, Secret, TOTP};

use medicapp_domain::ports::CredentialSecurityPort;
use medicapp_shared::DomainError;

/// Adaptador de seguridad de credenciales:
/// - Hashing Argon2id conforme a OWASP Password Storage Cheat Sheet (19 MiB, 2 iter, 1 lane).
/// - Generación y verificación TOTP 2FA (RFC 6238, 6 dígitos, paso 30s).
#[derive(Clone, Default)]
pub struct Argon2TotpAdapter {
    issuer: String,
}

impl Argon2TotpAdapter {
    pub fn new(issuer: impl Into<String>) -> Self {
        Self {
            issuer: issuer.into(),
        }
    }

    fn argon2_instance() -> Result<Argon2<'static>, DomainError> {
        let params = Params::new(19_456, 2, 1, None)
            .map_err(|e| DomainError::CryptoError(format!("Parámetros Argon2id inválidos: {}", e)))?;
        Ok(Argon2::new(Algorithm::Argon2id, Version::V0x13, params))
    }
}

impl CredentialSecurityPort for Argon2TotpAdapter {
    fn hash_password(&self, plain_password: &str) -> Result<String, DomainError> {
        let salt = SaltString::generate(&mut OsRng);
        let argon2 = Self::argon2_instance()?;
        argon2
            .hash_password(plain_password.as_bytes(), &salt)
            .map(|h| h.to_string())
            .map_err(|e| DomainError::CryptoError(format!("Error generando hash Argon2id: {}", e)))
    }

    fn verify_password(&self, plain_password: &str, password_hash: &str) -> Result<bool, DomainError> {
        let parsed = PasswordHash::new(password_hash)
            .map_err(|e| DomainError::CryptoError(format!("Hash Argon2id malformado: {}", e)))?;
        let argon2 = Self::argon2_instance()?;
        Ok(argon2
            .verify_password(plain_password.as_bytes(), &parsed)
            .is_ok())
    }

    fn generate_totp_secret(&self, account_email: &str) -> Result<(String, String), DomainError> {
        let secret = Secret::generate_secret();
        let secret_base32 = secret.to_encoded().to_string();
        let raw_bytes = secret
            .to_bytes()
            .map_err(|e| DomainError::CryptoError(format!("Error codificando secreto TOTP: {}", e)))?;

        let totp = TOTP::new(
            TotpAlgorithm::SHA1,
            6,
            1,
            30,
            raw_bytes,
            Some(self.issuer.clone()),
            account_email.to_string(),
        )
        .map_err(|e| DomainError::CryptoError(format!("Error inicializando TOTP: {}", e)))?;

        let url = totp.get_url();
        Ok((secret_base32, url))
    }

    fn verify_totp_code(&self, secret_base32: &str, code: &str) -> Result<bool, DomainError> {
        let secret = Secret::Encoded(secret_base32.trim().to_string());
        let raw_bytes = secret
            .to_bytes()
            .map_err(|e| DomainError::CryptoError(format!("Secreto TOTP inválido: {}", e)))?;

        let totp = TOTP::new(
            TotpAlgorithm::SHA1,
            6,
            1,
            30,
            raw_bytes,
            Some(self.issuer.clone()),
            "medicapp-user".to_string(),
        )
        .map_err(|e| DomainError::CryptoError(format!("Error inicializando TOTP: {}", e)))?;

        totp.check_current(code.trim())
            .map_err(|e| DomainError::CryptoError(format!("Error verificando código TOTP: {}", e)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn argon2id_hashes_and_verifies_password() {
        let adapter = Argon2TotpAdapter::new("MedicApp IACHI");
        let hash = adapter.hash_password("NubleSalud2026!").unwrap();
        assert!(hash.starts_with("$argon2id$"));
        assert!(adapter.verify_password("NubleSalud2026!", &hash).unwrap());
        assert!(!adapter.verify_password("Incorrecta123!", &hash).unwrap());
    }
}

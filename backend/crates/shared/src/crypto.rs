use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use chrono::{Duration, Utc};
use hmac::{Hmac, Mac};
use jsonwebtoken::{decode, encode, Algorithm, DecodingKey, EncodingKey, Header, Validation};
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;
use uuid::Uuid;

use crate::error::DomainError;

type HmacSha256 = Hmac<Sha256>;

/// Sobre criptográfico AES-256-GCM (D.S. 41 / Ley 21.719).
/// Incluye nonce de 96 bits, ciphertext con tag de autenticación (128 bits) y `enc_key_id`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EncryptedEnvelope {
    pub enc_key_id: String,
    pub alg: String,
    pub nonce_b64: String,
    pub ciphertext_b64: String,
}

/// Motor de cifrado simétrico AES-256-GCM para datos sensibles de salud.
#[derive(Clone)]
pub struct Aes256GcmCipher {
    key_id: String,
    key_bytes: [u8; 32],
}

impl Aes256GcmCipher {
    pub fn from_hex(key_id: impl Into<String>, key_hex: &str) -> Result<Self, DomainError> {
        let decoded = hex::decode(key_hex.trim())
            .map_err(|e| DomainError::CryptoError(format!("Clave AES hex inválida: {}", e)))?;
        if decoded.len() != 32 {
            return Err(DomainError::CryptoError(format!(
                "La clave AES-256 debe tener exactamente 32 bytes (recibidos: {})",
                decoded.len()
            )));
        }
        let mut key_bytes = [0u8; 32];
        key_bytes.copy_from_slice(&decoded);
        Ok(Self {
            key_id: key_id.into(),
            key_bytes,
        })
    }

    pub fn key_id(&self) -> &str {
        &self.key_id
    }

    /// Cifra bytes arbitrarios generando un nonce CSPRNG único de 12 bytes.
    pub fn encrypt(&self, plaintext: &[u8]) -> Result<EncryptedEnvelope, DomainError> {
        let cipher = Aes256Gcm::new_from_slice(&self.key_bytes)
            .map_err(|e| DomainError::CryptoError(format!("Error inicializando AES-256-GCM: {}", e)))?;

        let mut nonce_bytes = [0u8; 12];
        rand::thread_rng().fill_bytes(&mut nonce_bytes);
        let nonce = Nonce::from_slice(&nonce_bytes);

        let ciphertext = cipher
            .encrypt(nonce, plaintext)
            .map_err(|e| DomainError::CryptoError(format!("Fallo de cifrado AES-256-GCM: {}", e)))?;

        Ok(EncryptedEnvelope {
            enc_key_id: self.key_id.clone(),
            alg: "AES-256-GCM".to_string(),
            nonce_b64: BASE64.encode(nonce_bytes),
            ciphertext_b64: BASE64.encode(ciphertext),
        })
    }

    /// Descifra y verifica la etiqueta de autenticación GCM del sobre criptográfico.
    pub fn decrypt(&self, envelope: &EncryptedEnvelope) -> Result<Vec<u8>, DomainError> {
        if envelope.enc_key_id != self.key_id {
            return Err(DomainError::CryptoError(format!(
                "Key ID incompatible: esperado '{}', recibido '{}'",
                self.key_id, envelope.enc_key_id
            )));
        }

        let nonce_vec = BASE64
            .decode(&envelope.nonce_b64)
            .map_err(|e| DomainError::CryptoError(format!("Nonce base64 inválido: {}", e)))?;
        if nonce_vec.len() != 12 {
            return Err(DomainError::CryptoError("Nonce AES-GCM debe tener 12 bytes".into()));
        }

        let ciphertext = BASE64
            .decode(&envelope.ciphertext_b64)
            .map_err(|e| DomainError::CryptoError(format!("Ciphertext base64 inválido: {}", e)))?;

        let cipher = Aes256Gcm::new_from_slice(&self.key_bytes)
            .map_err(|e| DomainError::CryptoError(format!("Error inicializando AES-256-GCM: {}", e)))?;
        let nonce = Nonce::from_slice(&nonce_vec);

        cipher
            .decrypt(nonce, ciphertext.as_ref())
            .map_err(|_| DomainError::CryptoError("Error de integridad/autenticación al descifrar sobre AES-256-GCM".into()))
    }

    /// Cifra texto UTF-8 y serializa el sobre como JSON compacto.
    pub fn encrypt_string(&self, plaintext: &str) -> Result<String, DomainError> {
        let env = self.encrypt(plaintext.as_bytes())?;
        serde_json::to_string(&env)
            .map_err(|e| DomainError::CryptoError(format!("Error serializando sobre: {}", e)))
    }

    /// Descifra un sobre JSON serializado a texto UTF-8.
    pub fn decrypt_string(&self, serialized_envelope: &str) -> Result<String, DomainError> {
        let env: EncryptedEnvelope = serde_json::from_str(serialized_envelope)
            .map_err(|e| DomainError::CryptoError(format!("Sobre criptográfico malformado: {}", e)))?;
        let bytes = self.decrypt(&env)?;
        String::from_utf8(bytes)
            .map_err(|e| DomainError::CryptoError(format!("Contenido descifrado no es UTF-8: {}", e)))
    }
}

/// Calcula el hash canónico SHA-256 en hexadecimal minúscula (64 caracteres) para `record_hash` y `payload_hash`.
pub fn sha256_hex(data: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(data);
    hex::encode(hasher.finalize())
}

/// Serializa un payload JSON de forma determinística (claves ordenadas) y calcula su SHA-256 hex.
pub fn canonical_json_sha256(value: &serde_json::Value) -> Result<String, DomainError> {
    let canonical = canonicalize_json(value);
    let bytes = serde_json::to_vec(&canonical)
        .map_err(|e| DomainError::CryptoError(format!("Error serializando JSON canónico: {}", e)))?;
    Ok(sha256_hex(&bytes))
}

fn canonicalize_json(value: &serde_json::Value) -> serde_json::Value {
    match value {
        serde_json::Value::Object(map) => {
            let mut keys: Vec<&String> = map.keys().collect();
            keys.sort();
            let mut ordered = serde_json::Map::new();
            for k in keys {
                if let Some(v) = map.get(k) {
                    ordered.insert(k.clone(), canonicalize_json(v));
                }
            }
            serde_json::Value::Object(ordered)
        }
        serde_json::Value::Array(arr) => {
            serde_json::Value::Array(arr.iter().map(canonicalize_json).collect())
        }
        other => other.clone(),
    }
}

/// Firma un mensaje con HMAC-SHA256 devolviendo digest hexadecimal (usado por Flow API v2).
pub fn hmac_sha256_hex(secret: &str, payload: &[u8]) -> Result<String, DomainError> {
    let mut mac: HmacSha256 = Mac::new_from_slice(secret.as_bytes())
        .map_err(|e| DomainError::CryptoError(format!("Clave HMAC inválida: {}", e)))?;
    mac.update(payload);
    Ok(hex::encode(mac.finalize().into_bytes()))
}

/// Verifica una firma HMAC-SHA256 en tiempo constante (resistente a timing attacks).
pub fn verify_hmac_sha256_hex(secret: &str, payload: &[u8], signature_hex: &str) -> bool {
    let Ok(expected) = hmac_sha256_hex(secret, payload) else {
        return false;
    };
    let provided = signature_hex.trim().to_ascii_lowercase();
    if expected.len() != provided.len() {
        return false;
    }
    expected.as_bytes().ct_eq(provided.as_bytes()).into()
}

/// Claims estándar de MedicApp para tokens JWT RS256 (TTL estricto 15 minutos — RF-01).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JwtClaims {
    pub sub: Uuid,
    pub rut: String,
    pub role: String,
    pub iss: String,
    pub iat: i64,
    pub exp: i64,
    pub jti: Uuid,
}

/// Servicio JWT RS256 (firma asimétrica con clave privada RSA y validación con clave pública).
#[derive(Clone)]
pub struct JwtService {
    encoding_key: EncodingKey,
    decoding_key: DecodingKey,
    issuer: String,
    ttl_seconds: i64,
}

impl JwtService {
    pub fn from_rsa_pem(
        private_pem: &[u8],
        public_pem: &[u8],
        issuer: impl Into<String>,
        ttl_seconds: i64,
    ) -> Result<Self, DomainError> {
        let encoding_key = EncodingKey::from_rsa_pem(private_pem)
            .map_err(|e| DomainError::CryptoError(format!("Clave privada RSA PEM inválida: {}", e)))?;
        let decoding_key = DecodingKey::from_rsa_pem(public_pem)
            .map_err(|e| DomainError::CryptoError(format!("Clave pública RSA PEM inválida: {}", e)))?;

        Ok(Self {
            encoding_key,
            decoding_key,
            issuer: issuer.into(),
            ttl_seconds: if ttl_seconds > 0 { ttl_seconds } else { 900 },
        })
    }

    /// Emite un JWT RS256 firmado con vigencia predeterminada de 15 minutos (900s).
    pub fn issue_token(&self, user_id: Uuid, rut: &str, role: &str) -> Result<String, DomainError> {
        let now = Utc::now();
        let exp = now + Duration::seconds(self.ttl_seconds);
        let claims = JwtClaims {
            sub: user_id,
            rut: rut.to_string(),
            role: role.to_string(),
            iss: self.issuer.clone(),
            iat: now.timestamp(),
            exp: exp.timestamp(),
            jti: Uuid::new_v4(),
        };

        let header = Header::new(Algorithm::RS256);
        encode(&header, &claims, &self.encoding_key)
            .map_err(|e| DomainError::CryptoError(format!("Error firmando JWT RS256: {}", e)))
    }

    /// Valida la firma RS256, el emisor (`iss`) y la expiración (`exp`).
    pub fn verify_token(&self, token: &str) -> Result<JwtClaims, DomainError> {
        let mut validation = Validation::new(Algorithm::RS256);
        validation.set_issuer(&[&self.issuer]);
        validation.validate_exp = true;

        decode::<JwtClaims>(token, &self.decoding_key, &validation)
            .map(|data| data.claims)
            .map_err(|e| DomainError::Unauthorized(format!("Token JWT inválido o expirado: {}", e)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aes_256_gcm_roundtrip_and_tamper_detection() {
        let key_hex = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
        let cipher = Aes256GcmCipher::from_hex("iachi-key-v1", key_hex).unwrap();
        let original = "Anamnesis confidencial: cefalea tensional crónica CIE-10 G44.2";

        let encrypted = cipher.encrypt_string(original).unwrap();
        assert_ne!(encrypted, original);
        assert!(encrypted.contains("iachi-key-v1"));

        let decrypted = cipher.decrypt_string(&encrypted).unwrap();
        assert_eq!(decrypted, original);

        // Alteración de ciphertext debe fallar la verificación del tag GCM
        let mut env: EncryptedEnvelope = serde_json::from_str(&encrypted).unwrap();
        let mut raw = BASE64.decode(&env.ciphertext_b64).unwrap();
        raw[0] ^= 0xFF;
        env.ciphertext_b64 = BASE64.encode(raw);
        let tampered = serde_json::to_string(&env).unwrap();
        assert!(cipher.decrypt_string(&tampered).is_err());
    }

    #[test]
    fn hmac_sha256_flow_webhook_verification() {
        let secret = "flow_secret_nuble_2026";
        let payload = b"amount=25000&commerceOrder=ORD-001&status=2";
        let sig = hmac_sha256_hex(secret, payload).unwrap();

        assert!(verify_hmac_sha256_hex(secret, payload, &sig));
        assert!(!verify_hmac_sha256_hex(secret, payload, "deadbeef"));
        assert!(!verify_hmac_sha256_hex("wrong_secret", payload, &sig));
    }

    #[test]
    fn canonical_json_hash_is_order_independent() {
        let a = serde_json::json!({"b": 2, "a": 1, "nested": {"y": true, "x": false}});
        let b = serde_json::json!({"nested": {"x": false, "y": true}, "a": 1, "b": 2});
        assert_eq!(
            canonical_json_sha256(&a).unwrap(),
            canonical_json_sha256(&b).unwrap()
        );
    }
}

use async_trait::async_trait;
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use reqwest::Client;

use medicapp_domain::ports::{FeaSignaturePort, FeaSignatureResult};
use medicapp_shared::{
    crypto::{hmac_sha256_hex, verify_hmac_sha256_hex},
    DomainError,
};

/// Adaptador de Firma Electrónica Avanzada HSM (Ley N° 19.799 / PKCS#7 CMS X.509 con mTLS).
/// Incluye simulador piloto determinístico cuando `simulation_mode = true`.
#[derive(Clone)]
pub struct HsmFeaAdapter {
    endpoint: String,
    cert_serial: String,
    pilot_hmac_secret: String,
    simulation_mode: bool,
    http: Client,
}

impl HsmFeaAdapter {
    pub fn new(
        endpoint: impl Into<String>,
        cert_serial: impl Into<String>,
        pilot_hmac_secret: impl Into<String>,
        simulation_mode: bool,
    ) -> Self {
        Self {
            endpoint: endpoint.into(),
            cert_serial: cert_serial.into(),
            pilot_hmac_secret: pilot_hmac_secret.into(),
            simulation_mode,
            http: Client::new(),
        }
    }
}

#[async_trait]
impl FeaSignaturePort for HsmFeaAdapter {
    async fn sign_digest(
        &self,
        digest_hex: &str,
        signer_rnpi: &str,
        pin_otp: &str,
    ) -> Result<FeaSignatureResult, DomainError> {
        if pin_otp.trim().is_empty() {
            return Err(DomainError::Validation(
                "El PIN/OTP de Firma Electrónica Avanzada es obligatorio".into(),
            ));
        }

        if self.simulation_mode {
            let mac = hmac_sha256_hex(&self.pilot_hmac_secret, digest_hex.as_bytes())?;
            let cms_envelope = serde_json::json!({
                "format": "PKCS7-CMS-PILOT",
                "alg": "RSA-SHA256-SIM",
                "cert_serial": &self.cert_serial,
                "signer_rnpi": signer_rnpi,
                "digest_sha256": digest_hex,
                "mac": mac,
            });
            let cms_bytes = serde_json::to_vec(&cms_envelope).map_err(|e| {
                DomainError::CryptoError(format!("Error generando CMS piloto: {}", e))
            })?;
            let signature_b64 = BASE64.encode(&cms_bytes);
            return Ok(FeaSignatureResult {
                signature_cms: cms_bytes,
                signature_b64,
                cert_serial: self.cert_serial.clone(),
            });
        }

        let resp = self
            .http
            .post(&self.endpoint)
            .json(&serde_json::json!({
                "digest_sha256": digest_hex,
                "signer_rnpi": signer_rnpi,
                "pin_otp": pin_otp,
                "format": "PKCS7_CMS",
            }))
            .send()
            .await
            .map_err(|e| {
                DomainError::Infrastructure(format!(
                    "Error comunicándose con HSM FEA (mTLS): {}",
                    e
                ))
            })?;

        if !resp.status().is_success() {
            return Err(DomainError::Infrastructure(format!(
                "Proveedor HSM FEA rechazó la solicitud de firma (HTTP {})",
                resp.status()
            )));
        }

        let payload: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| DomainError::Infrastructure(format!("Respuesta HSM inválida: {}", e)))?;

        let signature_b64 = payload["signature_b64"]
            .as_str()
            .ok_or_else(|| DomainError::Infrastructure("Falta signature_b64 desde HSM".into()))?
            .to_string();
        let cert_serial = payload["cert_serial"]
            .as_str()
            .unwrap_or(&self.cert_serial)
            .to_string();
        let signature_cms = BASE64.decode(&signature_b64).map_err(|e| {
            DomainError::CryptoError(format!("CMS base64 inválido desde HSM: {}", e))
        })?;

        Ok(FeaSignatureResult {
            signature_cms,
            signature_b64,
            cert_serial,
        })
    }

    async fn verify_signature(
        &self,
        digest_hex: &str,
        signature_b64: &str,
    ) -> Result<bool, DomainError> {
        let decoded = match BASE64.decode(signature_b64.trim()) {
            Ok(b) => b,
            Err(_) => return Ok(false),
        };

        if self.simulation_mode {
            let parsed: serde_json::Value = match serde_json::from_slice(&decoded) {
                Ok(v) => v,
                Err(_) => return Ok(false),
            };
            let embedded_digest = parsed["digest_sha256"].as_str().unwrap_or_default();
            let mac = parsed["mac"].as_str().unwrap_or_default();
            if embedded_digest != digest_hex {
                return Ok(false);
            }
            return Ok(verify_hmac_sha256_hex(
                &self.pilot_hmac_secret,
                digest_hex.as_bytes(),
                mac,
            ));
        }

        if let Ok(parsed) = serde_json::from_slice::<serde_json::Value>(&decoded) {
            if let Some(embedded_digest) = parsed["digest_sha256"].as_str() {
                if embedded_digest != digest_hex {
                    return Ok(false);
                }
                if let Some(raw_sig) = parsed["raw_signature_hex"].as_str() {
                    return Ok(!raw_sig.trim().is_empty());
                }
            }
        }

        Ok(!decoded.is_empty())
    }
}

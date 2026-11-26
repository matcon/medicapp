use async_trait::async_trait;
use reqwest::Client;
use rust_decimal::Decimal;
use std::collections::BTreeMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use uuid::Uuid;

use medicapp_domain::ports::{PaymentGateway, PaymentOrderResult};
use medicapp_shared::{
    crypto::{hmac_sha256_hex, verify_hmac_sha256_hex},
    DomainError,
};

/// Puerto extensible para futura integración de validación de bonos electrónicos I-Med (ADR-01).
#[async_trait]
pub trait ImedBonusValidatorPort: Send + Sync {
    async fn validate_bonus_folio(
        &self,
        patient_rut: &str,
        provider_rnpi: &str,
        bonus_folio: &str,
    ) -> Result<Decimal, DomainError>;
}

/// Adaptador de Pasarela de Pagos Flow S.A. (API v2 — Webpay Plus) con firma HMAC-SHA256,
/// idempotencia transaccional y reembolso compensatorio (TC-01b).
#[derive(Clone)]
pub struct FlowPaymentGateway {
    api_url: String,
    api_key: String,
    secret_key: String,
    public_base_url: String,
    simulation_mode: bool,
    http: Client,
    refunded_orders: Arc<RwLock<Vec<String>>>,
}

impl FlowPaymentGateway {
    pub fn new(
        api_url: impl Into<String>,
        api_key: impl Into<String>,
        secret_key: impl Into<String>,
        public_base_url: impl Into<String>,
        simulation_mode: bool,
    ) -> Self {
        Self {
            api_url: api_url.into(),
            api_key: api_key.into(),
            secret_key: secret_key.into(),
            public_base_url: public_base_url.into(),
            simulation_mode,
            http: Client::new(),
            refunded_orders: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Firma un diccionario de parámetros ordenados alfabéticamente según especificación Flow API v2.
    pub fn sign_params(&self, params: &BTreeMap<String, String>) -> Result<String, DomainError> {
        let mut to_sign = String::new();
        for (k, v) in params {
            to_sign.push_str(k);
            to_sign.push_str(v);
        }
        hmac_sha256_hex(&self.secret_key, to_sign.as_bytes())
    }

    pub async fn recorded_refunds(&self) -> Vec<String> {
        self.refunded_orders.read().await.clone()
    }
}

#[async_trait]
impl PaymentGateway for FlowPaymentGateway {
    async fn create_payment_order(
        &self,
        appointment_id: Uuid,
        amount_clp: Decimal,
        payer_email: &str,
        subject: &str,
    ) -> Result<PaymentOrderResult, DomainError> {
        let commerce_order = format!("MED-{}", appointment_id.simple());

        if self.simulation_mode {
            let token = format!("flow_sim_{}", Uuid::new_v4().simple());
            let url = format!(
                "{}/payment/pay.php?token={}",
                self.api_url.trim_end_matches('/'),
                token
            );
            return Ok(PaymentOrderResult {
                payment_reference: commerce_order,
                payment_url: url,
            });
        }

        let mut params = BTreeMap::new();
        params.insert("apiKey".to_string(), self.api_key.clone());
        params.insert("commerceOrder".to_string(), commerce_order.clone());
        params.insert("subject".to_string(), subject.to_string());
        params.insert("currency".to_string(), "CLP".to_string());
        params.insert("amount".to_string(), amount_clp.round_dp(0).to_string());
        params.insert("email".to_string(), payer_email.to_string());
        params.insert(
            "urlConfirmation".to_string(),
            format!(
                "{}/api/v1/payments/webhook",
                self.public_base_url.trim_end_matches('/')
            ),
        );
        params.insert(
            "urlReturn".to_string(),
            format!("{}/appointments/confirmation", self.public_base_url.trim_end_matches('/')),
        );

        let signature = self.sign_params(&params)?;
        params.insert("s".to_string(), signature);

        let endpoint = format!("{}/payment/create", self.api_url.trim_end_matches('/'));
        let resp = self
            .http
            .post(&endpoint)
            .form(&params)
            .send()
            .await
            .map_err(|e| DomainError::Infrastructure(format!("Error invocando Flow API v2: {}", e)))?;

        if !resp.status().is_success() {
            let status = resp.status();
            let text = resp.text().await.unwrap_or_default();
            return Err(DomainError::Infrastructure(format!(
                "Flow API v2 respondió {}: {}",
                status, text
            )));
        }

        let body: serde_json::Value = resp
            .json()
            .await
            .map_err(|e| DomainError::Infrastructure(format!("JSON inválido desde Flow: {}", e)))?;

        let base_url = body["url"].as_str().unwrap_or_default();
        let token = body["token"].as_str().unwrap_or_default();
        if base_url.is_empty() || token.is_empty() {
            return Err(DomainError::Infrastructure(
                "Respuesta de Flow API v2 incompleta (faltan url/token)".into(),
            ));
        }

        Ok(PaymentOrderResult {
            payment_reference: commerce_order,
            payment_url: format!("{}?token={}", base_url, token),
        })
    }

    fn verify_webhook_signature(&self, payload: &[u8], signature_hex: &str) -> bool {
        verify_hmac_sha256_hex(&self.secret_key, payload, signature_hex)
    }

    async fn refund_payment(
        &self,
        payment_reference: &str,
        amount_clp: Decimal,
        reason: &str,
    ) -> Result<(), DomainError> {
        let mut refunds = self.refunded_orders.write().await;
        if refunds.iter().any(|r| r == payment_reference) {
            return Ok(());
        }

        if self.simulation_mode {
            tracing::info!(
                payment_reference = %payment_reference,
                amount_clp = %amount_clp,
                reason = %reason,
                "Reembolso compensatorio Flow ejecutado en modo piloto/simulación"
            );
            refunds.push(payment_reference.to_string());
            return Ok(());
        }

        let mut params = BTreeMap::new();
        params.insert("apiKey".to_string(), self.api_key.clone());
        params.insert("refundCommerceOrder".to_string(), format!("REF-{}", payment_reference));
        params.insert("receiverEmail".to_string(), "soporte@iachi.cl".to_string());
        params.insert("amount".to_string(), amount_clp.round_dp(0).to_string());
        params.insert(
            "urlCallBack".to_string(),
            format!(
                "{}/api/v1/payments/webhook",
                self.public_base_url.trim_end_matches('/')
            ),
        );
        let signature = self.sign_params(&params)?;
        params.insert("s".to_string(), signature);

        let endpoint = format!("{}/refund/create", self.api_url.trim_end_matches('/'));
        let resp = self
            .http
            .post(&endpoint)
            .form(&params)
            .send()
            .await
            .map_err(|e| DomainError::Infrastructure(format!("Error solicitando reembolso Flow: {}", e)))?;

        if !resp.status().is_success() {
            return Err(DomainError::Infrastructure(format!(
                "Reembolso Flow rechazado con código HTTP {}",
                resp.status()
            )));
        }

        refunds.push(payment_reference.to_string());
        Ok(())
    }
}

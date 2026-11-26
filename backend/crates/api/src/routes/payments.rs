use axum::{
    extract::State,
    http::HeaderMap,
    routing::post,
    Json, Router,
};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use medicapp_domain::{
    entities::audit_log::AuditLog,
    ports::AppointmentRepository,
};
use medicapp_shared::{
    dto::{FlowWebhookPayload, PaymentWebhookResponse},
    AppResult,
};

use crate::{middleware::extract_client_ip, AppState};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/v1/payments/webhook", post(flow_webhook))
        .route("/api/v1/payments/confirm-demo", post(confirm_demo_payment))
}

/// Endpoint de confirmación asíncrona de Flow API v2 (HMAC-SHA256 + idempotencia + compensación TC-01b).
async fn flow_webhook(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<FlowWebhookPayload>,
) -> AppResult<Json<PaymentWebhookResponse>> {
    let ip = extract_client_ip(&headers);
    let canonical_signed_str = format!(
        "appointment_id={}&commerce_order={}&amount_clp={}&status={}",
        payload.appointment_id, payload.commerce_order, payload.amount_clp, payload.status
    );

    let result = state
        .appointment_service
        .handle_payment_webhook(canonical_signed_str.as_bytes(), payload, &ip)
        .await?;

    Ok(Json(result))
}

#[derive(Debug, Clone, Deserialize)]
pub struct ConfirmDemoPaymentRequest {
    pub appointment_id: Uuid,
}

#[derive(Debug, Clone, Serialize)]
pub struct ConfirmDemoPaymentResponse {
    pub appointment_id: Uuid,
    pub status: String,
    pub payment_status: String,
    pub webrtc_room_token: String,
    pub message: String,
}

/// Endpoint para simulación de pago aprobado en modo piloto / evaluación (Webpay Plus).
/// Actualiza la cita a CONFIRMED + PAID y emite el token de sala WebRTC para ingresar a teleconsulta.
async fn confirm_demo_payment(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(payload): Json<ConfirmDemoPaymentRequest>,
) -> AppResult<Json<ConfirmDemoPaymentResponse>> {
    let room_token = format!("room-{}", &payload.appointment_id.simple().to_string()[..8]);
    let app = state
        .pg_adapter
        .confirm_appointment(payload.appointment_id, &room_token)
        .await?;

    let ip = extract_client_ip(&headers);
    let audit = AuditLog::build(
        app.patient_id,
        "PAYMENT_CONFIRMED_DEMO",
        format!("appointments/{}", app.id),
        &ip,
        Some(serde_json::json!({
            "amount_clp": app.copay_amount,
            "room_token": &room_token,
            "payment_reference": app.payment_reference,
        })),
    )?;
    let _ = state.audit_repo.append(&audit).await;

    Ok(Json(ConfirmDemoPaymentResponse {
        appointment_id: app.id,
        status: app.status.as_str().to_string(),
        payment_status: app.payment_status.as_str().to_string(),
        webrtc_room_token: room_token,
        message: "Pago simulado aprobado exitosamente y cita confirmada en PostgreSQL".to_string(),
    }))
}

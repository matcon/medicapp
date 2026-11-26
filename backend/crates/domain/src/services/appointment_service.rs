use chrono::{DateTime, Duration as ChronoDuration, Timelike, Utc};
use std::sync::Arc;
use std::time::Duration;
use uuid::Uuid;

use medicapp_shared::{
    dto::{
        FlowWebhookPayload, LockSlotRequest, LockSlotResponse, PaymentWebhookResponse, TimeSlotDto,
    },
    DomainError,
};

use crate::{
    entities::{
        appointment::{Appointment, AppointmentStatus, PaymentStatus},
        audit_log::AuditLog,
    },
    ports::{
        AppointmentRepository, AuditLogRepository, DoctorRepository, LockManager, PaymentGateway,
        UserRepository,
    },
};

/// Motor de Agendamiento Atómico Concurrente (RF-02 / RF-03 / ADR-01).
///
/// Implementa doble barrera de defensa contra double-booking:
/// 1. Lock atómico en Redis (`SET lock:provider:{id}:slot:{ts} {client_id} NX PX 600000`, TTL 10 min)
///    con liberación condicionada vía script Lua.
/// 2. Índice único parcial ACID en PostgreSQL (`uq_active_provider_slot`) con captura de `SQLSTATE 23505`
///    y compensación automática `REFUNDED` ante webhooks bancarios tardíos (TC-01b).
pub struct AppointmentService {
    appointment_repo: Arc<dyn AppointmentRepository>,
    doctor_repo: Arc<dyn DoctorRepository>,
    user_repo: Arc<dyn UserRepository>,
    lock_manager: Arc<dyn LockManager>,
    payment_gateway: Arc<dyn PaymentGateway>,
    audit_repo: Arc<dyn AuditLogRepository>,
    lock_ttl: Duration,
}

impl AppointmentService {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        appointment_repo: Arc<dyn AppointmentRepository>,
        doctor_repo: Arc<dyn DoctorRepository>,
        user_repo: Arc<dyn UserRepository>,
        lock_manager: Arc<dyn LockManager>,
        payment_gateway: Arc<dyn PaymentGateway>,
        audit_repo: Arc<dyn AuditLogRepository>,
        lock_ttl: Duration,
    ) -> Self {
        Self {
            appointment_repo,
            doctor_repo,
            user_repo,
            lock_manager,
            payment_gateway,
            audit_repo,
            lock_ttl,
        }
    }

    /// Adquiere bloqueo atómico en Redis (10 min), valida disponibilidad y genera orden de pago Flow.
    /// Si otro usuario tomó el bloque en milisegundos concurrentes, devuelve `DomainError::SlotConflict` (HTTP 409).
    pub async fn lock_slot(
        &self,
        patient_id: Uuid,
        req: LockSlotRequest,
        client_ip: &str,
    ) -> Result<LockSlotResponse, DomainError> {
        if req.slot_end <= req.slot_start {
            return Err(DomainError::Validation(
                "slot_end debe ser posterior a slot_start".into(),
            ));
        }

        let provider = self
            .doctor_repo
            .find_by_id(req.provider_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Prestador médico no encontrado".into()))?;

        if !provider.rnpi_verified {
            return Err(DomainError::UnprocessableEntity(
                "El facultativo no cuenta con verificación RNPI vigente".into(),
            ));
        }

        let patient = self
            .user_repo
            .find_by_id(patient_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Paciente no encontrado".into()))?;

        let slot_ts = req.slot_start.timestamp();
        let lock_token = format!("{}:{}", patient_id, Uuid::new_v4());
        let lock_key = format!("lock:provider:{}:slot:{}", req.provider_id, slot_ts);

        // Barrera 1: Adquisición atómica en Redis (SET NX PX 600000)
        let acquired = self
            .lock_manager
            .acquire_slot_lock(req.provider_id, slot_ts, &lock_token, self.lock_ttl)
            .await?;

        if !acquired {
            return Err(DomainError::SlotConflict(format!(
                "El bloque {} del prestador {} ya está reservado temporalmente por otro paciente",
                req.slot_start.to_rfc3339(),
                req.provider_id
            )));
        }

        let temp_appointment_id = Uuid::new_v4();
        let payment_order = match self
            .payment_gateway
            .create_payment_order(
                temp_appointment_id,
                req.copay_amount,
                &patient.email,
                &format!("Consulta médica MedicApp ({})", req.slot_start.format("%Y-%m-%d %H:%M UTC")),
            )
            .await
        {
            Ok(order) => order,
            Err(e) => {
                let _ = self
                    .lock_manager
                    .release_slot_lock(req.provider_id, slot_ts, &lock_token)
                    .await;
                return Err(e);
            }
        };

        let mut appointment = Appointment::new_reserved(
            patient_id,
            req.provider_id,
            req.slot_start,
            req.slot_end,
            req.copay_amount,
            payment_order.payment_reference.clone(),
        )?;
        appointment.id = temp_appointment_id;

        // Barrera 2 preventiva: Inserción en PostgreSQL sujeta a uq_active_provider_slot
        let created = match self.appointment_repo.create_appointment(&appointment).await {
            Ok(app) => app,
            Err(e) => {
                let _ = self
                    .lock_manager
                    .release_slot_lock(req.provider_id, slot_ts, &lock_token)
                    .await;
                return Err(e);
            }
        };

        let audit = AuditLog::build(
            patient_id,
            "LOCK_SLOT",
            format!("appointments/{}", created.id),
            client_ip,
            Some(serde_json::json!({
                "provider_id": req.provider_id,
                "slot_start": req.slot_start,
                "lock_key": &lock_key,
                "copay_amount": created.copay_amount,
            })),
        )?;
        let _ = self.audit_repo.append(&audit).await;

        Ok(LockSlotResponse {
            lock_key,
            lock_token,
            ttl_seconds: self.lock_ttl.as_secs(),
            appointment_id: created.id,
            payment_url: payment_order.payment_url,
            payment_reference: payment_order.payment_reference,
            platform_fee_clp: created.platform_fee_amount,
            provider_net_clp: created.provider_net_amount,
        })
    }

    /// Procesa el webhook bancario firmado HMAC-SHA256 desde Flow API v2 (TC-01b).
    ///
    /// Si el lock en Redis expiró y otro paciente confirmó el mismo bloque antes del webhook tardío,
    /// PostgreSQL rechaza la operación con `SQLSTATE 23505` (`DomainError::SlotConflict`).
    /// Ante dicha colisión tardía, el servicio gatilla automáticamente el reembolso compensatorio
    /// y marca la cita como `CANCELLED` + `payment_status = 'REFUNDED'`.
    pub async fn handle_payment_webhook(
        &self,
        raw_payload: &[u8],
        payload: FlowWebhookPayload,
        client_ip: &str,
    ) -> Result<PaymentWebhookResponse, DomainError> {
        if !self
            .payment_gateway
            .verify_webhook_signature(raw_payload, &payload.signature)
        {
            return Err(DomainError::Unauthorized(
                "Firma HMAC-SHA256 de webhook Flow inválida".into(),
            ));
        }

        if payload.status.to_ascii_uppercase() != "PAID" && payload.status != "2" {
            self.appointment_repo
                .update_status(payload.appointment_id, AppointmentStatus::Cancelled)
                .await?;
            return Ok(PaymentWebhookResponse {
                appointment_id: payload.appointment_id,
                appointment_status: AppointmentStatus::Cancelled.as_str().to_string(),
                payment_status: PaymentStatus::Pending.as_str().to_string(),
                refunded: false,
                message: "Pago no aprobado; cita cancelada".into(),
            });
        }

        // Idempotencia: si ya está confirmada y pagada, responder OK sin duplicar efectos
        if let Some(existing) = self
            .appointment_repo
            .find_by_id(payload.appointment_id)
            .await?
        {
            if existing.status == AppointmentStatus::Confirmed
                && existing.payment_status == PaymentStatus::Paid
            {
                return Ok(PaymentWebhookResponse {
                    appointment_id: existing.id,
                    appointment_status: AppointmentStatus::Confirmed.as_str().to_string(),
                    payment_status: PaymentStatus::Paid.as_str().to_string(),
                    refunded: false,
                    message: "Webhook procesado previamente (idempotente)".into(),
                });
            }
        }

        let room_token = format!("room-{}", Uuid::new_v4().simple());

        // Intento de confirmación ACID (o inserción si el registro RESERVED fue purgado por TTL)
        let confirm_result = match self
            .appointment_repo
            .find_by_id(payload.appointment_id)
            .await?
        {
            Some(_) => {
                self.appointment_repo
                    .confirm_appointment(payload.appointment_id, &room_token)
                    .await
            }
            None => {
                let mut late_appointment = Appointment::new_reserved(
                    payload.patient_id,
                    payload.provider_id,
                    payload.slot_start,
                    payload.slot_end,
                    payload.amount_clp,
                    payload.commerce_order.clone(),
                )?;
                late_appointment.id = payload.appointment_id;
                late_appointment.status = AppointmentStatus::Confirmed;
                late_appointment.payment_status = PaymentStatus::Paid;
                late_appointment.webrtc_room_token = Some(room_token.clone());
                self.appointment_repo
                    .create_appointment(&late_appointment)
                    .await
            }
        };

        match confirm_result {
            Ok(confirmed) => {
                // Liberar lock de Redis de forma segura (best-effort)
                let _ = self
                    .lock_manager
                    .release_slot_lock(
                        confirmed.provider_id,
                        confirmed.slot_start.timestamp(),
                        &payload.token,
                    )
                    .await;

                let audit = AuditLog::build(
                    confirmed.patient_id,
                    "APPOINTMENT_CONFIRMED",
                    format!("appointments/{}", confirmed.id),
                    client_ip,
                    Some(serde_json::json!({
                        "payment_reference": payload.commerce_order,
                        "copay_amount": confirmed.copay_amount,
                        "webrtc_room_token": confirmed.webrtc_room_token,
                    })),
                )?;
                let _ = self.audit_repo.append(&audit).await;

                Ok(PaymentWebhookResponse {
                    appointment_id: confirmed.id,
                    appointment_status: AppointmentStatus::Confirmed.as_str().to_string(),
                    payment_status: PaymentStatus::Paid.as_str().to_string(),
                    refunded: false,
                    message: "Cita confirmada y pagada exitosamente".into(),
                })
            }
            Err(DomainError::SlotConflict(reason)) => {
                // Compensación transaccional TC-01b: colisión detectada por uq_active_provider_slot (SQLSTATE 23505)
                tracing::warn!(
                    appointment_id = %payload.appointment_id,
                    reason = %reason,
                    "Colisión tardía detectada en PostgreSQL (23505); ejecutando reembolso compensatorio"
                );

                self.payment_gateway
                    .refund_payment(
                        &payload.commerce_order,
                        payload.amount_clp,
                        "Colisión por expiración de TTL (uq_active_provider_slot 23505)",
                    )
                    .await?;

                // Registrar estado CANCELLED + REFUNDED en BD (si el registro existe, actualizarlo; si no, persistirlo cancelado)
                if self
                    .appointment_repo
                    .find_by_id(payload.appointment_id)
                    .await?
                    .is_some()
                {
                    self.appointment_repo
                        .mark_refunded(payload.appointment_id)
                        .await?;
                } else {
                    let mut refunded_record = Appointment::new_reserved(
                        payload.patient_id,
                        payload.provider_id,
                        payload.slot_start,
                        payload.slot_end,
                        payload.amount_clp,
                        payload.commerce_order.clone(),
                    )?;
                    refunded_record.id = payload.appointment_id;
                    refunded_record.status = AppointmentStatus::Cancelled;
                    refunded_record.payment_status = PaymentStatus::Refunded;
                    let _ = self
                        .appointment_repo
                        .create_appointment(&refunded_record)
                        .await;
                }

                let audit = AuditLog::build(
                    payload.patient_id,
                    "PAYMENT_COMPENSATION_REFUNDED",
                    format!("appointments/{}", payload.appointment_id),
                    client_ip,
                    Some(serde_json::json!({
                        "sqlstate": "23505",
                        "constraint": "uq_active_provider_slot",
                        "refunded_amount_clp": payload.amount_clp,
                    })),
                )?;
                let _ = self.audit_repo.append(&audit).await;

                Ok(PaymentWebhookResponse {
                    appointment_id: payload.appointment_id,
                    appointment_status: AppointmentStatus::Cancelled.as_str().to_string(),
                    payment_status: PaymentStatus::Refunded.as_str().to_string(),
                    refunded: true,
                    message: "Colisión por expiración de lock (23505): reembolso compensatorio emitido"
                        .into(),
                })
            }
            Err(other) => Err(other),
        }
    }

    pub async fn list_for_patient(&self, patient_id: Uuid) -> Result<Vec<Appointment>, DomainError> {
        self.appointment_repo.list_by_patient(patient_id).await
    }

    pub async fn list_for_provider(
        &self,
        provider_id: Uuid,
    ) -> Result<Vec<Appointment>, DomainError> {
        self.appointment_repo.list_by_provider(provider_id).await
    }

    pub async fn get_by_id(&self, appointment_id: Uuid) -> Result<Appointment, DomainError> {
        self.appointment_repo
            .find_by_id(appointment_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Cita médica no encontrada".into()))
    }

    /// Genera bloques disponibles de 30 minutos para un médico en una ventana de fechas,
    /// cruzando reservas activas en PostgreSQL y locks vigentes en Redis.
    pub async fn list_available_slots(
        &self,
        provider_id: Uuid,
        from: DateTime<Utc>,
        to: DateTime<Utc>,
    ) -> Result<Vec<TimeSlotDto>, DomainError> {
        let booked = self
            .appointment_repo
            .list_booked_slots(provider_id, from, to)
            .await?;

        let mut slots = Vec::new();
        // Alinear cursor al límite de bloque de 30 minutos (00 o 30 minutos, 0 segundos)
        let minute = from.minute();
        let rounded_minute = if minute < 30 { 0 } else { 30 };
        let mut cursor = from
            .with_minute(rounded_minute)
            .and_then(|t| t.with_second(0))
            .and_then(|t| t.with_nanosecond(0))
            .unwrap_or(from);
        let step = ChronoDuration::minutes(30);

        while cursor + step <= to && slots.len() < 48 {
            let is_booked = booked.iter().any(|b| *b >= cursor && *b < cursor + step);
            let is_locked = self
                .lock_manager
                .is_slot_locked(provider_id, cursor.timestamp())
                .await
                .unwrap_or(false);

            slots.push(TimeSlotDto {
                slot_start: cursor,
                slot_end: cursor + step,
                available: !is_booked && !is_locked,
            });
            cursor += step;
        }

        Ok(slots)
    }
}

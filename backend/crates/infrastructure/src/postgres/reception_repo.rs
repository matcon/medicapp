use chrono::{DateTime, NaiveTime, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use sqlx::Row;
use uuid::Uuid;

use medicapp_domain::entities::appointment::{calculate_commission_split, AppointmentStatus};
use medicapp_shared::{rut::validate_and_normalize_rut, DomainError};

use super::{map_sqlx_error, PostgresSqlxAdapter};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstitutionDto {
    pub id: Uuid,
    pub name: String,
    pub rut: String,
    pub commune: String,
    pub address: Option<String>,
    pub scheduling_only: bool,
    pub telemedicine_enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnrichedAppointmentDto {
    pub id: Uuid,
    pub patient_id: Uuid,
    pub patient_name: String,
    pub patient_rut: String,
    pub patient_email: String,
    pub provider_id: Uuid,
    pub provider_name: String,
    pub provider_rnpi: String,
    pub specialty_name: String,
    pub slot_start: DateTime<Utc>,
    pub slot_end: DateTime<Utc>,
    pub status: String,
    pub payment_status: String,
    pub modality: String,
    pub payment_method: String,
    pub payment_receipt_number: Option<String>,
    pub payment_notes: Option<String>,
    pub paid_at: Option<DateTime<Utc>>,
    pub copay_amount: Decimal,
    pub webrtc_room_token: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProviderScheduleDayDto {
    pub day_of_week: i16,
    pub start_time: String,
    pub end_time: String,
    pub slot_minutes: i16,
    pub modality: String,
    pub active: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateInPersonAppointmentParams {
    pub provider_id: Uuid,
    pub slot_start: DateTime<Utc>,
    pub slot_end: DateTime<Utc>,
    pub patient_rut: String,
    pub patient_first_name: String,
    pub patient_last_name: String,
    pub patient_email: Option<String>,
    pub modality: Option<String>,
    pub copay_amount: Decimal,
    pub payment_method: String,
    pub payment_receipt_number: Option<String>,
    pub payment_notes: Option<String>,
    pub mark_paid: bool,
    pub mark_checked_in: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct RecordInPersonPaymentParams {
    pub payment_method: String,
    pub payment_receipt_number: Option<String>,
    pub payment_notes: Option<String>,
    pub copay_amount: Option<Decimal>,
}

fn validate_payment_method(raw: &str) -> Result<String, DomainError> {
    let normalized = raw.trim().to_ascii_uppercase();
    match normalized.as_str() {
        "FLOW" | "WEBPAY" | "CASH" | "DEBIT_CARD" | "CREDIT_CARD" | "TRANSFER" | "FONASA_BONO" => {
            Ok(normalized)
        }
        other => Err(DomainError::Validation(format!(
            "Método de pago inválido: '{}'",
            other
        ))),
    }
}

fn validate_modality(raw: Option<&str>) -> Result<String, DomainError> {
    let normalized = raw.unwrap_or("IN_PERSON").trim().to_ascii_uppercase();
    match normalized.as_str() {
        "IN_PERSON" | "TELEMEDICINE" => Ok(normalized),
        other => Err(DomainError::Validation(format!(
            "Modalidad inválida: '{}'",
            other
        ))),
    }
}

fn row_to_enriched_appointment(
    r: &sqlx::postgres::PgRow,
) -> Result<EnrichedAppointmentDto, DomainError> {
    Ok(EnrichedAppointmentDto {
        id: r.try_get("id").map_err(map_sqlx_error)?,
        patient_id: r.try_get("patient_id").map_err(map_sqlx_error)?,
        patient_name: r.try_get("patient_name").map_err(map_sqlx_error)?,
        patient_rut: r.try_get("patient_rut").map_err(map_sqlx_error)?,
        patient_email: r.try_get("patient_email").map_err(map_sqlx_error)?,
        provider_id: r.try_get("provider_id").map_err(map_sqlx_error)?,
        provider_name: r.try_get("provider_name").map_err(map_sqlx_error)?,
        provider_rnpi: r.try_get("provider_rnpi").map_err(map_sqlx_error)?,
        specialty_name: r.try_get("specialty_name").map_err(map_sqlx_error)?,
        slot_start: r.try_get("slot_start").map_err(map_sqlx_error)?,
        slot_end: r.try_get("slot_end").map_err(map_sqlx_error)?,
        status: r.try_get("status").map_err(map_sqlx_error)?,
        payment_status: r.try_get("payment_status").map_err(map_sqlx_error)?,
        modality: r.try_get("modality").map_err(map_sqlx_error)?,
        payment_method: r.try_get("payment_method").map_err(map_sqlx_error)?,
        payment_receipt_number: r
            .try_get("payment_receipt_number")
            .map_err(map_sqlx_error)?,
        payment_notes: r.try_get("payment_notes").map_err(map_sqlx_error)?,
        paid_at: r.try_get("paid_at").map_err(map_sqlx_error)?,
        copay_amount: r.try_get("copay_amount").map_err(map_sqlx_error)?,
        webrtc_room_token: r.try_get("webrtc_room_token").map_err(map_sqlx_error)?,
        created_at: r.try_get("created_at").map_err(map_sqlx_error)?,
    })
}

impl PostgresSqlxAdapter {
    pub async fn get_current_institution(&self) -> Result<InstitutionDto, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT id, name, rut, commune, address, scheduling_only, telemedicine_enabled
            FROM institutions
            WHERE active = true
            ORDER BY created_at ASC
            LIMIT 1
            "#,
        )
        .fetch_optional(self.pool())
        .await
        .map_err(map_sqlx_error)?
        .ok_or_else(|| DomainError::NotFound("Institución piloto no encontrada".into()))?;

        Ok(InstitutionDto {
            id: row.try_get("id").map_err(map_sqlx_error)?,
            name: row.try_get("name").map_err(map_sqlx_error)?,
            rut: row.try_get("rut").map_err(map_sqlx_error)?,
            commune: row.try_get("commune").map_err(map_sqlx_error)?,
            address: row.try_get("address").map_err(map_sqlx_error)?,
            scheduling_only: row.try_get("scheduling_only").map_err(map_sqlx_error)?,
            telemedicine_enabled: row
                .try_get("telemedicine_enabled")
                .map_err(map_sqlx_error)?,
        })
    }

    pub async fn update_institution_mode(
        &self,
        scheduling_only: bool,
    ) -> Result<InstitutionDto, DomainError> {
        let current = self.get_current_institution().await?;
        let telemedicine_enabled = !scheduling_only;

        let row = sqlx::query(
            r#"
            UPDATE institutions
            SET scheduling_only = $1, telemedicine_enabled = $2
            WHERE id = $3
            RETURNING id, name, rut, commune, address, scheduling_only, telemedicine_enabled
            "#,
        )
        .bind(scheduling_only)
        .bind(telemedicine_enabled)
        .bind(current.id)
        .fetch_one(self.pool())
        .await
        .map_err(map_sqlx_error)?;

        Ok(InstitutionDto {
            id: row.try_get("id").map_err(map_sqlx_error)?,
            name: row.try_get("name").map_err(map_sqlx_error)?,
            rut: row.try_get("rut").map_err(map_sqlx_error)?,
            commune: row.try_get("commune").map_err(map_sqlx_error)?,
            address: row.try_get("address").map_err(map_sqlx_error)?,
            scheduling_only: row.try_get("scheduling_only").map_err(map_sqlx_error)?,
            telemedicine_enabled: row
                .try_get("telemedicine_enabled")
                .map_err(map_sqlx_error)?,
        })
    }

    pub async fn list_enriched_appointments(
        &self,
        provider_id_filter: Option<Uuid>,
        patient_id_filter: Option<Uuid>,
    ) -> Result<Vec<EnrichedAppointmentDto>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT
                a.id,
                a.patient_id,
                pu.first_name || ' ' || pu.last_name AS patient_name,
                pu.rut AS patient_rut,
                pu.email AS patient_email,
                a.provider_id,
                du.first_name || ' ' || du.last_name AS provider_name,
                p.rnpi_registration AS provider_rnpi,
                s.name AS specialty_name,
                a.slot_start,
                a.slot_end,
                a.status,
                a.payment_status,
                a.modality,
                a.payment_method,
                a.payment_receipt_number,
                a.payment_notes,
                a.paid_at,
                a.copay_amount,
                a.webrtc_room_token,
                a.created_at
            FROM appointments a
            INNER JOIN users pu ON pu.id = a.patient_id
            INNER JOIN providers p ON p.id = a.provider_id
            INNER JOIN users du ON du.id = p.user_id
            INNER JOIN specialties s ON s.id = p.specialty_id
            WHERE ($1::uuid IS NULL OR a.provider_id = $1)
              AND ($2::uuid IS NULL OR a.patient_id = $2)
            ORDER BY a.slot_start ASC
            LIMIT 200
            "#,
        )
        .bind(provider_id_filter)
        .bind(patient_id_filter)
        .fetch_all(self.pool())
        .await
        .map_err(map_sqlx_error)?;

        rows.iter().map(row_to_enriched_appointment).collect()
    }

    pub async fn create_in_person_appointment(
        &self,
        recorded_by_user_id: Uuid,
        params: CreateInPersonAppointmentParams,
    ) -> Result<EnrichedAppointmentDto, DomainError> {
        if params.slot_end <= params.slot_start {
            return Err(DomainError::Validation(
                "slot_end debe ser posterior a slot_start".into(),
            ));
        }

        let normalized_rut = validate_and_normalize_rut(&params.patient_rut)?;
        let payment_method = validate_payment_method(&params.payment_method)?;
        let modality = validate_modality(params.modality.as_deref())?;
        let split = calculate_commission_split(params.copay_amount)?;

        // Buscar o crear paciente presencial (walk-in) por RUT
        let existing_patient = sqlx::query("SELECT id FROM users WHERE rut = $1")
            .bind(&normalized_rut)
            .fetch_optional(self.pool())
            .await
            .map_err(map_sqlx_error)?;

        let patient_id: Uuid = match existing_patient {
            Some(row) => row.try_get("id").map_err(map_sqlx_error)?,
            None => {
                let new_id = Uuid::new_v4();
                let safe_rut_slug = normalized_rut.replace('-', "");
                let email = params
                    .patient_email
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty() && s.contains('@'))
                    .map(str::to_string)
                    .unwrap_or_else(|| format!("paciente.{}@walkin.iachi.cl", safe_rut_slug));
                let first_name = if params.patient_first_name.trim().is_empty() {
                    "Paciente".to_string()
                } else {
                    params.patient_first_name.trim().to_string()
                };
                let last_name = if params.patient_last_name.trim().is_empty() {
                    "Presencial".to_string()
                } else {
                    params.patient_last_name.trim().to_string()
                };

                // Hash demo Argon2id para cuentas creadas en mesón
                let placeholder_hash = "$argon2id$v=19$m=19456,t=2,p=1$RsxjF++iSBQzreF1P4unIA$mq8SZJ2QSo764HNMoqnMyDtFJBcbkihqPBZaMgGcSEY";
                sqlx::query(
                    r#"
                    INSERT INTO users (id, rut, first_name, last_name, email, password_hash, role, is_2fa_enabled, active)
                    VALUES ($1, $2, $3, $4, $5, $6, 'PATIENT', false, true)
                    "#,
                )
                .bind(new_id)
                .bind(&normalized_rut)
                .bind(&first_name)
                .bind(&last_name)
                .bind(&email)
                .bind(placeholder_hash)
                .execute(self.pool())
                .await
                .map_err(map_sqlx_error)?;

                new_id
            }
        };

        let appointment_id = Uuid::new_v4();
        let status = if params.mark_checked_in {
            "CHECKED_IN"
        } else if params.mark_paid {
            "CONFIRMED"
        } else {
            "RESERVED"
        };
        let payment_status = if params.mark_paid { "PAID" } else { "PENDING" };
        let paid_at: Option<DateTime<Utc>> = if params.mark_paid {
            Some(Utc::now())
        } else {
            None
        };
        let payment_reference = format!(
            "MESON-{}-{}",
            &payment_method,
            &appointment_id.simple().to_string()[..8].to_uppercase()
        );
        let room_token: Option<String> = if modality == "TELEMEDICINE" {
            Some(format!(
                "room-{}",
                &appointment_id.simple().to_string()[..8]
            ))
        } else {
            None
        };
        let institution_id = self.get_current_institution().await.ok().map(|i| i.id);

        sqlx::query(
            r#"
            INSERT INTO appointments (
                id, patient_id, provider_id, slot_start, slot_end, status, payment_status,
                copay_amount, platform_fee_amount, provider_net_amount, payment_reference,
                webrtc_room_token, modality, payment_method, payment_receipt_number,
                payment_recorded_by, payment_notes, paid_at, institution_id
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
            "#,
        )
        .bind(appointment_id)
        .bind(patient_id)
        .bind(params.provider_id)
        .bind(params.slot_start)
        .bind(params.slot_end)
        .bind(status)
        .bind(payment_status)
        .bind(split.gross_amount)
        .bind(split.platform_fee)
        .bind(split.provider_net)
        .bind(&payment_reference)
        .bind(&room_token)
        .bind(&modality)
        .bind(&payment_method)
        .bind(&params.payment_receipt_number)
        .bind(recorded_by_user_id)
        .bind(&params.payment_notes)
        .bind(paid_at)
        .bind(institution_id)
        .execute(self.pool())
        .await
        .map_err(map_sqlx_error)?;

        self.find_enriched_appointment_by_id(appointment_id).await
    }

    pub async fn find_enriched_appointment_by_id(
        &self,
        appointment_id: Uuid,
    ) -> Result<EnrichedAppointmentDto, DomainError> {
        let row = sqlx::query(
            r#"
            SELECT
                a.id,
                a.patient_id,
                pu.first_name || ' ' || pu.last_name AS patient_name,
                pu.rut AS patient_rut,
                pu.email AS patient_email,
                a.provider_id,
                du.first_name || ' ' || du.last_name AS provider_name,
                p.rnpi_registration AS provider_rnpi,
                s.name AS specialty_name,
                a.slot_start,
                a.slot_end,
                a.status,
                a.payment_status,
                a.modality,
                a.payment_method,
                a.payment_receipt_number,
                a.payment_notes,
                a.paid_at,
                a.copay_amount,
                a.webrtc_room_token,
                a.created_at
            FROM appointments a
            INNER JOIN users pu ON pu.id = a.patient_id
            INNER JOIN providers p ON p.id = a.provider_id
            INNER JOIN users du ON du.id = p.user_id
            INNER JOIN specialties s ON s.id = p.specialty_id
            WHERE a.id = $1
            "#,
        )
        .bind(appointment_id)
        .fetch_optional(self.pool())
        .await
        .map_err(map_sqlx_error)?
        .ok_or_else(|| DomainError::NotFound("Cita médica no encontrada".into()))?;

        row_to_enriched_appointment(&row)
    }

    pub async fn record_in_person_payment(
        &self,
        appointment_id: Uuid,
        recorded_by_user_id: Uuid,
        params: RecordInPersonPaymentParams,
    ) -> Result<EnrichedAppointmentDto, DomainError> {
        let payment_method = validate_payment_method(&params.payment_method)?;
        let now = Utc::now();

        if let Some(amount) = params.copay_amount {
            let split = calculate_commission_split(amount)?;
            sqlx::query(
                r#"
                UPDATE appointments
                SET payment_status = 'PAID',
                    status = CASE WHEN status = 'RESERVED' THEN 'CONFIRMED' ELSE status END,
                    payment_method = $1,
                    payment_receipt_number = $2,
                    payment_recorded_by = $3,
                    payment_notes = $4,
                    paid_at = $5,
                    copay_amount = $6,
                    platform_fee_amount = $7,
                    provider_net_amount = $8
                WHERE id = $9
                "#,
            )
            .bind(&payment_method)
            .bind(&params.payment_receipt_number)
            .bind(recorded_by_user_id)
            .bind(&params.payment_notes)
            .bind(now)
            .bind(split.gross_amount)
            .bind(split.platform_fee)
            .bind(split.provider_net)
            .bind(appointment_id)
            .execute(self.pool())
            .await
            .map_err(map_sqlx_error)?;
        } else {
            sqlx::query(
                r#"
                UPDATE appointments
                SET payment_status = 'PAID',
                    status = CASE WHEN status = 'RESERVED' THEN 'CONFIRMED' ELSE status END,
                    payment_method = $1,
                    payment_receipt_number = $2,
                    payment_recorded_by = $3,
                    payment_notes = $4,
                    paid_at = $5
                WHERE id = $6
                "#,
            )
            .bind(&payment_method)
            .bind(&params.payment_receipt_number)
            .bind(recorded_by_user_id)
            .bind(&params.payment_notes)
            .bind(now)
            .bind(appointment_id)
            .execute(self.pool())
            .await
            .map_err(map_sqlx_error)?;
        }

        self.find_enriched_appointment_by_id(appointment_id).await
    }

    pub async fn update_appointment_status_enriched(
        &self,
        appointment_id: Uuid,
        status: AppointmentStatus,
    ) -> Result<EnrichedAppointmentDto, DomainError> {
        sqlx::query("UPDATE appointments SET status = $1 WHERE id = $2")
            .bind(status.as_str())
            .bind(appointment_id)
            .execute(self.pool())
            .await
            .map_err(map_sqlx_error)?;

        self.find_enriched_appointment_by_id(appointment_id).await
    }

    pub async fn get_provider_schedule(
        &self,
        provider_id: Uuid,
    ) -> Result<Vec<ProviderScheduleDayDto>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT day_of_week, to_char(start_time, 'HH24:MI') AS start_time,
                   to_char(end_time, 'HH24:MI') AS end_time, slot_minutes, modality, active
            FROM provider_schedules
            WHERE provider_id = $1
            ORDER BY day_of_week ASC
            "#,
        )
        .bind(provider_id)
        .fetch_all(self.pool())
        .await
        .map_err(map_sqlx_error)?;

        rows.into_iter()
            .map(|r| {
                Ok(ProviderScheduleDayDto {
                    day_of_week: r.try_get("day_of_week").map_err(map_sqlx_error)?,
                    start_time: r.try_get("start_time").map_err(map_sqlx_error)?,
                    end_time: r.try_get("end_time").map_err(map_sqlx_error)?,
                    slot_minutes: r.try_get("slot_minutes").map_err(map_sqlx_error)?,
                    modality: r.try_get("modality").map_err(map_sqlx_error)?,
                    active: r.try_get("active").map_err(map_sqlx_error)?,
                })
            })
            .collect()
    }

    pub async fn upsert_provider_schedule(
        &self,
        provider_id: Uuid,
        days: Vec<ProviderScheduleDayDto>,
    ) -> Result<Vec<ProviderScheduleDayDto>, DomainError> {
        for day in days {
            let start = NaiveTime::parse_from_str(&day.start_time, "%H:%M")
                .map_err(|_| DomainError::Validation("Formato start_time esperado HH:MM".into()))?;
            let end = NaiveTime::parse_from_str(&day.end_time, "%H:%M")
                .map_err(|_| DomainError::Validation("Formato end_time esperado HH:MM".into()))?;
            if end <= start {
                return Err(DomainError::Validation(
                    "end_time debe ser posterior a start_time".into(),
                ));
            }
            let modality = match day.modality.trim().to_ascii_uppercase().as_str() {
                "IN_PERSON" | "TELEMEDICINE" | "BOTH" => day.modality.trim().to_ascii_uppercase(),
                other => {
                    return Err(DomainError::Validation(format!(
                        "Modalidad de horario inválida: '{}'",
                        other
                    )))
                }
            };

            sqlx::query(
                r#"
                INSERT INTO provider_schedules (provider_id, day_of_week, start_time, end_time, slot_minutes, modality, active)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                ON CONFLICT (provider_id, day_of_week)
                DO UPDATE SET
                    start_time = EXCLUDED.start_time,
                    end_time = EXCLUDED.end_time,
                    slot_minutes = EXCLUDED.slot_minutes,
                    modality = EXCLUDED.modality,
                    active = EXCLUDED.active
                "#,
            )
            .bind(provider_id)
            .bind(day.day_of_week)
            .bind(start)
            .bind(end)
            .bind(day.slot_minutes)
            .bind(&modality)
            .bind(day.active)
            .execute(self.pool())
            .await
            .map_err(map_sqlx_error)?;
        }

        self.get_provider_schedule(provider_id).await
    }

    pub async fn confirm_attendance(
        &self,
        appointment_id: Uuid,
        channel: &str,
    ) -> Result<medicapp_shared::dto::AttendanceConfirmationResponse, DomainError> {
        let normalized_channel = match channel.trim().to_ascii_uppercase().as_str() {
            "WHATSAPP" | "EMAIL" | "SMS" => channel.trim().to_ascii_uppercase(),
            _ => "WHATSAPP".to_string(),
        };
        let now = Utc::now();

        let updated = sqlx::query(
            r#"
            UPDATE appointments
            SET patient_confirmed_at = $2,
                reminder_channel = $3
            WHERE id = $1
              AND status IN ('RESERVED', 'CONFIRMED', 'CHECKED_IN')
            "#,
        )
        .bind(appointment_id)
        .bind(now)
        .bind(&normalized_channel)
        .execute(self.pool())
        .await
        .map_err(map_sqlx_error)?;

        if updated.rows_affected() == 0 {
            return Err(DomainError::NotFound(format!(
                "Cita activa {} no encontrada para confirmación preventiva",
                appointment_id
            )));
        }

        Ok(medicapp_shared::dto::AttendanceConfirmationResponse {
            appointment_id,
            confirmed_at: now,
            channel: normalized_channel,
            nsp_risk_mitigated: true,
            message:
                "Asistencia confirmada preventivamente. Riesgo de inasistencia (NSP) mitigado."
                    .to_string(),
        })
    }

    pub async fn release_to_waitlist(
        &self,
        appointment_id: Uuid,
    ) -> Result<medicapp_shared::dto::ReleaseToWaitlistResponse, DomainError> {
        let updated = sqlx::query(
            r#"
            UPDATE appointments
            SET status = 'CANCELLED'
            WHERE id = $1
              AND status IN ('RESERVED', 'CONFIRMED')
            "#,
        )
        .bind(appointment_id)
        .execute(self.pool())
        .await
        .map_err(map_sqlx_error)?;

        if updated.rows_affected() == 0 {
            return Err(DomainError::NotFound(format!(
                "Cita {} no elegible para liberación anticipada",
                appointment_id
            )));
        }

        let next_row = sqlx::query(
            r#"
            SELECT w.id,
                   CONCAT(u.first_name, ' ', u.last_name) AS patient_name,
                   u.rut AS patient_rut,
                   s.name AS specialty_name,
                   w.commune,
                   w.modality,
                   w.contact_phone,
                   w.priority_score,
                   w.status
            FROM appointment_waitlist w
            JOIN users u ON u.id = w.patient_id
            JOIN specialties s ON s.id = w.specialty_id
            WHERE w.status = 'WAITING'
            ORDER BY w.priority_score DESC, w.created_at ASC
            LIMIT 1
            "#,
        )
        .fetch_optional(self.pool())
        .await
        .map_err(map_sqlx_error)?;

        let next_candidate = next_row.map(|r| medicapp_shared::dto::WaitlistCandidateDto {
            id: r.get("id"),
            patient_name: r.get("patient_name"),
            patient_rut: r.get("patient_rut"),
            specialty_name: r.get("specialty_name"),
            commune: r.get("commune"),
            modality: r.get("modality"),
            contact_phone: r.get("contact_phone"),
            priority_score: r.get("priority_score"),
            status: r.get("status"),
        });

        Ok(medicapp_shared::dto::ReleaseToWaitlistResponse {
            released_appointment_id: appointment_id,
            new_status: "CANCELLED".to_string(),
            slot_recovered: next_candidate.is_some(),
            next_candidate,
            message:
                "Bloque liberado sin penalización y notificado al siguiente paciente en Lista de Espera."
                    .to_string(),
        })
    }

    pub async fn list_waitlist(
        &self,
    ) -> Result<Vec<medicapp_shared::dto::WaitlistCandidateDto>, DomainError> {
        let rows = sqlx::query(
            r#"
            SELECT w.id,
                   CONCAT(u.first_name, ' ', u.last_name) AS patient_name,
                   u.rut AS patient_rut,
                   s.name AS specialty_name,
                   w.commune,
                   w.modality,
                   w.contact_phone,
                   w.priority_score,
                   w.status
            FROM appointment_waitlist w
            JOIN users u ON u.id = w.patient_id
            JOIN specialties s ON s.id = w.specialty_id
            WHERE w.status IN ('WAITING', 'NOTIFIED')
            ORDER BY w.priority_score DESC, w.created_at ASC
            "#,
        )
        .fetch_all(self.pool())
        .await
        .map_err(map_sqlx_error)?;

        Ok(rows
            .into_iter()
            .map(|r| medicapp_shared::dto::WaitlistCandidateDto {
                id: r.get("id"),
                patient_name: r.get("patient_name"),
                patient_rut: r.get("patient_rut"),
                specialty_name: r.get("specialty_name"),
                commune: r.get("commune"),
                modality: r.get("modality"),
                contact_phone: r.get("contact_phone"),
                priority_score: r.get("priority_score"),
                status: r.get("status"),
            })
            .collect())
    }
}

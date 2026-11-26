use chrono::Utc;
use std::str::FromStr;
use std::sync::Arc;
use uuid::Uuid;

use medicapp_shared::{
    crypto::Aes256GcmCipher,
    dto::CreateArcoRequestDto,
    DomainError,
};

use crate::{
    entities::{
        arco::{ArcoRequest, ArcoRequestType},
        audit_log::AuditLog,
        user::UserRole,
    },
    ports::{
        AppointmentRepository, ArcoRepository, AuditLogRepository, ClinicalRecordRepository,
        PrescriptionRepository, UserRepository,
    },
};

/// Servicio de Portal ARCO+P y Portabilidad de Datos (Ley N° 21.719 Art. 16 — RF-10).
pub struct ArcoService {
    arco_repo: Arc<dyn ArcoRepository>,
    user_repo: Arc<dyn UserRepository>,
    appointment_repo: Arc<dyn AppointmentRepository>,
    clinical_repo: Arc<dyn ClinicalRecordRepository>,
    prescription_repo: Arc<dyn PrescriptionRepository>,
    audit_repo: Arc<dyn AuditLogRepository>,
    cipher: Arc<Aes256GcmCipher>,
}

impl ArcoService {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        arco_repo: Arc<dyn ArcoRepository>,
        user_repo: Arc<dyn UserRepository>,
        appointment_repo: Arc<dyn AppointmentRepository>,
        clinical_repo: Arc<dyn ClinicalRecordRepository>,
        prescription_repo: Arc<dyn PrescriptionRepository>,
        audit_repo: Arc<dyn AuditLogRepository>,
        cipher: Arc<Aes256GcmCipher>,
    ) -> Self {
        Self {
            arco_repo,
            user_repo,
            appointment_repo,
            clinical_repo,
            prescription_repo,
            audit_repo,
            cipher,
        }
    }

    pub async fn submit_request(
        &self,
        patient_id: Uuid,
        dto: CreateArcoRequestDto,
        client_ip: &str,
    ) -> Result<ArcoRequest, DomainError> {
        if dto.reason.trim().len() < 10 {
            return Err(DomainError::Validation(
                "Debe detallar el motivo de la solicitud ARCO+P (mínimo 10 caracteres)".into(),
            ));
        }
        let req_type = ArcoRequestType::from_str(&dto.request_type)?;
        let request = ArcoRequest::new(patient_id, req_type, dto.reason.trim().to_string());
        let saved = self.arco_repo.create(&request).await?;

        let audit = AuditLog::build(
            patient_id,
            "ARCO_REQUEST_CREATED",
            format!("arco_requests/{}", saved.id),
            client_ip,
            Some(serde_json::json!({
                "ticket_code": &saved.ticket_code,
                "request_type": saved.request_type.as_str(),
                "due_date": saved.due_date.to_string(),
            })),
        )?;
        let _ = self.audit_repo.append(&audit).await;

        Ok(saved)
    }

    pub async fn list_patient_requests(
        &self,
        patient_id: Uuid,
    ) -> Result<Vec<ArcoRequest>, DomainError> {
        self.arco_repo.list_by_patient(patient_id).await
    }

    /// Exporta el expediente completo del titular en JSON interoperable (derecho de Acceso/Portabilidad).
    pub async fn export_patient_dossier(
        &self,
        arco_id: Uuid,
        actor_user_id: Uuid,
        actor_role: UserRole,
        client_ip: &str,
    ) -> Result<serde_json::Value, DomainError> {
        let arco = self
            .arco_repo
            .find_by_id(arco_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Solicitud ARCO+P no encontrada".into()))?;

        if actor_role != UserRole::Admin && arco.patient_id != actor_user_id {
            return Err(DomainError::Forbidden(
                "Solo el titular o el Oficial de Protección de Datos (ADMIN) puede exportar este expediente"
                    .into(),
            ));
        }

        let user = self
            .user_repo
            .find_by_id(arco.patient_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Titular no encontrado".into()))?;

        let appointments = self.appointment_repo.list_by_patient(arco.patient_id).await?;
        let raw_records = self
            .clinical_repo
            .list_records_by_patient(arco.patient_id)
            .await?;

        let mut decrypted_records = Vec::with_capacity(raw_records.len());
        for mut rec in raw_records {
            if rec.anamnesis.starts_with('{') {
                rec.anamnesis = self.cipher.decrypt_string(&rec.anamnesis)?;
            }
            if let Some(ref phys) = rec.physical_exam {
                if phys.starts_with('{') {
                    rec.physical_exam = Some(self.cipher.decrypt_string(phys)?);
                }
            }
            if rec.indications.starts_with('{') {
                rec.indications = self.cipher.decrypt_string(&rec.indications)?;
            }
            decrypted_records.push(rec);
        }

        let prescriptions = self
            .prescription_repo
            .list_by_patient(arco.patient_id)
            .await?;

        let _ = self.arco_repo.mark_completed(arco.id, Utc::now()).await;

        let audit = AuditLog::build(
            actor_user_id,
            "ARCO_PORTABILITY_EXPORT",
            format!("arco_requests/{}", arco.id),
            client_ip,
            Some(serde_json::json!({
                "ticket_code": &arco.ticket_code,
                "records_count": decrypted_records.len(),
                "prescriptions_count": prescriptions.len(),
            })),
        )?;
        let _ = self.audit_repo.append(&audit).await;

        Ok(serde_json::json!({
            "law_reference": "Ley N° 21.719 (Chile) — Derecho de Acceso y Portabilidad",
            "ticket_code": arco.ticket_code,
            "exported_at": Utc::now().to_rfc3339(),
            "subject": user.to_profile_dto(),
            "appointments": appointments,
            "medical_records": decrypted_records,
            "prescriptions": prescriptions,
        }))
    }
}

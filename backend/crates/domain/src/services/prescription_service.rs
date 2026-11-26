use chrono::Utc;
use std::sync::Arc;
use uuid::Uuid;

use medicapp_shared::{
    crypto::canonical_json_sha256,
    dto::{CreatePrescriptionRequest, PrescriptionVerificationDto},
    DomainError,
};

use crate::{
    entities::{
        audit_log::AuditLog,
        prescription::{Prescription, PrescriptionStatus},
    },
    fhir::{serialize_medication_request_cl_core, FhirMedicationRequestInput},
    ports::{
        default_prescription_expiry, AuditLogRepository, ClinicalRecordRepository,
        DoctorRepository, FeaSignaturePort, PrescriptionRepository, UserRepository, WormStoragePort,
    },
};

/// Servicio de Prescripción Médica Electrónica con FEA (Ley 19.799 / D.S. 58 / RF-09).
pub struct PrescriptionService {
    prescription_repo: Arc<dyn PrescriptionRepository>,
    clinical_repo: Arc<dyn ClinicalRecordRepository>,
    doctor_repo: Arc<dyn DoctorRepository>,
    user_repo: Arc<dyn UserRepository>,
    fea_signer: Arc<dyn FeaSignaturePort>,
    worm_storage: Arc<dyn WormStoragePort>,
    audit_repo: Arc<dyn AuditLogRepository>,
    public_base_url: String,
}

impl PrescriptionService {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        prescription_repo: Arc<dyn PrescriptionRepository>,
        clinical_repo: Arc<dyn ClinicalRecordRepository>,
        doctor_repo: Arc<dyn DoctorRepository>,
        user_repo: Arc<dyn UserRepository>,
        fea_signer: Arc<dyn FeaSignaturePort>,
        worm_storage: Arc<dyn WormStoragePort>,
        audit_repo: Arc<dyn AuditLogRepository>,
        public_base_url: impl Into<String>,
    ) -> Self {
        Self {
            prescription_repo,
            clinical_repo,
            doctor_repo,
            user_repo,
            fea_signer,
            worm_storage,
            audit_repo,
            public_base_url: public_base_url.into(),
        }
    }

    /// Emite una receta electrónica DCI en formato HL7 FHIR R4 `MedicationRequest`,
    /// la firma con HSM FEA (PKCS#7), la custodia en WORM 15 años y genera su URL QR verificable.
    pub async fn issue_prescription(
        &self,
        actor_user_id: Uuid,
        req: CreatePrescriptionRequest,
        client_ip: &str,
    ) -> Result<Prescription, DomainError> {
        let provider = self
            .doctor_repo
            .find_by_user_id(actor_user_id)
            .await?
            .ok_or_else(|| {
                DomainError::Forbidden("Solo un médico RNPI acreditado puede emitir recetas".into())
            })?;

        let record = self
            .clinical_repo
            .find_record_by_id(req.record_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Ficha clínica asociada no encontrada".into()))?;

        if record.provider_id != provider.id {
            return Err(DomainError::Forbidden(
                "Solo el médico tratante de la ficha puede emitir prescripciones asociadas".into(),
            ));
        }

        let patient = self
            .user_repo
            .find_by_id(record.patient_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Paciente no encontrado".into()))?;

        if req.medication_name.trim().is_empty() || req.dci_code.trim().is_empty() {
            return Err(DomainError::Validation(
                "medication_name y dci_code (DCI) son obligatorios (D.S. 58/2020)".into(),
            ));
        }

        let prescription_id = Uuid::new_v4();
        let now = Utc::now();
        let valid_until = default_prescription_expiry(req.valid_days.unwrap_or(30));

        let fhir_bundle = serialize_medication_request_cl_core(&FhirMedicationRequestInput {
            prescription_id,
            record_id: record.id,
            patient_id: patient.id,
            patient_rut: patient.rut.clone(),
            provider_id: provider.id,
            provider_rnpi: provider.rnpi_registration.clone(),
            medication_name: req.medication_name.trim().to_string(),
            dci_code: req.dci_code.trim().to_string(),
            dosage_instructions: req.dosage_instructions.trim().to_string(),
            valid_until,
            authored_on: now,
        });

        let digest_hex = canonical_json_sha256(&fhir_bundle)?;
        let fea = self
            .fea_signer
            .sign_digest(&digest_hex, &provider.rnpi_registration, &req.fea_pin_otp)
            .await?;

        let validation_qr_url = format!(
            "{}/api/v1/prescriptions/verify/{}",
            self.public_base_url.trim_end_matches('/'),
            prescription_id
        );

        let worm_key = format!(
            "prescriptions/{}/{}.fea.json",
            now.format("%Y"),
            prescription_id
        );
        let worm_bytes = serde_json::to_vec(&serde_json::json!({
            "prescription_id": prescription_id,
            "fhir_bundle": &fhir_bundle,
            "digest_hex": &digest_hex,
            "fea_signature_b64": &fea.signature_b64,
            "fea_cert_serial": &fea.cert_serial,
        }))
        .map_err(|e| DomainError::Internal(format!("Error serializando receta WORM: {}", e)))?;

        let _ = self
            .worm_storage
            .put_immutable_object(&worm_key, worm_bytes, 15)
            .await?;

        let prescription = Prescription {
            id: prescription_id,
            record_id: record.id,
            medication_name: req.medication_name.trim().to_string(),
            dosage_instructions: req.dosage_instructions.trim().to_string(),
            fhir_bundle,
            fea_signature_b64: fea.signature_b64,
            fea_cert_serial: fea.cert_serial,
            validation_qr_url,
            valid_until,
            status: PrescriptionStatus::Active,
            created_at: now,
        };

        let persisted = self.prescription_repo.create(&prescription).await?;

        let audit = AuditLog::build(
            actor_user_id,
            "ISSUE_PRESCRIPTION_FEA",
            format!("prescriptions/{}", persisted.id),
            client_ip,
            Some(serde_json::json!({
                "medication_name": &persisted.medication_name,
                "fea_cert_serial": &persisted.fea_cert_serial,
                "valid_until": persisted.valid_until.to_string(),
            })),
        )?;
        let _ = self.audit_repo.append(&audit).await;

        Ok(persisted)
    }

    /// Validación pública por código QR en farmacias (UC-08): verifica vigencia, estado y firma PKCS#7.
    pub async fn verify_prescription(
        &self,
        prescription_id: Uuid,
    ) -> Result<PrescriptionVerificationDto, DomainError> {
        let rx = self
            .prescription_repo
            .find_by_id(prescription_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Receta electrónica no encontrada".into()))?;

        let digest_hex = canonical_json_sha256(&rx.fhir_bundle)?;
        let signature_valid = self
            .fea_signer
            .verify_signature(&digest_hex, &rx.fea_signature_b64)
            .await?;

        Ok(PrescriptionVerificationDto {
            id: rx.id,
            medication_name: rx.medication_name,
            dosage_instructions: rx.dosage_instructions,
            fea_cert_serial: rx.fea_cert_serial,
            valid_until: rx.valid_until,
            status: rx.status.as_str().to_string(),
            signature_valid,
        })
    }

    /// Marca la receta como `DISPENSED` previniendo doble dispensación farmacéutica.
    pub async fn dispense_prescription(
        &self,
        prescription_id: Uuid,
        actor_user_id: Uuid,
        client_ip: &str,
    ) -> Result<Prescription, DomainError> {
        let rx = self
            .prescription_repo
            .find_by_id(prescription_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Receta electrónica no encontrada".into()))?;

        rx.can_be_dispensed(Utc::now().date_naive())?;

        let updated = self
            .prescription_repo
            .update_status(prescription_id, PrescriptionStatus::Dispensed)
            .await?;

        let audit = AuditLog::build(
            actor_user_id,
            "DISPENSE_PRESCRIPTION",
            format!("prescriptions/{}", updated.id),
            client_ip,
            Some(serde_json::json!({ "status": "DISPENSED" })),
        )?;
        let _ = self.audit_repo.append(&audit).await;

        Ok(updated)
    }
}

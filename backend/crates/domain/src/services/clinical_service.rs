use chrono::Utc;
use std::sync::Arc;
use uuid::Uuid;

use medicapp_shared::{
    crypto::Aes256GcmCipher,
    dto::{CreateClinicalRecordRequest, CreateConsentRequest},
    DomainError,
};

use crate::{
    entities::{
        appointment::AppointmentStatus,
        audit_log::AuditLog,
        consent::InformedConsent,
        medical_record::MedicalRecord,
        user::UserRole,
    },
    fhir::serialize_clinical_bundle,
    ports::{
        AppointmentRepository, AuditLogRepository, ClinicalRecordRepository, DoctorRepository,
        FeaSignaturePort, UserRepository, WormStoragePort,
    },
};

/// Servicio de Ficha Clínica Digital Inmutable (D.S. 41 / Ley 20.584 / TC-02).
/// Orquesta consentimiento informado SHA-256, hash canónico, firma FEA CMS,
/// cifrado AES-256-GCM en reposo y custodia WORM a 15 años en MinIO.
pub struct ClinicalService {
    clinical_repo: Arc<dyn ClinicalRecordRepository>,
    appointment_repo: Arc<dyn AppointmentRepository>,
    doctor_repo: Arc<dyn DoctorRepository>,
    user_repo: Arc<dyn UserRepository>,
    worm_storage: Arc<dyn WormStoragePort>,
    fea_signer: Arc<dyn FeaSignaturePort>,
    audit_repo: Arc<dyn AuditLogRepository>,
    cipher: Arc<Aes256GcmCipher>,
}

impl ClinicalService {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        clinical_repo: Arc<dyn ClinicalRecordRepository>,
        appointment_repo: Arc<dyn AppointmentRepository>,
        doctor_repo: Arc<dyn DoctorRepository>,
        user_repo: Arc<dyn UserRepository>,
        worm_storage: Arc<dyn WormStoragePort>,
        fea_signer: Arc<dyn FeaSignaturePort>,
        audit_repo: Arc<dyn AuditLogRepository>,
        cipher: Arc<Aes256GcmCipher>,
    ) -> Self {
        Self {
            clinical_repo,
            appointment_repo,
            doctor_repo,
            user_repo,
            worm_storage,
            fea_signer,
            audit_repo,
            cipher,
        }
    }

    /// Registra consentimiento informado firmado electrónicamente con SHA-256 e IP del paciente (RF-08).
    pub async fn register_consent(
        &self,
        patient_id: Uuid,
        req: CreateConsentRequest,
        client_ip: &str,
        user_agent: Option<String>,
    ) -> Result<InformedConsent, DomainError> {
        let appointment_opt = self
            .appointment_repo
            .find_by_token_or_prefix(&req.appointment_id)
            .await?;

        let appointment = match appointment_opt {
            Some(app) => app,
            None => {
                let patient_apps = self.appointment_repo.list_by_patient(patient_id).await?;
                if let Some(recent) = patient_apps.into_iter().next() {
                    recent
                } else {
                    return Err(DomainError::NotFound(
                        "No se encontró una cita médica asociada a la sala o al paciente".into(),
                    ));
                }
            }
        };

        if appointment.patient_id != patient_id {
            return Err(DomainError::Forbidden(
                "Solo el paciente titular puede firmar el consentimiento de esta cita".into(),
            ));
        }

        let version = req
            .consent_version
            .unwrap_or_else(|| "v1.0-ley20584".to_string());
        let consent = InformedConsent::sign(
            appointment.id,
            patient_id,
            version,
            &req.consent_text,
            client_ip.to_string(),
            user_agent,
        );

        let saved = self.clinical_repo.save_consent(&consent).await?;

        let audit = AuditLog::build(
            patient_id,
            "SIGN_INFORMED_CONSENT",
            format!("informed_consents/{}", saved.id),
            client_ip,
            Some(serde_json::json!({
                "appointment_id": saved.appointment_id,
                "room_token": &req.appointment_id,
                "consent_text_hash": &saved.consent_text_hash,
            })),
        )?;
        let _ = self.audit_repo.append(&audit).await;

        Ok(saved)
    }

    /// Registra ficha clínica inmutable (TC-02):
    /// 1. Valida CIE-10 y autorización del facultativo.
    /// 2. Calcula `record_hash` SHA-256 canónico.
    /// 3. Firma el digest en formato CMS/PKCS#7 vía HSM FEA.
    /// 4. Cifra anamnesis/examen físico/indicaciones con AES-256-GCM (`enc_key_id`).
    /// 5. Archiva el sobre cifrado en MinIO WORM con retención Compliance 15 años (D.S. 41).
    /// 6. Persiste el registro inmutable en PostgreSQL y registra auditoría Ley 21.663.
    pub async fn create_clinical_record(
        &self,
        actor_user_id: Uuid,
        req: CreateClinicalRecordRequest,
        client_ip: &str,
    ) -> Result<MedicalRecord, DomainError> {
        let provider = self
            .doctor_repo
            .find_by_user_id(actor_user_id)
            .await?
            .ok_or_else(|| {
                DomainError::Forbidden(
                    "Solo un facultativo RNPI registrado puede emitir fichas clínicas".into(),
                )
            })?;

        let appointment = self
            .appointment_repo
            .find_by_id(req.appointment_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Cita médica no encontrada".into()))?;

        if appointment.provider_id != provider.id {
            return Err(DomainError::Forbidden(
                "El facultativo no corresponde al prestador asignado a esta cita".into(),
            ));
        }
        if appointment.patient_id != req.patient_id {
            return Err(DomainError::Validation(
                "El patient_id no coincide con el titular de la cita".into(),
            ));
        }

        let cie10 = MedicalRecord::validate_cie10_code(&req.cie10_code)?;
        let record_hash = MedicalRecord::compute_canonical_hash(
            req.appointment_id,
            req.patient_id,
            provider.id,
            &req.anamnesis,
            req.physical_exam.as_deref(),
            &cie10,
            &req.indications,
        )?;

        // Firma digital CMS/PKCS#7 del digest canónico
        let fea = self
            .fea_signer
            .sign_digest(&record_hash, &provider.rnpi_registration, "CLINICAL_SEAL")
            .await?;

        // Cifrado en reposo AES-256-GCM (sobre criptográfico con nonce + auth tag + enc_key_id)
        let encrypted_anamnesis = self.cipher.encrypt_string(&req.anamnesis)?;
        let encrypted_physical = match &req.physical_exam {
            Some(text) => Some(self.cipher.encrypt_string(text)?),
            None => None,
        };
        let encrypted_indications = self.cipher.encrypt_string(&req.indications)?;

        let record_id = Uuid::new_v4();
        let registered_at = Utc::now();

        let worm_payload = serde_json::json!({
            "record_id": record_id,
            "appointment_id": req.appointment_id,
            "patient_id": req.patient_id,
            "provider_id": provider.id,
            "cie10_code": &cie10,
            "record_hash": &record_hash,
            "signature_cert_serial": &fea.cert_serial,
            "enc_key_id": self.cipher.key_id(),
            "anamnesis_enc": &encrypted_anamnesis,
            "physical_exam_enc": &encrypted_physical,
            "indications_enc": &encrypted_indications,
            "registered_at": registered_at.to_rfc3339(),
        });
        let worm_bytes = serde_json::to_vec(&worm_payload)
            .map_err(|e| DomainError::Internal(format!("Error serializando objeto WORM: {}", e)))?;

        let object_key = format!(
            "clinical-records/{}/{}/{}.worm.json",
            registered_at.format("%Y"),
            req.patient_id,
            record_id
        );

        // Custodia legal WORM por 15 años (D.S. 41)
        let worm_meta = self
            .worm_storage
            .put_immutable_object(&object_key, worm_bytes, 15)
            .await?;

        let encrypted_record = MedicalRecord {
            id: record_id,
            appointment_id: req.appointment_id,
            patient_id: req.patient_id,
            provider_id: provider.id,
            anamnesis: encrypted_anamnesis,
            physical_exam: encrypted_physical,
            cie10_code: cie10,
            indications: encrypted_indications,
            record_hash,
            signature_cms: Some(fea.signature_cms),
            signature_cert_serial: Some(fea.cert_serial),
            worm_object_key: worm_meta.object_key,
            worm_object_version_id: worm_meta.version_id,
            enc_key_id: self.cipher.key_id().to_string(),
            registered_at,
        };

        let persisted = self.clinical_repo.create_record(&encrypted_record).await?;
        let _ = self
            .appointment_repo
            .update_status(req.appointment_id, AppointmentStatus::Completed)
            .await;

        let audit = AuditLog::build(
            actor_user_id,
            "CREATE_MEDICAL_RECORD",
            format!("medical_records/{}", persisted.id),
            client_ip,
            Some(serde_json::json!({
                "record_hash": &persisted.record_hash,
                "worm_object_key": &persisted.worm_object_key,
                "cie10_code": &persisted.cie10_code,
            })),
        )?;
        let _ = self.audit_repo.append(&audit).await;

        self.decrypt_record(persisted)
    }

    /// Recupera una ficha clínica descifrada aplicando control RBAC (solo titular, médico tratante o ADMIN)
    /// y dejando pista de auditoría inmutable (Ley 21.663 / RNF-05).
    pub async fn get_clinical_record(
        &self,
        record_id: Uuid,
        actor_user_id: Uuid,
        actor_role: UserRole,
        client_ip: &str,
    ) -> Result<MedicalRecord, DomainError> {
        let record = self
            .clinical_repo
            .find_record_by_id(record_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Ficha clínica no encontrada".into()))?;

        let authorized = match actor_role {
            UserRole::Admin | UserRole::Operator => true,
            UserRole::Receptionist => false,
            UserRole::Patient => record.patient_id == actor_user_id,
            UserRole::Doctor => {
                if let Some(provider) = self.doctor_repo.find_by_user_id(actor_user_id).await? {
                    record.provider_id == provider.id
                } else {
                    false
                }
            }
        };

        if !authorized {
            return Err(DomainError::Forbidden(
                "No cuenta con autorización legal (Ley 20.584) para acceder a esta ficha clínica"
                    .into(),
            ));
        }

        let audit = AuditLog::build(
            actor_user_id,
            "ACCESS_RECORD",
            format!("medical_records/{}", record.id),
            client_ip,
            Some(serde_json::json!({ "role": actor_role.as_str() })),
        )?;
        let _ = self.audit_repo.append(&audit).await;

        self.decrypt_record(record)
    }

    /// Exporta la ficha clínica en formato interoperable HL7 FHIR R4 (Bundle CL Core).
    pub async fn export_record_fhir(
        &self,
        record_id: Uuid,
        actor_user_id: Uuid,
        actor_role: UserRole,
        client_ip: &str,
    ) -> Result<serde_json::Value, DomainError> {
        let record = self
            .get_clinical_record(record_id, actor_user_id, actor_role, client_ip)
            .await?;

        let patient = self
            .user_repo
            .find_by_id(record.patient_id)
            .await?
            .ok_or_else(|| DomainError::NotFound("Paciente titular no encontrado".into()))?;

        Ok(serialize_clinical_bundle(&patient, &record))
    }

    fn decrypt_record(&self, mut record: MedicalRecord) -> Result<MedicalRecord, DomainError> {
        if record.anamnesis.starts_with('{') {
            record.anamnesis = self.cipher.decrypt_string(&record.anamnesis)?;
        }
        if let Some(ref phys) = record.physical_exam {
            if phys.starts_with('{') {
                record.physical_exam = Some(self.cipher.decrypt_string(phys)?);
            }
        }
        if record.indications.starts_with('{') {
            record.indications = self.cipher.decrypt_string(&record.indications)?;
        }
        Ok(record)
    }
}

use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use uuid::Uuid;

use crate::entities::{medical_record::MedicalRecord, user::User};

/// Perfil HL7 FHIR R4 Core Chile (CL Core — MINSAL / Ley 21.668).
pub const CL_CORE_PATIENT_PROFILE: &str = "https://hl7chile.cl/fhir/ig/clcore/StructureDefinition/CorePacienteCl";
pub const CL_CORE_ENCOUNTER_PROFILE: &str = "https://hl7chile.cl/fhir/ig/clcore/StructureDefinition/CoreEncuentroCl";
pub const CL_CORE_CONDITION_PROFILE: &str = "https://hl7chile.cl/fhir/ig/clcore/StructureDefinition/CoreDiagnosticoCl";
pub const CL_CORE_MEDICATION_REQUEST_PROFILE: &str = "https://hl7chile.cl/fhir/ig/clcore/StructureDefinition/CoreRecetaCl";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FhirMedicationRequestInput {
    pub prescription_id: Uuid,
    pub record_id: Uuid,
    pub patient_id: Uuid,
    pub patient_rut: String,
    pub provider_id: Uuid,
    pub provider_rnpi: String,
    pub medication_name: String,
    pub dci_code: String,
    pub dosage_instructions: String,
    pub valid_until: NaiveDate,
    pub authored_on: DateTime<Utc>,
}

/// Serializa un recurso HL7 FHIR R4 `Patient` conforme al perfil CL Core (identificador RUN/RUT).
pub fn serialize_patient_cl_core(user: &User) -> Value {
    json!({
        "resourceType": "Patient",
        "id": user.id.to_string(),
        "meta": {
            "profile": [CL_CORE_PATIENT_PROFILE]
        },
        "identifier": [
            {
                "use": "official",
                "system": "https://hl7chile.cl/fhir/ig/clcore/CodeSystem/CSIdentificador",
                "type": {
                    "coding": [{
                        "system": "https://hl7chile.cl/fhir/ig/clcore/CodeSystem/CSTipoIdentificador",
                        "code": "01",
                        "display": "RUN"
                    }]
                },
                "value": user.rut
            }
        ],
        "active": user.active,
        "name": [
            {
                "use": "official",
                "family": user.last_name,
                "given": [user.first_name]
            }
        ],
        "telecom": [
            {
                "system": "email",
                "value": user.email,
                "use": "home"
            }
        ]
    })
}

/// Serializa un recurso HL7 FHIR R4 `Encounter` para una teleconsulta ambulatoria.
pub fn serialize_encounter_cl_core(record: &MedicalRecord) -> Value {
    json!({
        "resourceType": "Encounter",
        "id": record.appointment_id.to_string(),
        "meta": {
            "profile": [CL_CORE_ENCOUNTER_PROFILE]
        },
        "status": "finished",
        "class": {
            "system": "http://terminology.hl7.org/CodeSystem/v3-ActCode",
            "code": "VR",
            "display": "virtual"
        },
        "subject": {
            "reference": format!("Patient/{}", record.patient_id)
        },
        "participant": [
            {
                "individual": {
                    "reference": format!("Practitioner/{}", record.provider_id)
                }
            }
        ],
        "period": {
            "start": record.registered_at.to_rfc3339()
        }
    })
}

/// Serializa un recurso HL7 FHIR R4 `Condition` codificado en CIE-10 (DEIS MINSAL).
pub fn serialize_condition_cl_core(record: &MedicalRecord) -> Value {
    json!({
        "resourceType": "Condition",
        "id": format!("cond-{}", record.id),
        "meta": {
            "profile": [CL_CORE_CONDITION_PROFILE]
        },
        "clinicalStatus": {
            "coding": [{
                "system": "http://terminology.hl7.org/CodeSystem/condition-clinical",
                "code": "active"
            }]
        },
        "code": {
            "coding": [{
                "system": "http://hl7.org/fhir/sid/icd-10",
                "code": record.cie10_code,
                "display": format!("Diagnóstico CIE-10 {}", record.cie10_code)
            }],
            "text": record.indications
        },
        "subject": {
            "reference": format!("Patient/{}", record.patient_id)
        },
        "encounter": {
            "reference": format!("Encounter/{}", record.appointment_id)
        },
        "recordedDate": record.registered_at.to_rfc3339()
    })
}

/// Serializa un Bundle HL7 FHIR R4 completo de atención clínica (Patient + Encounter + Condition).
pub fn serialize_clinical_bundle(patient: &User, record: &MedicalRecord) -> Value {
    let patient_res = serialize_patient_cl_core(patient);
    let encounter_res = serialize_encounter_cl_core(record);
    let condition_res = serialize_condition_cl_core(record);

    json!({
        "resourceType": "Bundle",
        "id": format!("bundle-record-{}", record.id),
        "type": "document",
        "timestamp": record.registered_at.to_rfc3339(),
        "entry": [
            {
                "fullUrl": format!("urn:uuid:{}", patient.id),
                "resource": patient_res
            },
            {
                "fullUrl": format!("urn:uuid:{}", record.appointment_id),
                "resource": encounter_res
            },
            {
                "fullUrl": format!("urn:uuid:{}", record.id),
                "resource": condition_res
            }
        ]
    })
}

/// Serializa un recurso HL7 FHIR R4 `MedicationRequest` (Receta Electrónica DCI — Ley 19.799 / D.S. 58).
pub fn serialize_medication_request_cl_core(input: &FhirMedicationRequestInput) -> Value {
    json!({
        "resourceType": "MedicationRequest",
        "id": input.prescription_id.to_string(),
        "meta": {
            "profile": [CL_CORE_MEDICATION_REQUEST_PROFILE]
        },
        "status": "active",
        "intent": "order",
        "medicationCodeableConcept": {
            "coding": [
                {
                    "system": "https://minsal.cl/fhir/CodeSystem/dci-vademecum",
                    "code": input.dci_code,
                    "display": input.medication_name
                }
            ],
            "text": input.medication_name
        },
        "subject": {
            "reference": format!("Patient/{}", input.patient_id),
            "identifier": {
                "system": "https://hl7chile.cl/fhir/ig/clcore/CodeSystem/CSIdentificador",
                "value": input.patient_rut
            }
        },
        "encounter": {
            "reference": format!("Encounter/{}", input.record_id)
        },
        "authoredOn": input.authored_on.to_rfc3339(),
        "requester": {
            "reference": format!("Practitioner/{}", input.provider_id),
            "identifier": {
                "system": "https://rnpi.superdesalud.gob.cl",
                "value": input.provider_rnpi
            }
        },
        "dosageInstruction": [
            {
                "text": input.dosage_instructions
            }
        ],
        "dispenseRequest": {
            "validityPeriod": {
                "start": input.authored_on.date_naive().to_string(),
                "end": input.valid_until.to_string()
            }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::entities::user::UserRole;

    #[test]
    fn serializes_cl_core_clinical_bundle_with_patient_encounter_and_condition() {
        let patient = User {
            id: Uuid::new_v4(),
            rut: "12345678-5".to_string(),
            first_name: "María".to_string(),
            last_name: "Pérez Soto".to_string(),
            email: "maria.perez@example.cl".to_string(),
            password_hash: "argon2id_stub".to_string(),
            role: UserRole::Patient,
            is_2fa_enabled: false,
            totp_secret: None,
            active: true,
            created_at: Utc::now(),
        };

        let record = MedicalRecord {
            id: Uuid::new_v4(),
            appointment_id: Uuid::new_v4(),
            patient_id: patient.id,
            provider_id: Uuid::new_v4(),
            anamnesis: "Cuadro respiratorio leve".to_string(),
            physical_exam: Some("Sin dificultad respiratoria".to_string()),
            cie10_code: "J06.9".to_string(),
            indications: "Reposo relativo e hidratación".to_string(),
            record_hash: "a".repeat(64),
            signature_cms: None,
            signature_cert_serial: None,
            worm_object_key: "records/test.enc".to_string(),
            worm_object_version_id: None,
            enc_key_id: "iachi-kek-v1".to_string(),
            registered_at: Utc::now(),
        };

        let bundle = serialize_clinical_bundle(&patient, &record);
        assert_eq!(bundle["resourceType"], "Bundle");
        assert_eq!(bundle["entry"].as_array().unwrap().len(), 3);
        assert_eq!(bundle["entry"][0]["resource"]["resourceType"], "Patient");
        assert_eq!(bundle["entry"][0]["resource"]["identifier"][0]["value"], "12345678-5");
        assert_eq!(bundle["entry"][1]["resource"]["resourceType"], "Encounter");
        assert_eq!(bundle["entry"][2]["resource"]["resourceType"], "Condition");
        assert_eq!(bundle["entry"][2]["resource"]["code"]["coding"][0]["code"], "J06.9");
    }

    #[test]
    fn serializes_cl_core_medication_request() {
        let input = FhirMedicationRequestInput {
            prescription_id: Uuid::new_v4(),
            record_id: Uuid::new_v4(),
            patient_id: Uuid::new_v4(),
            patient_rut: "12345678-5".to_string(),
            provider_id: Uuid::new_v4(),
            provider_rnpi: "RNPI-16-99881".to_string(),
            medication_name: "Paracetamol 500 mg".to_string(),
            dci_code: "DCI-N02BE01".to_string(),
            dosage_instructions: "1 comprimido cada 8 horas por 5 días".to_string(),
            valid_until: NaiveDate::from_ymd_opt(2026, 12, 31).unwrap(),
            authored_on: Utc::now(),
        };

        let mr = serialize_medication_request_cl_core(&input);
        assert_eq!(mr["resourceType"], "MedicationRequest");
        assert_eq!(mr["status"], "active");
        assert_eq!(mr["medicationCodeableConcept"]["coding"][0]["code"], "DCI-N02BE01");
        assert_eq!(mr["requester"]["identifier"]["value"], "RNPI-16-99881");
    }
}

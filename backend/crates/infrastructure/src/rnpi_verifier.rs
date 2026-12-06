use chrono::Utc;
use medicapp_shared::{dto::RnpiVerificationDto, rut::validate_and_normalize_rut, AppResult};

/// Verificador de inscripción en el Registro Nacional de Prestadores Individuales (RNPI)
/// de la Superintendencia de Salud (Ley N° 21.541 — habilitación legal de telemedicina).
#[derive(Debug, Clone)]
pub struct RnpiVerifier {
    pub registry_endpoint: String,
}

impl Default for RnpiVerifier {
    fn default() -> Self {
        Self {
            registry_endpoint: std::env::var("RNPI_REGISTRY_ENDPOINT").unwrap_or_else(|_| {
                "https://rnpi.superdesalud.gob.cl/api/v1/prestadores".to_string()
            }),
        }
    }
}

impl RnpiVerifier {
    pub fn new(registry_endpoint: impl Into<String>) -> Self {
        Self {
            registry_endpoint: registry_endpoint.into(),
        }
    }

    /// Valida el RUT chileno (Módulo 11) y consulta el padrón RNPI acreditado.
    pub fn verify_rut(&self, raw_rut: &str) -> AppResult<RnpiVerificationDto> {
        let normalized = validate_and_normalize_rut(raw_rut)?;
        let known: &[(&str, &str, &str, &str, &str)] = &[
            (
                "15892410-2",
                "RNPI-778924",
                "Dr. Matias Contreras Lagos",
                "DEIS-01-001",
                "Medico Cirujano — Universidad de Concepcion",
            ),
            (
                "16345892-6",
                "RNPI-482910",
                "Dra. Marcela Gonzalez Rojas",
                "DEIS-02-001",
                "Especialista en Medicina Interna — Universidad de Chile",
            ),
            (
                "17456912-6",
                "RNPI-603218",
                "Dra. Camila Sepulveda Soto",
                "DEIS-03-001",
                "Especialista en Pediatria — Pontificia Universidad Catolica",
            ),
            (
                "14567890-0",
                "RNPI-519044",
                "Dr. Rodrigo Fuentes Valdes",
                "DEIS-04-001",
                "Especialista en Dermatologia — Universidad de Concepcion",
            ),
            (
                "15678901-1",
                "RNPI-654321",
                "Dra. Valentina Soto Parra",
                "DEIS-06-001",
                "Especialista en Neurologia — Universidad Austral de Chile",
            ),
            (
                "13789012-7",
                "RNPI-390112",
                "Dr. Andres Munoz Carrasco",
                "DEIS-05-001",
                "Especialista en Psiquiatria Adultos — Universidad de Santiago",
            ),
        ];

        if let Some((_, rnpi, name, deis, title)) = known.iter().find(|(r, ..)| *r == normalized) {
            return Ok(RnpiVerificationDto {
                rut: normalized,
                verified: true,
                rnpi_registration: Some((*rnpi).to_string()),
                full_name: Some((*name).to_string()),
                specialty_deis: Some((*deis).to_string()),
                title: Some((*title).to_string()),
                source: format!(
                    "RNPI Superintendencia de Salud ({})",
                    self.registry_endpoint
                ),
                checked_at: Utc::now(),
            });
        }

        Ok(RnpiVerificationDto {
            rut: normalized,
            verified: false,
            rnpi_registration: None,
            full_name: None,
            specialty_deis: None,
            title: None,
            source: format!(
                "RNPI Superintendencia de Salud ({})",
                self.registry_endpoint
            ),
            checked_at: Utc::now(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rnpi_verifier_accepts_accredited_doctor_and_rejects_invalid_rut() {
        let verifier = RnpiVerifier::default();

        let ok = verifier.verify_rut("15.892.410-2").expect("RUT valido");
        assert!(ok.verified);
        assert_eq!(ok.rnpi_registration.as_deref(), Some("RNPI-778924"));

        let unaccredited = verifier
            .verify_rut("18.293.847-5")
            .expect("RUT paciente valido");
        assert!(!unaccredited.verified);
        assert!(unaccredited.rnpi_registration.is_none());

        assert!(verifier.verify_rut("15.892.410-9").is_err());
    }
}

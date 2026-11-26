use serde::{Deserialize, Serialize};
use std::fmt;

use crate::error::DomainError;

/// Rol Único Tributario (RUT) chileno validado algorítmicamente mediante Módulo 11.
/// Siempre se almacena en formato normalizado `NNNNNNNN-DV` (sin puntos, DV en mayúscula).
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Rut(String);

impl Rut {
    /// Parsea, normaliza y valida un RUT chileno aplicando el algoritmo Módulo 11.
    ///
    /// Acepta formatos con o sin puntos y guion (ej. `"12.345.678-5"`, `"12345678-k"`, `"77892410K"`).
    /// Devuelve el RUT normalizado (`"77892410-K"`).
    pub fn parse(raw: &str) -> Result<Self, DomainError> {
        let cleaned: String = raw
            .trim()
            .chars()
            .filter(|c| !c.is_whitespace() && *c != '.' && *c != '-')
            .map(|c| c.to_ascii_uppercase())
            .collect();

        if cleaned.len() < 8 || cleaned.len() > 9 {
            return Err(DomainError::InvalidRut(format!(
                "Longitud inválida de RUT: '{}'",
                raw
            )));
        }

        let (body, dv_str) = cleaned.split_at(cleaned.len() - 1);
        if !body.chars().all(|c| c.is_ascii_digit()) {
            return Err(DomainError::InvalidRut(format!(
                "El cuerpo del RUT debe contener solo dígitos: '{}'",
                raw
            )));
        }

        let provided_dv = dv_str
            .chars()
            .next()
            .ok_or_else(|| DomainError::InvalidRut("Dígito verificador ausente".into()))?;

        if !(provided_dv.is_ascii_digit() || provided_dv == 'K') {
            return Err(DomainError::InvalidRut(format!(
                "Dígito verificador inválido: '{}'",
                provided_dv
            )));
        }

        let expected_dv = compute_verification_digit(body)?;
        if provided_dv != expected_dv {
            return Err(DomainError::InvalidRut(format!(
                "Dígito verificador incorrecto para '{}': se esperaba '{}'",
                raw, expected_dv
            )));
        }

        Ok(Self(format!("{}-{}", body, expected_dv)))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }

    pub fn into_inner(self) -> String {
        self.0
    }
}

impl fmt::Display for Rut {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

/// Calcula el dígito verificador chileno (Módulo 11) sobre el cuerpo numérico del RUT.
pub fn compute_verification_digit(body: &str) -> Result<char, DomainError> {
    if body.len() < 7 || body.len() > 8 || !body.chars().all(|c| c.is_ascii_digit()) {
        return Err(DomainError::InvalidRut(format!(
            "Cuerpo numérico de RUT inválido: '{}'",
            body
        )));
    }

    let mut sum: u32 = 0;
    let mut multiplier: u32 = 2;

    for ch in body.chars().rev() {
        let digit = ch
            .to_digit(10)
            .ok_or_else(|| DomainError::InvalidRut("Dígito no numérico".into()))?;
        sum += digit * multiplier;
        multiplier = if multiplier == 7 { 2 } else { multiplier + 1 };
    }

    let remainder = 11 - (sum % 11);
    let dv = match remainder {
        11 => '0',
        10 => 'K',
        n => char::from_digit(n, 10)
            .ok_or_else(|| DomainError::InvalidRut("Error calculando DV".into()))?,
    };

    Ok(dv)
}

/// Función de conveniencia que valida y normaliza un RUT chileno.
pub fn validate_and_normalize_rut(raw: &str) -> Result<String, DomainError> {
    Rut::parse(raw).map(Rut::into_inner)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_standard_rut_with_dots_and_hyphen() {
        let rut = Rut::parse("12.345.678-5").expect("RUT válido");
        assert_eq!(rut.as_str(), "12345678-5");
    }

    #[test]
    fn validates_rut_ending_in_k_lowercase_and_uppercase() {
        // 11.111.111-1 es válido; 77.892.410 -> calculemos DV real para un RUT con K:
        // 15.678.901 -> probemos 20.000.004-K o verifiquemos con compute_verification_digit
        let dv_k = compute_verification_digit("12345673").unwrap();
        let raw_lower = format!("12.345.673-{}", dv_k.to_ascii_lowercase());
        let parsed = Rut::parse(&raw_lower).expect("RUT con DV calculado debe ser válido");
        assert_eq!(parsed.as_str(), format!("12345673-{}", dv_k));

        // Caso explícito con DV = 'K': 11.111.113 -> 3*2+1*3+1*4+1*5+1*6+1*7+1*2+1*3 = 36 -> 36%11=3 -> 8
        // Busquemos uno exacto con K: 76.086.428 -> 8*2+2*3+4*4+6*5+8*6+0*7+6*2+7*3 = 16+6+16+30+48+0+12+21 = 149 -> 149%11=6 -> 5
        // 10.000.001 -> 1*2+0+...+1*3=5 -> 6
        // 10.000.006 -> 6*2+1*3 = 15 -> 15%11=4 -> 7
        // 10.000.002 -> 2*2+1*3 = 7 -> 11-7=4
        // 10.000.000 -> 1*3 = 3 -> 8
        // 20.000.003 -> 3*2 + 2*3 = 12 -> 12%11=1 -> 11-1=10 -> 'K'!
        let rut_k = Rut::parse("20.000.003-k").expect("RUT con dígito K debe ser válido");
        assert_eq!(rut_k.as_str(), "20000003-K");

        let rut_k_no_dash = Rut::parse("20000003K").expect("RUT sin guion debe normalizarse");
        assert_eq!(rut_k_no_dash.as_str(), "20000003-K");
    }

    #[test]
    fn validates_rut_ending_in_zero() {
        // 10.000.004 -> 4*2 + 1*3 = 11 -> 11%11=0 -> 11-0=11 -> '0'
        let rut_zero = Rut::parse("10.000.004-0").expect("RUT con DV 0 debe ser válido");
        assert_eq!(rut_zero.as_str(), "10000004-0");
    }

    #[test]
    fn validates_seven_digit_rut() {
        // 9.000.002 -> 2*2 + 9*2 = 22 -> 22%11=0 -> '0'
        let rut_7 = Rut::parse("9.000.002-0").expect("RUT de 7 dígitos debe ser válido");
        assert_eq!(rut_7.as_str(), "9000002-0");
    }

    #[test]
    fn rejects_invalid_verification_digit() {
        let err = Rut::parse("12.345.678-9").unwrap_err();
        assert!(matches!(err, DomainError::InvalidRut(_)));
    }

    #[test]
    fn rejects_malformed_and_short_ruts() {
        assert!(Rut::parse("123-4").is_err());
        assert!(Rut::parse("1234567890-1").is_err());
        assert!(Rut::parse("12.34A.678-5").is_err());
        assert!(Rut::parse("12.345.678-X").is_err());
        assert!(Rut::parse("").is_err());
    }
}

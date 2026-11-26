use chrono::{DateTime, Datelike, Duration, NaiveDate, Utc, Weekday};
use serde::{Deserialize, Serialize};
use std::fmt;
use std::str::FromStr;
use uuid::Uuid;

use medicapp_shared::DomainError;

/// Derechos ARCO+P regulados por la Ley N° 21.719 sobre Protección de Datos Personales.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum ArcoRequestType {
    Access,
    Rectification,
    Cancellation,
    Opposition,
    Portability,
}

impl ArcoRequestType {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Access => "ACCESS",
            Self::Rectification => "RECTIFICATION",
            Self::Cancellation => "CANCELLATION",
            Self::Opposition => "OPPOSITION",
            Self::Portability => "PORTABILITY",
        }
    }
}

impl fmt::Display for ArcoRequestType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for ArcoRequestType {
    type Err = DomainError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim().to_ascii_uppercase().as_str() {
            "ACCESS" => Ok(Self::Access),
            "RECTIFICATION" => Ok(Self::Rectification),
            "CANCELLATION" => Ok(Self::Cancellation),
            "OPPOSITION" => Ok(Self::Opposition),
            "PORTABILITY" => Ok(Self::Portability),
            other => Err(DomainError::Validation(format!(
                "Tipo de solicitud ARCO+P inválido: '{}'",
                other
            ))),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum ArcoStatus {
    Open,
    InReview,
    Completed,
    Rejected,
}

impl ArcoStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Open => "OPEN",
            Self::InReview => "IN_REVIEW",
            Self::Completed => "COMPLETED",
            Self::Rejected => "REJECTED",
        }
    }
}

impl FromStr for ArcoStatus {
    type Err = DomainError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim().to_ascii_uppercase().as_str() {
            "OPEN" => Ok(Self::Open),
            "IN_REVIEW" => Ok(Self::InReview),
            "COMPLETED" => Ok(Self::Completed),
            "REJECTED" => Ok(Self::Rejected),
            other => Err(DomainError::Validation(format!(
                "Estado ARCO+P inválido: '{}'",
                other
            ))),
        }
    }
}

/// Solicitud formal ARCO+P con cálculo de plazo fatal estatutario de 15 días hábiles (Art. 16 Ley 21.719).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArcoRequest {
    pub id: Uuid,
    pub ticket_code: String,
    pub patient_id: Uuid,
    pub request_type: ArcoRequestType,
    pub status: ArcoStatus,
    pub reason: String,
    pub due_date: NaiveDate,
    pub resolved_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

/// Calcula el plazo fatal de `business_days` días hábiles (lunes a viernes) desde `start_date`.
/// Para Ley 21.719 Art. 16, el plazo legal es de 15 días hábiles.
pub fn add_business_days(start_date: NaiveDate, business_days: u32) -> NaiveDate {
    let mut current = start_date;
    let mut added = 0;
    while added < business_days {
        current += Duration::days(1);
        if !matches!(current.weekday(), Weekday::Sat | Weekday::Sun) {
            added += 1;
        }
    }
    current
}

impl ArcoRequest {
    pub fn new(patient_id: Uuid, request_type: ArcoRequestType, reason: String) -> Self {
        let now = Utc::now();
        let id = Uuid::new_v4();
        let short = id.simple().to_string()[..8].to_ascii_uppercase();
        let ticket_code = format!("ARCO-{}-{}", now.format("%Y%m%d"), short);
        let due_date = add_business_days(now.date_naive(), 15);

        Self {
            id,
            ticket_code,
            patient_id,
            request_type,
            status: ArcoStatus::Open,
            reason,
            due_date,
            resolved_at: None,
            created_at: now,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn calculates_15_business_days_excluding_weekends() {
        // Lunes 2 de noviembre de 2026 + 15 días hábiles = Lunes 23 de noviembre de 2026
        let start = NaiveDate::from_ymd_opt(2026, 11, 2).unwrap();
        let due = add_business_days(start, 15);
        assert_eq!(due, NaiveDate::from_ymd_opt(2026, 11, 23).unwrap());
    }
}

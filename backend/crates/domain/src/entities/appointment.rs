use chrono::{DateTime, Utc};
use rust_decimal::Decimal;
use serde::{Deserialize, Serialize};
use std::fmt;
use std::str::FromStr;
use uuid::Uuid;

use medicapp_shared::DomainError;

/// Estados del ciclo de vida de una cita médica (Tabla A.3 + Extensión Recepción Presencial).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "SCREAMING_SNAKE_CASE")]
pub enum AppointmentStatus {
    Reserved,
    Confirmed,
    CheckedIn,
    Cancelled,
    Completed,
    NoShow,
}

impl AppointmentStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Reserved => "RESERVED",
            Self::Confirmed => "CONFIRMED",
            Self::CheckedIn => "CHECKED_IN",
            Self::Cancelled => "CANCELLED",
            Self::Completed => "COMPLETED",
            Self::NoShow => "NO_SHOW",
        }
    }
}

impl fmt::Display for AppointmentStatus {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for AppointmentStatus {
    type Err = DomainError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim().to_ascii_uppercase().as_str() {
            "RESERVED" => Ok(Self::Reserved),
            "CONFIRMED" => Ok(Self::Confirmed),
            "CHECKED_IN" => Ok(Self::CheckedIn),
            "CANCELLED" => Ok(Self::Cancelled),
            "COMPLETED" => Ok(Self::Completed),
            "NO_SHOW" => Ok(Self::NoShow),
            other => Err(DomainError::Validation(format!(
                "Estado de cita inválido: '{}'",
                other
            ))),
        }
    }
}

/// Estados financieros del copago asociado a la cita (Tabla A.3).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "UPPERCASE")]
pub enum PaymentStatus {
    Pending,
    Paid,
    Refunded,
}

impl PaymentStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Pending => "PENDING",
            Self::Paid => "PAID",
            Self::Refunded => "REFUNDED",
        }
    }
}

impl fmt::Display for PaymentStatus {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for PaymentStatus {
    type Err = DomainError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim().to_ascii_uppercase().as_str() {
            "PENDING" => Ok(Self::Pending),
            "PAID" => Ok(Self::Paid),
            "REFUNDED" => Ok(Self::Refunded),
            other => Err(DomainError::Validation(format!(
                "Estado de pago inválido: '{}'",
                other
            ))),
        }
    }
}

/// Desglose financiero transaccional: 7% comisión IACHI SpA / 93% honorario líquido médico.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct FeeBreakdown {
    pub gross_amount: Decimal,
    pub platform_fee: Decimal,
    pub provider_net: Decimal,
}

/// Calcula la comisión de plataforma (7% IACHI SpA) y el honorario líquido médico (93%).
pub fn calculate_commission_split(copay_amount: Decimal) -> Result<FeeBreakdown, DomainError> {
    if copay_amount < Decimal::ZERO {
        return Err(DomainError::Validation(
            "El monto de copago no puede ser negativo".into(),
        ));
    }

    let fee_rate = Decimal::new(7, 2); // 0.07
    let platform_fee = (copay_amount * fee_rate).round_dp(2);
    let provider_net = (copay_amount - platform_fee).round_dp(2);

    Ok(FeeBreakdown {
        gross_amount: copay_amount.round_dp(2),
        platform_fee,
        provider_net,
    })
}

/// Agregado de cita médica con control atómico de concurrencia.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Appointment {
    pub id: Uuid,
    pub patient_id: Uuid,
    pub provider_id: Uuid,
    pub slot_start: DateTime<Utc>,
    pub slot_end: DateTime<Utc>,
    pub status: AppointmentStatus,
    pub payment_status: PaymentStatus,
    pub copay_amount: Decimal,
    pub platform_fee_amount: Decimal,
    pub provider_net_amount: Decimal,
    pub payment_reference: Option<String>,
    pub webrtc_room_token: Option<String>,
    pub created_at: DateTime<Utc>,
}

impl Appointment {
    pub fn new_reserved(
        patient_id: Uuid,
        provider_id: Uuid,
        slot_start: DateTime<Utc>,
        slot_end: DateTime<Utc>,
        copay_amount: Decimal,
        payment_reference: String,
    ) -> Result<Self, DomainError> {
        if slot_end <= slot_start {
            return Err(DomainError::Validation(
                "slot_end debe ser posterior a slot_start".into(),
            ));
        }

        let split = calculate_commission_split(copay_amount)?;

        Ok(Self {
            id: Uuid::new_v4(),
            patient_id,
            provider_id,
            slot_start,
            slot_end,
            status: AppointmentStatus::Reserved,
            payment_status: PaymentStatus::Pending,
            copay_amount: split.gross_amount,
            platform_fee_amount: split.platform_fee,
            provider_net_amount: split.provider_net,
            payment_reference: Some(payment_reference),
            webrtc_room_token: None,
            created_at: Utc::now(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_exact_7_93_commission_split() {
        let split = calculate_commission_split(Decimal::new(25000, 0)).unwrap();
        assert_eq!(split.gross_amount, Decimal::new(2500000, 2));
        assert_eq!(split.platform_fee, Decimal::new(175000, 2)); // $1.750 CLP (7%)
        assert_eq!(split.provider_net, Decimal::new(2325000, 2)); // $23.250 CLP (93%)
        assert_eq!(split.platform_fee + split.provider_net, split.gross_amount);
    }

    #[test]
    fn rejects_negative_copay() {
        assert!(calculate_commission_split(Decimal::new(-100, 0)).is_err());
    }
}

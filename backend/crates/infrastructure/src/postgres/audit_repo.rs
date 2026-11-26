use async_trait::async_trait;
use ipnetwork::IpNetwork;
use sqlx::{PgPool, Row};
use std::net::IpAddr;

use medicapp_domain::{entities::audit_log::AuditLog, ports::AuditLogRepository};
use medicapp_shared::DomainError;

use super::map_sqlx_error;

/// Repositorio inmutable de auditoría forense en PostgreSQL 15 (Ley N° 21.663).
/// Protegido por trigger `trg_audit_logs_immutable` que rechaza UPDATE/DELETE con `P0001`.
#[derive(Clone)]
pub struct PostgresAuditRepository {
    pool: PgPool,
}

impl PostgresAuditRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

#[async_trait]
impl AuditLogRepository for PostgresAuditRepository {
    async fn append(&self, log: &AuditLog) -> Result<(), DomainError> {
        let ip_addr = log
            .ip_address
            .parse::<IpAddr>()
            .unwrap_or(IpAddr::V4(std::net::Ipv4Addr::LOCALHOST));
        let ip_net = IpNetwork::from(ip_addr);

        sqlx::query(
            r#"
            INSERT INTO audit_logs (id, actor_user_id, action, resource_affected, ip_address, payload_delta, payload_hash, timestamp)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            "#,
        )
        .bind(log.id)
        .bind(log.actor_user_id)
        .bind(&log.action)
        .bind(&log.resource_affected)
        .bind(ip_net)
        .bind(&log.payload_delta)
        .bind(&log.payload_hash)
        .bind(log.timestamp)
        .execute(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        Ok(())
    }

    async fn list_recent(&self, limit: i64) -> Result<Vec<AuditLog>, DomainError> {
        let clamped = limit.clamp(1, 500);
        let rows = sqlx::query(
            r#"
            SELECT id, actor_user_id, action, resource_affected, ip_address, payload_delta, payload_hash, timestamp
            FROM audit_logs
            ORDER BY timestamp DESC
            LIMIT $1
            "#,
        )
        .bind(clamped)
        .fetch_all(&self.pool)
        .await
        .map_err(map_sqlx_error)?;

        rows.into_iter()
            .map(|r| {
                let ip_net: IpNetwork = r.try_get("ip_address").map_err(map_sqlx_error)?;
                Ok(AuditLog {
                    id: r.try_get("id").map_err(map_sqlx_error)?,
                    actor_user_id: r.try_get("actor_user_id").map_err(map_sqlx_error)?,
                    action: r.try_get("action").map_err(map_sqlx_error)?,
                    resource_affected: r.try_get("resource_affected").map_err(map_sqlx_error)?,
                    ip_address: ip_net.ip().to_string(),
                    payload_delta: r.try_get("payload_delta").map_err(map_sqlx_error)?,
                    payload_hash: r.try_get("payload_hash").map_err(map_sqlx_error)?,
                    timestamp: r.try_get("timestamp").map_err(map_sqlx_error)?,
                })
            })
            .collect()
    }
}

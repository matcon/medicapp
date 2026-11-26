use async_trait::async_trait;
use redis::aio::ConnectionManager;
use redis::Script;
use std::time::Duration;
use uuid::Uuid;

use medicapp_domain::ports::LockManager;
use medicapp_shared::DomainError;

/// Script atómico Lua para liberación condicionada (evita que un proceso libere el lock de otro).
const LUA_RELEASE_LOCK_SCRIPT: &str = r#"
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
"#;

/// Adaptador de Bloqueos Atómicos en Redis 7 (ADR-01).
/// Comando de adquisición: `SET lock:provider:{id}:slot:{ts} {client_id} NX PX 600000` (TTL 10 min).
#[derive(Clone)]
pub struct RedisLockAdapter {
    conn: ConnectionManager,
}

impl RedisLockAdapter {
    pub async fn connect(redis_url: &str) -> Result<Self, DomainError> {
        let client = redis::Client::open(redis_url)
            .map_err(|e| DomainError::Infrastructure(format!("URL Redis inválida: {}", e)))?;
        let conn = ConnectionManager::new(client)
            .await
            .map_err(|e| DomainError::Infrastructure(format!("Error conectando a Redis: {}", e)))?;
        Ok(Self { conn })
    }

    pub fn slot_lock_key(provider_id: Uuid, slot_timestamp: i64) -> String {
        format!("lock:provider:{}:slot:{}", provider_id, slot_timestamp)
    }

    pub async fn ping(&self) -> Result<(), DomainError> {
        let mut conn = self.conn.clone();
        let pong: String = redis::cmd("PING")
            .query_async(&mut conn)
            .await
            .map_err(|e| DomainError::Infrastructure(format!("Redis PING falló: {}", e)))?;
        if pong.eq_ignore_ascii_case("PONG") {
            Ok(())
        } else {
            Err(DomainError::Infrastructure(format!(
                "Respuesta inesperada de Redis PING: {}",
                pong
            )))
        }
    }
}

#[async_trait]
impl LockManager for RedisLockAdapter {
    async fn acquire_slot_lock(
        &self,
        provider_id: Uuid,
        slot_timestamp: i64,
        client_id: &str,
        ttl: Duration,
    ) -> Result<bool, DomainError> {
        let key = Self::slot_lock_key(provider_id, slot_timestamp);
        let ttl_ms = ttl.as_millis().max(1) as u64;
        let mut conn = self.conn.clone();

        // SET lock:provider:{id}:slot:{ts} {client_id} NX PX 600000
        let result: Option<String> = redis::cmd("SET")
            .arg(&key)
            .arg(client_id)
            .arg("NX")
            .arg("PX")
            .arg(ttl_ms)
            .query_async(&mut conn)
            .await
            .map_err(|e| {
                DomainError::Infrastructure(format!("Error adquiriendo lock en Redis: {}", e))
            })?;

        Ok(matches!(result.as_deref(), Some("OK")))
    }

    async fn release_slot_lock(
        &self,
        provider_id: Uuid,
        slot_timestamp: i64,
        client_id: &str,
    ) -> Result<bool, DomainError> {
        let key = Self::slot_lock_key(provider_id, slot_timestamp);
        let mut conn = self.conn.clone();
        let script = Script::new(LUA_RELEASE_LOCK_SCRIPT);

        let deleted: i32 = script
            .key(&key)
            .arg(client_id)
            .invoke_async(&mut conn)
            .await
            .map_err(|e| {
                DomainError::Infrastructure(format!(
                    "Error ejecutando script Lua de liberación de lock: {}",
                    e
                ))
            })?;

        Ok(deleted == 1)
    }

    async fn is_slot_locked(
        &self,
        provider_id: Uuid,
        slot_timestamp: i64,
    ) -> Result<bool, DomainError> {
        let key = Self::slot_lock_key(provider_id, slot_timestamp);
        let mut conn = self.conn.clone();
        let exists: i32 = redis::cmd("EXISTS")
            .arg(&key)
            .query_async(&mut conn)
            .await
            .map_err(|e| {
                DomainError::Infrastructure(format!("Error consultando lock en Redis: {}", e))
            })?;
        Ok(exists == 1)
    }
}

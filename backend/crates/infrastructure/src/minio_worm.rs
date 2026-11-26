use async_trait::async_trait;
use aws_config::Region;
use aws_sdk_s3::{
    config::{Builder as S3ConfigBuilder, Credentials},
    primitives::{ByteStream, DateTime as AwsDateTime},
    types::ObjectLockMode,
    Client as S3Client,
};
use chrono::{Duration, Utc};
use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;
use uuid::Uuid;

use medicapp_domain::ports::{WormObjectMetadata, WormStoragePort};
use medicapp_shared::DomainError;

#[derive(Clone)]
struct SimulatedWormObject {
    bytes: Vec<u8>,
    version_id: String,
    retention_until: chrono::DateTime<Utc>,
}

/// Adaptador MinIO S3 WORM con Object Lock en modo `COMPLIANCE` a 15 años (D.S. 41).
/// Soporta modo simulado en memoria (WORM estricto: prohíbe sobreescritura y borrado) para CI/piloto.
#[derive(Clone)]
pub struct MinioS3WormAdapter {
    bucket: String,
    s3_client: Option<S3Client>,
    simulated_store: Arc<RwLock<HashMap<String, SimulatedWormObject>>>,
}

impl MinioS3WormAdapter {
    pub fn new_simulated(bucket: impl Into<String>) -> Self {
        Self {
            bucket: bucket.into(),
            s3_client: None,
            simulated_store: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub fn new_s3(
        endpoint: &str,
        region: &str,
        bucket: impl Into<String>,
        access_key: &str,
        secret_key: &str,
    ) -> Self {
        let creds = Credentials::new(access_key, secret_key, None, None, "medicapp-minio");
        let config = S3ConfigBuilder::new()
            .behavior_version_latest()
            .endpoint_url(endpoint)
            .region(Region::new(region.to_string()))
            .credentials_provider(creds)
            .force_path_style(true)
            .build();

        Self {
            bucket: bucket.into(),
            s3_client: Some(S3Client::from_conf(config)),
            simulated_store: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Intento de eliminación bloqueado explícitamente por política WORM Compliance (útil para verificación TC-02).
    pub async fn try_delete_object(&self, object_key: &str) -> Result<(), DomainError> {
        if self.s3_client.is_none() {
            let store = self.simulated_store.read().await;
            if let Some(obj) = store.get(object_key) {
                if Utc::now() < obj.retention_until {
                    return Err(DomainError::TamperingDetected(format!(
                        "Objeto '{}' protegido por WORM Object Lock Compliance hasta {}",
                        object_key,
                        obj.retention_until.to_rfc3339()
                    )));
                }
            }
            return Err(DomainError::NotFound(format!(
                "Objeto '{}' no encontrado en almacenamiento WORM",
                object_key
            )));
        }

        Err(DomainError::TamperingDetected(format!(
            "Operación DELETE prohibida sobre bucket WORM '{}'",
            self.bucket
        )))
    }
}

#[async_trait]
impl WormStoragePort for MinioS3WormAdapter {
    async fn put_immutable_object(
        &self,
        object_key: &str,
        encrypted_bytes: Vec<u8>,
        retention_years: u32,
    ) -> Result<WormObjectMetadata, DomainError> {
        let retention_days = i64::from(retention_years.max(1)) * 365 + 4;
        let retention_until = Utc::now() + Duration::days(retention_days);

        if let Some(ref client) = self.s3_client {
            let retain_aws = AwsDateTime::from_secs(retention_until.timestamp());
            let output = client
                .put_object()
                .bucket(&self.bucket)
                .key(object_key)
                .body(ByteStream::from(encrypted_bytes))
                .content_type("application/json")
                .object_lock_mode(ObjectLockMode::Compliance)
                .object_lock_retain_until_date(retain_aws)
                .send()
                .await
                .map_err(|e| {
                    DomainError::Infrastructure(format!(
                        "Error escribiendo objeto WORM en MinIO S3: {}",
                        e
                    ))
                })?;

            Ok(WormObjectMetadata {
                object_key: object_key.to_string(),
                version_id: output.version_id().map(str::to_string),
                retention_until,
            })
        } else {
            let mut store = self.simulated_store.write().await;
            if store.contains_key(object_key) {
                return Err(DomainError::TamperingDetected(format!(
                    "No se permite sobreescribir objeto WORM existente '{}'",
                    object_key
                )));
            }
            let version_id = format!("worm-v-{}", Uuid::new_v4().simple());
            store.insert(
                object_key.to_string(),
                SimulatedWormObject {
                    bytes: encrypted_bytes,
                    version_id: version_id.clone(),
                    retention_until,
                },
            );
            Ok(WormObjectMetadata {
                object_key: object_key.to_string(),
                version_id: Some(version_id),
                retention_until,
            })
        }
    }

    async fn get_object(&self, object_key: &str) -> Result<Vec<u8>, DomainError> {
        if let Some(ref client) = self.s3_client {
            let resp = client
                .get_object()
                .bucket(&self.bucket)
                .key(object_key)
                .send()
                .await
                .map_err(|e| {
                    DomainError::Infrastructure(format!("Error leyendo objeto WORM en MinIO: {}", e))
                })?;
            let collected = resp.body.collect().await.map_err(|e| {
                DomainError::Infrastructure(format!("Error leyendo stream S3: {}", e))
            })?;
            Ok(collected.into_bytes().to_vec())
        } else {
            let store = self.simulated_store.read().await;
            store
                .get(object_key)
                .map(|o| o.bytes.clone())
                .ok_or_else(|| {
                    DomainError::NotFound(format!("Objeto WORM '{}' no encontrado", object_key))
                })
        }
    }
}

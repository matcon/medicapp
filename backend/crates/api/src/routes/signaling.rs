use std::{collections::HashMap, net::SocketAddr};

use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        ConnectInfo, Path, Query, State,
    },
    http::HeaderMap,
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use chrono::Utc;
use futures_util::{Sink, SinkExt, StreamExt};
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use tokio::sync::{broadcast, RwLock};
use uuid::Uuid;

use medicapp_domain::entities::{appointment::AppointmentStatus, user::UserRole};
use medicapp_shared::{
    dto::{IceServerDto, IceServersResponse},
    AppResult, DomainError,
};

use crate::{middleware::AuthUser, AppState};

type HmacSha256 = Hmac<Sha256>;

/// Capacidad del canal broadcast por sala para soportar SDP + ráfagas simultáneas de candidatos ICE y relay cifrado.
const SIGNALING_CHANNEL_CAPACITY: usize = 1024;

fn is_lan_ip(ip_str: &str) -> bool {
    if let Ok(ip) = ip_str.parse::<std::net::IpAddr>() {
        match ip {
            std::net::IpAddr::V4(v4) => v4.is_loopback() || v4.is_private() || v4.is_link_local(),
            std::net::IpAddr::V6(v6) => v6.is_loopback() || (v6.segments()[0] & 0xfe00) == 0xfc00,
        }
    } else {
        false
    }
}

fn extract_client_ip(headers: &HeaderMap, addr: &SocketAddr) -> String {
    if let Some(forwarded) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
        if let Some(first_ip) = forwarded.split(',').next().map(str::trim) {
            if !first_ip.is_empty() {
                return first_ip.to_string();
            }
        }
    }
    if let Some(real_ip) = headers.get("x-real-ip").and_then(|v| v.to_str().ok()) {
        let trimmed = real_ip.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    addr.ip().to_string()
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/ws/telemedicine/:room_token", get(ws_telemedicine_handler))
        .route(
            "/api/v1/telemedicine/:appointment_id/ice-servers",
            get(get_ice_servers),
        )
        .route(
            "/api/v1/telemedicine/connection-info",
            get(get_connection_info),
        )
}

#[derive(Debug, Serialize)]
struct ConnectionInfoResponse {
    client_ip: String,
    is_lan: bool,
}

async fn get_connection_info(
    headers: HeaderMap,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
) -> impl IntoResponse {
    let client_ip = extract_client_ip(&headers, &addr);
    let is_lan = is_lan_ip(&client_ip);
    Json(ConnectionInfoResponse { client_ip, is_lan })
}

#[derive(Debug, Deserialize)]
struct WsAuthQuery {
    token: Option<String>,
    role: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum SignalingEnvelope {
    WaitingRoomJoined {
        user_id: Uuid,
        role: String,
    },
    AdmitPatient {
        doctor_id: Uuid,
    },
    Offer {
        sdp: String,
        from: Uuid,
    },
    Answer {
        sdp: String,
        from: Uuid,
    },
    IceCandidate {
        candidate: serde_json::Value,
        from: Uuid,
    },
    PeerLeft {
        user_id: Uuid,
        role: String,
    },
    ChatMessage {
        id: String,
        sender_id: String,
        sender_name: String,
        role: String,
        text: String,
        timestamp: String,
    },
}

/// Servidor de señalización Tokio WebSockets integrado en el monolito Rust (ADR-01 / RF-04).
/// Orquesta sala de espera virtual, admisión médica e intercambio SDP/ICE para túnel P2P DTLS-SRTP,
/// además de chat efímero en memoria (retención cero por Ley 21.719 / secreto médico).
async fn ws_telemedicine_handler(
    ws: WebSocketUpgrade,
    Path(room_token): Path<String>,
    Query(query): Query<WsAuthQuery>,
    headers: HeaderMap,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    State(state): State<AppState>,
) -> impl IntoResponse {
    let client_ip = extract_client_ip(&headers, &addr);
    let (user_id, role) = if let Some(tok) = query.token.as_deref().filter(|t| !t.is_empty()) {
        if let Ok(claims) = state.jwt_service.verify_token(tok) {
            (claims.sub, claims.role)
        } else {
            (
                Uuid::new_v4(),
                query.role.unwrap_or_else(|| "PATIENT".to_string()),
            )
        }
    } else {
        (
            Uuid::new_v4(),
            query.role.unwrap_or_else(|| "PATIENT".to_string()),
        )
    };

    ws.on_upgrade(move |socket| {
        handle_signaling_socket(socket, state, room_token, user_id, role, client_ip)
    })
}

async fn relay_broadcast_to_ws<S>(mut rx: broadcast::Receiver<String>, mut ws_sender: S)
where
    S: Sink<Message> + Unpin,
{
    loop {
        match rx.recv().await {
            Ok(msg) => {
                if ws_sender.send(Message::Text(msg)).await.is_err() {
                    break;
                }
            }
            Err(broadcast::error::RecvError::Lagged(skipped)) => {
                tracing::warn!(
                    skipped,
                    "Canal de señalización WebRTC rezagado; omitiendo mensajes antiguos"
                );
                continue;
            }
            Err(broadcast::error::RecvError::Closed) => break,
        }
    }
}

async fn cleanup_room_if_empty(
    signaling_rooms: &RwLock<HashMap<String, broadcast::Sender<String>>>,
    room_token: &str,
    tx: &broadcast::Sender<String>,
) {
    let mut rooms = signaling_rooms.write().await;
    if let Some(current_tx) = rooms.get(room_token) {
        if current_tx.same_channel(tx) && current_tx.receiver_count() == 0 {
            rooms.remove(room_token);
        }
    }
}

async fn handle_signaling_socket(
    socket: WebSocket,
    state: AppState,
    room_token: String,
    user_id: Uuid,
    role: String,
    client_ip: String,
) {
    let tx = {
        let mut rooms = state.signaling_rooms.write().await;
        rooms
            .entry(room_token.clone())
            .or_insert_with(|| {
                let (tx, _rx) = broadcast::channel::<String>(SIGNALING_CHANNEL_CAPACITY);
                tx
            })
            .clone()
    };

    let rx = tx.subscribe();
    let (mut ws_sender, mut ws_receiver) = socket.split();

    // 1. Mensaje de bienvenida directo con la IP del cliente para aceleración WebRTC LAN
    let is_lan = is_lan_ip(&client_ip);
    let hello = serde_json::json!({
        "type": "signaling_hello",
        "client_ip": client_ip,
        "is_lan": is_lan,
        "server_time": Utc::now().to_rfc3339()
    });
    let _ = ws_sender.send(Message::Text(hello.to_string())).await;

    // 2. Anunciar ingreso a sala de espera / sala clínica con IP para negociación LAN
    let joined = serde_json::json!({
        "type": "waiting_room_joined",
        "user_id": user_id,
        "role": role.clone(),
        "client_ip": client_ip,
        "is_lan": is_lan
    });
    let _ = tx.send(joined.to_string());

    let mut send_task = tokio::spawn(relay_broadcast_to_ws(rx, ws_sender));

    let tx_in = tx.clone();
    let mut recv_task = tokio::spawn(async move {
        while let Some(Ok(msg)) = ws_receiver.next().await {
            match msg {
                Message::Text(text) => {
                    // Validar que el mensaje sea JSON estructurado antes de retransmitir SDP/ICE
                    if serde_json::from_str::<serde_json::Value>(&text).is_ok() {
                        let _ = tx_in.send(text);
                    }
                }
                Message::Close(_) => break,
                _ => {}
            }
        }
    });

    tokio::select! {
        _ = (&mut send_task) => {
            recv_task.abort();
            let _ = recv_task.await;
        }
        _ = (&mut recv_task) => {
            send_task.abort();
            let _ = send_task.await;
        }
    }

    if let Ok(left) = serde_json::to_string(&SignalingEnvelope::PeerLeft {
        user_id,
        role: role.clone(),
    }) {
        let _ = tx.send(left);
    }

    // Limpiar sala solo después de que send_task haya terminado y soltado su rx
    cleanup_room_if_empty(&state.signaling_rooms, &room_token, &tx).await;
}

/// Genera credenciales efímeras HMAC para Coturn STUN/TURN (UDP 49152–49500) asociadas a una cita confirmada.
async fn get_ice_servers(
    State(state): State<AppState>,
    auth: AuthUser,
    Path(appointment_id): Path<Uuid>,
) -> AppResult<Json<IceServersResponse>> {
    let appointment = state.appointment_service.get_by_id(appointment_id).await?;

    if !matches!(
        appointment.status,
        AppointmentStatus::Confirmed | AppointmentStatus::CheckedIn
    ) {
        return Err(DomainError::UnprocessableEntity(
            "La cita debe estar en estado CONFIRMED o CHECKED_IN para acceder a la sala de telemedicina".into(),
        ));
    }

    let is_participant = match auth.role {
        UserRole::Admin => true,
        UserRole::Receptionist | UserRole::Pharmacist => false,
        UserRole::Patient => appointment.patient_id == auth.user_id,
        UserRole::Doctor => {
            if let Some(provider) = state.doctor_repo.find_by_user_id(auth.user_id).await? {
                appointment.provider_id == provider.id
            } else {
                false
            }
        }
    };

    if !is_participant {
        return Err(DomainError::Forbidden(
            "No es participante autorizado de esta teleconsulta".into(),
        ));
    }

    let room_token = appointment
        .webrtc_room_token
        .unwrap_or_else(|| format!("room-{}", appointment.id.simple()));

    let expiry = Utc::now().timestamp() as u64 + state.coturn.credential_ttl_secs;
    let turn_username = format!("{}:{}", expiry, auth.user_id);

    let mut mac = HmacSha256::new_from_slice(state.coturn.shared_secret.as_bytes())
        .map_err(|e| DomainError::CryptoError(format!("Error clave Coturn: {}", e)))?;
    mac.update(turn_username.as_bytes());
    let turn_credential = BASE64.encode(mac.finalize().into_bytes());

    let ice_servers = vec![
        IceServerDto {
            urls: vec![state.coturn.stun_url.clone()],
            username: None,
            credential: None,
        },
        IceServerDto {
            urls: vec![state.coturn.turn_url.clone()],
            username: Some(turn_username),
            credential: Some(turn_credential),
        },
    ];

    Ok(Json(IceServersResponse {
        appointment_id: appointment.id,
        room_token,
        ttl_seconds: state.coturn.credential_ttl_secs,
        ice_servers,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::pin::Pin;
    use std::sync::{Arc, Mutex};
    use std::task::{Context, Poll};

    struct SharedMsgSink {
        sent: Arc<Mutex<Vec<String>>>,
    }

    impl Sink<Message> for SharedMsgSink {
        type Error = std::convert::Infallible;

        fn poll_ready(
            self: Pin<&mut Self>,
            _cx: &mut Context<'_>,
        ) -> Poll<Result<(), Self::Error>> {
            Poll::Ready(Ok(()))
        }

        fn start_send(self: Pin<&mut Self>, item: Message) -> Result<(), Self::Error> {
            if let Message::Text(txt) = item {
                self.sent.lock().expect("lock sent").push(txt);
            }
            Ok(())
        }

        fn poll_flush(
            self: Pin<&mut Self>,
            _cx: &mut Context<'_>,
        ) -> Poll<Result<(), Self::Error>> {
            Poll::Ready(Ok(()))
        }

        fn poll_close(
            self: Pin<&mut Self>,
            _cx: &mut Context<'_>,
        ) -> Poll<Result<(), Self::Error>> {
            Poll::Ready(Ok(()))
        }
    }

    #[test]
    fn signaling_channel_capacity_supports_1024_burst_messages() {
        assert_eq!(SIGNALING_CHANNEL_CAPACITY, 1024);
        let (tx, mut rx) = broadcast::channel::<String>(SIGNALING_CHANNEL_CAPACITY);
        for i in 0..SIGNALING_CHANNEL_CAPACITY {
            tx.send(format!("ice-{i}")).expect("send within capacity");
        }
        assert_eq!(rx.try_recv().unwrap(), "ice-0");
    }

    #[tokio::test]
    async fn relay_broadcast_survives_lagged_and_stops_on_closed() {
        let (tx, rx) = broadcast::channel::<String>(2);
        for i in 0..6 {
            let _ = tx.send(format!("ice-{i}"));
        }

        let sent = Arc::new(Mutex::new(Vec::new()));
        let handle = tokio::spawn(relay_broadcast_to_ws(
            rx,
            SharedMsgSink { sent: sent.clone() },
        ));

        tokio::task::yield_now().await;
        tx.send("ice-after-lag".to_string())
            .expect("send post-lag message");

        for _ in 0..20 {
            if sent
                .lock()
                .expect("lock sent")
                .iter()
                .any(|m| m == "ice-after-lag")
            {
                break;
            }
            tokio::time::sleep(std::time::Duration::from_millis(5)).await;
        }

        drop(tx);
        handle.await.expect("relay task exits cleanly on Closed");

        let delivered = sent.lock().expect("lock sent");
        assert!(
            delivered.iter().any(|m| m == "ice-after-lag"),
            "expected post-lag ICE candidate to be delivered, got {delivered:?}"
        );
    }

    #[tokio::test]
    async fn cleanup_room_after_aborting_and_awaiting_send_task() {
        let rooms = RwLock::new(HashMap::new());
        let (tx, _) = broadcast::channel::<String>(SIGNALING_CHANNEL_CAPACITY);
        rooms
            .write()
            .await
            .insert("room-test".to_string(), tx.clone());

        let rx_peer1 = tx.subscribe();
        let rx_peer2 = tx.subscribe();

        let sent = Arc::new(Mutex::new(Vec::new()));
        let send_task = tokio::spawn(relay_broadcast_to_ws(rx_peer1, SharedMsgSink { sent }));

        send_task.abort();
        let _ = send_task.await;

        assert_eq!(tx.receiver_count(), 1);
        cleanup_room_if_empty(&rooms, "room-test", &tx).await;
        assert!(rooms.read().await.contains_key("room-test"));

        drop(rx_peer2);
        assert_eq!(tx.receiver_count(), 0);
        cleanup_room_if_empty(&rooms, "room-test", &tx).await;
        assert!(!rooms.read().await.contains_key("room-test"));
    }
}

//! WebSocket broadcast hub. Holds open subscriber channels; `set_block`
//! pushes [`BlockSet`] events to every live connection.
//!
//! v0.1 only broadcasts block mutations. v0.2 will add player join/move/leave
//! on the same hub.

use std::sync::Arc;

use axum::extract::ws::{Message, WebSocket, WebSocketUpgrade};
use axum::extract::State;
use axum::response::IntoResponse;
use aetherforge_protocol::BlockSet;
use parking_lot::Mutex;
use tokio::sync::broadcast;

use crate::ServerState;

/// One event we can push to subscribers.
#[derive(Debug, Clone)]
pub enum Event {
    BlockSet(BlockSet),
}

impl Event {
    fn to_json(&self) -> String {
        match self {
            Event::BlockSet(b) => serde_json::json!({
                "t": "BlockSet",
                "x": b.x,
                "y": b.y,
                "z": b.z,
                "type": b.block_type,
            })
            .to_string(),
        }
    }
}

/// A fan-out hub connected to by zero or more [`WsHandle`]s.
#[derive(Clone)]
pub struct Hub {
    tx: broadcast::Sender<Event>,
    subscribers: Arc<Mutex<usize>>,
}

impl Hub {
    pub fn new(capacity: usize) -> Self {
        let (tx, _rx) = broadcast::channel(capacity);
        Self {
            tx,
            subscribers: Arc::new(Mutex::new(0)),
        }
    }

    pub fn broadcast_block_set(&self, ev: BlockSet) {
        let _ = self.tx.send(Event::BlockSet(ev));
    }

    fn subscribe(&self) -> (broadcast::Receiver<Event>, usize) {
        *self.subscribers.lock() += 1;
        (self.tx.subscribe(), 0)
    }

    fn release(&self) {
        let mut n = self.subscribers.lock();
        if *n > 0 {
            *n -= 1;
        }
    }
}

pub async fn ws_handler(
    State(st): State<Arc<ServerState>>,
    ws: WebSocketUpgrade,
) -> impl IntoResponse {
    let hub = st.ws.clone();
    ws.on_upgrade(move |socket| async move {
        let (mut rx, _id) = hub.subscribe();
        let local = hub.clone();
        run_socket(socket, &mut rx, local).await
    })
}

async fn run_socket(mut socket: WebSocket, rx: &mut broadcast::Receiver<Event>, hub: Hub) {
    loop {
        tokio::select! {
            res = rx.recv() => match res {
                Ok(ev) => {
                    if socket.send(Message::Text(ev.to_json())).await.is_err() {
                        break;
                    }
                }
                Err(broadcast::error::RecvError::Lagged(_)) => continue,
                Err(broadcast::error::RecvError::Closed) => break,
            },
            msg = socket.recv() => match msg {
                Some(Ok(Message::Close(_))) | None => break,
                Some(Ok(_)) => {}
                Some(Err(_)) => break,
            }
        }
    }
    hub.release();
}

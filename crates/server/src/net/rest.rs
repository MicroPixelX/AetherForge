//! REST endpoints: chunk fetch, block mutation, health.

use std::sync::Arc;

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use aetherforge_protocol::{
    BlockSet, BlockSetResult, ChunkDto, Health, CHUNK_VOLUME,
};

use crate::ServerState;

pub async fn get_chunk(
    State(st): State<Arc<ServerState>>,
    Path((cx, cz)): Path<(i32, i32)>,
) -> Result<Json<ChunkDto>, StatusCode> {
    let blocks = st.world.chunk_blocks(cx, cz);
    if blocks.len() != CHUNK_VOLUME {
        return Err(StatusCode::INTERNAL_SERVER_ERROR);
    }
    Ok(Json(ChunkDto { cx, cz, blocks }))
}

pub async fn set_block(
    State(st): State<Arc<ServerState>>,
    Json(req): Json<BlockSet>,
) -> Result<Json<BlockSetResult>, StatusCode> {
    if req.block_type > 9 {
        return Err(StatusCode::BAD_REQUEST);
    }
    let applied = req.clone();
    let ok = st.world.set_block(req.x, req.y, req.z, req.block_type);
    // Broadcast to any WS subscribers (no-op if none connected).
    st.ws.broadcast_block_set(applied.clone());
    Ok(Json(BlockSetResult { ok, applied }))
}

pub async fn health(State(st): State<Arc<ServerState>>) -> Json<Health> {
    let uptime_ms = st.start.elapsed().as_millis();
    let pid = std::process::id();
    Json(Health {
        ok: true,
        pid,
        uptime_ms,
        seed: st.world.seed(),
    })
}

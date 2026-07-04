//! Wire types shared between the Rust server and any future WASM/JS client.
//!
//! Block IDs **must** match `client/src/blocks.js`:
//!   0 air, 1 grass, 2 dirt, 3 stone, 4 log, 5 leaves,
//!   6 sand, 7 planks, 8 brick, 9 glass.

use serde::{Deserialize, Serialize};

pub const CHUNK_SIZE: usize = 16;
pub const CHUNK_HEIGHT: usize = 64;
pub const CHUNK_VOLUME: usize = CHUNK_SIZE * CHUNK_SIZE * CHUNK_HEIGHT;

pub const AIR: u8 = 0;
pub const GRASS: u8 = 1;
pub const DIRT: u8 = 2;
pub const STONE: u8 = 3;
pub const LOG: u8 = 4;
pub const LEAVES: u8 = 5;
pub const SAND: u8 = 6;
pub const PLANKS: u8 = 7;
pub const BRICK: u8 = 8;
pub const GLASS: u8 = 9;

/// Full chunk payload served by `GET /chunk/:cx/:cz`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChunkDto {
    pub cx: i32,
    pub cz: i32,
    /// RGBA texture-less block IDs, length [`CHUNK_VOLUME`].
    /// Serialized as a JSON array of numbers by default; the server may also
    /// emit a binary body via the `bin` field once the client supports it.
    pub blocks: Vec<u8>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BlockSet {
    pub x: i32,
    pub y: i32,
    pub z: i32,
    #[serde(rename = "type")]
    pub block_type: u8,
}

/// Response for `POST /block`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BlockSetResult {
    pub ok: bool,
    pub applied: BlockSet,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Health {
    pub ok: bool,
    pub pid: u32,
    pub uptime_ms: u128,
    pub seed: u64,
}

/// Deserialize a seed from hex (`0x...`) or decimal.
pub fn parse_seed(s: &str) -> Result<u64, std::num::ParseIntError> {
    let s = s.trim();
    if let Some(rest) = s.strip_prefix("0x").or_else(|| s.strip_prefix("0X")) {
        u64::from_str_radix(rest, 16)
    } else {
        s.parse::<u64>()
    }
}

#[derive(Debug, thiserror::Error)]
pub enum ProtoError {
    #[error("out of chunk range")]
    OutOfRange,
    #[error("invalid block id {0}")]
    InvalidBlock(u8),
}

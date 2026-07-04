//! Thread-safe chunk store with lazy generation from a deterministic seed.

use std::sync::Arc;

use dashmap::DashMap;

use aetherforge_protocol::{CHUNK_HEIGHT, CHUNK_SIZE};

use crate::world::chunk::Chunk;
use crate::world::gen;
use crate::world::noise::TerrainNoise;

pub struct World {
    seed: u64,
    noise: TerrainNoise,
    chunks: DashMap<(i32, i32), Arc<parking_lot::RwLock<Chunk>>>,
}

impl World {
    pub fn new(seed: u64) -> Self {
        Self {
            seed,
            noise: TerrainNoise::new(seed as u32),
            chunks: DashMap::new(),
        }
    }

    pub fn seed(&self) -> u64 {
        self.seed
    }

    /// Fetch a chunk, generating it lazily under a write lock.
    pub fn chunk(&self, cx: i32, cz: i32) -> Arc<parking_lot::RwLock<Chunk>> {
        // Fast path: already present.
        if let Some(slot) = self.chunks.get(&(cx, cz)) {
            return Arc::clone(&slot);
        }
        // Slow path: insert empty then generate under its own lock.
        let empty = Arc::new(parking_lot::RwLock::new(Chunk::empty(cx, cz)));
        match self.chunks.entry((cx, cz)) {
            dashmap::mapref::entry::Entry::Occupied(o) => Arc::clone(o.get()),
            dashmap::mapref::entry::Entry::Vacant(v) => {
                v.insert(Arc::clone(&empty));
                {
                    let mut guard = empty.write();
                    gen::generate(&mut guard, &self.noise);
                }
                empty
            }
        }
    }

    /// Snapshot a chunk's blocks as a `Vec<u8>` for serialization.
    pub fn chunk_blocks(&self, cx: i32, cz: i32) -> Vec<u8> {
        let chunk = self.chunk(cx, cz);
        let guard = chunk.read();
        guard.as_slice().to_vec()
    }

    /// Look up a single global block; generates the containing chunk if needed
    /// so neighbor lookups during mesh building remain correct.
    pub fn get_block(&self, wx: i32, wy: i32, wz: i32) -> u8 {
        if wy < 0 || wy >= CHUNK_HEIGHT as i32 {
            return 0;
        }
        let cx = wx.div_euclid(CHUNK_SIZE as i32);
        let cz = wz.div_euclid(CHUNK_SIZE as i32);
        let lx = wx.rem_euclid(CHUNK_SIZE as i32) as usize;
        let lz = wz.rem_euclid(CHUNK_SIZE as i32) as usize;
        let ly = wy as usize;
        let chunk = self.chunk(cx, cz);
        let guard = chunk.read();
        guard.get(lx, ly, lz)
    }

    /// Set a global block. Generates the chunk if needed.
    pub fn set_block(&self, wx: i32, wy: i32, wz: i32, block: u8) -> bool {
        if wy < 0 || wy >= CHUNK_HEIGHT as i32 {
            return false;
        }
        let cx = wx.div_euclid(CHUNK_SIZE as i32);
        let cz = wz.div_euclid(CHUNK_SIZE as i32);
        let lx = wx.rem_euclid(CHUNK_SIZE as i32) as usize;
        let lz = wz.rem_euclid(CHUNK_SIZE as i32) as usize;
        let ly = wy as usize;
        let chunk = self.chunk(cx, cz);
        chunk.write().set(lx, ly, lz, block);
        true
    }

    /// Number of currently generated chunks (for `/health`).
    pub fn loaded_chunks(&self) -> usize {
        self.chunks.len()
    }
}

//! A single chunk: 16×16×64 `u8` block array.

use aetherforge_protocol::{CHUNK_HEIGHT, CHUNK_SIZE, CHUNK_VOLUME};

#[derive(Debug, Clone)]
pub struct Chunk {
    pub cx: i32,
    pub cz: i32,
    pub blocks: Box<[u8; CHUNK_VOLUME]>,
}

impl Chunk {
    pub fn empty(cx: i32, cz: i32) -> Self {
        Self {
            cx,
            cz,
            blocks: Box::new([0u8; CHUNK_VOLUME]),
        }
    }

    #[inline]
    pub fn index(lx: usize, ly: usize, lz: usize) -> usize {
        debug_assert!(lx < CHUNK_SIZE && ly < CHUNK_HEIGHT && lz < CHUNK_SIZE);
        ly * CHUNK_SIZE * CHUNK_SIZE + lz * CHUNK_SIZE + lx
    }

    #[inline]
    pub fn get(&self, lx: usize, ly: usize, lz: usize) -> u8 {
        if ly >= CHUNK_HEIGHT || lx >= CHUNK_SIZE || lz >= CHUNK_SIZE {
            return 0;
        }
        self.blocks[Self::index(lx, ly, lz)]
    }

    #[inline]
    pub fn set(&mut self, lx: usize, ly: usize, lz: usize, block: u8) {
        if ly >= CHUNK_HEIGHT || lx >= CHUNK_SIZE || lz >= CHUNK_SIZE {
            return;
        }
        self.blocks[Self::index(lx, ly, lz)] = block;
    }

    pub fn as_slice(&self) -> &[u8; CHUNK_VOLUME] {
        &self.blocks
    }
}

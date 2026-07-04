//! Deterministic chunk generation. Ported from `client/src/world.js` so block
//! IDs and terrain shape match what the existing three.js mesh builder expects.

use aetherforge_protocol::{
    CHUNK_HEIGHT, CHUNK_SIZE, AIR, DIRT, GRASS, LEAVES, LOG, SAND, STONE,
};

use crate::world::chunk::Chunk;
use crate::world::noise::TerrainNoise;

pub fn generate(chunk: &mut Chunk, noise: &TerrainNoise) {
    let world_x = chunk.cx * CHUNK_SIZE as i32;
    let world_z = chunk.cz * CHUNK_SIZE as i32;

    for lx in 0..CHUNK_SIZE {
        for lz in 0..CHUNK_SIZE {
            let wx = world_x + lx as i32;
            let wz = world_z + lz as i32;
            let height = noise.height(wx, wz);

            for ly in 0..CHUNK_HEIGHT {
                let wy = ly as i32;
                let mut block: u8 = AIR;

                if wy < height - 4 {
                    block = STONE;
                } else if wy < height - 2 {
                    block = DIRT;
                } else if wy < height - 1 {
                    block = DIRT;
                } else if wy < height {
                    block = if wy > 18 { GRASS } else { SAND };
                } else if wy <= 16 {
                    block = STONE;
                }

                if wy >= height
                    && wy < height + 1
                    && block != AIR
                    && noise.column_rand(wx, wz, 7) < 0.04
                {
                    // trunk (logs straight up 4 from this block)
                    for ty in 1..=4u32 {
                        let trunk_y = ly + ty as usize;
                        if trunk_y < CHUNK_HEIGHT {
                            chunk.set(lx, trunk_y, lz, LOG);
                        }
                    }
                    // canopy
                    for dy in -1i32..=1 {
                        for dx in -2i32..=2 {
                            for dz in -2i32..=2 {
                                if dx == 0 && dz == 0 && dy > -1 {
                                    continue;
                                }
                                if dx.abs() == 2 && dz.abs() == 2 {
                                    continue;
                                }
                                let tx = lx as i32 + dx;
                                let tz = lz as i32 + dz;
                                let ty_y = (ly as i32 + 4) + dy;
                                if tx >= 0
                                    && (tx as usize) < CHUNK_SIZE
                                    && tz >= 0
                                    && (tz as usize) < CHUNK_SIZE
                                    && ty_y >= 0
                                    && (ty_y as usize) < CHUNK_HEIGHT
                                {
                                    chunk.set(
                                        tx as usize,
                                        ty_y as usize,
                                        tz as usize,
                                        LEAVES,
                                    );
                                }
                            }
                        }
                    }
                }

                chunk.set(lx, ly, lz, block);
            }
        }
    }
}

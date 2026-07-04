//! Deterministic seeded 2D terrain height using fractal Perlin noise (`noise` crate).
//!
//! Mirrors the JS client's `[6 + h*22]` height range (see `client/src/world.js`)
//! while being seed-controlled and reproducible.

use noise::{NoiseFn, Perlin};

pub struct TerrainNoise {
    perlin: Perlin,
}

impl TerrainNoise {
    pub fn new(seed: u32) -> Self {
        let perlin = Perlin::new(seed);
        Self { perlin }
    }

    /// Height in blocks at `(wx, wz)`. Result in roughly `[6, 28]`.
    pub fn height(&self, wx: i32, wz: i32) -> i32 {
        // 4-octave fBm normalized to 0..1, then scaled by ~22 plus base 6,
        // matching the client's `getTerrainHeight`.
        let mut h = 0.0f64;
        let mut amp = 1.0f64;
        let mut freq = 0.005f64;
        let mut max = 0.0f64;

        for _ in 0..4 {
            h += self.perlin.get([wx as f64 * freq, wz as f64 * freq]) * amp;
            max += amp;
            amp *= 0.5;
            freq *= 2.0;
        }

        // Perlin returns ~[-1,1]; shift to [0,1].
        let h = (h / max + 1.0) * 0.5;
        let h = h.clamp(0.0, 1.0);
        (6.0 + h * 22.0).floor() as i32
    }

    /// Per-column pseudo-random hash in `[0, 1)`, used by tree placement so it
    /// stays deterministic per (seed-derived) column without extra noise lookups.
    pub fn column_rand(&self, wx: i32, wz: i32, salt: u32) -> f64 {
        // Mix in the perlin seed by reusing one more noise evaluation.
        let n = self.perlin.get([
            (wx as f64) * 0.7 + salt as f64,
            (wz as f64) * 0.7 + 11.3,
        ]);
        ((n + 1.0) * 0.5).clamp(0.0, 0.999999)
    }
}

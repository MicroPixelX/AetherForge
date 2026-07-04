//! World subsystem: chunks, seeded terrain noise, deterministic generation,
//! and a thread-safe [`World`] map.

pub mod chunk;
pub mod gen;
pub mod noise;
pub mod world;

pub use world::World;

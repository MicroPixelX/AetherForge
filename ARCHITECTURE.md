# AetherForge — Architecture

A voxel game inspired by Minecraft. **Single-player-first** with a Rust
authoritative server and a three.js web client, designed so multiplayer can be
layered on later with minimal changes.

## Design goals

- **Authoritative Rust server** owns world state, terrain generation, block
  mutations, and (later) physics and entity sync.
- **three.js client** renders the world and drives input/look. It treats the
  server as the source of truth and *applies* server state.
- **Single binary to run locally**: `cargo run` starts the Rust server, which
  also statically serves the built `client/dist` web bundle over HTTP. One
  process, one port.
- **Termux-friendly dev loop**: code on a phone, but heavy builds (server
  release, client `vite build`) happen on a real machine — see
  [SETUP.md](./SETUP.md).

## Tech stack

| Layer        | Choice                                   | Why                                             |
|--------------|------------------------------------------|-------------------------------------------------|
| Server lang  | Rust (edition 2021)                       | Safety, perf, easy WASM target later            |
| HTTP/WS      | `axum` 0.7 + `tokio`                      | Mature, ergonomic, tower middleware             |
| World gen    | `noise` crate (Perlin/Simplex)           | Deterministic, seed-based                       |
| Serialization| `serde` + `serde_json`, `bincode` for WS  | JSON for REST, compact binary for chunk stream  |
| Frontend     | three.js (already prototyped)            | Mature, voxel ecosystem, stable on mobile       |
| Bundler      | Vite 5                                    | Fast HMR, the existing scaffold uses it         |
| Frontend net | native `fetch` + `WebSocket`              | No extra deps                                                   |

## Repository layout

```
aetherforge/
├── Cargo.toml                 # workspace
├── Cargo.lock
├── ARCHITECTURE.md
├── SETUP.md
├── README.md
├── crates/
│   ├── protocol/              # shared serde types used by server and (later) WASM client
│   │   ├── Cargo.toml
│   │   └── src/lib.rs
│   └── server/
│       ├── Cargo.toml
│       └── src/
│           ├── main.rs        # axum router, static file serving, WS upgrade
│           ├── world/
│           │   ├── mod.rs
│           │   ├── chunk.rs   # 16x16x64 Chunk, paletted storage later
│           │   ├── noise.rs   # seeded terrain height
│           │   ├── world.rs  # ChunkMap, get/set block, neighbor culling
│           │   └── gen.rs     # block fill rules (stone/dirt/grass/sand/trees)
│           ├── net/
│           │   ├── mod.rs
│           │   ├── rest.rs    # GET /chunk/:cx/:cz, POST /block
│           │   └── ws.rs      # subscription channel for live block updates
│           └── config.rs
├── client/                    # three.js + Vite (moved from repo root)
│   ├── package.json
│   ├── vite.config.js
│   ├── index.html
│   ├── style.css
│   └── src/
│       ├── main.js
│       ├── world.js           # refactored to fetch from server
│       ├── net.js             # NEW: chunk fetch + WS subscription
│       ├── blocks.js
│       ├── player.js
│       ├── textures.js
│       └── lobby.js
└── target/                    # gitignored
```

## Why keep three.js (not babylon.js)

- The existing prototype is already three.js and works (lobby, textures,
  terrain, first-person player, block building).
- Babylon.js would require rewriting all of `world.js`/`blocks.js`/`player.js`
  from scratch, doubling the surface area for bugs while learning a new API.
- For a Minecraft-style voxel renderer there is no meaningful feature babylon
  offers that three lacks; three also has more voxel-specific tutorials.

**If you later want babylon.js, swap `client/` wholesale — the Rust server is
renderer-agnostic by design.**

## Protocol

### REST

| Method | Path                  | Body / Query        | Returns                       |
|--------|-----------------------|---------------------|-------------------------------|
| GET    | `/chunk/:cx/:cz`      | —                   | `{cx,cz,blocks:u8[16384]}`    |
| POST   | `/block`              | `{x,y,z,type}`      | `{ok:true}`                   |
| GET    | `/health`             | —                   | `{ok:true,pid,uptime_ms}`     |

Chunk size constant: `CHUNK_SIZE_XZ=16`, `CHUNK_HEIGHT=64` →
`16*16*64 = 16384` bytes per chunk payload (later: palette RLE compression).

### WebSocket (later — multiplayer)

`ws://host/ws` — framed JSON messages:

```jsonc
{ "t": "Subscribe",   "x": 0, "z": 0 }   // client asks for chunk region
{ "t": "Chunk",        "cx":0,"cz":0,"bin":"<base64>" }
{ "t": "BlockSet",     "x":12,"y":5,"z":8,"type":1 }
{ "t": "PlayerJoin",   "id":"...","pos":[0,40,0] }
{ "t": "PlayerMove",   "id":"...","pos":[..],"rot":[..] }
{ "t": "PlayerLeave",  "id":"..." }
```

The wire types live in `crates/protocol` and are shared between server and any
future WASM client.

## World model

- **Chunk**: 16×16×64 `u8` block array; `0 = air`. Block IDs match the ones
  already in `client/src/blocks.js` (grass=1 … glass=9) so the client renders
  server data with **no ID translation**.
- **World**: `DashMap<(i32,i32), Arc<Chunk>>`. Generated lazily on first
  request. Mutations rebuild neighbor chunk meshes on the **client** only —
  the server merely stores the data and relays `BlockSet` events.
- **Seed**: world seed is a `u64` fixed at server startup via env `AETHERFORGE_SEED`.
- **Determinism**: the same seed + chunk coords produces the same blocks on
  the server and (eventually) in a WASM port, so the client can predict and
  the server merely validates.

## Rendering pipeline (client)

1. On `startGame`, client opens `GET /health` to confirm server.
2. Player loop requests chunks in a radius around the player from the server
   (`GET /chunk/:cx/:cz`), caches results in `client/src/world.js`.
3. Client builds meshes exactly as today (greedy meshing later).
4. Block placement/destruction: optimistically update the local mesh, then
   `POST /block`; server reconciles and (later) broadcasts via WS.

## Termux constraints

- No GPU → no `cargo run` with a window; server is headless so this is fine.
- `rustup target add aarch64-linux-android` is **not** needed — we use the
  host `aarch64-unknown-linux-gnu` toolchain Termux ships.
- The **client** (`npm run dev` / `cargo run`) needs a real desktop for any
  visual testing. Run Vite on a laptop or use the device browser pointed at a
  machine that runs the Rust server.
- See [SETUP.md](./SETUP.md) for the exact commands and the broken-system-npm
  workaround.

## Roadmap

- **v0.1** (this scaffold): server generates chunks from a seed and serves
  them via REST; client fetches instead of generating locally.
- **v0.2**: WebSocket live updates so a second browser tab sees block edits.
- **v0.3**: server-side player state + movement validation.
- **v0.4**: multiplayer with multiple clients, named players, chat.
- **v1.0**: persistence (saved chunks), day/night, inventory server authority.

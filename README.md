# AetherForge

A voxel game inspired by Minecraft, backed by a **Rust authority server** and rendered in **three.js**.

- single-player first: play locally with no login, no external services
- the server generates deterministic terrain from a seed
- the client fetches chunk data over REST / WebSockets
- multiplayer-ready architecture (WS subscription, state-on-server)

## Quick start (desktop / server machine)

```bash
# 1. Build web client (once)
cd client && npm install && npm run build && cd ..

# 2. Run server (also serves client/dist/)
cargo run --release --bin aetherforge-server -- --static-dir client/dist

# Open http://127.0.0.1:3000 — you're playing
```

## Termux / phones

Read [SETUP.md](./SETUP.md) for the **Termux quick‑feedback loop**: type-check on your phone (`cargo check`), push or build elsewhere. The compiled Rust server runs fine on aarch64 Termux — you just cannot view the renderer directly (no desktop GPU).

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for:
- tech stack
- repo layout
- REST + WebSocket protocol
- world model (chunks, seed, block IDs)
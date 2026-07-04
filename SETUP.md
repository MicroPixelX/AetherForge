# Setup — including Termux

AetherForge is a Rust server + three.js web client. Read this before your
first run, especially on Android/Termux.

## 1. Prerequisites on a normal desktop (recommended for running)

- Rust toolchain (`rustup`, `cargo`, `rustc`) ≥ 1.74
- Node.js ≥ 18 and **npm ≥ 9** (or pnpm/bun)
- A browser with WebGL2 (basically anything)

```bash
# 1. Build the web client
cd client
npm install
npm run build          # writes client/dist/

# 2. From repo root, run the server (also serves client/dist/)
cd ..
cargo run --release
# → Listening on http://127.0.0.1:3000
```

Open `http://127.0.0.1:3000` in a browser. You're playing.

### Dev loop with hot-reload (two terminals)

```bash
# Terminal A — Vite dev server (HMR for the client)
cd client && npm run dev           # http://127.0.0.1:5173

# Terminal B — Rust server (API only, CORS-enabled for localhost:5173)
cargo run -- --cors http://localhost:5173
```

Vite will proxy `/chunk`, `/block`, `/health`, `/ws` to the Rust server — see
`client/vite.config.js`.

## 2. Termux-specific notes (Android)

Termux is great for **editing and light cargo check**, bad for running the
visible game because there is no GPU/desktop surface.

### Install toolchain

```bash
pkg update && pkg upgrade
pkg install rust git clang make pkg-config openssl
# Node is already present but Termux's system npm is frequently broken;
# use the bundled corepack-managed pnpm instead:
corepack enable
corepack prepare pnpm@latest --activate
```

### What works on Termux

- `cargo check` / `cargo clippy` — type-check the whole server.
- `cargo build --bin aetherforge-server` — *will build*, but slowly (no
  incremental cache unless you've built before).
- Editing all source files.
- `git`, commits, pushes.

### What does NOT work on Termux

- `cargo run` then opening a browser — there is no WebGL desktop. The binary
  runs fine headless, but verifying the renderer needs a real GPU.
- `npm run dev` with Vite's auto-open — Termux has no browser window
  ownership. If you really want it, run Vite with `--host` and open
  `http://<phone-lan-ip>:5173/` on a laptop on the same network.
- The Termux system `npm` prints `Cannot find module 'glob/...'`. That is a
  known Termux packaging bug; switch to `pnpm` or `bun` (or reinstall npm):
  `pkg install nodejs-lts` sometimes fixes it; otherwise `corepack` as above.

### Recommended Termux workflow

1. Edit on the phone.
2. `cargo check` on the phone to catch type errors fast.
3. `git push` and pull on a desktop, OR use a remote builder via SSH.
4. Build + run the actual game on the desktop.

```bash
# fast feedback loop on phone:
cargo check -p aetherforge-server
```

### Pure WASM build (future, optional)

To run the voxel logic in-browser via Rust→WASM (so the phone *can* run it):

```bash
rustup target add wasm32-unknown-unknown
cargo build -p aetherforge-protocol --target wasm32-unknown-unknown
# glue via wasm-bindgen later
```

Not required for v0.1; left here for planning.

## 3. Environment variables

| Variable           | Default       | Purpose                                  |
|--------------------|---------------|------------------------------------------|
| `AETHERFORGE_SEED` | `0xDEADBEEF`  | World-generation seed (u64 hex or dec)   |
| `AETHERFORGE_PORT` | `3000`        | HTTP listen port                         |
| `AETHERFORGE_CORS` | unset         | Comma-semicolon list of allowed origins  |
| `RUST_LOG`         | `info`        | tracing/log level                        |

## 4. Troubleshooting

- **`error: linking with cc failed`** on Termux: `pkg install clang`.
- **`openssl not found`**: `pkg install openssl` and set
  `OPENSSL_DIR=$PREFIX` if cargo still complains.
- **Client fetches return CORS errors**: start the server with
  `--cors http://localhost:5173` (or your Vite origin).

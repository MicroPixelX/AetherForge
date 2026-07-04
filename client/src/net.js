// Client→server transport for AetherForge.
//
// The chunk data shape returned here *exactly* matches the Rust
// `aetherforge-protocol` `ChunkDto` (cx, cz, blocks: number[]). The JS side
// reads chunk.blocks into a Uint8Array(16384) so block IDs line up with the
// existing `client/src/blocks.js` IDs without translation.

export const CHUNK_SIZE = 16;
export const CHUNK_HEIGHT = 64;
export const CHUNK_VOLUME = CHUNK_SIZE * CHUNK_SIZE * CHUNK_HEIGHT;

// Try to locate the API. When running under Vite dev with a proxy
// (see vite.config.js), `/api/*` routes straight to the Rust server. When the
// Rust server serves the built client on its own port, `/api/*` also works
// because the server nests the API under `/api`.
const API_BASE = import.meta.env.VITE_AETHERFORGE_API || '/api';

export class ServerClient {
  constructor() {
    this.ws = null;
    this.wsListeners = new Set();
    this.connected = false;
  }

  async ping() {
    const res = await fetch(`${API_BASE}/health`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`health ${res.status}`);
    return res.json();
  }

  async fetchChunk(cx, cz) {
    const res = await fetch(`${API_BASE}/chunk/${cx}/${cz}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`chunk ${res.status}`);
    const dto = await res.json();
    const blocks = new Uint8Array(CHUNK_VOLUME);
    for (let i = 0; i < CHUNK_VOLUME; i++) blocks[i] = dto.blocks[i] & 0xff;
    return { cx: dto.cx, cz: dto.cz, blocks };
  }

  async setBlock(x, y, z, type) {
    const body = JSON.stringify({ x, y, z, type });
    const res = await fetch(`${API_BASE}/block`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    });
    if (!res.ok) throw new Error(`block ${res.status}`);
    return res.json();
  }

  connectWs() {
    if (this.ws) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/api/ws`;
    let ws;
    try { ws = new WebSocket(url); } catch { return; }
    this.ws = ws;
    ws.onopen = () => { this.connected = true; };
    ws.onclose = () => { this.connected = false; this.ws = null; };
    ws.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      for (const cb of this.wsListeners) {
        try { cb(msg); } catch (_) {}
      }
    };
  }

  onWsEvent(cb) {
    this.wsListeners.add(cb);
    return () => this.wsListeners.delete(cb);
  }
}

export const serverClient = new ServerClient();

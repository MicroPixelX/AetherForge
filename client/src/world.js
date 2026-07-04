import * as THREE from 'three';
import { createBlockFace, BLOCKS } from './blocks.js';
import {
  serverClient,
  CHUNK_VOLUME,
} from './net.js';

const CHUNK_SIZE = 16;
const CHUNK_HEIGHT = 64;
const VIEW_DISTANCE = 4; // chunks in each direction

class Chunk {
  constructor(cx, cz) {
    this.cx = cx;
    this.cz = cz;
    this.worldX = cx * CHUNK_SIZE;
    this.worldZ = cz * CHUNK_SIZE;
    this.blocks = new Uint8Array(CHUNK_VOLUME);
    this.mesh = null;
    this.dirty = true;
    // When server-backed, this.promise resolves once server data is loaded.
    this.loading = null;
    this.fromServer = false;
    // Split-second tripped by _fetchChunkAsync once we have usable blocks,
    // either from the server or after a local-gen fallback.
    this.loaded = false;
  }

  getIndex(x, y, z) {
    return y * CHUNK_SIZE * CHUNK_SIZE + z * CHUNK_SIZE + x;
  }

  getBlock(lx, ly, lz) {
    if (lx < 0 || lx >= CHUNK_SIZE || ly < 0 || ly >= CHUNK_HEIGHT || lz < 0 || lz >= CHUNK_SIZE) return 0;
    return this.blocks[this.getIndex(lx, ly, lz)];
  }

  setBlock(lx, ly, lz, type) {
    if (lx < 0 || lx >= CHUNK_SIZE || ly < 0 || ly >= CHUNK_HEIGHT || lz < 0 || lz >= CHUNK_SIZE) return;
    this.blocks[this.getIndex(lx, ly, lz)] = type;
    this.dirty = true;
  }

  generate(world) {
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wx = this.worldX + lx;
        const wz = this.worldZ + lz;
        const height = getTerrainHeight(wx, wz);

        for (let y = 0; y < CHUNK_HEIGHT; y++) {
          let block = 0;
          const wy = y;

          if (wy < height - 4) {
            block = BLOCKS.stone.id;
          } else if (wy < height - 2) {
            block = BLOCKS.dirt.id;
          } else if (wy < height - 1) {
            block = BLOCKS.dirt.id;
          } else if (wy < height) {
            block = wy > 18 ? BLOCKS.grass.id : BLOCKS.sand.id;
          } else if (wy <= 16) {
            block = BLOCKS.stone.id;
          }

          // trees
          if (wy >= height && wy < height + 1 && block !== 0 && Math.random() < 0.04) {
            for (let ty = 1; ty <= 4; ty++) {
              if (y + ty < CHUNK_HEIGHT) this.blocks[this.getIndex(lx, y + ty, lz)] = BLOCKS.log.id;
            }
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -2; dx <= 2; dx++) {
                for (let dz = -2; dz <= 2; dz++) {
                  if (dx === 0 && dz === 0 && dy > -1) continue;
                  if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
                  const tx = lx + dx, tz = lz + dz, ty = y + 4 + dy;
                  if (tx >= 0 && tx < CHUNK_SIZE && tz >= 0 && tz < CHUNK_SIZE && ty >= 0 && ty < CHUNK_HEIGHT) {
                    this.blocks[this.getIndex(tx, ty, tz)] = BLOCKS.leaves.id;
                  }
                }
              }
            }
          }

          this.blocks[this.getIndex(lx, y, lz)] = block;
        }
      }
    }
  }

  buildMesh(world) {
    if (this.mesh) {
      this.mesh.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
      this.mesh.removeFromParent();
    }

    const group = new THREE.Group();

    const neighborDef = id => id ? Object.values(BLOCKS).find(b => b.id === id) : null;
    const isOpaque = (nid, myTransparent) => {
      const nd = neighborDef(nid);
      if (!nd) return false;
      if (!nd.solid) return false;
      if (myTransparent && nd.transparent) return false;
      return !nd.transparent;
    };

    const faces = [
      { key: 'px', dx: 1, dy: 0, dz: 0 },
      { key: 'nx', dx: -1, dy: 0, dz: 0 },
      { key: 'py', dx: 0, dy: 1, dz: 0 },
      { key: 'ny', dx: 0, dy: -1, dz: 0 },
      { key: 'pz', dx: 0, dy: 0, dz: 1 },
      { key: 'nz', dx: 0, dy: 0, dz: -1 },
    ];

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let ly = 0; ly < CHUNK_HEIGHT; ly++) {
          const block = this.blocks[this.getIndex(lx, ly, lz)];
          if (block === 0) continue;

          const blockType = Object.keys(BLOCKS).find(k => BLOCKS[k].id === block);
          if (!blockType) continue;

          const wx = this.worldX + lx;
          const wy = ly;
          const wz = this.worldZ + lz;
          const myDef = BLOCKS[blockType];
          const myTransparent = myDef.transparent;

          for (const face of faces) {
            const nx = wx + face.dx, ny = wy + face.dy, nz = wz + face.dz;
            const neighbor = world.getBlock(nx, ny, nz);
            if (isOpaque(neighbor, myTransparent)) continue;

            const fmesh = createBlockFace(blockType, face.key);
            fmesh.position.set(wx, wy, wz);
            group.add(fmesh);
          }
        }
      }
    }

    group.position.set(this.worldX, 0, this.worldZ);
    this.mesh = group;
    this.dirty = false;
    return this.mesh;
  }
}

// Simple simplex-like noise for terrain
function hash(x, z) {
  let h = x * 374761393 + z * 668265263 + 1337;
  h = (h ^ (h >> 13)) * 1274126177;
  return (h ^ (h >> 16)) & 0x7fffffff;
}

function smoothNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);

  const v00 = hash(ix, iz);
  const v10 = hash(ix + 1, iz);
  const v01 = hash(ix, iz + 1);
  const v11 = hash(ix + 1, iz + 1);

  const a = v00 / 0x7fffffff * (1 - sx) + v10 / 0x7fffffff * sx;
  const b = v01 / 0x7fffffff * (1 - sx) + v11 / 0x7fffffff * sx;
  return a * (1 - sz) + b * sz;
}

function getTerrainHeight(wx, wz) {
  let h = 0;
  let amp = 1;
  let freq = 0.005;
  let max = 0;

  for (let oct = 0; oct < 4; oct++) {
    h += smoothNoise(wx * freq, wz * freq) * amp;
    max += amp;
    amp *= 0.5;
    freq *= 2;
  }

  h = h / max;
  return Math.floor(6 + h * 22);
}

function disposeChunkMesh(chunk) {
  if (!chunk.mesh) return;
  chunk.mesh.traverse(child => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
      else child.material.dispose();
    }
  });
  chunk.mesh.removeFromParent();
  chunk.mesh = null;
}

/**
 * In-flight chunk-fetch promises keyed by `${cx},${cz}`.
 * Deduplicates parallel requests to the same chunk.
 */
const inflightFetches = new Map();

export class World {
  /**
   * @param scene   THREE.Scene
   * @param server  if true, the World pulls chunk data from the
   *                Rust server via `serverClient.fetchChunk` instead of
   *                generating locally. Falls back to client-side gen if the
   *                request fails or no server is reachable.
   */
  constructor(scene, { server = false } = {}) {
    this.scene = scene;
    this.chunks = new Map();
    this.server = server;

    // Ambient + sun
    const ambient = new THREE.AmbientLight(0x888888, 0.5);
    scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xffffff, 1.0);
    sun.position.set(200, 300, 100);
    scene.add(sun);

    // Sky gradient
    const skyGeo = new THREE.SphereGeometry(500, 32, 32);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {},
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vPos;
        void main() {
          float t = clamp(vPos.y / 500.0, 0.0, 1.0);
          vec3 top = vec3(0.4, 0.6, 1.0);
          vec3 horizon = vec3(0.9, 0.7, 0.5);
          vec3 bottom = vec3(0.3, 0.4, 0.6);
          vec3 col = t > 0.5 ? mix(horizon, top, (t - 0.5) * 2.0) : mix(bottom, horizon, t * 2.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    scene.add(sky);
  }

  chunkKey(cx, cz) { return `${cx},${cz}`; }

  getChunk(cx, cz) {
    return this.chunks.get(this.chunkKey(cx, cz)) || null;
  }

  /**
   * Lazily yield a chunk and its mesh.
   * If `this.server` is true, the chunk blocks come from the Rust server
   * (async, in-flight deduped); otherwise we fall back to client-side gen.
   */
  getOrCreateChunk(cx, cz) {
    const key = this.chunkKey(cx, cz);
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = new Chunk(cx, cz);
      this.chunks.set(key, chunk);

      if (this.server) {
        chunk.loading = this._fetchChunkAsync(chunk);
      } else {
        chunk.generate(this);
        const mesh = chunk.buildMesh(this);
        this.scene.add(mesh);
      }
    }

    // Server-backed chunk: once the async fetch resolved (loading cleared) and
    // `loaded` is true, build its mesh once. Both server-success and the local
    // fallback path set `loaded` and `dirty`.
    if (this.server && chunk.loaded && chunk.loading === null && chunk.dirty) {
      disposeChunkMesh(chunk);
      const mesh = chunk.buildMesh(this);
      this.scene.add(mesh);
    }

    return chunk;
  }

  /**
   * Async server fetch with inflight dedupe; resolves to true on success,
   * false on failure (caller falls back to local gen).
   */
  async _fetchChunkAsync(chunk) {
    const fetchKey = this.chunkKey(chunk.cx, chunk.cz);
    const existing = inflightFetches.get(fetchKey);
    if (existing) {
      try {
        const blocks = await existing;
        chunk.blocks = blocks;
        chunk.fromServer = true;
        chunk.dirty = true;
        chunk.loaded = true;
        chunk.loading = null;
        return;
      } catch (_) { /* fall through to own fetch / fallback */ }
    }

    const promise = (async () => {
      try {
        const data = await serverClient.fetchChunk(chunk.cx, chunk.cz);
        // Preflight: if all 0xff then invalid
        return data.blocks;
      } catch (e) {
        console.warn(`chunk ${chunk.cx},${chunk.cz} server fetch failed:`, e);
        throw e;
      }
    })();
    inflightFetches.set(fetchKey, promise);

    try {
      const blocks = await promise;
      chunk.blocks = blocks;
      chunk.fromServer = true;
      chunk.dirty = true;
    } catch (_) {
      // fallback to local generation
      try {
        chunk.generate(this);
        chunk.fromServer = false;
        chunk.dirty = true;
      } catch (genErr) {
        console.warn('local gen fallback also failed:', genErr);
      }
    } finally {
      chunk.loaded = true;
      chunk.loading = null;
      inflightFetches.delete(fetchKey);
    }
  }

  getBlock(wx, wy, wz) {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const chunk = this.getChunk(cx, cz);
    if (!chunk) return 0;

    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    if (wy < 0 || wy >= CHUNK_HEIGHT) return 0;
    return chunk.getBlock(lx, wy, lz);
  }

  setBlock(wx, wy, wz, type) {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const chunk = this.getOrCreateChunk(cx, cz);
    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    if (wy < 0 || wy >= CHUNK_HEIGHT) return;
    chunk.setBlock(lx, wy, lz, type);

    // Tell the server (if reachable). Server is authoritative source of truth.
    if (this.server) {
      try { serverClient.setBlock(wx, wy, wz, type).catch(() => {}); } catch (_) {}
    }

    // Rebuild neighbor chunks too (for correct face culling)
    for (const [dcx, dcz] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
      const nc = this.getChunk(cx + dcx, cz + dcz);
      if (nc) {
        disposeChunkMesh(nc);
        const mesh = nc.buildMesh(this);
        this.scene.add(mesh);
      }
    }
  }

  update(playerX, playerZ) {
    const pcx = Math.floor(playerX / CHUNK_SIZE);
    const pcz = Math.floor(playerZ / CHUNK_SIZE);

    const toLoad = [];
    for (let dx = -VIEW_DISTANCE; dx <= VIEW_DISTANCE; dx++) {
      for (let dz = -VIEW_DISTANCE; dz <= VIEW_DISTANCE; dz++) {
        toLoad.push([pcx + dx, pcz + dz]);
      }
    }

    const loadedKeys = new Set(toLoad.map(([cx, cz]) => this.chunkKey(cx, cz)));

    for (const [key, chunk] of this.chunks) {
      if (!loadedKeys.has(key)) {
        disposeChunkMesh(chunk);
        this.chunks.delete(key);
      }
    }

    for (const [cx, cz] of toLoad) {
      const chunk = this.getOrCreateChunk(cx, cz);
      if (chunk.dirty) {
        disposeChunkMesh(chunk);
        const mesh = chunk.buildMesh(this);
        this.scene.add(mesh);
      }
    }
  }
}
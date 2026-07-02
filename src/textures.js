import * as THREE from 'three';

const SIZE = 16;

function createCanvas() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  return { canvas: c, ctx: c.getContext('2d') };
}

function toTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function checker(ctx, a, b, size) {
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++)
      ctx.fillStyle = (Math.floor(x / size) + Math.floor(y / size)) % 2 === 0 ? a : b,
      ctx.fillRect(x, y, 1, 1);
}

function fill(ctx, col) { ctx.fillStyle = col; ctx.fillRect(0, 0, SIZE, SIZE); }

function noise(ctx, base, spread) {
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      let r = Math.floor(Math.random() * (spread * 2 + 1) - spread);
      ctx.fillStyle = `rgb(${clamp(base[0] + r)},${clamp(base[1] + r)},${clamp(base[2] + r)})`;
      ctx.fillRect(x, y, 1, 1);
    }
}
function clamp(v) { return Math.max(0, Math.min(255, v)); }

function rows(ctx, colors) {
  const h = Math.floor(SIZE / colors.length);
  for (let i = 0; i < colors.length; i++)
    for (let y = i * h; y < (i + 1) * h; y++)
      for (let x = 0; x < SIZE; x++)
        ctx.fillStyle = colors[i], ctx.fillRect(x, y, 1, 1);
}

function speckle(ctx, base, dotColor, count) {
  noise(ctx, base, 6);
  for (let i = 0; i < count; i++)
    ctx.fillStyle = dotColor, ctx.fillRect(Math.random() * SIZE | 0, Math.random() * SIZE | 0, 2, 2);
}

function ringCount(ctx, col, count) {
  fill(ctx, col);
  const cx = 8, cy = 8;
  for (let r = 0; r < SIZE; r++)
    for (let angle = 0; angle < 360; angle += 360 / count) {
      const rad = angle * Math.PI / 180;
      const x = Math.floor(cx + Math.cos(rad) * r);
      const y = Math.floor(cy + Math.sin(rad) * r);
      if (x >= 0 && x < SIZE && y >= 0 && y < SIZE)
        ctx.fillStyle = `rgba(255,255,255,0.08)`, ctx.fillRect(x, y, 1, 1);
    }
}

function gridOverlay(ctx, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.5;
  for (let i = 0; i <= SIZE; i += 4)
    ctx.strokeRect(i + 0.5, 0.5, 0, SIZE), ctx.strokeRect(0.5, i + 0.5, SIZE, 0);
}

// ── TEXTURE ATLAS: 9 individual textures packed into one atlas via stitching ─────

function makeTexture(cfg, name) {
  const { canvas, ctx } = createCanvas();
  cfg(ctx);
  const tex = toTexture(canvas);
  tex.name = name;
  return tex;
}

export const textures = {};

const defs = {
  grass_sides: ctx => { rows(ctx, ['#6b8c3b', '#5a7a30', '#4e6928', '#7ba042']); speckle(ctx, [107,140,59], '#3b5218', 40); },
  grass_top:   ctx => { fill(ctx, '#7ba042'); speckle(ctx, [123,160,66], '#96c454', 20); },
  dirt:        ctx => { noise(ctx, [130,90,55], 14); speckle(ctx, [130,90,55], '#5c3d21', 30); },
  stone:       ctx => { noise(ctx, [128,128,128], 10); speckle(ctx, [128,128,128], '#707070', 30); speckle(ctx, [128,128,128], '#9a9a9a', 8); gridOverlay(ctx, 'rgba(80,80,80,0.3)'); },
  log_side:    ctx => { fill(ctx, '#6b4c2a'); for (let y = 0; y < SIZE; y += 3) ctx.fillStyle = '#5a3d1a', ctx.fillRect(0, y, SIZE, 1); },
  log_top:     ctx => { fill(ctx, '#cda06e'); for (let y = 0; y < SIZE; y += 4) for (let x = 0; x < SIZE; x += 4) { ctx.fillStyle = `rgba(${150+Math.random()*60|0},${100+Math.random()*50|0},${60+Math.random()*30|0},0.5)`, ctx.fillRect(x, y, (Math.random()*3|0)+2, (Math.random()*3|0)+2); } ringCount(ctx, '#e8c994', 16); },
  leaves:      ctx => { fill(ctx, '#3d6425'); for (let i = 0; i < 100; i++) ctx.fillStyle = ['#2d5018','#4a7a2e','#558c35','#6ba342'][Math.random()*4|0], ctx.fillRect(Math.random()*SIZE|0,Math.random()*SIZE|0,2,2); },
  sand:        ctx => { noise(ctx, [210,190,130], 8); speckle(ctx, [210,190,130], '#e0c880', 50); speckle(ctx, [210,190,130], '#b8a060', 10); },
  planks:      ctx => { fill(ctx, '#c4945a'); for (let y = 0; y < SIZE; y += 4) { ctx.fillStyle = y % 8 === 0 ? '#b08040' : '#d4a86a'; ctx.fillRect(0, y, SIZE, 2); } },
  brick:       ctx => { fill(ctx, '#a04040'); for (let y = 0; y < SIZE; y += 4) for (let x = 0; x < SIZE; x += 8) { const ox = y % 8 === 0 ? 0 : 4; ctx.fillStyle = '#8b3030'; ctx.fillRect(x + ox, y, 8, 1); ctx.fillStyle = '#802020'; ctx.fillRect(x + ox, y + 3, 8, 1); } },
  glass:       ctx => { fill(ctx, 'rgba(180,220,255,0.3)'); for (let i = 0; i < 8; i++) { ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(Math.random()*SIZE|0, Math.random()*SIZE|0, 4, 3); } },
};

for (const [k, fn] of Object.entries(defs)) {
  textures[k] = makeTexture(fn, k);
}

export function getTextureForBlock(blockType, face) {
  switch (blockType) {
    case 'grass': return face === 'top' ? textures.grass_top : face === 'bottom' ? textures.dirt : textures.grass_sides;
    case 'dirt': case 'stone': case 'sand': case 'planks': case 'brick': return textures[blockType];
    case 'log': return (face === 'top' || face === 'bottom') ? textures.log_top : textures.log_side;
    case 'leaves': return textures.leaves;
    case 'glass': return textures.glass;
    default: return textures.dirt;
  }
}
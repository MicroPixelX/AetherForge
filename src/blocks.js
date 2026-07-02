import { getTextureForBlock } from './textures.js';
import * as THREE from 'three';

export const BLOCKS = {
  grass:  { id: 1,  name: 'Grass',   solid: true,  transparent: false },
  dirt:   { id: 2,  name: 'Dirt',    solid: true,  transparent: false },
  stone:  { id: 3,  name: 'Stone',   solid: true,  transparent: false },
  log:    { id: 4,  name: 'Oak Log', solid: true,  transparent: false },
  leaves: { id: 5,  name: 'Leaves',  solid: true,  transparent: true },
  sand:   { id: 6,  name: 'Sand',    solid: true,  transparent: false },
  planks: { id: 7,  name: 'Planks',  solid: true,  transparent: false },
  brick:  { id: 8,  name: 'Brick',   solid: true,  transparent: false },
  glass:  { id: 9,  name: 'Glass',   solid: true,  transparent: true },
};

export const BLOCK_BY_ID = {};
for (const [name, def] of Object.entries(BLOCKS)) {
  BLOCK_BY_ID[def.id] = { ...def, name };
}

const BOX_W = 1, BOX_H = 1, BOX_D = 1;

const FACE_DATA = {
  py: { geo: () => new THREE.PlaneGeometry(BOX_W, BOX_D), pos: [0, BOX_H/2, 0], rot: [-Math.PI/2, 0, 0] },
  ny: { geo: () => new THREE.PlaneGeometry(BOX_W, BOX_D), pos: [0, -BOX_H/2, 0], rot: [Math.PI/2, 0, 0] },
  px: { geo: () => new THREE.PlaneGeometry(BOX_D, BOX_H), pos: [BOX_W/2, 0, 0], rot: [0, Math.PI/2, 0] },
  nx: { geo: () => new THREE.PlaneGeometry(BOX_D, BOX_H), pos: [-BOX_W/2, 0, 0], rot: [0, -Math.PI/2, 0] },
  pz: { geo: () => new THREE.PlaneGeometry(BOX_W, BOX_H), pos: [0, 0, BOX_D/2], rot: [0, 0, 0] },
  nz: { geo: () => new THREE.PlaneGeometry(BOX_W, BOX_H), pos: [0, 0, -BOX_D/2], rot: [0, Math.PI, 0] },
};

export function createBlockFace(blockType, face) {
  const tex = getTextureForBlock(blockType, face);
  tex.colorSpace = THREE.SRGBColorSpace;

  const fd = FACE_DATA[face];
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  if (getBlockDef(blockType).transparent) mat.transparent = true;

  const mesh = new THREE.Mesh(fd.geo(), mat);
  mesh.position.set(fd.pos[0], fd.pos[1], fd.pos[2]);
  mesh.rotation.set(fd.rot[0], fd.rot[1], fd.rot[2]);
  return mesh;
}

export function getBlockDef(type) {
  return BLOCKS[type] || null;
}

export function getBlockDefById(id) {
  return BLOCK_BY_ID[id] || null;
}
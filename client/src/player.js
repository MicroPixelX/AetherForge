import * as THREE from 'three';
import { BLOCKS } from './blocks.js';

const GRAVITY = 18;
const JUMP_SPEED = 7;
const MOVE_SPEED = 6;
const MOUSE_SENSITIVITY = 0.002;
const PLAYER_HEIGHT = 1.62;
const PLAYER_RADIUS = 0.3;

export class Player {
  constructor(camera, world, domElement) {
    this.camera = camera;
    this.world = world;
    this.domElement = domElement;

    this.position = new THREE.Vector3(0, 45, 0);
    this.velocity = new THREE.Vector3();
    this.onGround = false;

    this.yaw = 0;
    this.pitch = 0;

    this.isLocked = false;
    this.keys = new Set();
    this.selectedBlock = 'grass';

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 6;

    this.initPointerLock();
    this.initKeys();

    camera.position.copy(this.position);
    camera.position.y += PLAYER_HEIGHT;
  }

  initPointerLock() {
    this.domElement.addEventListener('click', () => {
      if (this.isLocked) return;
      this.domElement.requestPointerLock();
    });

    document.addEventListener('pointerlockchange', () => {
      this.isLocked = document.pointerLockElement === this.domElement;
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.isLocked) return;
      this.yaw -= e.movementX * MOUSE_SENSITIVITY;
      this.pitch -= e.movementY * MOUSE_SENSITIVITY;
      this.pitch = Math.max(-Math.PI / 2.1, Math.min(Math.PI / 2.1, this.pitch));
    });
  }

  initKeys() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'Digit1') this.selectedBlock = 'grass';
      if (e.code === 'Digit2') this.selectedBlock = 'dirt';
      if (e.code === 'Digit3') this.selectedBlock = 'stone';
      if (e.code === 'Digit4') this.selectedBlock = 'log';
      if (e.code === 'Digit5') this.selectedBlock = 'leaves';
      if (e.code === 'Digit6') this.selectedBlock = 'sand';
      if (e.code === 'Digit7') this.selectedBlock = 'planks';
      if (e.code === 'Digit8') this.selectedBlock = 'brick';
      if (e.code === 'Digit9') this.selectedBlock = 'glass';
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.domElement.addEventListener('mouseup', (e) => {
      if (!this.isLocked) return;
      if (e.button === 0) this.destroyBlock();
      if (e.button === 2) this.placeBlock();
    });

    this.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  getLookDirection() {
    const dir = new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      -Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    dir.normalize();
    return dir;
  }

  destroyBlock() {
    const dir = this.getLookDirection();
    this.raycaster.set(this.camera.position, dir);

    const intersects = this.raycaster.intersectObjects(this.world.scene.children, true);
    if (intersects.length === 0) return;

    const point = intersects[0].point;
    // Point is on the face, so back up slightly into the block
    const blockPos = point.clone().add(dir.clone().multiplyScalar(-0.01));
    const wx = Math.round(blockPos.x - 0.5) + 0.5;
    const wz = Math.round(blockPos.z - 0.5) + 0.5;
    const wy = Math.floor(blockPos.y);

    const bx = Math.floor(wx);
    const by = wy;
    const bz = Math.floor(wz);

    this.world.setBlock(bx, by, bz, 0);
  }

  placeBlock() {
    const dir = this.getLookDirection();
    this.raycaster.set(this.camera.position, dir);

    const intersects = this.raycaster.intersectObjects(this.world.scene.children, true);
    if (intersects.length === 0) return;

    const point = intersects[0].point;
    const normal = intersects[0].face.normal.clone();
    // transform normal by object's rotation
    normal.transformDirection(intersects[0].object.matrixWorld);

    const placePos = point.clone().add(normal.clone().multiplyScalar(0.5));
    const bx = Math.floor(placePos.x);
    const by = Math.floor(placePos.y);
    const bz = Math.floor(placePos.z);

    // Don't place on player position
    const playerFeet = Math.floor(this.position.y);
    const playerHead = Math.floor(this.position.y + PLAYER_HEIGHT);
    const px = Math.floor(this.position.x);
    const pz = Math.floor(this.position.z);

    if (
      (bx === px && bz === pz && by >= playerFeet && by <= playerHead) ||
      (bx === Math.round(this.position.x) && by >= playerFeet && by <= playerHead && bz === Math.round(this.position.z))
    ) return;

    // Check if any player body part occupies this space
    const playerBX = Math.floor(this.position.x);
    const playerBZ = Math.floor(this.position.z);
    if (
      bx >= playerBX - 1 && bx <= playerBX + 1 &&
      bz >= playerBZ - 1 && bz <= playerBZ + 1 &&
      by >= playerFeet - 1 && by <= playerHead + 1
    ) return;

    const blockId = BLOCKS[this.selectedBlock] ? BLOCKS[this.selectedBlock].id : 1;
    this.world.setBlock(bx, by, bz, blockId);
  }

  collides(pos) {
    const checkBodies = [
      { x: pos.x - PLAYER_RADIUS, z: pos.z - PLAYER_RADIUS },
      { x: pos.x + PLAYER_RADIUS, z: pos.z - PLAYER_RADIUS },
      { x: pos.x - PLAYER_RADIUS, z: pos.z + PLAYER_RADIUS },
      { x: pos.x + PLAYER_RADIUS, z: pos.z + PLAYER_RADIUS },
    ];

    for (let yCheck = Math.floor(pos.y); yCheck <= Math.floor(pos.y + PLAYER_HEIGHT - 0.01); yCheck++) {
      for (const corner of checkBodies) {
        const bx = Math.floor(corner.x);
        const bz = Math.floor(corner.z);
        const block = this.world.getBlock(bx, yCheck, bz);
        if (block !== 0 && BLOCKS[Object.values(BLOCKS).find(b => b.id === block)?.name]?.solid) {
          return true;
        }
      }
    }
    return false;
  }

  update(dt) {
    if (!this.isLocked) {
      this.velocity.set(0, 0, 0);
      return;
    }

    dt = Math.min(dt, 0.05);

    // Movement input
    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw)).normalize();

    const moveDir = new THREE.Vector3();
    if (this.keys.has('KeyW')) moveDir.add(forward);
    if (this.keys.has('KeyS')) moveDir.sub(forward);
    if (this.keys.has('KeyA')) moveDir.sub(right);
    if (this.keys.has('KeyD')) moveDir.add(right);

    if (moveDir.length() > 0) moveDir.normalize();

    const desiredVelX = moveDir.x * MOVE_SPEED;
    const desiredVelZ = moveDir.z * MOVE_SPEED;

    this.velocity.x = desiredVelX;
    this.velocity.z = desiredVelZ;

    // Jump
    if (this.keys.has('Space') && this.onGround) {
      this.velocity.y = JUMP_SPEED;
      this.onGround = false;
    }

    // Gravity
    this.velocity.y -= GRAVITY * dt;

    // Apply velocity with collision
    // X axis
    const newX = this.position.x + this.velocity.x * dt;
    const testX = this.position.clone();
    testX.x = newX;
    if (!this.collides(testX)) {
      this.position.x = newX;
    }

    // Y axis
    const newY = this.position.y + this.velocity.y * dt;
    const testY = this.position.clone();
    testY.y = newY;
    if (!this.collides(testY)) {
      this.position.y = newY;
      this.onGround = false;
    } else {
      if (this.velocity.y < 0) this.onGround = true;
      this.velocity.y = 0;
    }

    // Z axis
    const newZ = this.position.z + this.velocity.z * dt;
    const testZ = this.position.clone();
    testZ.z = newZ;
    if (!this.collides(testZ)) {
      this.position.z = newZ;
    }

    // Fall below world → respawn
    if (this.position.y < -10) {
      this.position.set(0, 45, 0);
      this.velocity.set(0, 0, 0);
    }

    // Update camera
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.camera.position.set(
      this.position.x,
      this.position.y + PLAYER_HEIGHT,
      this.position.z,
    );

    // Update hotbar selection visual
    for (const slot of document.querySelectorAll('.slot')) {
      const inSlot = slot.dataset.block === this.selectedBlock;
      slot.classList.toggle('selected', inSlot);
    }
  }
}
import * as THREE from 'three';
import { Lobby } from './lobby.js';
import { World } from './world.js';
import { Player } from './player.js';
import { serverClient } from './net.js';

class Game {
  constructor() {
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.world = null;
    this.player = null;
    this.clock = new THREE.Clock();
    this.running = false;
    this.animationId = null;

    this.showLobby();
  }

  showLobby() {
    this.lobby = new Lobby(() => this.startGame(), serverClient);
    this.lobby.animate();
  }

  async startGame() {
    let useServer = false;
    try {
      const h = await serverClient.ping();
      console.log('server health:', h);
      useServer = true;
    } catch (e) {
      console.log('no server reachable, running offline:', e);
    }

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.domElement.style.display = 'block';
    document.body.appendChild(this.renderer.domElement);

    document.getElementById('hud').style.display = '';
    document.getElementById('block-overlay').style.display = 'none';

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 500);

    this.world = new World(this.scene, { server: useServer });
    this.player = new Player(this.camera, this.world, this.renderer.domElement);
    this.clock = new THREE.Clock();

    this.running = true;
    this.animate();

    window.addEventListener('resize', () => this.onResize());
  }

  onResize() {
    if (!this.camera) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  animate() {
    if (!this.running) return;
    this.animationId = requestAnimationFrame(() => this.animate());

    const dt = this.clock.getDelta();
    this.player.update(dt);
    this.world.update(this.player.position.x, this.player.position.z);
    this.renderer.render(this.scene, this.camera);
  }
}

new Game();
import * as THREE from 'three';
import { World } from './world.js';

export class Lobby {
  /**
   * @param onStartGame  async callback called when the user clicks CONTINUE
   * @param serverClient optional ServerClient to preflight
   */
  constructor(onStartGame, serverClient) {
    this.overlay = document.createElement('div');
    this.overlay.id = 'lobby';
    this.onStartGame = onStartGame;

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.domElement.style.position = 'absolute';
    this.renderer.domElement.style.top = '0';
    this.renderer.domElement.style.left = '0';
    this.renderer.domElement.style.zIndex = '1';
    this.overlay.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.camera.position.set(0, 0, 0);

    this.world = new World(this.scene);
    this.world.update(0, 0);

    this.target = new THREE.Vector3(0, 30, 0);
    this.orbitRadius = 40;
    this.orbitAngle = 0;

    this.buildUI();

    document.body.appendChild(this.overlay);
    window.addEventListener('resize', () => this.onResize());
  }

  buildUI() {
    const uiLayer = document.createElement('div');
    uiLayer.style.cssText = `
      position: absolute; top: 0; left: 0; width: 100%; height: 100%;
      z-index: 10; display: flex; flex-direction: column;
      align-items: center; justify-content: center;
      pointer-events: all;
    `;

    // Title
    const title = document.createElement('h1');
    title.textContent = 'AETHERFORGE';
    title.style.cssText = `
      font-family: monospace; font-size: 72px; color: #fff;
      text-shadow: 4px 4px 0 #000, 0 0 40px rgba(120,180,255,0.6);
      letter-spacing: 12px; margin-bottom: 8px;
      pointer-events: none;
    `;

    // Subtitle
    const subtitle = document.createElement('p');
    subtitle.textContent = 'Forge your world. Build without limits.';
    subtitle.style.cssText = `
      font-family: monospace; font-size: 16px; color: rgba(200,200,200,0.8);
      margin-bottom: 60px; pointer-events: none;
    `;

    // Splash text (random)
    const splashes = [
      '100% bug-free!', 'Now with triangles!', 'Pretty blocks!',
      'Contains pixels!', 'Made with Three.js!', 'Voxel-tastic!',
      'Diggy diggy hole!', 'Block party!', '/gamemode creative',
      'Also try Terraria!', '90 degrees everywhere!',
    ];
    const splash = document.createElement('div');
    splash.textContent = splashes[Math.floor(Math.random() * splashes.length)];
    splash.style.cssText = `
      position: absolute; top: 180px; right: 20%;
      font-family: monospace; font-size: 20px; color: #ffff88;
      text-shadow: 2px 2px 0 #000;
      transform: rotate(-15deg); pointer-events: none;
    `;

    // Buttons
    const btnContainer = document.createElement('div');
    btnContainer.style.cssText = `
      display: flex; flex-direction: column; gap: 12px; align-items: center;
    `;

    const makeBtn = (text, onClick) => {
      const btn = document.createElement('button');
      btn.textContent = text;
      btn.style.cssText = `
        font-family: monospace; font-size: 18px; color: #ddd;
        background: rgba(0,0,0,0.6); border: 2px solid rgba(255,255,255,0.3);
        padding: 12px 80px; cursor: pointer; width: 320px; text-align: center;
        transition: all 0.2s;
        text-shadow: 1px 1px 0 #000;
        letter-spacing: 2px;
      `;
      btn.addEventListener('mouseenter', () => {
        btn.style.background = 'rgba(80,80,80,0.6)';
        btn.style.borderColor = 'rgba(255,255,255,0.7)';
        btn.style.color = '#fff';
      });
      btn.addEventListener('mouseleave', () => {
        btn.style.background = 'rgba(0,0,0,0.6)';
        btn.style.borderColor = 'rgba(255,255,255,0.3)';
        btn.style.color = '#ddd';
      });
      btn.addEventListener('click', onClick);
      return btn;
    };

    // Server status
    const statusEl = document.createElement('div');
    statusEl.style.cssText = `
      font-family: monospace; font-size: 14px; color: rgba(180,180,180,0.8);
      margin-bottom: 8px; pointer-events: none;
    `;
    statusEl.textContent = 'Server: checking...';

    btnContainer.appendChild(makeBtn('SINGLEPLAYER', () => this.startGame()));
    btnContainer.appendChild(makeBtn('OPTIONS', () => alert('Options coming soon!')));
    btnContainer.appendChild(makeBtn('QUIT GAME', () => window.close()));

    uiLayer.appendChild(title);
    uiLayer.appendChild(subtitle);
    uiLayer.appendChild(splash);
    uiLayer.appendChild(statusEl);
    uiLayer.appendChild(btnContainer);

    // Version text
    const version = document.createElement('div');
    version.textContent = 'AetherForge v0.1.0';
    version.style.cssText = `
      position: absolute; bottom: 20px; left: 20px;
      font-family: monospace; font-size: 12px; color: rgba(255,255,255,0.4);
      pointer-events: none;
    `;
    uiLayer.appendChild(version);

    // Check server (non-blocking).
    if (serverClient) {
      serverClient.ping().then(h => {
        statusEl.textContent = `Server: online | seed ${h.seed}`;
        statusEl.style.color = 'rgba(0,220,100,0.9)';
      }).catch(() => {
        statusEl.textContent = 'Server: offline (running locally)';
        statusEl.style.color = 'rgba(220,180,0,0.9)';
      });
    } else {
      statusEl.textContent = 'Server: offline';
      statusEl.style.color = 'rgba(220,180,0,0.9)';
    }

    this.overlay.appendChild(uiLayer);
  }

  async startGame() {
    this.dispose();
    await this.onStartGame();
  }

  dispose() {
    this.overlay.remove(this.renderer.domElement);
    this.renderer.dispose();
    document.body.removeChild(this.overlay);
    this.scene.traverse(child => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
        else child.material.dispose();
      }
    });
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  animate() {
    requestAnimationFrame(() => this.animate());

    this.orbitAngle += 0.003;
    const camX = Math.cos(this.orbitAngle) * this.orbitRadius;
    const camZ = Math.sin(this.orbitAngle) * this.orbitRadius;
    this.camera.position.set(camX, 40, camZ);
    this.camera.lookAt(this.target);

    this.world.update(camX, camZ);
    this.renderer.render(this.scene, this.camera);
  }
}
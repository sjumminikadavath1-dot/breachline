import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AgentId } from './types';
import { createCharacterRig, poseCharacterRig, type CharacterRig } from './bots';
import { createSunlitEnvMap } from './textures';

export type ViewerPose = 'relaxed' | 'apose' | 'walk' | 'run';
export type ViewerCamPreset = 'full' | 'tq' | 'back' | 'face' | 'half';

const VIEW_CAM: Record<ViewerCamPreset, { x: number; y: number; z: number; ty: number }> = {
  full: { x: 0, y: 1.05, z: 3.1, ty: 0.9 },
  tq: { x: 1.9, y: 1.15, z: 2.35, ty: 0.95 },
  back: { x: 0, y: 1.1, z: -3.0, ty: 0.9 },
  face: { x: 0.14, y: 1.62, z: 0.92, ty: 1.58 },
  half: { x: 0.65, y: 1.38, z: 1.75, ty: 1.25 }
};

/**
 * Hangar-lit 3D Character Viewer adapted directly from MengTo/Skills `game-dev-character-model`:
 * - Dark studio hangar backdrop with cool key, warm golden fill, two rim lights, soft shadow floor, ACESFilmic
 * - View presets (Full, 3/4, Back, Face, Half) + drag-to-orbit 360°
 * - Poses (Relaxed, A-Pose, Walk, Run) with breathing idle
 * - Built-in GLTFLoader hook ready to auto-load `/models/<agentId>.glb` if user exports Meshy/Tripo GLBs
 */
export class HangarCharacterViewer {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private currentRig: CharacterRig | null = null;
  private customGlb: THREE.Object3D | null = null;
  private agentId: AgentId = 'kestrel';
  private pose: ViewerPose = 'relaxed';
  private orbitYaw = 0.25;
  private orbitPitch = 0.08;
  private orbitDist = 3.05;
  private targetY = 0.92;
  private rafId = 0;
  private running = false;
  private lastTs = 0;
  private time = 0;
  private dragging = false;
  private lastPtr = { x: 0, y: 0 };
  private loader = new GLTFLoader();

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || 640, container.clientHeight || 420);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x11171f);
    this.scene.fog = new THREE.Fog(0x11171f, 6, 16);
    this.scene.environment = createSunlitEnvMap(this.renderer);

    this.camera = new THREE.PerspectiveCamera(
      36,
      (container.clientWidth || 640) / Math.max(1, container.clientHeight || 420),
      0.05,
      40
    );

    // Hangar lighting rig (cool key + warm fill + twin rim lights)
    const key = new THREE.DirectionalLight(0xcbe0ff, 2.2);
    key.position.set(2.4, 3.6, 2.8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xffbe80, 0.95);
    fill.position.set(-2.8, 1.8, 2.2);
    this.scene.add(fill);

    const rimL = new THREE.DirectionalLight(0x52c8ff, 1.35);
    rimL.position.set(-2.6, 2.4, -2.5);
    this.scene.add(rimL);

    const rimR = new THREE.DirectionalLight(0xff9b66, 1.1);
    rimR.position.set(2.6, 2.2, -2.4);
    this.scene.add(rimR);

    this.scene.add(new THREE.HemisphereLight(0x88aadd, 0x22201c, 0.48));

    // Matte dark studio floor + subtle glowing turntable ring
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(6, 48),
      new THREE.MeshStandardMaterial({ color: 0x161d26, roughness: 0.92, metalness: 0.08 })
    );
    floor.rotation.x = -Math.PI * 0.5;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.72, 48),
      new THREE.MeshBasicMaterial({ color: 0x22e6c3, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.004;
    this.scene.add(ring);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastPtr = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.orbitYaw -= (e.clientX - this.lastPtr.x) * 0.008;
      this.orbitPitch = Math.max(-0.22, Math.min(0.62, this.orbitPitch + (e.clientY - this.lastPtr.y) * 0.006));
      this.lastPtr = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointerup', () => {
      this.dragging = false;
    });

    this.setAgent('kestrel');
  }

  setAgent(id: AgentId) {
    this.agentId = id;
    if (this.currentRig) this.scene.remove(this.currentRig.root);
    if (this.customGlb) {
      this.scene.remove(this.customGlb);
      this.customGlb = null;
    }
    this.currentRig = createCharacterRig(id, { armed: false, forViewer: true });
    // Rotate character so front (-Z local) faces camera (+Z)
    this.currentRig.root.rotation.y = Math.PI;
    poseCharacterRig(this.currentRig, this.pose, this.time);
    this.scene.add(this.currentRig.root);
  }

  /** Optional hook: try loading an externally generated Meshy/Tripo rigged GLB from /models/<agentId>.glb. */
  async loadCustomGlb(url: string): Promise<boolean> {
    return new Promise((resolve) => {
      this.loader.load(
        url,
        (gltf) => {
          if (this.currentRig) this.currentRig.root.visible = false;
          if (this.customGlb) this.scene.remove(this.customGlb);
          const root = gltf.scene;
          const box = new THREE.Box3().setFromObject(root);
          const h = Math.max(0.01, box.max.y - box.min.y);
          root.scale.setScalar(1.78 / h);
          const scaled = new THREE.Box3().setFromObject(root);
          root.position.y -= scaled.min.y;
          this.customGlb = root;
          this.scene.add(root);
          resolve(true);
        },
        undefined,
        () => resolve(false)
      );
    });
  }

  setPose(pose: ViewerPose) {
    this.pose = pose;
    if (this.currentRig) poseCharacterRig(this.currentRig, pose, this.time);
  }

  setPreset(preset: ViewerCamPreset) {
    const p = VIEW_CAM[preset];
    this.orbitYaw = Math.atan2(p.x, p.z);
    this.orbitDist = Math.hypot(p.x, p.z);
    this.orbitPitch = Math.atan2(p.y - p.ty, Math.max(0.01, this.orbitDist));
    this.targetY = p.ty;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.resize();
    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  resize() {
    const w = this.container.clientWidth || 640;
    const h = Math.max(1, this.container.clientHeight || 420);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private loop = (ts: number) => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.time += dt;

    if (this.currentRig && this.currentRig.root.visible) {
      poseCharacterRig(this.currentRig, this.pose, this.time);
    }

    const r = this.orbitDist;
    this.camera.position.set(
      Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * r,
      this.targetY + Math.sin(this.orbitPitch) * r,
      Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * r
    );
    this.camera.lookAt(0, this.targetY, 0);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.stop();
    this.renderer.dispose();
  }
}

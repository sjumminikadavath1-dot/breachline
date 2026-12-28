import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CameraModifierStack } from './cameraRig';
import type {
  AbilityDef,
  AbilitySlot,
  AgentId,
  BotSnapshot,
  HudState,
  KillFeedEntry,
  PlayerSettings,
  RoundPhase,
  SpikeState,
  Team,
  Vec3,
  WeaponId,
  WeaponSlot
} from './types';
import {
  AGENTS,
  ALLY_NAMES,
  DIFFICULTY_TUNING,
  ECONOMY,
  ENEMY_NAMES,
  SHIELD_OPTIONS,
  WEAPONS
} from './config';
import {
  BUY_BARRIERS,
  DEATHMATCH_SPAWNS,
  getSiteAt,
  MAP_BOUNDS,
  MAP_BOXES,
  raycastMap,
  resolveMovementCollision,
  ROUTE_MID_TO_A,
  ROUTE_MID_TO_B,
  ROUTE_TO_A_ATK,
  ROUTE_TO_B_ATK,
  segmentIntersectsSphere,
  SITE_ZONES,
  SPAWNS
} from './map';
import { createMaterialPalette, createSunlitEnvMap } from './textures';
import { TacticalAudio } from './audio';
import { WeaponViewmodel } from './viewmodel';
import { BotEntity, chooseBotWeapon, createAgentMesh, getBotTuning, getHitboxResult } from './bots';
import { EffectsManager } from './effects';

const PLAYER_RADIUS = 0.42;
const STAND_HEIGHT = 1.85;
const CROUCH_HEIGHT = 1.3;
const STAND_EYE = 1.62;
const CROUCH_EYE = 1.1;
const GRAVITY = 26;
const BASE_FOV = 74;

/** UE5.8-style post-process golden-hour split-tone grading + subtle optical vignette. */
const GoldenGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.24 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      // Warm amber highlights & subtle cool slate shadows
      vec3 shadowTint = vec3(0.95, 0.98, 1.04);
      vec3 highTint = vec3(1.05, 1.01, 0.95);
      col *= mix(shadowTint, highTint, smoothstep(0.18, 0.78, luma));
      // Subtle physical lens edge vignette
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * uVignette * 2.1;
      col *= clamp(vig, 0.55, 1.0);
      gl_FragColor = vec4(col, tex.a);
    }
  `
};

export class BreachlineEngine {
  private container: HTMLElement;
  private onHud: (state: HudState) => void;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cameraRig = new CameraModifierStack();
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private muzzleLight!: THREE.PointLight;
  private muzzleLightTimer = 0;
  private viewmodel: WeaponViewmodel;
  private effects: EffectsManager;
  readonly audio = new TacticalAudio();
  private sunLight!: THREE.DirectionalLight;
  private envTex: THREE.Texture | null = null;
  private dustPoints: THREE.Points | null = null;
  private buyBarrierMeshes: THREE.Mesh[] = [];
  private mapMeshes: THREE.Object3D[] = [];
  private bots: BotEntity[] = [];

  settings: PlayerSettings;
  private phase: RoundPhase = 'menu';
  private playerTeam: Team = 'attack';
  private roundNumber = 1;
  private scoreAttack = 0;
  private scoreDefend = 0;
  private timer = 0;
  private halftimeDone = false;
  private worldTime = 0;

  // Player state
  private px = 0;
  private py = 0;
  private pz = 23.5;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = 0;
  private pitch = 0;
  private grounded = true;
  private crouching = false;
  private walking = false;
  private alive = true;
  private hp = 100;
  private shield = 0;
  private maxShield = 0;
  private credits = ECONOMY.startCredits;
  private lossStreak = 0;
  private kills = 0;
  private deaths = 0;
  private headshots = 0;
  private roundKills = 0;
  private stepAccum = 0;
  private dashTimer = 0;
  private dashVx = 0;
  private dashVz = 0;
  private healRemaining = 0;
  private slowAmount = 0;
  private flashAlpha = 0;
  private damageFlash = 0;
  private damageAngle: number | null = null;
  private healFlash = 0;

  // Weapons & inventory
  private primaryId: WeaponId | null = null;
  private sidearmId: WeaponId = 'pulse';
  private slot: WeaponSlot = 'sidearm';
  private ammoMap: Record<WeaponId, { mag: number; res: number }> = {} as Record<WeaponId, { mag: number; res: number }>;
  private fireCooldown = 0;
  private reloading = false;
  private reloadElapsed = 0;
  private spreadBloom = 0;
  private hitMarker: 'none' | 'body' | 'head' | 'kill' = 'none';
  private hitMarkerTimer = 0;
  private isAds = false;

  // Abilities & Ultimate
  private abilityCharges: Record<AbilitySlot, number> = { C: 1, Q: 1, E: 1, X: 0 };
  private abilityCooldowns: Record<AbilitySlot, number> = { C: 0, Q: 0, E: 0, X: 0 };
  private ultPoints = 0;
  private ultRequired = 5;
  private ultActiveTimer = 0;
  private ultKnivesAmmo = 5;

  // Spike
  private playerHasSpike = false;
  private spikeState: SpikeState = 'carried';
  private spikePos: Vec3 = { x: 0, y: 0, z: 23.5 };
  private spikeSite: 'A' | 'B' | null = null;
  private spikeTimer = ECONOMY.spikeDuration;
  private spikeTickAccum = 0;
  private plantProgress = 0;
  private defuseProgress = 0;
  private holdingAction = false;
  private canPlant = false;
  private canDefuse = false;

  // UI & Input state
  private keys = new Set<string>();
  private moveJoy = { x: 0, y: 0 };
  private manualFire = false;
  private buyOpen = false;
  private scoreboardOpen = false;
  private pointerLocked = false;
  private isTouchDevice = false;
  private bannerTitle = '';
  private bannerSub = '';
  private bannerTone: 'attack' | 'defend' | 'gold' | 'neutral' = 'neutral';
  private killFeed: KillFeedEntry[] = [];
  private nextFeedId = 1;
  private hudEmitAccum = 0;
  private dmRespawnTimer = 0;
  private dmTargetKills = 20;
  private rafId = 0;
  private lastTs = 0;
  private menuCamAngle = 0;

  // Death camera / spectate
  private spectateBot: BotEntity | null = null;

  constructor(container: HTMLElement, settings: PlayerSettings, onHud: (state: HudState) => void) {
    this.container = container;
    this.settings = { ...settings };
    this.onHud = onHud;
    this.isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches;

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.settings.quality === 'high',
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.settings.quality === 'high' ? 1.5 : 1.0));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = this.settings.quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe6ba8a);
    this.scene.fog = new THREE.FogExp2(0xe6b98b, 0.0125);

    this.camera = new THREE.PerspectiveCamera(
      BASE_FOV,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.08,
      200
    );
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.viewmodel = new WeaponViewmodel();
    this.camera.add(this.viewmodel.group);

    // Dynamic warm muzzle-flash point light casting real orange illumination onto gun & nearby walls
    this.muzzleLight = new THREE.PointLight(0xffa94d, 0, 14, 2);
    this.muzzleLight.position.set(0.18, -0.05, -0.9);
    this.camera.add(this.muzzleLight);

    this.effects = new EffectsManager(this.scene);

    this.setupLighting();
    this.buildMap();
    this.resetAmmo();
    this.syncAgentConfig();

    // Photorealistic HDR optical bloom + golden-hour split-tone vignette + ACES Filmic output
    const w = container.clientWidth || window.innerWidth;
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.21, 0.38, 0.94);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new ShaderPass(GoldenGradeShader));
    this.composer.addPass(new OutputPass());

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);

    this.lastTs = performance.now();
    this.loop(this.lastTs);
  }

  private setupLighting() {
    // Warm-gold vs cool-twilight hemisphere fill for cinematic golden-hour crevice bounce
    const hemi = new THREE.HemisphereLight(0x88b4e0, 0xba7c48, 0.82);
    this.scene.add(hemi);

    // Low-angle diagonal amber golden-hour sun casting long dramatic shadows across Solaris
    this.sunLight = new THREE.DirectionalLight(0xffbe73, 2.35);
    this.sunLight.position.set(44, 17, 26);
    this.sunLight.castShadow = this.settings.quality === 'high';
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 140;
    const d = 44;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.scene.add(this.sunLight);

    // Cool twilight-cerulean rim light from opposite sky for razor-sharp silhouette pop
    const rim = new THREE.DirectionalLight(0x69a7ea, 0.72);
    rim.position.set(-34, 20, -28);
    this.scene.add(rim);

    // Warm subtle floor-bounce fill so shadowed walls keep crisp detail
    const bounce = new THREE.DirectionalLight(0xf2a666, 0.34);
    bounce.position.set(-12, 3, 22);
    this.scene.add(bounce);

    // Golden-hour sunset sky dome gradient with layered sunlit wispy clouds
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 512;
    skyCanvas.height = 256;
    const sctx = skyCanvas.getContext('2d')!;
    const grad = sctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, '#2C4F78');
    grad.addColorStop(0.32, '#5F8BB5');
    grad.addColorStop(0.56, '#D9996C');
    grad.addColorStop(0.76, '#FFD296');
    grad.addColorStop(0.92, '#F2BE86');
    grad.addColorStop(1.0, '#D49866');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 512, 256);
    // Wispy backlit cirrus & stratocumulus sunset clouds
    for (let i = 0; i < 28; i++) {
      const cx = (i * 97) % 512;
      const cy = 62 + ((i * 43) % 72);
      const cw = 36 + ((i * 29) % 70);
      const ch = 6 + (i % 4) * 3;
      const cg = sctx.createRadialGradient(cx, cy, 2, cx, cy, cw);
      cg.addColorStop(0, i % 2 === 0 ? 'rgba(255,226,184,0.38)' : 'rgba(204,132,96,0.26)');
      cg.addColorStop(1, 'rgba(255,210,160,0)');
      sctx.save();
      sctx.translate(cx, cy);
      sctx.scale(1, ch / cw);
      sctx.fillStyle = cg;
      sctx.beginPath();
      sctx.arc(0, 0, cw, 0, Math.PI * 2);
      sctx.fill();
      sctx.restore();
    }
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(125, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    this.scene.add(sky);

    // Visible low golden sun disc + warm atmospheric corona aligned with directional sun vector
    const sunDir = this.sunLight.position.clone().normalize().multiplyScalar(114);
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(6.5, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff3cf, fog: false })
    );
    sunDisc.position.copy(sunDir);
    sunDisc.lookAt(0, 0, 0);
    this.scene.add(sunDisc);

    const haloCanvas = document.createElement('canvas');
    haloCanvas.width = 128;
    haloCanvas.height = 128;
    const hctx = haloCanvas.getContext('2d')!;
    const hGrad = hctx.createRadialGradient(64, 64, 6, 64, 64, 64);
    hGrad.addColorStop(0, 'rgba(255, 232, 168, 0.92)');
    hGrad.addColorStop(0.35, 'rgba(255, 178, 92, 0.42)');
    hGrad.addColorStop(1, 'rgba(255, 148, 66, 0)');
    hctx.fillStyle = hGrad;
    hctx.fillRect(0, 0, 128, 128);
    const sunHalo = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 46),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(haloCanvas),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false
      })
    );
    sunHalo.position.copy(sunDir.clone().multiplyScalar(0.98));
    sunHalo.lookAt(0, 0, 0);
    this.scene.add(sunHalo);

    // Sunlit procedural environment cubemap for metallic guns, visors, steel crates & glass panes
    if (!this.envTex) {
      this.envTex = createSunlitEnvMap(this.renderer);
    }
    this.scene.environment = this.settings.quality === 'high' ? this.envTex : null;

    // Seamless 4-edge feathered volumetric golden-hour sunbeam haze (zero hard plane edges!)
    if (this.settings.quality === 'high') {
      const shaftCanvas = document.createElement('canvas');
      shaftCanvas.width = 128;
      shaftCanvas.height = 128;
      const shctx = shaftCanvas.getContext('2d')!;
      const sg = shctx.createRadialGradient(64, 64, 4, 64, 64, 62);
      sg.addColorStop(0.0, 'rgba(255, 214, 140, 0.14)');
      sg.addColorStop(0.45, 'rgba(255, 194, 112, 0.06)');
      sg.addColorStop(1.0, 'rgba(255, 184, 96, 0.0)');
      shctx.fillStyle = sg;
      shctx.fillRect(0, 0, 128, 128);
      const shaftTex = new THREE.CanvasTexture(shaftCanvas);
      const shaftMat = new THREE.MeshBasicMaterial({
        map: shaftTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false
      });
      [
        { x: 18, y: 5.5, z: -2, sx: 14, sy: 22 },
        { x: -1, y: 6.0, z: -1, sx: 13, sy: 24 },
        { x: -18, y: 5.5, z: -1, sx: 13, sy: 22 }
      ].forEach((s) => {
        const beam = new THREE.Mesh(new THREE.PlaneGeometry(s.sx, s.sy), shaftMat);
        beam.position.set(s.x, s.y, s.z);
        beam.rotation.set(0.18, 0.55, -0.72);
        this.scene.add(beam);
      });
    }

    // Backlit golden floating courtyard dust motes
    const dustCount = 220;
    const dustPositions = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPositions[i * 3] = (Math.random() - 0.5) * 58;
      dustPositions[i * 3 + 1] = 0.6 + Math.random() * 6.8;
      dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 54;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xffdca0,
      size: 0.16,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.dustPoints.visible = this.settings.quality === 'high';
    this.scene.add(this.dustPoints);
  }

  private buildMap() {
    this.mapMeshes.forEach((m) => this.scene.remove(m));
    this.mapMeshes = [];
    this.buyBarrierMeshes.forEach((m) => this.scene.remove(m));
    this.buyBarrierMeshes = [];

    const high = this.settings.quality === 'high';
    const ext = createMaterialPalette(high);
    const palette = ext.materials;
    const addMesh = (mesh: THREE.Object3D) => {
      this.scene.add(mesh);
      this.mapMeshes.push(mesh);
    };

    // Main arena floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP_BOUNDS.width + 2, MAP_BOUNDS.depth + 2),
      palette.floorMain
    );
    floor.rotation.x = -Math.PI * 0.5;
    floor.receiveShadow = true;
    addMesh(floor);

    // Painted Site A & B pads + raised bevel curbing, perimeter LED strips & corner tactical bollards
    const bollardGeo = new THREE.CylinderGeometry(0.16, 0.2, 0.72, 12);
    const bollardCapGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.12, 12);
    SITE_ZONES.forEach((zone) => {
      const mat = zone.id === 'A' ? palette.floorSiteA : palette.floorSiteB;
      const glowMat = zone.id === 'A' ? ext.glowAmberMat : ext.glowTealMat;
      const w = zone.maxX - zone.minX;
      const d = zone.maxZ - zone.minZ;
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      pad.rotation.x = -Math.PI * 0.5;
      pad.position.set(zone.center.x, 0.015, zone.center.z);
      pad.receiveShadow = true;
      addMesh(pad);

      // Thin raised steel curb strips along site perimeter
      const curbH = 0.05;
      const curbT = 0.16;
      [
        { x: zone.center.x, z: zone.minZ, cw: w, cd: curbT },
        { x: zone.center.x, z: zone.maxZ, cw: w, cd: curbT },
        { x: zone.minX, z: zone.center.z, cw: curbT, cd: d },
        { x: zone.maxX, z: zone.center.z, cw: curbT, cd: d }
      ].forEach((s) => {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(s.cw, curbH, s.cd), glowMat);
        curb.position.set(s.x, curbH * 0.5, s.z);
        addMesh(curb);
      });

      // Corner tactical bollards with illuminated ring caps
      [
        [zone.minX + 0.35, zone.minZ + 0.35],
        [zone.maxX - 0.35, zone.minZ + 0.35],
        [zone.minX + 0.35, zone.maxZ - 0.35],
        [zone.maxX - 0.35, zone.maxZ - 0.35]
      ].forEach(([bx, bz]) => {
        const bol = new THREE.Mesh(bollardGeo, ext.plinthMat);
        bol.position.set(bx, 0.36, bz);
        bol.castShadow = high;
        addMesh(bol);
        const cap = new THREE.Mesh(bollardCapGeo, glowMat);
        cap.position.set(bx, 0.68, bz);
        addMesh(cap);
      });
    });

    // Architectural volumes + layered high-poly trim (plinth skirts, stepped cornices, crate corner posts, bridge trusses)
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    MAP_BOXES.forEach((b) => {
      const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
      const mesh = new THREE.Mesh(geo, palette[b.mat]);
      mesh.position.set(b.x, b.y, b.z);
      mesh.castShadow = high && b.h > 0.6;
      mesh.receiveShadow = true;
      addMesh(mesh);

      const isWall =
        (b.mat === 'sandstone' || b.mat === 'sandstoneDark' || b.mat === 'pillar') &&
        b.h >= 2.2 &&
        b.y - b.h * 0.5 <= 0.1;

      if (isWall) {
        // Dark weathered basalt/slate base plinth molding grounding wall into sand
        const plinthH = 0.36;
        const plinth = new THREE.Mesh(unitBox, ext.plinthMat);
        plinth.scale.set(b.w + 0.16, plinthH, b.d + 0.16);
        plinth.position.set(b.x, plinthH * 0.5, b.z);
        plinth.receiveShadow = true;
        addMesh(plinth);

        // Stepped sunlit cream-sandstone coping cornice cap casting crisp overhang shadow
        const capH = 0.22;
        const cap = new THREE.Mesh(unitBox, ext.corniceMat);
        cap.scale.set(b.w + 0.28, capH, b.d + 0.28);
        cap.position.set(b.x, b.y + b.h * 0.5 + capH * 0.45, b.z);
        cap.castShadow = high;
        cap.receiveShadow = true;
        addMesh(cap);

        // Corner bevel pilaster ribs on interior divider walls/pillars
        if (high && b.w < 20 && b.d < 20) {
          const pSize = 0.28;
          [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1]
          ].forEach(([sx, sz]) => {
            const pil = new THREE.Mesh(unitBox, ext.plinthMat);
            pil.scale.set(pSize, b.h + 0.08, pSize);
            pil.position.set(b.x + sx * (b.w * 0.5 - 0.06), b.y, b.z + sz * (b.d * 0.5 - 0.06));
            addMesh(pil);
          });
        }
      }

      // Raised bevel corner steel trim frame on glowing energy crates & shipping containers
      if (high && (b.mat === 'crateCyan' || b.mat === 'crateMetal')) {
        const edgeW = 0.11;
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1]
        ].forEach(([sx, sz]) => {
          const post = new THREE.Mesh(unitBox, ext.steelTrimMat);
          post.scale.set(edgeW, b.h + 0.05, edgeW);
          post.position.set(b.x + sx * (b.w * 0.5 - 0.01), b.y, b.z + sz * (b.d * 0.5 - 0.01));
          addMesh(post);
        });
      }

      // Bridge overpass parapet curbs & angled concrete/steel support knee-braces (matches Solaris hero art!)
      if (b.id === 'mid_bridge' || b.id === 'a_overpass' || b.id === 'b_overpass') {
        const railH = 0.42;
        [-1, 1].forEach((side) => {
          const rail = new THREE.Mesh(unitBox, ext.plinthMat);
          rail.scale.set(b.w + 0.04, railH, 0.24);
          rail.position.set(b.x, b.y + b.h * 0.5 + railH * 0.5, b.z + side * (b.d * 0.5 - 0.12));
          rail.castShadow = high;
          addMesh(rail);
        });
        // Diagonal under-bridge truss knee braces
        if (high) {
          [-1, 1].forEach((side) => {
            const brace = new THREE.Mesh(unitBox, ext.steelTrimMat);
            brace.scale.set(2.8, 0.36, b.d * 0.72);
            brace.position.set(b.x + side * (b.w * 0.5 - 1.15), b.y - 0.95, b.z);
            brace.rotation.z = side * 0.58;
            addMesh(brace);
          });
        }
      }
    });

    // Floating crisp site beacons high overhead so players orient immediately
    SITE_ZONES.forEach((zone) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.05, 0.1, 10, 28),
        new THREE.MeshBasicMaterial({
          color: zone.id === 'A' ? 0xf29e38 : 0x22d3be,
          transparent: true,
          opacity: 0.76
        })
      );
      ring.position.set(zone.center.x, 6.4, zone.center.z);
      ring.rotation.x = Math.PI * 0.5;
      addMesh(ring);
    });

    // Buy-phase translucent energy barriers
    BUY_BARRIERS.forEach((bb) => {
      const mat = new THREE.MeshBasicMaterial({
        color: bb.team === 'attack' ? 0xff4655 : 0x22e6c3,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bb.w, bb.h, bb.d), mat);
      mesh.position.set(bb.x, bb.y, bb.z);
      mesh.visible = false;
      this.scene.add(mesh);
      this.buyBarrierMeshes.push(mesh);
    });
  }

  private resetAmmo() {
    (Object.keys(WEAPONS) as WeaponId[]).forEach((id) => {
      this.ammoMap[id] = { mag: WEAPONS[id].magSize, res: WEAPONS[id].reserveAmmo };
    });
  }

  private refillAmmo() {
    (Object.keys(WEAPONS) as WeaponId[]).forEach((id) => {
      this.ammoMap[id].mag = WEAPONS[id].magSize;
      this.ammoMap[id].res = WEAPONS[id].reserveAmmo;
    });
  }

  private syncAgentConfig() {
    const ag = AGENTS[this.settings.agentId];
    this.abilityCharges = {
      C: ag.abilities.C.charges,
      Q: ag.abilities.Q.charges,
      E: ag.abilities.E.charges,
      X: 0
    };
    this.abilityCooldowns = { C: 0, Q: 0, E: 0, X: 0 };
    this.ultRequired = ag.abilities.X.ultPoints ?? 5;
  }

  updateSettings(partial: Partial<PlayerSettings>) {
    const prevQuality = this.settings.quality;
    this.settings = { ...this.settings, ...partial };
    this.audio.setMuted(this.settings.muted);
    if (partial.agentId && this.phase === 'menu') {
      this.syncAgentConfig();
    }
    if (partial.quality && partial.quality !== prevQuality) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.settings.quality === 'high' ? 1.5 : 1.0));
      this.renderer.shadowMap.enabled = this.settings.quality === 'high';
      this.sunLight.castShadow = this.settings.quality === 'high';
      this.scene.environment = this.settings.quality === 'high' ? this.envTex : null;
      if (this.dustPoints) this.dustPoints.visible = this.settings.quality === 'high';
      this.buildMap();
    }
    this.emitHud();
  }

  getActiveWeaponId(): WeaponId {
    if (this.slot === 'primary' && this.primaryId) return this.primaryId;
    if (this.slot === 'melee') return 'blade';
    return this.sidearmId;
  }

  startMatch() {
    this.audio.unlock();
    this.scoreAttack = 0;
    this.scoreDefend = 0;
    this.roundNumber = 1;
    this.halftimeDone = false;
    this.playerTeam = 'attack';
    this.credits = this.settings.mode === 'deathmatch' ? 9000 : ECONOMY.startCredits;
    this.lossStreak = 0;
    this.kills = 0;
    this.deaths = 0;
    this.headshots = 0;
    this.ultPoints = 0;
    this.killFeed = [];
    this.primaryId = this.settings.mode === 'deathmatch' ? 'razor' : null;
    this.sidearmId = this.settings.mode === 'deathmatch' ? 'sting' : 'pulse';
    this.slot = this.primaryId ? 'primary' : 'sidearm';
    this.resetAmmo();
    this.syncAgentConfig();
    this.rebuildBots();

    if (this.settings.mode === 'deathmatch') {
      this.startDeathmatch();
    } else {
      this.startRound();
    }
  }

  returnToMenu() {
    this.phase = 'menu';
    this.buyOpen = false;
    this.scoreboardOpen = false;
    this.manualFire = false;
    this.holdingAction = false;
    this.effects.clearRound();
    this.buyBarrierMeshes.forEach((m) => (m.visible = false));
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  private rebuildBots() {
    this.bots.forEach((b) => this.scene.remove(b.mesh));
    this.bots = [];

    const agentIds: AgentId[] = ['kestrel', 'sable', 'vita', 'blitz'];
    const playerTeam: Team = this.playerTeam;
    const enemyTeam: Team = playerTeam === 'attack' ? 'defend' : 'attack';

    // 4 Ally bots (skip allies in deathmatch? No, keep 3v5 or 4v5; in Deathmatch 1 player + 5 enemies is crisp!)
    const allyCount = this.settings.mode === 'deathmatch' ? 0 : 4;
    for (let i = 0; i < allyCount; i++) {
      const agId = agentIds[i % agentIds.length];
      const parts = createAgentMesh(playerTeam, agId, false);
      this.scene.add(parts.mesh);
      this.bots.push({
        id: `ally_${i}`,
        name: ALLY_NAMES[i],
        team: playerTeam,
        agentId: agId,
        alive: true,
        hp: 100,
        shield: 0,
        maxShield: 0,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vz: 0,
        yaw: 0,
        crouching: false,
        credits: ECONOMY.startCredits,
        weaponId: 'pulse',
        kills: 0,
        deaths: 0,
        assists: 0,
        fireCooldown: 0,
        reactionTimer: 0.4,
        targetSeen: false,
        burstCount: 0,
        flashedUntil: 0,
        revealedUntil: 0,
        slowUntil: 0,
        strafeDir: Math.random() < 0.5 ? -1 : 1,
        strafeTimer: 1.5,
        waypoints: [],
        wpIndex: 0,
        goalSite: i % 2 === 0 ? 'A' : 'B',
        hasSpike: false,
        planting: false,
        defusing: false,
        walkPhase: 0,
        hitFlash: 0,
        ...parts
      });
    }

    // 5 Enemy bots
    for (let i = 0; i < 5; i++) {
      const agId = agentIds[(i + 1) % agentIds.length];
      const parts = createAgentMesh(enemyTeam, agId, true);
      this.scene.add(parts.mesh);
      this.bots.push({
        id: `enemy_${i}`,
        name: ENEMY_NAMES[i],
        team: enemyTeam,
        agentId: agId,
        alive: true,
        hp: 100,
        shield: 0,
        maxShield: 0,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vz: 0,
        yaw: Math.PI,
        crouching: false,
        credits: ECONOMY.startCredits,
        weaponId: 'pulse',
        kills: 0,
        deaths: 0,
        assists: 0,
        fireCooldown: 0,
        reactionTimer: 0.45,
        targetSeen: false,
        burstCount: 0,
        flashedUntil: 0,
        revealedUntil: 0,
        slowUntil: 0,
        strafeDir: Math.random() < 0.5 ? -1 : 1,
        strafeTimer: 1.5,
        waypoints: [],
        wpIndex: 0,
        goalSite: i < 2 ? 'A' : i < 4 ? 'B' : 'A',
        hasSpike: false,
        planting: false,
        defusing: false,
        walkPhase: 0,
        hitFlash: 0,
        ...parts
      });
    }
  }

  private startDeathmatch() {
    this.phase = 'live';
    this.timer = 180;
    this.buyOpen = false;
    this.effects.clearRound();
    this.buyBarrierMeshes.forEach((m) => (m.visible = false));
    this.bannerTitle = 'DEATHMATCH';
    this.bannerSub = 'FIRST TO 20 KILLS';
    this.bannerTone = 'gold';
    this.respawnPlayerDM();
    this.bots.forEach((b, i) => {
      const sp = DEATHMATCH_SPAWNS[(i + 1) % DEATHMATCH_SPAWNS.length];
      b.alive = true;
      b.hp = 100;
      b.shield = 25;
      b.maxShield = 25;
      b.x = sp.x;
      b.y = 0;
      b.z = sp.z;
      b.weaponId = chooseBotWeapon(3500, this.settings.difficulty);
      b.mesh.visible = true;
      b.mesh.position.set(b.x, b.y, b.z);
      b.waypoints = [SITE_ZONES[i % 2].center, { x: 0, y: 0, z: 0 }];
      b.wpIndex = 0;
    });
    this.emitHud();
  }

  private respawnPlayerDM() {
    const sp = DEATHMATCH_SPAWNS[Math.floor(Math.random() * DEATHMATCH_SPAWNS.length)];
    this.px = sp.x;
    this.py = 0;
    this.pz = sp.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = Math.atan2(this.px, this.pz); // look roughly toward mid
    this.pitch = 0;
    this.hp = 100;
    this.shield = 50;
    this.maxShield = 50;
    this.alive = true;
    this.reloading = false;
    this.isAds = false;
    this.flashAlpha = 0;
    this.refillAmmo();
  }

  private startRound() {
    this.effects.clearRound();
    this.cameraRig.reset();
    this.phase = 'buy';
    this.timer = ECONOMY.buyDuration;
    this.roundKills = 0;
    this.buyOpen = false;
    this.plantProgress = 0;
    this.defuseProgress = 0;
    this.holdingAction = false;
    this.spikeTimer = ECONOMY.spikeDuration;
    this.spikeSite = null;
    this.spikeState = 'carried';
    this.spectateBot = null;
    this.reloading = false;
    this.isAds = false;
    this.flashAlpha = 0;
    this.damageFlash = 0;
    this.healRemaining = 0;
    this.ultActiveTimer = 0;
    this.refillAmmo();

    // Reset free signature charge
    const ag = AGENTS[this.settings.agentId];
    this.abilityCooldowns = { C: 0, Q: 0, E: 0, X: 0 };
    if (this.abilityCharges.Q < 1 && ag.abilities.Q.cost === 0) this.abilityCharges.Q = 1;
    if (this.abilityCharges.E < 1 && ag.abilities.E.cost === 0) this.abilityCharges.E = 1;

    // Position player at spawn facing arena
    const pSpawns = SPAWNS[this.playerTeam];
    this.px = pSpawns[0].x;
    this.py = 0;
    this.pz = pSpawns[0].z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = this.playerTeam === 'attack' ? 0 : Math.PI;
    this.pitch = 0;
    this.hp = 100;
    this.alive = true;
    this.playerHasSpike = this.playerTeam === 'attack';

    this.slot = this.primaryId ? 'primary' : 'sidearm';
    this.viewmodel.setWeapon(this.getActiveWeaponId());

    // Position bots & pick round site strat
    const atkPlanSite: 'A' | 'B' = Math.random() < 0.5 ? 'A' : 'B';
    const enemyAttack = this.playerTeam === 'defend';
    let spikeAssigned = !enemyAttack; // player holds spike when attacking
    let allyIdx = 1;
    let enemyIdx = 0;

    this.bots.forEach((b) => {
      b.alive = true;
      b.hp = 100;
      b.crouching = false;
      b.flashedUntil = 0;
      b.revealedUntil = 0;
      b.slowUntil = 0;
      b.planting = false;
      b.defusing = false;
      b.fireCooldown = 0.25;
      b.targetSeen = false;
      b.lastKnownPos = null;
      b.lastKnownUntil = 0;
      b.burstCount = 0;
      b.hasSpike = false;

      if (b.credits >= 2900) {
        b.shield = 50;
        b.maxShield = 50;
      } else if (b.credits >= 1200) {
        b.shield = 25;
        b.maxShield = 25;
      } else {
        b.shield = 0;
        b.maxShield = 0;
      }
      b.weaponId = chooseBotWeapon(b.credits, this.settings.difficulty);

      const spList = SPAWNS[b.team];
      const sp = b.team === this.playerTeam ? spList[allyIdx++ % spList.length] : spList[enemyIdx++ % spList.length];
      b.x = sp.x;
      b.y = 0;
      b.z = sp.z;
      b.yaw = b.team === 'attack' ? 0 : Math.PI;
      b.mesh.position.set(b.x, b.y, b.z);
      b.mesh.rotation.y = b.yaw;
      b.mesh.visible = true;

      if (b.team === 'attack') {
        if (!spikeAssigned) {
          b.hasSpike = true;
          spikeAssigned = true;
        }
        const splitMid = Math.random() < 0.35;
        b.goalSite = atkPlanSite;
        if (atkPlanSite === 'A') {
          b.waypoints = splitMid ? [...ROUTE_MID_TO_A] : [...ROUTE_TO_A_ATK];
        } else {
          b.waypoints = splitMid ? [...ROUTE_MID_TO_B] : [...ROUTE_TO_B_ATK];
        }
      } else {
        // Defender anchoring A, Mid, B
        const idx = b.team === this.playerTeam ? allyIdx : enemyIdx;
        if (idx % 3 === 0) {
          b.goalSite = 'A';
          b.waypoints = [
            { x: 19, y: 0, z: -12 },
            { x: 19.5, y: 0, z: -4 }
          ];
        } else if (idx % 3 === 1) {
          b.goalSite = 'B';
          b.waypoints = [
            { x: -19, y: 0, z: -12 },
            { x: -19.5, y: 0, z: -4 }
          ];
        } else {
          b.goalSite = Math.random() < 0.5 ? 'A' : 'B';
          b.waypoints = [
            { x: 0, y: 0, z: -10 },
            { x: Math.random() < 0.5 ? 2 : -2, y: 0, z: -3.5 }
          ];
        }
      }
      b.wpIndex = 0;
    });

    this.buyBarrierMeshes.forEach((m) => (m.visible = true));
    this.bannerTitle = `ROUND ${this.roundNumber}`;
    this.bannerSub = this.playerTeam === 'attack' ? 'BUY PHASE · PLANT SPIKE' : 'BUY PHASE · DEFEND SITES';
    this.bannerTone = this.playerTeam;
    this.emitHud();
  }

  skipBuyPhase() {
    if (this.phase !== 'buy') return;
    this.timer = 0.05;
    this.buyOpen = false;
  }

  setBuyOpen(open: boolean) {
    if (this.phase !== 'buy' && this.settings.mode !== 'deathmatch') return;
    this.buyOpen = open;
    if (open && document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }
    this.emitHud();
  }

  setScoreboardOpen(open: boolean) {
    this.scoreboardOpen = open;
    this.emitHud();
  }

  buyWeapon(id: WeaponId) {
    if (this.phase !== 'buy' && this.settings.mode !== 'deathmatch') return;
    const def = WEAPONS[id];
    if (this.settings.mode !== 'deathmatch') {
      if (this.credits < def.cost) return;
      if (def.slot === 'primary' && this.primaryId === id) return;
      if (def.slot === 'sidearm' && this.sidearmId === id) return;
      this.credits -= def.cost;
    }
    if (def.slot === 'primary') {
      this.primaryId = id;
      this.slot = 'primary';
    } else if (def.slot === 'sidearm') {
      this.sidearmId = id;
      this.slot = 'sidearm';
    }
    this.ammoMap[id] = { mag: def.magSize, res: def.reserveAmmo };
    this.viewmodel.setWeapon(id);
    this.audio.playBuy();
    this.emitHud();
  }

  buyShield(kind: 'light' | 'heavy') {
    if (this.phase !== 'buy') return;
    const opt = SHIELD_OPTIONS.find((s) => s.id === kind)!;
    if (this.shield >= opt.amount || this.credits < opt.cost) return;
    this.credits -= opt.cost;
    this.shield = opt.amount;
    this.maxShield = opt.amount;
    this.audio.playBuy();
    this.emitHud();
  }

  buyAbility(slot: AbilitySlot) {
    if (this.phase !== 'buy' || slot === 'X') return;
    const def: AbilityDef = AGENTS[this.settings.agentId].abilities[slot];
    if (def.cost <= 0 || this.abilityCharges[slot] >= def.charges) return;
    if (this.credits < def.cost) return;
    this.credits -= def.cost;
    this.abilityCharges[slot] += 1;
    this.audio.playBuy();
    this.emitHud();
  }

  switchSlot(slot: WeaponSlot) {
    if (slot === 'primary' && !this.primaryId) return;
    this.slot = slot;
    this.reloading = false;
    this.isAds = false;
    this.viewmodel.setWeapon(this.getActiveWeaponId());
    this.emitHud();
  }

  triggerReload() {
    if (this.ultActiveTimer > 0) return;
    const wId = this.getActiveWeaponId();
    const def = WEAPONS[wId];
    if (def.magSize === 0) return;
    const ammo = this.ammoMap[wId];
    if (this.reloading || ammo.mag >= def.magSize || ammo.res <= 0) return;
    this.reloading = true;
    this.reloadElapsed = 0;
    this.isAds = false;
    this.audio.playReload();
  }

  toggleAds(force?: boolean) {
    const w = WEAPONS[this.getActiveWeaponId()];
    if (w.category === 'Melee' || this.reloading) {
      this.isAds = false;
      return;
    }
    this.isAds = force !== undefined ? force : !this.isAds;
  }

  triggerJump() {
    if (!this.alive || this.phase === 'menu' || !this.grounded) return;
    this.vy = 8.6;
    this.grounded = false;
  }

  setCrouch(val: boolean) {
    this.crouching = val;
  }

  setManualFire(down: boolean) {
    this.audio.unlock();
    this.manualFire = down;
  }

  setHoldingAction(down: boolean) {
    this.holdingAction = down;
  }

  setMoveJoystick(x: number, y: number) {
    this.moveJoy.x = x;
    this.moveJoy.y = y;
  }

  addLookDelta(dx: number, dy: number) {
    const sens = 0.0032 * this.settings.sensitivity * (this.isAds ? 0.56 : 1);
    this.yaw -= dx * sens;
    this.pitch = Math.max(-1.36, Math.min(1.36, this.pitch - dy * sens));
  }

  onKeyDown(code: string) {
    this.audio.unlock();
    this.keys.add(code);
    if (this.phase === 'menu' || this.phase === 'match_over') return;
    if (code === 'KeyR') this.triggerReload();
    else if (code === 'Digit1') this.switchSlot('primary');
    else if (code === 'Digit2') this.switchSlot('sidearm');
    else if (code === 'Digit3') this.switchSlot('melee');
    else if (code === 'KeyB') this.setBuyOpen(!this.buyOpen);
    else if (code === 'Space') this.triggerJump();
    else if (code === 'KeyC') this.useAbility('C');
    else if (code === 'KeyQ') this.useAbility('Q');
    else if (code === 'KeyE') this.useAbility('E');
    else if (code === 'KeyX') this.useAbility('X');
    else if (code === 'Digit4' || code === 'KeyF') this.holdingAction = true;
    else if (code === 'Tab') this.setScoreboardOpen(true);
    else if (code === 'ControlLeft' || code === 'ControlRight') this.crouching = true;
    else if (code === 'Escape' && this.buyOpen) this.setBuyOpen(false);
  }

  onKeyUp(code: string) {
    this.keys.delete(code);
    if (code === 'Digit4' || code === 'KeyF') this.holdingAction = false;
    else if (code === 'Tab') this.setScoreboardOpen(false);
    else if (code === 'ControlLeft' || code === 'ControlRight') this.crouching = false;
  }

  requestPointerLock() {
    this.audio.unlock();
    if (!this.isTouchDevice && !this.buyOpen && this.phase !== 'menu' && this.phase !== 'match_over') {
      this.renderer.domElement.requestPointerLock?.();
    }
  }

  /** UE5.8 GAS-style active gameplay tags derived from current player state. */
  private getActiveTags(): Set<string> {
    const tags = new Set<string>();
    if (!this.alive) tags.add('State.Dead');
    if (this.buyOpen) tags.add('State.BuyOpen');
    if (this.dashTimer > 0) tags.add('State.Dashing');
    if (this.holdingAction && this.canPlant) tags.add('State.Planting');
    if (this.holdingAction && this.canDefuse) tags.add('State.Defusing');
    if (this.flashAlpha > 0.35) tags.add('State.Flashed');
    if (this.reloading) tags.add('State.Reloading');
    if (this.slowAmount > 0) tags.add('State.Slowed');
    return tags;
  }

  /** UE5.8 AISense_Hearing stimulus: alerts opposing bots within radius to investigate noise. */
  private emitNoiseStimulus(x: number, z: number, radius: number, sourceTeam: Team) {
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive || b.team === sourceTeam) continue;
      if (Math.hypot(b.x - x, b.z - z) <= radius) {
        b.lastKnownPos = { x, y: 0, z };
        b.lastKnownUntil = this.worldTime + 4.8;
      }
    }
  }

  useAbility(slot: AbilitySlot) {
    if (this.phase !== 'live' && this.phase !== 'buy') return;
    const tags = this.getActiveTags();
    if (tags.has('State.Dead') || tags.has('State.BuyOpen') || tags.has('State.Planting') || tags.has('State.Defusing')) {
      return;
    }
    const def = AGENTS[this.settings.agentId].abilities[slot];
    // Prevent offensive throws mid-dash; allow defensive dash/heal panic plays even when flashed
    if (tags.has('State.Dashing') && def.kind !== 'updraft') return;
    if (tags.has('State.Flashed') && def.kind !== 'dash' && def.kind !== 'heal' && def.kind !== 'ult_resurge') return;

    if (slot === 'X') {
      if (this.ultPoints < this.ultRequired) return;
      this.ultPoints = 0;
    } else {
      if (this.abilityCharges[slot] <= 0 || this.abilityCooldowns[slot] > 0) return;
      if (this.phase === 'buy' && (def.kind === 'frag' || def.kind === 'flash' || def.kind === 'recon')) return;
      this.abilityCharges[slot] -= 1;
      if (def.cooldown) this.abilityCooldowns[slot] = def.cooldown;
    }

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const targetDist = Math.min(
      14,
      raycastMap(this.px, this.py + STAND_EYE, this.pz, fwdX, 0, fwdZ, 16, this.effects.getWallColliders(), this.phase === 'buy') - 1.2
    );
    const tx = Math.max(MAP_BOUNDS.minX + 2, Math.min(MAP_BOUNDS.maxX - 2, this.px + fwdX * Math.max(3.5, targetDist)));
    const tz = Math.max(MAP_BOUNDS.minZ + 2, Math.min(MAP_BOUNDS.maxZ - 2, this.pz + fwdZ * Math.max(3.5, targetDist)));

    switch (def.kind) {
      case 'dash': {
        let dx = this.moveJoy.x;
        let dz = this.moveJoy.y;
        if (this.keys.has('KeyW')) dz -= 1;
        if (this.keys.has('KeyS')) dz += 1;
        if (this.keys.has('KeyA')) dx -= 1;
        if (this.keys.has('KeyD')) dx += 1;
        const mag = Math.hypot(dx, dz);
        if (mag > 0.1) {
          dx /= mag;
          dz /= mag;
          const rightX = Math.cos(this.yaw);
          const rightZ = -Math.sin(this.yaw);
          this.dashVx = (rightX * dx + -fwdX * dz) * 20;
          this.dashVz = (rightZ * dx + -fwdZ * dz) * 20;
        } else {
          this.dashVx = fwdX * 20;
          this.dashVz = fwdZ * 20;
        }
        this.dashTimer = 0.24;
        this.audio.playAbility('dash');
        break;
      }
      case 'updraft':
        this.vy = 11.4;
        this.grounded = false;
        this.audio.playAbility('dash');
        break;
      case 'smoke':
        this.effects.spawnSmoke(tx, tz, 4.0, 12.5, this.settings.agentId === 'kestrel' ? 0xd9edf2 : 0x1b454e);
        this.effects.spawnPulseRing(tx, 0.12, tz, 0x22e6c3, 4.5, 0.45);
        this.audio.playAbility('smoke');
        break;
      case 'flash': {
        this.effects.spawnPulseRing(tx, 1.4, tz, 0xfff5b5, 8.5, 0.4);
        this.audio.playAbility('flash');
        this.bots.forEach((b) => {
          if (!b.alive) return;
          const dist = Math.hypot(b.x - tx, b.z - tz);
          if (dist < 17) {
            const wallD = raycastMap(tx, 1.5, tz, (b.x - tx) / Math.max(0.01, dist), 0, (b.z - tz) / Math.max(0.01, dist), dist);
            if (wallD >= dist - 0.6) {
              b.flashedUntil = this.worldTime + 2.8;
              b.targetSeen = false;
            }
          }
        });
        // Mild flash feedback if player stares point-blank at own flash
        const pDist = Math.hypot(this.px - tx, this.pz - tz);
        if (pDist < 7) this.flashAlpha = Math.max(this.flashAlpha, 0.35);
        break;
      }
      case 'heal':
        this.healRemaining = 65;
        this.healFlash = 0.8;
        this.audio.playAbility('heal');
        break;
      case 'barrier': {
        const wx = this.px + fwdX * 4.5;
        const wz = this.pz + fwdZ * 4.5;
        this.effects.spawnEnergyWall(wx, wz, this.yaw, 7.6, 18, 0x2af598);
        this.audio.playAbility('wall');
        break;
      }
      case 'slow':
        this.effects.spawnSlowZone(tx, tz, 4.8, 8.5);
        this.audio.playAbility('smoke');
        break;
      case 'recon': {
        this.effects.spawnPulseRing(tx, 0.2, tz, 0xffb830, 26, 1.0);
        this.audio.playAbility('recon');
        this.bots.forEach((b) => {
          if (b.alive && b.team !== this.playerTeam && Math.hypot(b.x - tx, b.z - tz) < 26) {
            b.revealedUntil = this.worldTime + 4.8;
          }
        });
        break;
      }
      case 'frag': {
        this.effects.spawnPulseRing(tx, 0.15, tz, 0xff6230, 6.2, 0.5);
        this.effects.spawnImpact({ x: tx, y: 0.4, z: tz }, 0xffaa33, 14);
        this.audio.playAbility('frag');
        this.cameraRig.addShake(0.022, 0.34, 28);
        this.emitNoiseStimulus(tx, tz, 34, this.playerTeam);
        this.bots.forEach((b) => {
          if (!b.alive || b.team === this.playerTeam) return;
          const dist = Math.hypot(b.x - tx, b.z - tz);
          if (dist < 6.0) {
            const dmg = Math.round(92 * (1 - dist / 6.5));
            this.applyDamageToBot(b, dmg, false, 'frag');
          }
        });
        break;
      }
      case 'ult_knives':
        this.ultActiveTimer = 14;
        this.ultKnivesAmmo = 5;
        this.isAds = false;
        this.audio.playAbility('ult');
        this.bannerTitle = 'BLADESTORM';
        this.bannerSub = 'ZERO MOVEMENT ERROR';
        this.bannerTone = 'gold';
        break;
      case 'ult_wall': {
        const rightX = Math.cos(this.yaw);
        const rightZ = -Math.sin(this.yaw);
        [-4.5, 0, 4.5].forEach((offset) => {
          this.effects.spawnSmoke(
            Math.max(MAP_BOUNDS.minX + 3, Math.min(MAP_BOUNDS.maxX - 3, tx + rightX * offset)),
            Math.max(MAP_BOUNDS.minZ + 3, Math.min(MAP_BOUNDS.maxZ - 3, tz + rightZ * offset)),
            4.2,
            13,
            0x153742
          );
        });
        this.audio.playAbility('ult');
        break;
      }
      case 'ult_resurge':
        this.hp = 100;
        this.shield = 50;
        this.maxShield = 50;
        this.healFlash = 1.0;
        this.bots.forEach((b) => {
          if (b.alive && b.team === this.playerTeam) {
            b.hp = 100;
            b.shield = 50;
            b.maxShield = 50;
          }
        });
        this.effects.spawnPulseRing(this.px, 0.2, this.pz, 0x2af598, 22, 0.9);
        this.audio.playAbility('ult');
        break;
      case 'ult_sweep':
        this.effects.spawnPulseRing(this.px, 0.2, this.pz, 0xffb830, 52, 1.3);
        this.audio.playAbility('ult');
        this.bots.forEach((b) => {
          if (b.alive && b.team !== this.playerTeam) {
            b.revealedUntil = this.worldTime + 6.5;
            b.slowUntil = this.worldTime + 3.2;
          }
        });
        break;
    }
    this.emitHud();
  }

  private isLosBlockedBySmoke(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    for (let i = 0; i < this.effects.smokes.length; i++) {
      const s = this.effects.smokes[i];
      if (segmentIntersectsSphere(ax, ay, az, bx, by, bz, s.x, s.y, s.z, s.radius * 0.92)) {
        return true;
      }
    }
    return false;
  }

  private firePlayerWeapon() {
    if (!this.alive || this.phase === 'menu' || this.buyOpen) return;

    // Kestrel Ultimate knives branch
    if (this.ultActiveTimer > 0 && this.ultKnivesAmmo > 0) {
      this.fireCooldown = 0.2;
      this.ultKnivesAmmo -= 1;
      if (this.ultKnivesAmmo <= 0) this.ultActiveTimer = 0;
      this.viewmodel.triggerFire(false);
      this.audio.playShot('guardian', 0.85);
      this.castPlayerRay(65, 160, 55, 0, 110, 'blade', 0x22e6c3, false);
      return;
    }

    const wId = this.getActiveWeaponId();
    const def = WEAPONS[wId];
    if (def.category === 'Melee') {
      this.fireCooldown = 1 / def.fireRate;
      this.viewmodel.triggerFire(true);
      this.audio.playShot('blade', 0.9);
      this.castPlayerRay(def.damageBody, def.damageHead, def.damageLeg, 0, def.range, 'blade', 0x22e6c3, true);
      return;
    }

    if (this.reloading) return;
    const ammo = this.ammoMap[wId];
    if (ammo.mag <= 0) {
      this.triggerReload();
      return;
    }

    ammo.mag -= 1;
    this.fireCooldown = 1 / def.fireRate;
    const eyeY = this.py + (this.crouching ? CROUCH_EYE : STAND_EYE);
    const speed = Math.hypot(this.vx, this.vz);
    const moveFactor = Math.min(1, speed / 5.4);
    const crouchBonus = this.crouching ? 0.65 : 1.0;
    const adsMult = this.isAds ? def.adsSpreadMult : 1.0;
    const totalSpread = (def.spreadBase + this.spreadBloom + moveFactor * def.spreadMove) * crouchBonus * adsMult;

    this.castPlayerRay(
      def.damageBody,
      def.damageHead,
      def.damageLeg,
      totalSpread,
      def.range,
      wId,
      def.pelletColor,
      Boolean(def.suppressed),
      def.headshotRangeCutoff,
      def.damageHeadFar
    );

    // Apply crisp recoil kick + crosshair bloom
    this.pitch = Math.min(1.36, this.pitch + def.recoilPitch * (this.isAds ? 0.72 : 1));
    this.yaw += (Math.random() - 0.5) * 2 * def.recoilYaw * (this.isAds ? 0.68 : 1);
    this.spreadBloom = Math.min(def.maxSpread, this.spreadBloom + def.spreadPerShot);
    this.viewmodel.triggerFire(false);
    if (def.modelStyle !== 'revolver') {
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      this.effects.spawnShellCasing(
        {
          x: this.px + rightX * 0.24 + fwdX * 0.34,
          y: this.py + (this.crouching ? CROUCH_EYE : STAND_EYE) - 0.11,
          z: this.pz + rightZ * 0.24 + fwdZ * 0.34
        },
        rightX,
        rightZ,
        fwdX,
        fwdZ
      );
    }
    if (!def.suppressed) {
      this.muzzleLightTimer = 0.055;
      this.muzzleLight.intensity = def.category === 'Sniper' ? 7.5 : 4.8;
      this.emitNoiseStimulus(this.px, this.pz, def.category === 'Sniper' ? 36 : 26, this.playerTeam);
    } else {
      this.emitNoiseStimulus(this.px, this.pz, 10, this.playerTeam);
    }
    this.cameraRig.addRecoilImpulse(
      def.category === 'Sniper' ? 0.036 : def.category === 'Rifle' ? 0.0085 : 0.0055,
      (Math.random() - 0.5) * (def.category === 'Sniper' ? 0.012 : 0.004)
    );
    if (def.category === 'Sniper' || def.modelStyle === 'revolver') {
      this.cameraRig.addShake(def.category === 'Sniper' ? 0.016 : 0.007, 0.16, 40);
    }
    this.audio.playShot(wId, 1.0);

    // Update muzzle visual tracer origin offset slightly right/down of eye
    void eyeY;
    if (ammo.mag <= 0 && ammo.res > 0) {
      this.triggerReload();
    }
  }

  private castPlayerRay(
    dmgBody: number,
    dmgHead: number,
    dmgLeg: number,
    spread: number,
    range: number,
    wId: WeaponId,
    tracerColor: number,
    suppressed: boolean,
    cutoff?: number,
    dmgHeadFar?: number
  ) {
    const ox = this.px;
    const oy = this.py + (this.crouching ? CROUCH_EYE : STAND_EYE);
    const oz = this.pz;

    const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    if (spread > 0) {
      dir.x += (Math.random() - 0.5) * spread * 2;
      dir.y += (Math.random() - 0.5) * spread * 2;
      dir.z += (Math.random() - 0.5) * spread * 2;
      dir.normalize();
    }

    const wallColliders = this.effects.getWallColliders();
    const mapDist = raycastMap(ox, oy, oz, dir.x, dir.y, dir.z, range, wallColliders, this.phase === 'buy');

    // Damage enemy nano energy walls if hit
    let hitBot: BotEntity | null = null;
    let hitZone: 'head' | 'body' | 'leg' = 'body';
    let hitDist = mapDist;

    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive || b.team === this.playerTeam) continue;
      const res = getHitboxResult(ox, oy, oz, dir.x, dir.y, dir.z, b, hitDist);
      if (res && res.dist < hitDist) {
        hitDist = res.dist;
        hitBot = b;
        hitZone = res.zone;
      }
    }

    const endPos = { x: ox + dir.x * hitDist, y: oy + dir.y * hitDist, z: oz + dir.z * hitDist };

    if (!suppressed) {
      const rightX = Math.cos(this.yaw) * 0.16;
      const rightZ = -Math.sin(this.yaw) * 0.16;
      this.effects.spawnTracer({ x: ox + rightX, y: oy - 0.12, z: oz + rightZ }, endPos, tracerColor);
    }

    if (hitBot) {
      const target = hitBot;
      const isHead = hitZone === 'head';
      const isLeg = hitZone === 'leg';
      let dmg = isHead ? dmgHead : isLeg ? dmgLeg : dmgBody;
      if (isHead && cutoff && dmgHeadFar && hitDist > cutoff) dmg = dmgHeadFar;
      this.effects.spawnImpact(endPos, isHead ? 0xffd166 : 0xff4655, isHead ? 9 : 5);
      this.applyDamageToBot(target, dmg, isHead, wId);
    } else if (mapDist < range) {
      this.effects.spawnImpact(endPos, 0xeadbc6, 4);
      // Check if hit an energy wall
      this.effects.walls.forEach((w) => {
        const c = w.collider;
        if (
          endPos.x >= c.minX - 0.08 &&
          endPos.x <= c.maxX + 0.08 &&
          endPos.z >= c.minZ - 0.08 &&
          endPos.z <= c.maxZ + 0.08 &&
          endPos.y <= c.maxY + 0.1
        ) {
          w.hp -= dmgBody;
        }
      });
    }
  }

  private applyDamageToBot(bot: BotEntity, dmg: number, headshot: boolean, weapon: WeaponId | 'frag') {
    if (!bot.alive) return;
    let remaining = dmg;
    if (bot.shield > 0) {
      const absorbed = Math.min(bot.shield, Math.ceil(remaining * 0.66));
      bot.shield -= absorbed;
      remaining -= absorbed;
    }
    bot.hp -= remaining;
    bot.hitFlash = 0.14;
    this.audio.playHit(headshot);

    if (bot.hp <= 0) {
      bot.hp = 0;
      bot.alive = false;
      bot.deaths += 1;
      bot.mesh.visible = false;
      if (bot.hasSpike) {
        bot.hasSpike = false;
        this.spikeState = 'dropped';
        this.spikePos = { x: bot.x, y: 0, z: bot.z };
      }

      this.kills += 1;
      this.roundKills += 1;
      if (headshot) this.headshots += 1;
      this.ultPoints = Math.min(this.ultRequired, this.ultPoints + 1);
      if (this.ultActiveTimer > 0) this.ultKnivesAmmo = 5;
      if (this.settings.mode === 'tactical') {
        this.credits = Math.min(ECONOMY.maxCredits, this.credits + ECONOMY.killReward);
      } else {
        this.hp = Math.min(100, this.hp + 50);
        this.refillAmmo();
      }
      this.hitMarker = 'kill';
      this.hitMarkerTimer = 0.34;
      this.audio.playKill(this.roundKills);
      this.pushFeed('YOU', this.playerTeam, bot.name, bot.team, weapon, headshot);

      if (this.settings.mode === 'deathmatch') {
        setTimeout(() => {
          if (this.phase === 'live' && this.settings.mode === 'deathmatch') {
            const sp = DEATHMATCH_SPAWNS[Math.floor(Math.random() * DEATHMATCH_SPAWNS.length)];
            bot.alive = true;
            bot.hp = 100;
            bot.shield = 25;
            bot.x = sp.x;
            bot.z = sp.z;
            bot.mesh.position.set(bot.x, 0, bot.z);
            bot.mesh.visible = true;
          }
        }, 1800);
        if (this.kills >= this.dmTargetKills) {
          this.phase = 'match_over';
          this.bannerTitle = 'VICTORY';
          this.bannerSub = `${this.kills} ELIMINATIONS`;
          this.bannerTone = 'gold';
          this.audio.playRoundWin(true);
        }
      }
    } else {
      this.hitMarker = headshot ? 'head' : 'body';
      this.hitMarkerTimer = 0.2;
    }
  }

  private applyDamageToPlayer(dmg: number, fromX: number, fromZ: number, killerName: string, killerTeam: Team, weapon: WeaponId) {
    if (!this.alive || this.phase !== 'live') return;
    let remaining = dmg;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, Math.ceil(remaining * 0.66));
      this.shield -= absorbed;
      remaining -= absorbed;
    }
    this.hp = Math.max(0, this.hp - remaining);
    this.damageFlash = Math.min(1, this.damageFlash + 0.55);
    this.cameraRig.addShake(Math.min(0.022, 0.006 + dmg * 0.00018), 0.16, 44);
    const angleToSource = Math.atan2(fromX - this.px, -(fromZ - this.pz));
    this.damageAngle = angleToSource - this.yaw;

    if (this.hp <= 0) {
      this.alive = false;
      this.deaths += 1;
      this.isAds = false;
      this.manualFire = false;
      if (this.playerHasSpike) {
        this.playerHasSpike = false;
        this.spikeState = 'dropped';
        this.spikePos = { x: this.px, y: 0, z: this.pz };
      }
      this.pushFeed(killerName, killerTeam, 'YOU', this.playerTeam, weapon, dmg >= 130);
      if (this.settings.mode === 'deathmatch') {
        this.dmRespawnTimer = 1.6;
      } else {
        this.spectateBot = this.bots.find((b) => b.alive && b.team === this.playerTeam) || null;
      }
    }
  }

  private pushFeed(
    killerName: string,
    killerTeam: Team,
    victimName: string,
    victimTeam: Team,
    weapon: WeaponId | 'spike' | 'frag',
    headshot: boolean
  ) {
    this.killFeed.unshift({
      id: this.nextFeedId++,
      killerName,
      killerTeam,
      victimName,
      victimTeam,
      weapon,
      headshot,
      time: this.worldTime
    });
    if (this.killFeed.length > 4) this.killFeed.pop();
  }

  private checkAutoFireReady(): boolean {
    if (!this.settings.autoFire || !this.alive || this.phase !== 'live' || this.buyOpen || this.reloading) return false;
    const wId = this.getActiveWeaponId();
    const def = WEAPONS[wId];
    if (def.category === 'Melee') return false;
    const ox = this.px;
    const oy = this.py + (this.crouching ? CROUCH_EYE : STAND_EYE);
    const oz = this.pz;
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    const mapDist = raycastMap(ox, oy, oz, dir.x, dir.y, dir.z, def.range, this.effects.getWallColliders(), false);

    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive || b.team === this.playerTeam) continue;
      const hit = getHitboxResult(ox, oy, oz, dir.x, dir.y, dir.z, b, mapDist);
      if (hit && !this.isLosBlockedBySmoke(ox, oy, oz, b.x, b.y + 1.25, b.z)) {
        return true;
      }
    }
    return false;
  }

  private updatePlayer(dt: number) {
    if (!this.alive) {
      if (this.settings.mode === 'deathmatch') {
        this.dmRespawnTimer -= dt;
        if (this.dmRespawnTimer <= 0) this.respawnPlayerDM();
      } else if (!this.spectateBot || !this.spectateBot.alive) {
        this.spectateBot = this.bots.find((b) => b.alive && b.team === this.playerTeam) || null;
      }
      return;
    }

    // Reload timer
    const wId = this.getActiveWeaponId();
    const wDef = WEAPONS[wId];
    if (this.reloading) {
      this.reloadElapsed += dt;
      if (this.reloadElapsed >= wDef.reloadTime) {
        this.reloading = false;
        const ammo = this.ammoMap[wId];
        const needed = wDef.magSize - ammo.mag;
        const take = Math.min(needed, ammo.res);
        ammo.mag += take;
        ammo.res -= take;
      }
    }

    // Movement input (combine joystick + keyboard)
    let ix = this.moveJoy.x;
    let iy = this.moveJoy.y;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

    const inputMag = Math.min(1, Math.hypot(ix, iy));
    if (Math.hypot(ix, iy) > 1) {
      const m = Math.hypot(ix, iy);
      ix /= m;
      iy /= m;
    }
    this.walking = this.keys.has('ShiftLeft') || (this.moveJoy.x !== 0 || this.moveJoy.y !== 0 ? inputMag < 0.56 : false);

    // Check cryo slow zones
    this.slowAmount = 0;
    for (let i = 0; i < this.effects.slowZones.length; i++) {
      const z = this.effects.slowZones[i];
      if (Math.hypot(this.px - z.x, this.pz - z.z) < z.radius) {
        this.slowAmount = 0.48;
      }
    }

    // Freeze horizontal movement slightly while planting/defusing
    const actionLock = this.holdingAction && (this.canPlant || this.canDefuse);

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.vx = this.dashVx;
      this.vz = this.dashVz;
    } else if (actionLock || this.buyOpen) {
      this.vx *= Math.max(0, 1 - dt * 16);
      this.vz *= Math.max(0, 1 - dt * 16);
    } else {
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      const wishX = fwdX * -iy + rightX * ix;
      const wishZ = fwdZ * -iy + rightZ * ix;

      const baseSpeed = 5.4 * wDef.moveSpeedMult;
      const mod =
        (this.crouching ? 0.56 : this.walking ? 0.6 : 1.0) *
        (this.isAds ? 0.72 : 1.0) *
        (1 - this.slowAmount);
      const targetVx = wishX * baseSpeed * mod;
      const targetVz = wishZ * baseSpeed * mod;
      const accel = this.grounded ? 18 : 6.5;
      this.vx += (targetVx - this.vx) * Math.min(1, dt * accel);
      this.vz += (targetVz - this.vz) * Math.min(1, dt * accel);
    }

    // Gravity & vertical jump physics
    this.vy -= GRAVITY * dt;
    let nextX = this.px + this.vx * dt;
    let nextY = this.py + this.vy * dt;
    let nextZ = this.pz + this.vz * dt;

    const col = resolveMovementCollision(
      nextX,
      this.py,
      nextZ,
      PLAYER_RADIUS,
      this.crouching ? CROUCH_HEIGHT : STAND_HEIGHT,
      this.phase === 'buy',
      this.effects.getWallColliders()
    );
    this.px = col.x;
    this.pz = col.z;

    if (nextY <= col.groundY) {
      if (!this.grounded && this.vy < -3.5) {
        this.cameraRig.addLandingImpulse(this.vy);
      }
      this.py = col.groundY;
      this.vy = 0;
      this.grounded = true;
    } else {
      this.py = nextY;
      this.grounded = false;
    }

    // Footstep sound + sprint noise stimulus (Shift/half-stick walk stays silent!)
    const hSpeed = Math.hypot(this.vx, this.vz);
    if (this.grounded && hSpeed > 1.8 && !this.walking && !this.crouching) {
      this.stepAccum += hSpeed * dt;
      if (this.stepAccum > 2.35) {
        this.stepAccum = 0;
        this.audio.playFootstep(0.055);
        this.emitNoiseStimulus(this.px, this.pz, 12.5, this.playerTeam);
      }
    }

    // Heal tick
    if (this.healRemaining > 0) {
      const amt = Math.min(this.healRemaining, dt * 42);
      this.hp = Math.min(100, this.hp + amt);
      this.healRemaining -= amt;
      this.healFlash = Math.max(this.healFlash, 0.25);
    }

    // Cooldowns & spread recovery
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.spreadBloom = Math.max(0, this.spreadBloom - dt * 0.085);
    if (this.ultActiveTimer > 0) this.ultActiveTimer = Math.max(0, this.ultActiveTimer - dt);
    (['C', 'Q', 'E'] as AbilitySlot[]).forEach((s) => {
      if (this.abilityCooldowns[s] > 0) {
        this.abilityCooldowns[s] = Math.max(0, this.abilityCooldowns[s] - dt);
        if (this.abilityCooldowns[s] === 0 && AGENTS[this.settings.agentId].abilities[s].cost === 0) {
          this.abilityCharges[s] = Math.max(1, this.abilityCharges[s]);
        }
      }
    });

    // Firing (manual or auto-fire)
    const shouldFire =
      this.fireCooldown <= 0 &&
      (this.manualFire || this.checkAutoFireReady()) &&
      !actionLock;
    if (shouldFire) {
      this.firePlayerWeapon();
      if (!wDef.auto && !this.settings.autoFire) {
        this.manualFire = false;
      }
    }

    // Evaluate UE5.8-style Camera Modifier Stack (FOV, recoil kick, shake, landing dip, strafe roll)
    const targetFov = this.dashTimer > 0 ? 88 : this.isAds ? wDef.adsFov : BASE_FOV;
    const strafeInputX = Math.max(-1, Math.min(1, ix));
    const pov = this.cameraRig.evaluate(dt, strafeInputX, this.dashTimer > 0, targetFov);
    this.camera.fov = pov.fov;
    this.camera.updateProjectionMatrix();

    const eyeY = this.py + (this.crouching ? CROUCH_EYE : STAND_EYE) + pov.offsetY;
    this.camera.position.set(this.px, eyeY, this.pz);
    this.camera.rotation.set(this.pitch + pov.pitchOffset, this.yaw + pov.yawOffset, pov.rollOffset, 'YXZ');

    const scoped = Boolean(this.isAds && wDef.scope);
    const reloadProg = this.reloading ? this.reloadElapsed / Math.max(0.01, wDef.reloadTime) : 0;
    this.viewmodel.update(dt, Math.min(1, hSpeed / 5.4), this.isAds, scoped, this.reloading, reloadProg, this.ultActiveTimer > 0);
  }

  private updateBots(dt: number) {
    const tuning = getBotTuning(this.settings.difficulty);
    const wallColliders = this.effects.getWallColliders();

    this.bots.forEach((b) => {
      if (!b.alive) return;
      b.fireCooldown = Math.max(0, b.fireCooldown - dt);
      b.hitFlash = Math.max(0, b.hitFlash - dt);
      b.flashRing.visible = b.flashedUntil > this.worldTime;
      if (b.flashRing.visible) b.flashRing.rotation.z += dt * 7;

      const isRevealed = b.revealedUntil > this.worldTime;
      const isEnemy = b.team !== this.playerTeam;
      b.markerMesh.visible = !isEnemy || isRevealed;
      b.hpBarGroup.visible = !isEnemy || isRevealed || b.hp < 100;
      const hpFrac = Math.max(0, Math.min(1, b.hp / 100));
      b.hpBarFill.scale.x = hpFrac;
      b.hpBarFill.position.x = -(1 - hpFrac) * 0.32;
      b.hpBarGroup.lookAt(this.camera.position);

      const outlineMat = b.revealOutline.material as THREE.MeshBasicMaterial;
      outlineMat.opacity = isEnemy ? (isRevealed ? 0.55 : 0.16) : 0;

      if (this.phase === 'buy') {
        // Gentle idle bob during buy phase
        b.mesh.position.set(b.x, b.y, b.z);
        return;
      }

      // Check slow zones
      let speedMult = b.slowUntil > this.worldTime ? 0.52 : 1.0;
      for (let i = 0; i < this.effects.slowZones.length; i++) {
        const z = this.effects.slowZones[i];
        if (Math.hypot(b.x - z.x, b.z - z.z) < z.radius) speedMult = 0.5;
      }

      // Find nearest visible enemy (player or opposing bot)
      let bestTarget: { x: number; y: number; z: number; dist: number; isPlayer: boolean; bot?: BotEntity } | null = null;
      const eyeY = b.y + 1.5;

      const considerTarget = (tx: number, ty: number, tz: number, isPlayer: boolean, botRef?: BotEntity) => {
        const dist = Math.hypot(tx - b.x, ty - eyeY, tz - b.z);
        if (dist > 44) return;
        const dx = (tx - b.x) / dist;
        const dy = (ty - eyeY) / dist;
        const dz = (tz - b.z) / dist;
        const wallD = raycastMap(b.x, eyeY, b.z, dx, dy, dz, dist, wallColliders, false);
        if (wallD < dist - 0.55) return;
        if (this.isLosBlockedBySmoke(b.x, eyeY, b.z, tx, ty, tz)) return;
        if (!bestTarget || dist < bestTarget.dist) {
          bestTarget = { x: tx, y: ty, z: tz, dist, isPlayer, bot: botRef };
        }
      };

      if (b.flashedUntil <= this.worldTime) {
        if (isEnemy && this.alive) {
          considerTarget(this.px, this.py + (this.crouching ? CROUCH_EYE : STAND_EYE), this.pz, true);
        }
        for (let j = 0; j < this.bots.length; j++) {
          const other = this.bots[j];
          if (!other.alive || other.team === b.team) continue;
          considerTarget(other.x, other.y + 1.35, other.z, false, other);
        }
      }

      const tgt = bestTarget as { x: number; y: number; z: number; dist: number; isPlayer: boolean; bot?: BotEntity } | null;

      // Movement AI
      let moveX = 0;
      let moveZ = 0;
      if (tgt) {
        b.yaw = Math.atan2(-(tgt.x - b.x), -(tgt.z - b.z));
        b.lastKnownPos = { x: tgt.x, y: 0, z: tgt.z };
        b.lastKnownUntil = this.worldTime + 4.5;
        if (!b.targetSeen) {
          b.targetSeen = true;
          b.reactionTimer =
            tuning.reactionMin + Math.random() * (tuning.reactionMax - tuning.reactionMin);
        }
        b.reactionTimer -= dt;
        // Strafe-counter behavior + tactical back-pedal evasion when low HP (<35)
        b.strafeTimer -= dt;
        if (b.strafeTimer <= 0) {
          b.strafeTimer = b.hp < 35 ? 0.45 + Math.random() * 0.55 : 0.7 + Math.random() * 1.1;
          b.strafeDir *= -1;
        }
        const rightX = Math.cos(b.yaw);
        const rightZ = -Math.sin(b.yaw);
        const backX = Math.sin(b.yaw);
        const backZ = Math.cos(b.yaw);
        const evadeBack = b.hp < 35 ? 0.52 : 0;
        moveX = rightX * b.strafeDir * 0.72 + backX * evadeBack;
        moveZ = rightZ * b.strafeDir * 0.72 + backZ * evadeBack;

        // Shoot when reaction ready
        if (b.reactionTimer <= 0 && b.fireCooldown <= 0) {
          const wDef = WEAPONS[b.weaponId];
          b.fireCooldown = Math.max(0.14, 1 / Math.min(wDef.fireRate, 6.2));
          const hs = Math.random() < tuning.headshotChance;
          const acc = Math.max(0.28, Math.min(0.86, 1 - (tgt.dist / 50) * tuning.spreadMult * 0.55));
          const hit = Math.random() < acc;
          const dir = new THREE.Vector3(tgt.x - b.x, tgt.y - eyeY, tgt.z - b.z).normalize();
          const spreadVis = hit ? 0.012 : 0.095;
          dir.x += (Math.random() - 0.5) * spreadVis;
          dir.y += (Math.random() - 0.5) * spreadVis;
          dir.z += (Math.random() - 0.5) * spreadVis;
          dir.normalize();
          const endP = { x: b.x + dir.x * tgt.dist, y: eyeY + dir.y * tgt.dist, z: b.z + dir.z * tgt.dist };
          this.effects.spawnTracer({ x: b.x, y: eyeY - 0.14, z: b.z }, endP, wDef.pelletColor);

          // UE5.8-style 3D stereo-panned, distance-attenuated, wall-occluded bot gunfire
          const distToPlayer = Math.hypot(b.x - this.px, b.z - this.pz);
          if (distToPlayer < 42) {
            const pRightX = Math.cos(this.yaw);
            const pRightZ = -Math.sin(this.yaw);
            const dxP = (b.x - this.px) / Math.max(0.01, distToPlayer);
            const dzP = (b.z - this.pz) / Math.max(0.01, distToPlayer);
            const pan = dxP * pRightX + dzP * pRightZ;
            const pEye = this.py + (this.crouching ? CROUCH_EYE : STAND_EYE);
            const wallCheck = raycastMap(this.px, pEye, this.pz, dxP, (eyeY - pEye) / Math.max(0.1, distToPlayer), dzP, distToPlayer, wallColliders, false);
            this.audio.playShot(b.weaponId, 0.72, {
              pan,
              distance: distToPlayer,
              maxDistance: 42,
              occluded: wallCheck < distToPlayer - 0.75,
              priority: tgt.isPlayer ? 8 : 3
            });
          }

          if (hit) {
            const raw = (hs ? Math.min(wDef.damageHead, 92) : wDef.damageBody) * tuning.damageMult;
            if (tgt.isPlayer) {
              this.applyDamageToPlayer(Math.round(raw), b.x, b.z, b.name, b.team, b.weaponId);
            } else if (tgt.bot) {
              this.applyBotVsBotDamage(b, tgt.bot, Math.round(raw * 0.9), hs);
            }
          }
        }
      } else {
        b.targetSeen = false;
        // Navigate toward objective or investigate recent hearing/sight stimulus (UE5 Blackboard memory)
        let goal: Vec3 | null = null;
        if (this.spikeState === 'planted') {
          if (b.team === 'defend') {
            goal = this.spikePos;
          } else {
            const angle = Number(b.id.slice(-1)) * 1.3;
            goal = { x: this.spikePos.x + Math.cos(angle) * 4.5, y: 0, z: this.spikePos.z + Math.sin(angle) * 4.5 };
          }
        } else if (this.spikeState === 'dropped' && b.team === 'attack') {
          goal = this.spikePos;
        } else if (b.lastKnownPos && (b.lastKnownUntil ?? 0) > this.worldTime) {
          goal = b.lastKnownPos;
          if (Math.hypot(goal.x - b.x, goal.z - b.z) < 2.2) {
            b.lastKnownPos = null;
          }
        } else if (b.wpIndex < b.waypoints.length) {
          goal = b.waypoints[b.wpIndex];
          if (Math.hypot(goal.x - b.x, goal.z - b.z) < 2.1) {
            b.wpIndex += 1;
          }
        } else {
          goal = SITE_ZONES[b.goalSite === 'A' ? 0 : 1].center;
          if (Math.hypot(goal.x - b.x, goal.z - b.z) < 4.5) {
            b.goalSite = b.goalSite === 'A' ? 'B' : 'A';
          }
        }

        if (goal) {
          const dx = goal.x - b.x;
          const dz = goal.z - b.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.7) {
            moveX = dx / d;
            moveZ = dz / d;
            const targetYaw = Math.atan2(-dx, -dz);
            let diff = targetYaw - b.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            b.yaw += diff * Math.min(1, dt * 6.5);
          }
        }
      }

      // Bot Spike pickup/plant/defuse
      if (this.settings.mode === 'tactical') {
        if (b.team === 'attack' && this.spikeState === 'dropped' && Math.hypot(b.x - this.spikePos.x, b.z - this.spikePos.z) < 1.8) {
          b.hasSpike = true;
          this.spikeState = 'carried';
        }
        if (b.hasSpike && this.spikeState === 'carried' && !tgt) {
          const site = getSiteAt(b.x, b.z);
          if (site) {
            this.spikeState = 'planting';
            this.spikeSite = site.id;
            this.spikePos = { x: b.x, y: 0, z: b.z };
            this.plantProgress = 0;
          }
        }
        if (b.hasSpike && this.spikeState === 'planting') {
          moveX = 0;
          moveZ = 0;
          this.plantProgress += dt / ECONOMY.plantDuration;
          if (this.plantProgress >= 1) {
            this.completeSpikePlant(b.x, b.z, b.team, b.name);
            b.hasSpike = false;
          }
        }
        if (b.team === 'defend' && this.spikeState === 'planted' && !tgt) {
          if (Math.hypot(b.x - this.spikePos.x, b.z - this.spikePos.z) < 2.2) {
            moveX = 0;
            moveZ = 0;
            this.defuseProgress += dt / ECONOMY.defuseDuration;
            if (this.defuseProgress >= 1) {
              this.completeSpikeDefuse(b.name, b.team);
            }
          }
        }
      }

      const moveSpd = tuning.moveSpeed * speedMult;
      const col = resolveMovementCollision(
        b.x + moveX * moveSpd * dt,
        b.y,
        b.z + moveZ * moveSpd * dt,
        0.4,
        1.8,
        false,
        wallColliders
      );
      b.x = col.x;
      b.z = col.z;

      const moving = Math.hypot(moveX, moveZ) > 0.12;
      if (moving) b.walkPhase += dt * 10;
      const swing = moving ? Math.sin(b.walkPhase) * 0.48 : 0;
      b.leftLeg.rotation.x = swing;
      b.rightLeg.rotation.x = -swing;
      if (b.rig) {
        b.rig.hips.position.y = 0.94 + Math.sin(this.worldTime * 2.4 + b.x) * 0.012;
        b.rig.leftArm.rotation.z = -0.22 - Math.abs(swing) * 0.06;
        b.rig.rightArm.rotation.z = 0.18 + Math.abs(swing) * 0.06;
      }
      b.mesh.position.set(b.x, b.y, b.z);
      b.mesh.rotation.y = b.yaw;
    });
  }

  private applyBotVsBotDamage(attacker: BotEntity, victim: BotEntity, dmg: number, headshot: boolean) {
    if (!victim.alive) return;
    victim.hp -= dmg;
    if (victim.hp <= 0) {
      victim.hp = 0;
      victim.alive = false;
      victim.deaths += 1;
      attacker.kills += 1;
      attacker.credits = Math.min(ECONOMY.maxCredits, attacker.credits + ECONOMY.killReward);
      victim.mesh.visible = false;
      if (victim.hasSpike) {
        victim.hasSpike = false;
        this.spikeState = 'dropped';
        this.spikePos = { x: victim.x, y: 0, z: victim.z };
      }
      this.pushFeed(attacker.name, attacker.team, victim.name, victim.team, attacker.weaponId, headshot);
    }
  }

  private completeSpikePlant(x: number, z: number, team: Team, planterName: string) {
    const site = getSiteAt(x, z);
    this.spikeState = 'planted';
    this.spikePos = { x, y: 0, z };
    this.spikeSite = site ? site.id : 'A';
    this.spikeTimer = ECONOMY.spikeDuration;
    this.spikeTickAccum = 0;
    this.plantProgress = 0;
    this.holdingAction = false;
    if (team === this.playerTeam && planterName === 'YOU') {
      this.credits = Math.min(ECONOMY.maxCredits, this.credits + ECONOMY.plantReward);
      this.ultPoints = Math.min(this.ultRequired, this.ultPoints + 1);
    }
    this.audio.playSpikePlant();
    this.bannerTitle = `SPIKE PLANTED · ${this.spikeSite}`;
    this.bannerSub = '35 SECONDS TO DETONATION';
    this.bannerTone = 'attack';
  }

  private completeSpikeDefuse(name: string, team: Team) {
    this.spikeState = 'defused';
    this.defuseProgress = 0;
    this.holdingAction = false;
    if (team === this.playerTeam && name === 'YOU') {
      this.credits = Math.min(ECONOMY.maxCredits, this.credits + ECONOMY.defuseReward);
      this.ultPoints = Math.min(this.ultRequired, this.ultPoints + 1);
    }
    this.audio.playSpikeDefuse();
    this.finishRound('defend', 'SPIKE DEFUSED');
  }

  private updateSpikeAndRound(dt: number) {
    if (this.settings.mode === 'deathmatch') {
      this.timer = Math.max(0, this.timer - dt);
      if (this.timer <= 0 && this.phase === 'live') {
        this.phase = 'match_over';
        this.bannerTitle = 'MATCH COMPLETE';
        this.bannerSub = `${this.kills} KILLS · ${this.deaths} DEATHS`;
        this.bannerTone = 'gold';
      }
      return;
    }

    if (this.phase === 'buy') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.phase = 'live';
        this.timer = ECONOMY.roundDuration;
        this.buyOpen = false;
        this.buyBarrierMeshes.forEach((m) => (m.visible = false));
        this.audio.playBarrierDrop();
        this.bannerTitle = '';
        this.bannerSub = '';
      }
      return;
    }

    if (this.phase === 'post' || this.phase === 'halftime') {
      this.timer -= dt;
      if (this.timer <= 0) {
        const atkWonMatch = this.scoreAttack >= this.settings.targetRounds;
        const defWonMatch = this.scoreDefend >= this.settings.targetRounds;
        if (atkWonMatch || defWonMatch) {
          this.phase = 'match_over';
          const playerWon = (atkWonMatch && this.playerTeam === 'attack') || (defWonMatch && this.playerTeam === 'defend');
          this.bannerTitle = playerWon ? 'VICTORY' : 'DEFEAT';
          this.bannerSub = `FINAL SCORE ${this.scoreAttack} – ${this.scoreDefend}`;
          this.bannerTone = playerWon ? 'defend' : 'attack';
          return;
        }

        const totalPlayed = this.scoreAttack + this.scoreDefend;
        const switchAt = this.settings.targetRounds - 1;
        if (!this.halftimeDone && totalPlayed === switchAt) {
          this.halftimeDone = true;
          this.playerTeam = this.playerTeam === 'attack' ? 'defend' : 'attack';
          const oldAtk = this.scoreAttack;
          this.scoreAttack = this.scoreDefend;
          this.scoreDefend = oldAtk;
          this.credits = ECONOMY.startCredits;
          this.lossStreak = 0;
          this.primaryId = null;
          this.sidearmId = 'pulse';
          this.shield = 0;
          this.maxShield = 0;
          this.rebuildBots();
          this.phase = 'halftime';
          this.timer = 2.8;
          this.bannerTitle = 'SWITCHING SIDES';
          this.bannerSub = this.playerTeam === 'attack' ? 'NOW ATTACKING' : 'NOW DEFENDING';
          this.bannerTone = 'gold';
          return;
        }

        this.roundNumber += 1;
        this.startRound();
      }
      return;
    }

    if (this.phase !== 'live') return;

    // Player Spike pickup if dropped
    if (this.alive && this.playerTeam === 'attack' && this.spikeState === 'dropped') {
      if (Math.hypot(this.px - this.spikePos.x, this.pz - this.spikePos.z) < 1.9) {
        this.playerHasSpike = true;
        this.spikeState = 'carried';
      }
    }

    // Player plant/defuse checks
    const pSite = getSiteAt(this.px, this.pz);
    this.canPlant =
      this.alive && this.playerTeam === 'attack' && this.playerHasSpike && (this.spikeState === 'carried' || this.spikeState === 'planting') && Boolean(pSite);
    this.canDefuse =
      this.alive && this.playerTeam === 'defend' && this.spikeState === 'planted' && Math.hypot(this.px - this.spikePos.x, this.pz - this.spikePos.z) < 2.6;

    if (this.canPlant && this.holdingAction) {
      this.spikeState = 'planting';
      this.plantProgress += dt / ECONOMY.plantDuration;
      if (this.plantProgress >= 1) {
        this.playerHasSpike = false;
        this.completeSpikePlant(this.px, this.pz, this.playerTeam, 'YOU');
      }
    } else if (this.spikeState === 'planting' && this.playerHasSpike) {
      this.spikeState = 'carried';
      this.plantProgress = Math.max(0, this.plantProgress - dt * 2.5);
    }

    if (this.canDefuse && this.holdingAction) {
      this.defuseProgress += dt / ECONOMY.defuseDuration;
      if (this.defuseProgress >= 1) {
        this.completeSpikeDefuse('YOU', this.playerTeam);
      }
    } else if (this.spikeState === 'planted' && !this.bots.some((b) => b.alive && b.team === 'defend' && Math.hypot(b.x - this.spikePos.x, b.z - this.spikePos.z) < 2.2)) {
      this.defuseProgress = Math.max(0, this.defuseProgress - dt * 0.4);
    }

    // Countdown timer
    if (this.spikeState === 'planted') {
      this.spikeTimer -= dt;
      const urgency = Math.max(0, Math.min(1, 1 - this.spikeTimer / ECONOMY.spikeDuration));
      const interval = Math.max(0.14, 1.05 - urgency * 0.88);
      this.spikeTickAccum += dt;
      if (this.spikeTickAccum >= interval) {
        this.spikeTickAccum = 0;
        this.audio.playSpikeTick(urgency);
      }
      if (this.spikeTimer <= 0) {
        this.spikeState = 'detonated';
        this.audio.playSpikeExplode();
        this.cameraRig.addShake(0.048, 0.95, 22);
        this.effects.spawnPulseRing(this.spikePos.x, 0.3, this.spikePos.z, 0xff5522, 34, 1.1);
        this.finishRound('attack', 'SPIKE DETONATED');
        return;
      }
    } else {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.finishRound('defend', 'TIME EXPIRED');
        return;
      }
    }

    // Check eliminations
    const atkAlive =
      (this.playerTeam === 'attack' && this.alive ? 1 : 0) +
      this.bots.filter((b) => b.alive && b.team === 'attack').length;
    const defAlive =
      (this.playerTeam === 'defend' && this.alive ? 1 : 0) +
      this.bots.filter((b) => b.alive && b.team === 'defend').length;

    if (defAlive === 0) {
      this.finishRound('attack', this.roundKills === 5 ? 'ACE · TEAM ELIMINATED' : 'DEFENDERS ELIMINATED');
    } else if (atkAlive === 0 && this.spikeState !== 'planted') {
      this.finishRound('defend', this.roundKills === 5 ? 'ACE · TEAM ELIMINATED' : 'ATTACKERS ELIMINATED');
    }
  }

  private finishRound(winningTeam: Team, reason: string) {
    if (this.phase === 'post' || this.phase === 'match_over') return;
    this.phase = 'post';
    this.timer = ECONOMY.postDuration;
    this.holdingAction = false;
    this.manualFire = false;
    if (winningTeam === 'attack') this.scoreAttack += 1;
    else this.scoreDefend += 1;

    const playerWon = winningTeam === this.playerTeam;
    if (playerWon) {
      this.lossStreak = 0;
      this.credits = Math.min(ECONOMY.maxCredits, this.credits + ECONOMY.winReward);
    } else {
      const reward = ECONOMY.lossRewards[Math.min(this.lossStreak, ECONOMY.lossRewards.length - 1)];
      this.lossStreak += 1;
      this.credits = Math.min(ECONOMY.maxCredits, this.credits + reward);
    }

    // Bots also earn economy
    this.bots.forEach((b) => {
      const bonus = b.team === winningTeam ? ECONOMY.winReward : ECONOMY.lossRewards[1];
      b.credits = Math.min(ECONOMY.maxCredits, b.credits + bonus);
    });

    this.audio.playRoundWin(playerWon);
    this.bannerTitle = playerWon ? 'ROUND WON' : 'ROUND LOST';
    this.bannerSub = reason;
    this.bannerTone = playerWon ? 'defend' : 'attack';
    this.emitHud();
  }

  private loop = (ts: number) => {
    this.rafId = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;
    this.worldTime += dt;

    if (this.dustPoints && this.dustPoints.visible) {
      this.dustPoints.rotation.y += dt * 0.018;
      this.dustPoints.position.y = Math.sin(this.worldTime * 0.4) * 0.22;
    }

    // Fade dynamic muzzle flash PointLight
    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dt;
      if (this.muzzleLightTimer <= 0) this.muzzleLight.intensity = 0;
    }

    // Fade transient flashes
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.1);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.15);
    this.healFlash = Math.max(0, this.healFlash - dt * 1.6);
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0) this.hitMarker = 'none';
    }

    if (this.phase === 'menu') {
      // Dramatic sunlit arena flyover behind the title overlay
      this.menuCamAngle += dt * 0.14;
      this.camera.position.set(Math.sin(this.menuCamAngle) * 26, 9.5, Math.cos(this.menuCamAngle) * 22 - 2);
      this.camera.lookAt(0, 1.8, -2);
      this.viewmodel.group.visible = false;
      this.renderFrame();
      return;
    }

    this.viewmodel.group.visible = this.alive;
    this.updatePlayer(dt);
    this.updateBots(dt);
    this.updateSpikeAndRound(dt);
    this.effects.update(dt);

    // Update planted/dropped Spike prop
    const showSpike = this.spikeState === 'planted' || this.spikeState === 'dropped' || this.spikeState === 'planting';
    const urgency = this.spikeState === 'planted' ? Math.max(0, 1 - this.spikeTimer / ECONOMY.spikeDuration) : 0;
    this.effects.updateSpikeVisual(showSpike, this.spikePos, this.spikeState === 'planted', urgency, this.worldTime);

    // Spectate camera when player is dead
    if (!this.alive && this.spectateBot && this.phase === 'live') {
      const sb = this.spectateBot;
      const bx = sb.x + Math.sin(sb.yaw) * 3.8;
      const bz = sb.z + Math.cos(sb.yaw) * 3.8;
      this.camera.position.set(bx, 3.1, bz);
      this.camera.lookAt(sb.x, 1.4, sb.z);
    }

    this.renderFrame();

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.066) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  };

  private emitHud() {
    const wId = this.getActiveWeaponId();
    const wDef = WEAPONS[wId];
    const ammo = this.ammoMap[wId] ?? { mag: 0, res: 0 };
    const speedRatio = Math.min(1, Math.hypot(this.vx, this.vz) / 5.4);
    const spread =
      this.ultActiveTimer > 0
        ? 0
        : (wDef.spreadBase + this.spreadBloom + speedRatio * wDef.spreadMove) *
          (this.crouching ? 0.65 : 1) *
          (this.isAds ? wDef.adsSpreadMult : 1);

    const roster: BotSnapshot[] = [
      {
        id: 'player',
        name: 'YOU',
        team: this.playerTeam,
        agentId: this.settings.agentId,
        alive: this.alive,
        hp: Math.ceil(this.hp),
        shield: Math.ceil(this.shield),
        x: this.px,
        y: this.py,
        z: this.pz,
        yaw: this.yaw,
        kills: this.kills,
        deaths: this.deaths,
        assists: 0,
        credits: this.credits,
        weaponId: wId,
        revealedUntil: 999999,
        isPlayer: true
      },
      ...this.bots.map((b) => ({
        id: b.id,
        name: b.name,
        team: b.team,
        agentId: b.agentId,
        alive: b.alive,
        hp: Math.ceil(b.hp),
        shield: Math.ceil(b.shield),
        x: b.x,
        y: b.y,
        z: b.z,
        yaw: b.yaw,
        kills: b.kills,
        deaths: b.deaths,
        assists: b.assists,
        credits: b.credits,
        weaponId: b.weaponId,
        revealedUntil: b.revealedUntil
      }))
    ];

    const revealedCount = this.bots.filter(
      (b) => b.alive && b.team !== this.playerTeam && b.revealedUntil > this.worldTime
    ).length;

    this.onHud({
      phase: this.phase,
      mode: this.settings.mode,
      playerTeam: this.playerTeam,
      roundNumber: this.roundNumber,
      targetRounds: this.settings.targetRounds,
      scoreAttack: this.scoreAttack,
      scoreDefend: this.scoreDefend,
      timer: this.timer,
      hp: Math.ceil(this.hp),
      shield: Math.ceil(this.shield),
      maxShield: this.maxShield,
      credits: this.credits,
      lossStreak: this.lossStreak,
      weaponId: wId,
      slot: this.slot,
      ammo: this.ultActiveTimer > 0 ? this.ultKnivesAmmo : ammo.mag,
      reserve: this.ultActiveTimer > 0 ? 5 : ammo.res,
      reloading: this.reloading,
      reloadProgress: this.reloading ? Math.min(1, this.reloadElapsed / Math.max(0.01, wDef.reloadTime)) : 0,
      hasPrimary: Boolean(this.primaryId),
      primaryId: this.primaryId,
      sidearmId: this.sidearmId,
      hasSpike: this.playerHasSpike,
      spikeState: this.spikeState,
      spikeSite: this.spikeSite,
      spikeTimer: this.spikeTimer,
      plantProgress: this.plantProgress,
      defuseProgress: this.defuseProgress,
      canPlant: this.canPlant,
      canDefuse: this.canDefuse,
      isHoldingAction: this.holdingAction,
      isAlive: this.alive,
      spectatingName: this.spectateBot?.name ?? null,
      isAds: this.isAds,
      scoped: Boolean(this.isAds && wDef.scope),
      crouching: this.crouching,
      walking: this.walking,
      spread,
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      damageAngle: this.damageAngle,
      flashAlpha: this.flashAlpha,
      healFlash: this.healFlash,
      slowAmount: this.slowAmount,
      ultPoints: this.ultPoints,
      ultRequired: this.ultRequired,
      ultActive: this.ultActiveTimer > 0,
      abilityCharges: { ...this.abilityCharges },
      abilityCooldowns: { ...this.abilityCooldowns },
      bannerTitle: this.bannerTitle,
      bannerSub: this.bannerSub,
      bannerTone: this.bannerTone,
      killFeed: [...this.killFeed],
      roster,
      roundKills: this.roundKills,
      buyOpen: this.buyOpen,
      scoreboardOpen: this.scoreboardOpen,
      isTouchDevice: this.isTouchDevice,
      pointerLocked: this.pointerLocked,
      enemiesRevealedCount: revealedCount,
      kills: this.kills,
      deaths: this.deaths,
      headshots: this.headshots
    });
  }

  private renderFrame() {
    if (this.settings.quality === 'high' && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
    if (this.bloomPass) this.bloomPass.resolution.set(w, h);
  };

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  getSpikePos() {
    return this.spikePos;
  }

  getWorldTime() {
    return this.worldTime;
  }

  dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    this.composer?.dispose();
    this.renderer.dispose();
  }
}

import * as THREE from 'three';
import type { AgentId, Difficulty, Team, Vec3, WeaponId } from './types';
import { AGENTS, DIFFICULTY_TUNING } from './config';

export interface BotEntity {
  id: string;
  name: string;
  team: Team;
  agentId: AgentId;
  alive: boolean;
  hp: number;
  shield: number;
  maxShield: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  crouching: boolean;
  credits: number;
  weaponId: WeaponId;
  kills: number;
  deaths: number;
  assists: number;
  fireCooldown: number;
  reactionTimer: number;
  targetSeen: boolean;
  burstCount: number;
  flashedUntil: number;
  revealedUntil: number;
  slowUntil: number;
  strafeDir: number;
  strafeTimer: number;
  waypoints: Vec3[];
  wpIndex: number;
  goalSite: 'A' | 'B';
  hasSpike: boolean;
  planting: boolean;
  defusing: boolean;
  walkPhase: number;
  hitFlash: number;
  lastKnownPos?: Vec3 | null;
  lastKnownUntil?: number;
  retreatUntil?: number;
  mesh: THREE.Group;
  headMesh: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  markerMesh: THREE.Mesh;
  revealOutline: THREE.Mesh;
  flashRing: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
}

/** Shared high-poly geometries so 9 articulated bots run fast on mobile GPUs. */
let sharedBotGeo: {
  thigh: THREE.CapsuleGeometry;
  boot: THREE.BoxGeometry;
  knee: THREE.SphereGeometry;
  pelvis: THREE.CylinderGeometry;
  torso: THREE.CylinderGeometry;
  vest: THREE.BoxGeometry;
  pouch: THREE.BoxGeometry;
  collar: THREE.TorusGeometry;
  pauldron: THREE.SphereGeometry;
  arm: THREE.CapsuleGeometry;
  helmet: THREE.SphereGeometry;
  jaw: THREE.BoxGeometry;
  visor: THREE.CylinderGeometry;
  earPod: THREE.CylinderGeometry;
  gunBody: THREE.BoxGeometry;
  gunBarrel: THREE.CylinderGeometry;
  gunMag: THREE.BoxGeometry;
  gunOptic: THREE.BoxGeometry;
} | null = null;

function getSharedBotGeometries() {
  if (sharedBotGeo) return sharedBotGeo;
  sharedBotGeo = {
    thigh: new THREE.CapsuleGeometry(0.115, 0.44, 6, 12),
    boot: new THREE.BoxGeometry(0.18, 0.14, 0.3),
    knee: new THREE.SphereGeometry(0.095, 10, 8),
    pelvis: new THREE.CylinderGeometry(0.24, 0.21, 0.22, 12),
    torso: new THREE.CylinderGeometry(0.28, 0.23, 0.56, 14),
    vest: new THREE.BoxGeometry(0.46, 0.34, 0.36),
    pouch: new THREE.BoxGeometry(0.11, 0.12, 0.08),
    collar: new THREE.TorusGeometry(0.17, 0.04, 8, 18),
    pauldron: new THREE.SphereGeometry(0.155, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
    arm: new THREE.CapsuleGeometry(0.078, 0.3, 6, 10),
    helmet: new THREE.SphereGeometry(0.21, 18, 14),
    jaw: new THREE.BoxGeometry(0.28, 0.11, 0.24),
    visor: new THREE.CylinderGeometry(0.195, 0.195, 0.095, 16, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
    earPod: new THREE.CylinderGeometry(0.068, 0.068, 0.065, 12),
    gunBody: new THREE.BoxGeometry(0.072, 0.105, 0.48),
    gunBarrel: new THREE.CylinderGeometry(0.015, 0.018, 0.32, 10),
    gunMag: new THREE.BoxGeometry(0.036, 0.16, 0.06),
    gunOptic: new THREE.BoxGeometry(0.042, 0.042, 0.1)
  };
  return sharedBotGeo;
}

export function createAgentMesh(
  team: Team,
  agentId: AgentId,
  isEnemyToPlayer: boolean
): {
  mesh: THREE.Group;
  headMesh: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  markerMesh: THREE.Mesh;
  revealOutline: THREE.Mesh;
  flashRing: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
} {
  const root = new THREE.Group();
  const agent = AGENTS[agentId];
  const geo = getSharedBotGeometries();

  // Layered multi-material operative armor: matte fabric suit + satin anodized armor + reflective visor!
  const fabricColor = isEnemyToPlayer ? 0x221a1e : 0x18242e;
  const trimColor = isEnemyToPlayer ? 0xff4655 : 0x22e6c3;

  const fabricMat = new THREE.MeshStandardMaterial({
    color: fabricColor,
    roughness: 0.84,
    metalness: 0.08,
    emissive: isEnemyToPlayer ? 0x450b12 : 0x062420,
    emissiveIntensity: isEnemyToPlayer ? 0.32 : 0.16
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: isEnemyToPlayer ? 0x3b2a30 : 0x263847,
    roughness: 0.38,
    metalness: 0.52,
    emissive: isEnemyToPlayer ? 0x5c1118 : 0x093530,
    emissiveIntensity: isEnemyToPlayer ? 0.34 : 0.22
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    roughness: 0.26,
    metalness: 0.45,
    emissive: trimColor,
    emissiveIntensity: isEnemyToPlayer ? 0.55 : 0.4
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: isEnemyToPlayer ? 0xffc857 : agent.accentHex,
    emissive: isEnemyToPlayer ? 0xff8c1a : agent.accentHex,
    emissiveIntensity: 0.68,
    roughness: 0.08,
    metalness: 0.92,
    side: THREE.DoubleSide
  });
  const gunMat = new THREE.MeshStandardMaterial({ color: 0x1c232b, roughness: 0.34, metalness: 0.72 });

  // Sculpted tapered articulated legs with armored knee pads & heavy tactical boots
  const buildLeg = (xPos: number) => {
    const leg = new THREE.Mesh(geo.thigh, fabricMat);
    leg.position.set(xPos, 0.39, 0);
    leg.castShadow = true;

    const knee = new THREE.Mesh(geo.knee, plateMat);
    knee.position.set(0, -0.02, -0.095);
    leg.add(knee);

    const shinTrim = new THREE.Mesh(geo.pouch, trimMat);
    shinTrim.scale.set(0.85, 1.4, 0.55);
    shinTrim.position.set(0, -0.18, -0.085);
    leg.add(shinTrim);

    const boot = new THREE.Mesh(geo.boot, plateMat);
    boot.position.set(0, -0.32, -0.05);
    boot.castShadow = true;
    leg.add(boot);
    return leg;
  };
  const leftLeg = buildLeg(-0.145);
  const rightLeg = buildLeg(0.145);
  root.add(leftLeg, rightLeg);

  // Armored pelvis & tactical belt pouches
  const pelvis = new THREE.Mesh(geo.pelvis, plateMat);
  pelvis.position.set(0, 0.76, 0);
  root.add(pelvis);
  [-0.2, 0.2].forEach((px) => {
    const pouch = new THREE.Mesh(geo.pouch, fabricMat);
    pouch.position.set(px, 0.78, -0.13);
    root.add(pouch);
  });

  // Contoured armored torso + layered ballistic chest vest + utility rig pouches
  const torso = new THREE.Mesh(geo.torso, fabricMat);
  torso.position.set(0, 1.08, 0);
  torso.scale.set(1.06, 1, 0.78);
  torso.castShadow = true;
  root.add(torso);

  const vest = new THREE.Mesh(geo.vest, plateMat);
  vest.position.set(0, 1.12, 0);
  vest.castShadow = true;
  root.add(vest);

  // Chest trim slash & mag pouches
  const chestStripe = new THREE.Mesh(geo.pouch, trimMat);
  chestStripe.scale.set(4.1, 0.75, 0.45);
  chestStripe.position.set(0, 1.21, -0.185);
  root.add(chestStripe);
  [-0.13, 0, 0.13].forEach((mx) => {
    const mp = new THREE.Mesh(geo.pouch, fabricMat);
    mp.position.set(mx, 1.02, -0.19);
    root.add(mp);
  });

  // Armored neck collar
  const collar = new THREE.Mesh(geo.collar, trimMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.set(0, 1.37, 0);
  root.add(collar);

  // Curved shoulder pauldrons & sculpted arms
  [-1, 1].forEach((side) => {
    const pld = new THREE.Mesh(geo.pauldron, trimMat);
    pld.position.set(side * 0.34, 1.26, 0);
    pld.rotation.z = -side * 0.38;
    root.add(pld);
  });

  const armR = new THREE.Mesh(geo.arm, fabricMat);
  armR.position.set(0.28, 1.13, -0.2);
  armR.rotation.x = Math.PI * 0.44;
  root.add(armR);

  const armL = new THREE.Mesh(geo.arm, fabricMat);
  armL.position.set(-0.12, 1.11, -0.28);
  armL.rotation.set(Math.PI * 0.46, 0.52, -0.2);
  root.add(armL);

  // Multi-part high-poly tactical rifle silhouette
  const gunGroup = new THREE.Group();
  const gunBody = new THREE.Mesh(geo.gunBody, gunMat);
  const gunBarrel = new THREE.Mesh(geo.gunBarrel, trimMat);
  gunBarrel.rotation.x = Math.PI * 0.5;
  gunBarrel.position.set(0, 0.018, -0.34);
  const gunMag = new THREE.Mesh(geo.gunMag, plateMat);
  gunMag.position.set(0, -0.095, -0.08);
  gunMag.rotation.x = 0.2;
  const gunOptic = new THREE.Mesh(geo.gunOptic, plateMat);
  gunOptic.position.set(0, 0.072, -0.04);
  gunGroup.add(gunBody, gunBarrel, gunMag, gunOptic);
  gunGroup.position.set(0.25, 1.13, -0.44);
  root.add(gunGroup);

  // High-poly sculpted helmet with ear comms pods, chin jawplate & curved reflective visor!
  const headMesh = new THREE.Mesh(geo.helmet, plateMat);
  headMesh.position.set(0, 1.56, 0);
  headMesh.castShadow = true;
  root.add(headMesh);

  const jaw = new THREE.Mesh(geo.jaw, fabricMat);
  jaw.position.set(0, -0.1, -0.06);
  headMesh.add(jaw);

  // Curved panoramic visor oriented forward (-Z)
  const visor = new THREE.Mesh(geo.visor, visorMat);
  visor.rotation.y = Math.PI;
  visor.position.set(0, 0.012, -0.02);
  headMesh.add(visor);

  // Tactical headset comms pods
  [-0.21, 0.21].forEach((ex) => {
    const pod = new THREE.Mesh(geo.earPod, trimMat);
    pod.rotation.z = Math.PI * 0.5;
    pod.position.set(ex, 0.0, 0.02);
    headMesh.add(pod);
  });

  // Back tactical pack
  const pack = new THREE.Mesh(geo.vest, fabricMat);
  pack.scale.set(0.68, 0.85, 0.45);
  pack.position.set(0, 1.13, 0.22);
  root.add(pack);

  // Enemy highlight rim halo (Valorant-style readability)
  const revealOutline = new THREE.Mesh(
    new THREE.CylinderGeometry(0.47, 0.47, 1.92, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: isEnemyToPlayer ? 0xff4655 : 0x22e6c3,
      transparent: true,
      opacity: isEnemyToPlayer ? 0.14 : 0,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  revealOutline.position.y = 0.96;
  root.add(revealOutline);

  const flashRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.26, 0.035, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xfff5c0 })
  );
  flashRing.rotation.x = Math.PI * 0.5;
  flashRing.position.y = 1.9;
  flashRing.visible = false;
  root.add(flashRing);

  const markerMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshBasicMaterial({ color: isEnemyToPlayer ? 0xffb830 : 0x22e6c3 })
  );
  markerMesh.position.y = 2.1;
  markerMesh.visible = !isEnemyToPlayer;
  root.add(markerMesh);

  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 1.94, 0);
  const bgBar = new THREE.Mesh(
    new THREE.PlaneGeometry(0.68, 0.075),
    new THREE.MeshBasicMaterial({ color: 0x0f171e, side: THREE.DoubleSide })
  );
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.64, 0.048),
    new THREE.MeshBasicMaterial({ color: isEnemyToPlayer ? 0xff4655 : 0x22e6c3, side: THREE.DoubleSide })
  );
  hpBarFill.position.z = 0.005;
  hpBarGroup.add(bgBar, hpBarFill);
  hpBarGroup.visible = !isEnemyToPlayer;
  root.add(hpBarGroup);

  return { mesh: root, headMesh, leftLeg, rightLeg, markerMesh, revealOutline, flashRing, hpBarFill, hpBarGroup };
}

export function getHitboxResult(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  bot: BotEntity,
  maxDist: number
): { dist: number; zone: 'head' | 'body' | 'leg' } | null {
  if (!bot.alive) return null;

  const headY = bot.y + (bot.crouching ? 1.15 : 1.56);
  const headR = 0.27;

  const hx = bot.x - ox;
  const hy = headY - oy;
  const hz = bot.z - oz;
  const hProj = hx * dx + hy * dy + hz * dz;
  if (hProj >= 0 && hProj <= maxDist) {
    const dSq = hx * hx + hy * hy + hz * hz - hProj * hProj;
    if (dSq <= headR * headR) {
      const dist = Math.max(0, hProj - Math.sqrt(Math.max(0, headR * headR - dSq)));
      if (dist <= maxDist) return { dist, zone: 'head' };
    }
  }

  const bodyR = 0.36;
  const a = dx * dx + dz * dz;
  if (a > 1e-6) {
    const rx = ox - bot.x;
    const rz = oz - bot.z;
    const b = 2 * (rx * dx + rz * dz);
    const c = rx * rx + rz * rz - bodyR * bodyR;
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const t = (-b - Math.sqrt(disc)) / (2 * a);
      if (t >= 0 && t <= maxDist) {
        const hitY = oy + dy * t - bot.y;
        const maxH = bot.crouching ? 1.25 : 1.48;
        if (hitY >= 0 && hitY <= maxH) {
          return { dist: t, zone: hitY < 0.62 ? 'leg' : 'body' };
        }
      }
    }
  }
  return null;
}

export function chooseBotWeapon(credits: number, difficulty: Difficulty): WeaponId {
  if (credits >= 4700 && Math.random() < (difficulty === 'radiant' ? 0.22 : 0.12)) {
    return 'titan';
  }
  if (credits >= 2900) return Math.random() < 0.55 ? 'razor' : 'shade';
  if (credits >= 2250 && Math.random() < 0.4) return 'guardian';
  if (credits >= 1600) return 'viper';
  if (credits >= 800 && Math.random() < 0.45) return 'sting';
  return 'pulse';
}

export function getBotTuning(difficulty: Difficulty) {
  return DIFFICULTY_TUNING[difficulty];
}

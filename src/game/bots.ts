import * as THREE from 'three';
import type { AgentId, Difficulty, Team, Vec3, WeaponId } from './types';
import { AGENTS, DIFFICULTY_TUNING } from './config';
import { getCharacterMaterialSet } from './textures';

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
  rig?: CharacterRig;
}

/** Articulated human bone hierarchy following game-dev-character-model conventions. */
export interface CharacterRig {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForeArm: THREE.Group;
  rightForeArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  headMesh: THREE.Mesh;
}

interface AgentLook {
  suit: number;
  plate: number;
  trim: number;
  skin: number;
  hair: number;
  leather: number;
  shoulderScale: number;
  hasHood?: boolean;
  hasBraid?: boolean;
  hasBeard?: boolean;
  hasHeadset?: boolean;
  hasScarf?: boolean;
}

const AGENT_LOOKS: Record<AgentId, AgentLook> = {
  kestrel: {
    suit: 0x26292f,
    plate: 0x3b4048,
    trim: 0xff4655,
    skin: 0xdca887,
    hair: 0x1e1815,
    leather: 0x5c3c27,
    shoulderScale: 0.94
  },
  sable: {
    suit: 0x243436,
    plate: 0x2b3438,
    trim: 0x22e6c3,
    skin: 0xd5a584,
    hair: 0x1a1919,
    leather: 0x24272b,
    shoulderScale: 0.98,
    hasHood: true,
    hasScarf: true
  },
  vita: {
    suit: 0x283036,
    plate: 0xbac2c8,
    trim: 0x2af598,
    skin: 0xd49d76,
    hair: 0x181312,
    leather: 0x34383d,
    shoulderScale: 0.93,
    hasBraid: true
  },
  blitz: {
    suit: 0x393d32,
    plate: 0x454a3d,
    trim: 0xffb830,
    skin: 0xd09874,
    hair: 0x28201a,
    leather: 0x3d3228,
    shoulderScale: 1.09,
    hasBeard: true,
    hasHeadset: true
  }
};

let sharedHumanGeo: {
  pelvis: THREE.CylinderGeometry;
  waist: THREE.CylinderGeometry;
  chest: THREE.CylinderGeometry;
  neck: THREE.CylinderGeometry;
  collar: THREE.CylinderGeometry;
  head: THREE.SphereGeometry;
  noseBridge: THREE.BoxGeometry;
  noseTip: THREE.SphereGeometry;
  eye: THREE.SphereGeometry;
  eyelid: THREE.SphereGeometry;
  brow: THREE.BoxGeometry;
  lips: THREE.BoxGeometry;
  upperArm: THREE.CapsuleGeometry;
  foreArm: THREE.CapsuleGeometry;
  hand: THREE.BoxGeometry;
  thigh: THREE.CapsuleGeometry;
  shin: THREE.CapsuleGeometry;
  knee: THREE.SphereGeometry;
  boot: THREE.BoxGeometry;
  plateFront: THREE.ExtrudeGeometry;
  strap: THREE.BoxGeometry;
  pouch: THREE.BoxGeometry;
  pauldron: THREE.SphereGeometry;
  pauldronStripe: THREE.BoxGeometry;
  ear: THREE.SphereGeometry;
} | null = null;

function createBeveledPlateGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.145, -0.14);
  s.lineTo(0.145, -0.14);
  s.lineTo(0.15, 0.055);
  s.lineTo(0.09, 0.135);
  s.lineTo(-0.09, 0.135);
  s.lineTo(-0.15, 0.055);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2
  });
  g.center();
  return g;
}

function getSharedHumanGeometries() {
  if (sharedHumanGeo) return sharedHumanGeo;
  sharedHumanGeo = {
    pelvis: new THREE.CylinderGeometry(0.16, 0.152, 0.15, 18),
    waist: new THREE.CylinderGeometry(0.152, 0.146, 0.22, 18),
    chest: new THREE.CylinderGeometry(0.196, 0.152, 0.34, 20),
    neck: new THREE.CylinderGeometry(0.062, 0.072, 0.13, 16),
    collar: new THREE.CylinderGeometry(0.088, 0.122, 0.072, 18),
    head: new THREE.SphereGeometry(0.125, 24, 20),
    noseBridge: new THREE.BoxGeometry(0.019, 0.044, 0.026),
    noseTip: new THREE.SphereGeometry(0.013, 10, 8),
    eye: new THREE.SphereGeometry(0.0175, 14, 12),
    eyelid: new THREE.SphereGeometry(0.0198, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
    brow: new THREE.BoxGeometry(0.038, 0.0085, 0.012),
    lips: new THREE.BoxGeometry(0.044, 0.0085, 0.014),
    upperArm: new THREE.CapsuleGeometry(0.054, 0.23, 6, 12),
    foreArm: new THREE.CapsuleGeometry(0.046, 0.22, 6, 12),
    hand: new THREE.BoxGeometry(0.068, 0.096, 0.046),
    thigh: new THREE.CapsuleGeometry(0.086, 0.34, 6, 14),
    shin: new THREE.CapsuleGeometry(0.066, 0.33, 6, 12),
    knee: new THREE.SphereGeometry(0.062, 12, 10),
    boot: new THREE.BoxGeometry(0.112, 0.11, 0.26),
    plateFront: createBeveledPlateGeo(),
    strap: new THREE.BoxGeometry(0.048, 0.024, 0.26),
    pouch: new THREE.BoxGeometry(0.078, 0.098, 0.055),
    pauldron: new THREE.SphereGeometry(0.086, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    pauldronStripe: new THREE.BoxGeometry(0.022, 0.014, 0.095),
    ear: new THREE.SphereGeometry(0.022, 8, 8)
  };
  return sharedHumanGeo;
}

/**
 * Build a realistic articulated human operative matching our generated studio A-pose
 * concept renders (KESTREL, SABLE, VITA, BLITZ). Used by both the 3D Hangar Viewer
 * (`armed = false`) and live 5v5 matches (`armed = true`).
 */
export function createCharacterRig(
  agentId: AgentId,
  options: { armed?: boolean; isEnemy?: boolean; forViewer?: boolean } = {}
): CharacterRig {
  const { armed = false, isEnemy = false, forViewer = false } = options;
  const look = AGENT_LOOKS[agentId];
  const cm = getCharacterMaterialSet();
  const geo = getSharedHumanGeometries();
  const root = new THREE.Group();

  // Enemy tinting keeps Valorant-style readability in-game without erasing agent identity
  const suitMat = new THREE.MeshStandardMaterial({
    color: forViewer ? look.suit : isEnemy ? 0x2a1b20 : look.suit,
    normalMap: cm.fabricNorm,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.9,
    metalness: 0.04,
    emissive: isEnemy && !forViewer ? 0x420b12 : 0x000000,
    emissiveIntensity: isEnemy && !forViewer ? 0.3 : 0
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: look.plate,
    normalMap: cm.plateNorm,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughness: 0.54,
    metalness: 0.34
  });
  const trimColor = forViewer ? look.trim : isEnemy ? 0xff4655 : look.trim;
  const trimMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    roughness: 0.44,
    metalness: 0.28,
    emissive: trimColor,
    emissiveIntensity: forViewer ? 0.04 : isEnemy ? 0.45 : 0.22
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: look.leather,
    normalMap: cm.leatherNorm,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.68,
    metalness: 0.1
  });
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: look.skin,
    normalMap: cm.skinNorm,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.64,
    metalness: 0.0,
    sheen: 0.32,
    sheenColor: new THREE.Color(0xffb8a0),
    sheenRoughness: 0.65
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: look.hair,
    roughness: 0.86,
    metalness: 0.04
  });
  const beardMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(look.hair).lerp(new THREE.Color(look.skin), 0.22),
    roughness: 0.92,
    metalness: 0.02
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(look.skin).lerp(new THREE.Color(0x8e4c44), 0.42),
    roughness: 0.58,
    metalness: 0.0
  });
  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: cm.eyeMap,
    roughness: 0.08,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04
  });

  // Standing height ~1.78m — hips at y = 0.94
  const hips = new THREE.Group();
  hips.position.set(0, 0.94, 0);
  root.add(hips);

  const pelvis = new THREE.Mesh(geo.pelvis, suitMat);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Leather utility belt + buckle + strapped flat hip pouches
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.168, 0.062, 18), leatherMat);
  belt.position.y = 0.05;
  hips.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.05, 0.036), plateMat);
  buckle.position.set(0, 0.05, -0.156);
  hips.add(buckle);
  [-0.172, 0.172].forEach((px) => {
    const pouch = new THREE.Mesh(geo.pouch, leatherMat);
    pouch.position.set(px, 0.02, -0.02);
    hips.add(pouch);
  });

  // Legs (hips -> thigh -> knee -> shin -> leather combat boot)
  const buildLeg = (side: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.115, -0.04, 0);
    const thigh = new THREE.Mesh(geo.thigh, suitMat);
    thigh.position.set(0, -0.22, 0);
    thigh.castShadow = true;
    legPivot.add(thigh);

    // Kestrel thigh holster on right leg
    if (side === 1 && agentId === 'kestrel') {
      const hol = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.18, 0.09), leatherMat);
      hol.position.set(0.09, -0.24, 0);
      legPivot.add(hol);
    }

    const knee = new THREE.Mesh(geo.knee, plateMat);
    knee.position.set(0, -0.45, -0.066);
    legPivot.add(knee);

    const shin = new THREE.Mesh(geo.shin, suitMat);
    shin.position.set(0, -0.66, 0.005);
    shin.castShadow = true;
    legPivot.add(shin);

    const boot = new THREE.Mesh(geo.boot, leatherMat);
    boot.position.set(0, -0.845, -0.055);
    boot.castShadow = true;
    legPivot.add(boot);

    return legPivot;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  hips.add(leftLeg, rightLeg);

  // Spine & Chest rig
  const spine = new THREE.Group();
  spine.position.set(0, 0.08, 0);
  hips.add(spine);

  const waist = new THREE.Mesh(geo.waist, suitMat);
  waist.position.y = 0.1;
  waist.scale.set(look.shoulderScale, 1, 0.72);
  spine.add(waist);

  const chest = new THREE.Mesh(geo.chest, suitMat);
  chest.position.y = 0.31;
  chest.scale.set(look.shoulderScale, 1, 0.67);
  chest.castShadow = true;
  spine.add(chest);

  // Tailored jacket collar rim so neck emerges naturally
  const collar = new THREE.Mesh(geo.collar, suitMat);
  collar.position.set(0, 0.485, 0);
  spine.add(collar);

  // Sculpted beveled SAPI plate carrier (front & back + shoulder harness straps — zero z-fighting!)
  const frontPlate = new THREE.Mesh(geo.plateFront, plateMat);
  frontPlate.position.set(0, 0.31, -0.142);
  frontPlate.scale.set(look.shoulderScale * 0.96, 0.98, 1);
  frontPlate.castShadow = true;
  spine.add(frontPlate);

  const backPlate = new THREE.Mesh(geo.plateFront, plateMat);
  backPlate.position.set(0, 0.31, 0.132);
  backPlate.scale.set(look.shoulderScale * 0.92, 0.98, 1);
  spine.add(backPlate);

  [-0.095 * look.shoulderScale, 0.095 * look.shoulderScale].forEach((sx) => {
    const strap = new THREE.Mesh(geo.strap, leatherMat);
    strap.position.set(sx, 0.468, -0.005);
    spine.add(strap);
  });

  // Side cummerbund connecting front and back plates
  const cummerbund = new THREE.Mesh(
    new THREE.BoxGeometry(0.32 * look.shoulderScale, 0.11, 0.25),
    suitMat
  );
  cummerbund.position.set(0, 0.23, -0.004);
  spine.add(cummerbund);

  // Crisp matte tactical accent bar + chevron badge cleanly proud of front plate
  const chestTrim = new THREE.Mesh(
    new THREE.BoxGeometry(0.24 * look.shoulderScale, 0.022, 0.012),
    trimMat
  );
  chestTrim.position.set(0, 0.382, -0.168);
  spine.add(chestTrim);

  [-0.088, 0, 0.088].forEach((mx) => {
    const mp = new THREE.Mesh(geo.pouch, leatherMat);
    mp.scale.set(0.86, 0.88, 0.62);
    mp.position.set(mx, 0.23, -0.172);
    spine.add(mp);
  });

  // Back tactical carrier pack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.24, 0.095), leatherMat);
  pack.position.set(0, 0.305, 0.185);
  spine.add(pack);

  // Scarf / comms headset resting naturally on collar
  if (look.hasScarf) {
    const scarf = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.132, 0.11, 18), suitMat);
    scarf.position.y = 0.50;
    spine.add(scarf);
    const piping = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.008, 8, 20), trimMat);
    piping.rotation.x = Math.PI * 0.5;
    piping.position.y = 0.548;
    spine.add(piping);
  }
  if (look.hasHeadset) {
    const neckBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.098, 0.011, 8, 18, Math.PI * 1.15),
      leatherMat
    );
    neckBand.rotation.x = Math.PI * 0.42;
    neckBand.rotation.z = -0.22;
    neckBand.position.set(0, 0.515, 0.012);
    spine.add(neckBand);
    [-0.086, 0.086].forEach((hx) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 14), plateMat);
      cup.rotation.z = Math.PI * 0.5;
      cup.position.set(hx, 0.525, -0.048);
      spine.add(cup);
    });
  }

  // Head pivot (sculpted human face, eyelids, brows, nose, lips & agent hair/hood)
  const head = new THREE.Group();
  head.position.set(0, 0.5, 0);
  spine.add(head);

  const neck = new THREE.Mesh(geo.neck, skinMat);
  neck.position.y = 0.05;
  head.add(neck);

  const headMesh = new THREE.Mesh(geo.head, skinMat);
  headMesh.position.set(0, 0.165, 0);
  headMesh.scale.set(0.9, 1.07, 0.96);
  headMesh.castShadow = true;
  head.add(headMesh);

  // Sculpted nose bridge + rounded tip + ears
  const noseBridge = new THREE.Mesh(geo.noseBridge, skinMat);
  noseBridge.rotation.x = -0.24;
  noseBridge.position.set(0, 0.156, -0.116);
  head.add(noseBridge);
  const noseTip = new THREE.Mesh(geo.noseTip, skinMat);
  noseTip.position.set(0, 0.141, -0.126);
  head.add(noseTip);
  [-0.109, 0.109].forEach((ex) => {
    const ear = new THREE.Mesh(geo.ear, skinMat);
    ear.position.set(ex, 0.166, 0.008);
    ear.scale.set(0.75, 1.15, 0.95);
    head.add(ear);
  });

  // Realistic recessed eyes + upper eyelids + arched tactical brows (oriented forward -Z!)
  [-0.039, 0.039].forEach((ex) => {
    const eye = new THREE.Mesh(geo.eye, eyeMat);
    eye.position.set(ex, 0.178, -0.098);
    eye.rotation.y = Math.PI * 0.5;
    head.add(eye);
    const lid = new THREE.Mesh(geo.eyelid, skinMat);
    lid.position.set(ex, 0.179, -0.097);
    lid.rotation.x = -0.08;
    head.add(lid);
    const brow = new THREE.Mesh(geo.brow, hairMat);
    brow.position.set(ex, 0.207, -0.104);
    brow.rotation.z = ex > 0 ? 0.11 : -0.11;
    head.add(brow);
  });

  // Subtle closed lips seated cleanly outside cheek curvature
  const lips = new THREE.Mesh(geo.lips, lipMat);
  lips.position.set(0, 0.112, -0.112);
  head.add(lips);

  // Distinct hair / beard / hood per agent (matching the 4 concept renders, full forehead exposed!)
  if (look.hasHood) {
    const hood = new THREE.Mesh(
      new THREE.SphereGeometry(0.158, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.6),
      suitMat
    );
    hood.rotation.x = 0.52;
    hood.position.set(0, 0.18, 0.034);
    head.add(hood);
  } else {
    // Raised crown hair tilted backward so forehead & eyebrows stay completely exposed
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.128, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.44),
      hairMat
    );
    cap.scale.set(0.94, 1.02, 1.01);
    cap.rotation.x = 0.36;
    cap.position.set(0, 0.184, 0.008);
    head.add(cap);

    // Back/nape skull coverage (rear hemisphere only so face stays completely clear)
    const nape = new THREE.Mesh(
      new THREE.SphereGeometry(
        0.128,
        18,
        12,
        Math.PI * 0.08,
        Math.PI * 0.84,
        Math.PI * 0.25,
        Math.PI * 0.48
      ),
      hairMat
    );
    nape.scale.set(0.92, 1.02, 0.98);
    nape.rotation.x = 0.14;
    nape.position.set(0, 0.168, 0.012);
    head.add(nape);

    if (agentId === 'kestrel') {
      // Swept asymmetric bob strands framing cheekbones outside the eyes
      const leftLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.105, 6, 8), hairMat);
      leftLock.position.set(-0.095, 0.172, -0.025);
      leftLock.rotation.set(0.18, 0, 0.22);
      const rightLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.092, 6, 8), hairMat);
      rightLock.position.set(0.098, 0.182, -0.015);
      rightLock.rotation.set(0.15, 0, -0.2);
      head.add(leftLock, rightLock);
    }
    if (look.hasBraid) {
      const braid = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.29, 6, 10), hairMat);
      braid.position.set(0.088, 0.03, 0.068);
      braid.rotation.set(0.35, 0, 0.18);
      head.add(braid);
    }
  }
  if (look.hasBeard) {
    // Closely trimmed jawline stubble shell seated 3mm outside headMesh (mouth remains visible!)
    const jawBeard = new THREE.Mesh(
      new THREE.SphereGeometry(0.127, 22, 12, 0, Math.PI * 2, Math.PI * 0.65, Math.PI * 0.35),
      beardMat
    );
    jawBeard.scale.set(0.91, 1.08, 0.97);
    jawBeard.rotation.x = 0.06;
    jawBeard.position.set(0, 0.161, -0.003);
    head.add(jawBeard);
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.0065, 0.014), beardMat);
    stache.position.set(0, 0.123, -0.111);
    head.add(stache);
  }

  // Arms (shoulder -> upperArm -> foreArm -> gloved hand) cleared cleanly away from hips!
  const buildArm = (side: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * (0.205 * look.shoulderScale + 0.024), 0.422, 0);

    // Sleek matte tactical shoulder guard with thin accent stripe
    const pld = new THREE.Mesh(geo.pauldron, plateMat);
    pld.scale.set(0.76, 0.64, 1.08);
    pld.position.set(side * 0.016, 0.02, 0);
    pld.rotation.z = -side * 0.36;
    armPivot.add(pld);
    const pStripe = new THREE.Mesh(geo.pauldronStripe, trimMat);
    pStripe.position.set(side * 0.036, 0.052, 0);
    pStripe.rotation.z = -side * 0.52;
    armPivot.add(pStripe);

    const upper = new THREE.Mesh(geo.upperArm, suitMat);
    upper.position.set(0, -0.15, 0);
    upper.castShadow = true;
    armPivot.add(upper);

    const forePivot = new THREE.Group();
    forePivot.position.set(0, -0.295, 0);
    armPivot.add(forePivot);

    const fore = new THREE.Mesh(geo.foreArm, agentId === 'blitz' ? skinMat : plateMat);
    fore.position.set(0, -0.13, 0);
    fore.castShadow = true;
    forePivot.add(fore);

    const hand = new THREE.Mesh(geo.hand, agentId === 'kestrel' || agentId === 'vita' ? skinMat : leatherMat);
    hand.position.set(0, -0.28, -0.01);
    forePivot.add(hand);

    return { armPivot, forePivot };
  };

  const { armPivot: leftArm, forePivot: leftForeArm } = buildArm(-1);
  const { armPivot: rightArm, forePivot: rightForeArm } = buildArm(1);
  spine.add(leftArm, rightArm);

  // Rifle in hands for in-game combat operatives
  if (armed) {
    const gunMat = new THREE.MeshStandardMaterial({ color: 0x262420, roughness: 0.36, metalness: 0.78 });
    const gunGroup = new THREE.Group();
    const gBody = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.46), gunMat);
    const gBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.3, 10), plateMat);
    gBarrel.rotation.x = Math.PI * 0.5;
    gBarrel.position.set(0, 0.016, -0.32);
    const gMag = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.055), plateMat);
    gMag.position.set(0, -0.085, -0.06);
    gMag.rotation.x = 0.2;
    gunGroup.add(gBody, gBarrel, gMag);
    gunGroup.position.set(0.22, 0.25, -0.36);
    spine.add(gunGroup);
  }

  const rig: CharacterRig = {
    root,
    hips,
    spine,
    head,
    leftArm,
    rightArm,
    leftForeArm,
    rightForeArm,
    leftLeg,
    rightLeg,
    headMesh
  };
  poseCharacterRig(rig, armed ? 'combat' : 'relaxed', 0);
  return rig;
}

/** Apply direction-based poses (mirrors game-dev-character-model Steps 5 & 7!). */
export function poseCharacterRig(
  rig: CharacterRig,
  mode: 'apose' | 'relaxed' | 'combat' | 'walk' | 'run',
  time: number
) {
  const breathe = Math.sin(time * 2.1) * 0.012;
  rig.hips.position.y = 0.94 + breathe;
  rig.spine.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);

  if (mode === 'apose') {
    rig.leftArm.rotation.set(0, 0, -0.58);
    rig.rightArm.rotation.set(0, 0, 0.58);
    rig.leftForeArm.rotation.set(0, 0, 0);
    rig.rightForeArm.rotation.set(0, 0, 0);
  } else if (mode === 'relaxed') {
    // Natural chest 5° & head 10° turn, arms angled comfortably away from hip pouches!
    rig.spine.rotation.y = 0.09;
    rig.head.rotation.set(0.02 + breathe * 1.4, -0.16, 0);
    rig.leftArm.rotation.set(0.04, 0, -0.24);
    rig.rightArm.rotation.set(-0.04, 0, 0.24);
    rig.leftForeArm.rotation.set(-0.24, 0, -0.06);
    rig.rightForeArm.rotation.set(-0.22, 0, 0.06);
  } else if (mode === 'combat') {
    rig.spine.rotation.y = 0.05;
    rig.leftArm.rotation.set(-0.85, 0.35, -0.22);
    rig.rightArm.rotation.set(-0.92, -0.12, 0.14);
    rig.leftForeArm.rotation.set(-0.42, 0, 0);
    rig.rightForeArm.rotation.set(-0.35, 0, 0);
  } else if (mode === 'walk' || mode === 'run') {
    const freq = mode === 'run' ? 10.5 : 5.6;
    const amp = mode === 'run' ? 0.62 : 0.36;
    const swing = Math.sin(time * freq) * amp;
    // Outward arm clearance (7-9 deg, matching game-dev-character-model Motion fix!)
    const clearOut = mode === 'run' ? 0.26 : 0.22;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.set(-swing * 0.72, 0, -clearOut);
    rig.rightArm.rotation.set(swing * 0.72, 0, clearOut);
    rig.leftForeArm.rotation.set(mode === 'run' ? -0.95 : -0.35, 0, 0);
    rig.rightForeArm.rotation.set(mode === 'run' ? -0.95 : -0.35, 0, 0);
    rig.spine.rotation.x = mode === 'run' ? 0.14 : 0.04;
    rig.spine.rotation.y = -swing * 0.12;
    rig.hips.position.y = 0.94 + Math.abs(Math.cos(time * freq)) * (mode === 'run' ? 0.032 : 0.014);
  }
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
  rig: CharacterRig;
} {
  const rig = createCharacterRig(agentId, { armed: true, isEnemy: isEnemyToPlayer });
  const root = rig.root;
  void team;

  // Enemy highlight rim halo (Valorant-style readability)
  const revealOutline = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 1.88, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: isEnemyToPlayer ? 0xff4655 : 0x22e6c3,
      transparent: true,
      opacity: isEnemyToPlayer ? 0.14 : 0,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  revealOutline.position.y = 0.94;
  root.add(revealOutline);

  const flashRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.03, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xfff5c0 })
  );
  flashRing.rotation.x = Math.PI * 0.5;
  flashRing.position.y = 1.92;
  flashRing.visible = false;
  root.add(flashRing);

  const markerMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshBasicMaterial({ color: isEnemyToPlayer ? 0xffb830 : 0x22e6c3 })
  );
  markerMesh.position.y = 2.08;
  markerMesh.visible = !isEnemyToPlayer;
  root.add(markerMesh);

  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 1.92, 0);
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

  return {
    mesh: root,
    headMesh: rig.headMesh,
    leftLeg: rig.leftLeg as unknown as THREE.Mesh,
    rightLeg: rig.rightLeg as unknown as THREE.Mesh,
    markerMesh,
    revealOutline,
    flashRing,
    hpBarFill,
    hpBarGroup,
    rig
  };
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

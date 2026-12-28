import * as THREE from 'three';
import type { WeaponDef, WeaponId } from './types';
import { WEAPONS } from './config';
import { getWeaponMaterialSet } from './textures';

/** Helper to extrude a chamfered/beveled 2D silhouette along X for sleek high-poly gun bodies. */
function beveledProfile(
  points: [number, number][],
  width: number,
  bevelSize = 0.005,
  bevelSegments = 2
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments,
    curveSegments: 8
  });
  // Center extrusion width on X, map shape X -> -Z (forward barrel axis), shape Y -> +Y
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/** Add top Picatinny rail lugs along barrel Z span. */
function addPicatinnyRail(group: THREE.Group, y: number, zStart: number, zEnd: number, mat: THREE.Material) {
  const len = Math.abs(zEnd - zStart);
  const zMid = (zStart + zEnd) * 0.5;
  const railBase = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, len), mat);
  railBase.position.set(0, y, zMid);
  group.add(railBase);

  const count = Math.max(4, Math.floor(len / 0.032));
  const toothGeo = new THREE.BoxGeometry(0.036, 0.008, 0.016);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const tooth = new THREE.Mesh(toothGeo, mat);
    tooth.position.set(0, y + 0.007, zStart + (zEnd - zStart) * t);
    group.add(tooth);
  }
}

/** Build detailed high-poly sleeved forearm + tactical leather gloved hand with sculpted fingers. */
function buildTacticalHand(
  sleeveMat: THREE.Material,
  gloveMat: THREE.Material,
  accentMat: THREE.Material,
  pos: THREE.Vector3,
  rot: THREE.Euler
): THREE.Group {
  const g = new THREE.Group();
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.06, 0.28, 16), sleeveMat);
  cuff.rotation.x = Math.PI * 0.5;
  cuff.position.set(0, -0.015, 0.11);
  g.add(cuff);

  // Armored wrist cuff strap
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.01, 10, 18), accentMat);
  band.position.set(0, -0.015, -0.022);
  g.add(band);

  // Creased leather palm & armored carbon knuckle plate
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.056, 0.09), gloveMat);
  palm.position.set(0, -0.008, -0.068);
  g.add(palm);

  const knuckleGeo = new THREE.SphereGeometry(0.013, 10, 8);
  [-0.024, -0.008, 0.008, 0.024].forEach((kx) => {
    const kn = new THREE.Mesh(knuckleGeo, sleeveMat);
    kn.position.set(kx, 0.018, -0.098);
    g.add(kn);
  });

  // Sculpted wrapped fingers & thumb gripping weapon chassis
  const fingerGeo = new THREE.CapsuleGeometry(0.009, 0.036, 4, 8);
  [-0.024, -0.008, 0.008, 0.024].forEach((fx, i) => {
    const f = new THREE.Mesh(fingerGeo, gloveMat);
    f.rotation.x = Math.PI * 0.44 + i * 0.03;
    f.position.set(fx, -0.002, -0.125);
    g.add(f);
  });
  const thumb = new THREE.Mesh(fingerGeo, gloveMat);
  thumb.rotation.set(0.35, 0.4, -0.8);
  thumb.position.set(-0.042, 0.015, -0.088);
  g.add(thumb);

  g.position.copy(pos);
  g.rotation.copy(rot);
  return g;
}

export class WeaponViewmodel {
  readonly group = new THREE.Group();
  private weaponHolder = new THREE.Group();
  private currentId: WeaponId = 'pulse';
  private meshMap = new Map<WeaponId, THREE.Group>();
  private muzzleFlash: THREE.Group;
  private ultKnives: THREE.Group;
  private flashTimer = 0;
  private recoilZ = 0;
  private recoilPitch = 0;
  private equipDrop = 0;
  private swingProgress = 0;
  private bobPhase = 0;
  private adsBlend = 0;
  private basePos = new THREE.Vector3(0.22, -0.195, -0.4);
  private adsPos = new THREE.Vector3(0.0, -0.142, -0.31);

  constructor() {
    this.group.add(this.weaponHolder);

    // Layered star muzzle flash with bright white inner core & amber petal halo
    this.muzzleFlash = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.055, 1),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false })
    );
    const halo = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.095, 0),
      new THREE.MeshBasicMaterial({ color: 0xffb830, transparent: true, opacity: 0.72, depthWrite: false })
    );
    halo.rotation.z = Math.PI * 0.25;
    this.muzzleFlash.add(core, halo);
    this.muzzleFlash.visible = false;
    this.weaponHolder.add(this.muzzleFlash);

    (Object.keys(WEAPONS) as WeaponId[]).forEach((id) => {
      const m = this.buildWeaponMesh(WEAPONS[id]);
      m.visible = id === this.currentId;
      this.meshMap.set(id, m);
      this.weaponHolder.add(m);
    });

    // Kestrel sculpted high-poly kinetic throwing knives for Ultimate
    this.ultKnives = new THREE.Group();
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xece8e1,
      emissive: 0x22e6c3,
      emissiveIntensity: 0.95,
      roughness: 0.16,
      metalness: 0.85
    });
    const knifeShape = beveledProfile(
      [
        [0, 0.012],
        [0.14, 0.022],
        [0.24, 0],
        [0.12, -0.02],
        [0, -0.012]
      ],
      0.008,
      0.003,
      2
    );
    for (let i = 0; i < 5; i++) {
      const knife = new THREE.Mesh(knifeShape, bladeMat);
      const angle = (i - 2) * 0.25;
      knife.position.set(Math.sin(angle) * 0.34, -0.055 + Math.cos(angle) * 0.075, -0.34);
      knife.rotation.z = -angle * 0.55;
      this.ultKnives.add(knife);
    }
    this.ultKnives.visible = false;
    this.group.add(this.ultKnives);
  }

  private buildWeaponMesh(def: WeaponDef): THREE.Group {
    const g = new THREE.Group();
    const mats = getWeaponMaterialSet();

    const accentColor =
      def.category === 'Sniper' ? 0xffb830 : def.suppressed ? 0x22e6c3 : 0xff4655;
    const accent = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.26,
      metalness: 0.45,
      emissive: def.category === 'Melee' ? 0x16c2ad : accentColor,
      emissiveIntensity: def.category === 'Melee' ? 0.55 : 0.12
    });
    const sightGlow = new THREE.MeshBasicMaterial({ color: 0x22e6c3 });

    // --- Curved high-poly Karambit-style Kinetic Blade ---
    if (def.modelStyle === 'knife') {
      const handleGeo = beveledProfile(
        [
          [-0.08, -0.016],
          [0.05, -0.01],
          [0.07, 0.018],
          [-0.05, 0.022]
        ],
        0.022,
        0.005,
        2
      );
      const handle = new THREE.Mesh(handleGeo, mats.polymerGrip);
      g.add(handle);

      // Iconic finger pommel ring
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 10, 20), mats.brushedSteel);
      ring.rotation.y = Math.PI * 0.5;
      ring.position.set(0, 0.002, 0.095);
      g.add(ring);

      // Curved hawkbill blade with glowing cyan spine edge
      const bladeGeo = beveledProfile(
        [
          [0.04, 0.016],
          [0.14, 0.036],
          [0.24, 0.018],
          [0.29, -0.042],
          [0.21, -0.005],
          [0.12, -0.012],
          [0.04, -0.012]
        ],
        0.007,
        0.003,
        2
      );
      const blade = new THREE.Mesh(bladeGeo, mats.brushedSteel);
      g.add(blade);
      const edge = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.004, 8, 22, 1.35), accent);
      edge.rotation.y = Math.PI * 0.5;
      edge.rotation.z = 0.55;
      edge.position.set(0, -0.08, -0.15);
      g.add(edge);

      g.add(buildTacticalHand(mats.sleeveMat, mats.gloveMat, accent, new THREE.Vector3(0.01, -0.04, 0.08), new THREE.Euler(0.15, -0.1, 0)));
      g.rotation.set(0.18, 0.36, -0.28);
      return g;
    }

    // --- True Exposed-Cylinder Heavy Revolver (STING .44) ---
    if (def.modelStyle === 'revolver') {
      // Top frame strap over cylinder window
      const topStrap = new THREE.Mesh(
        beveledProfile(
          [
            [-0.08, 0.048],
            [0.29, 0.048],
            [0.28, 0.068],
            [-0.075, 0.068]
          ],
          0.026,
          0.004,
          2
        ),
        mats.brushedSteel
      );
      g.add(topStrap);

      // Lower frame cradle + recoil shield behind cylinder
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 16), mats.bodyDark);
      shield.rotation.x = Math.PI * 0.5;
      shield.position.set(0, 0.022, 0.015);
      g.add(shield);

      const lowerCradle = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.02, 0.14), mats.bodyDark);
      lowerCradle.position.set(0, -0.016, -0.035);
      g.add(lowerCradle);

      // Fluted 6-chamber revolving cylinder + gleaming brass .44 cartridge rims!
      const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.072, 18), mats.brushedSteel);
      cylinder.rotation.x = Math.PI * 0.5;
      cylinder.position.set(0, 0.02, -0.035);
      g.add(cylinder);

      const shellGeo = new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 10);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2;
        const rim = new THREE.Mesh(shellGeo, mats.brassMat);
        rim.rotation.x = Math.PI * 0.5;
        rim.position.set(Math.cos(ang) * 0.019, 0.02 + Math.sin(ang) * 0.019, 0.002);
        g.add(rim);
        // Dark machined flute groove on outside of drum
        const flute = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.008, 0.056), mats.bodyDark);
        flute.position.set(Math.cos(ang + 0.52) * 0.032, 0.02 + Math.sin(ang + 0.52) * 0.032, -0.035);
        flute.rotation.z = ang + 0.52;
        g.add(flute);
      }

      // Long heavy ribbed barrel + underlug ejector shroud
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.21, 16), mats.brushedSteel);
      barrel.rotation.x = Math.PI * 0.5;
      barrel.position.set(0, 0.036, -0.185);
      g.add(barrel);
      const underlug = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.19), mats.bodySlate);
      underlug.position.set(0, 0.009, -0.17);
      g.add(underlug);
      const accentBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.009, 0.13), accent);
      accentBar.position.set(0, 0.014, -0.175);
      g.add(accentBar);

      // Exposed cocked hammer spur
      const hammer = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.036, 0.022), mats.brushedSteel);
      hammer.position.set(0, 0.056, 0.052);
      hammer.rotation.x = -0.55;
      g.add(hammer);

      // Curved ergonomic grip + trigger guard
      const grip = new THREE.Mesh(
        beveledProfile(
          [
            [-0.1, -0.14],
            [-0.036, -0.136],
            [0.012, -0.014],
            [-0.06, -0.012]
          ],
          0.03,
          0.007,
          2
        ),
        mats.gloveMat
      );
      g.add(grip);
      const guard = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0045, 8, 14, Math.PI), mats.bodyDark);
      guard.rotation.y = Math.PI * 0.5;
      guard.rotation.x = Math.PI;
      guard.position.set(0, -0.024, -0.042);
      g.add(guard);

      // Glowing fiber-optic front sight blade + rear notch
      const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.016, 0.014), sightGlow);
      frontSight.position.set(0, 0.074, -0.26);
      g.add(frontSight);
      const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.015, 0.014), mats.bodyDark);
      rearL.position.set(-0.012, 0.072, 0.055);
      const rearR = rearL.clone();
      rearR.position.x = 0.012;
      g.add(rearL, rearR);

      g.add(buildTacticalHand(mats.sleeveMat, mats.gloveMat, accent, new THREE.Vector3(0.01, -0.078, 0.12), new THREE.Euler(0.18, 0.04, 0)));
      g.userData.muzzleZ = -0.3;
      g.userData.muzzleY = 0.036;
      return g;
    }

    // --- High-poly Pistol (PULSE-9) ---
    if (def.modelStyle === 'pistol') {
      const slideLen = 0.27;
      const slideGeo = beveledProfile(
        [
          [-0.08, 0.0],
          [slideLen - 0.08, 0.0],
          [slideLen - 0.095, 0.046],
          [-0.072, 0.046]
        ],
        0.036,
        0.005,
        2
      );
      const slide = new THREE.Mesh(slideGeo, mats.bodySlate);
      slide.position.set(0, 0.008, 0);
      g.add(slide);

      const frame = new THREE.Mesh(
        beveledProfile(
          [
            [-0.08, -0.022],
            [slideLen - 0.11, -0.022],
            [slideLen - 0.125, 0.006],
            [-0.08, 0.006]
          ],
          0.03,
          0.003,
          1
        ),
        mats.bodyDark
      );
      g.add(frame);

      const grip = new THREE.Mesh(
        beveledProfile(
          [
            [-0.09, -0.135],
            [-0.03, -0.135],
            [0.015, -0.016],
            [-0.055, -0.016]
          ],
          0.032,
          0.006,
          2
        ),
        mats.polymerGrip
      );
      g.add(grip);

      const guard = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 8, 14, Math.PI), mats.bodyDark);
      guard.rotation.y = Math.PI * 0.5;
      guard.rotation.x = Math.PI;
      guard.position.set(0, -0.02, -0.055);
      g.add(guard);

      const slash = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.01, 0.11), accent);
      slash.position.set(0, 0.032, -0.075);
      g.add(slash);
      // Fluted barrel muzzle tip + fiber-optic front sight
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.065, 16), mats.brushedSteel);
      barrel.rotation.x = Math.PI * 0.5;
      barrel.position.set(0, 0.032, -(slideLen - 0.06));
      g.add(barrel);

      const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.016, 0.012), sightGlow);
      frontSight.position.set(0, 0.068, -(slideLen - 0.105));
      g.add(frontSight);
      const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.014, 0.014), mats.bodyDark);
      rearL.position.set(-0.012, 0.067, 0.05);
      const rearR = rearL.clone();
      rearR.position.x = 0.012;
      g.add(rearL, rearR);

      g.add(buildTacticalHand(mats.sleeveMat, mats.gloveMat, accent, new THREE.Vector3(0.01, -0.075, 0.11), new THREE.Euler(0.18, 0.04, 0)));
      g.userData.muzzleZ = -(slideLen - 0.02);
      g.userData.muzzleY = 0.032;
      return g;
    }

    // --- High-Poly Long Guns (SMG, DMR, AR, Silenced Rifle, Bolt Sniper) ---
    const isSniper = def.modelStyle === 'sniper';
    const isDmr = def.modelStyle === 'dmr';
    const isSmg = def.modelStyle === 'smg';
    const len = isSniper ? 0.88 : isDmr ? 0.66 : isSmg ? 0.44 : 0.58;

    // Beveled sculpted upper receiver chassis
    const chassis = new THREE.Mesh(
      beveledProfile(
        [
          [-0.08, -0.02],
          [len * 0.54, -0.018],
          [len * 0.58, 0.014],
          [len * 0.52, 0.068],
          [-0.06, 0.072],
          [-0.1, 0.04]
        ],
        0.048,
        0.007,
        2
      ),
      mats.bodyDark
    );
    g.add(chassis);

    // Brushed slate upper shroud plating
    const shroud = new THREE.Mesh(
      beveledProfile(
        [
          [-0.04, 0.034],
          [len * 0.5, 0.034],
          [len * 0.48, 0.078],
          [-0.04, 0.08]
        ],
        0.044,
        0.005,
        2
      ),
      mats.bodySlate
    );
    g.add(shroud);

    // Signature anodized tactical accent slash panel
    const accentPlate = new THREE.Mesh(
      beveledProfile(
        [
          [0.08, 0.005],
          [len * 0.36, 0.005],
          [len * 0.32, 0.032],
          [0.04, 0.032]
        ],
        0.056,
        0.003,
        1
      ),
      accent
    );
    g.add(accentPlate);

    // Continuous top Picatinny rail
    addPicatinnyRail(g, 0.086, -0.01, -len * 0.46, mats.bodyDark);

    // Heavy fluted barrel or multi-baffle suppressor
    const barrelLen = def.suppressed ? len * 0.44 : len * 0.36;
    const barrelZ = -len * 0.56 - barrelLen * 0.42;
    if (def.suppressed) {
      const supp = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, barrelLen, 20), mats.bodyDark);
      supp.rotation.x = Math.PI * 0.5;
      supp.position.set(0, 0.036, barrelZ);
      g.add(supp);
      // Machined suppressor cooling rings
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.003, 8, 20), mats.brushedSteel);
        ring.position.set(0, 0.036, barrelZ + (i - 1) * (barrelLen * 0.28));
        g.add(ring);
      }
    } else {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(isSniper ? 0.017 : 0.0125, isSniper ? 0.02 : 0.014, barrelLen, 16), mats.brushedSteel);
      barrel.rotation.x = Math.PI * 0.5;
      barrel.position.set(0, 0.036, barrelZ);
      g.add(barrel);

      // Slotted tactical muzzle brake
      const brake = new THREE.Mesh(new THREE.CylinderGeometry(isSniper ? 0.024 : 0.018, isSniper ? 0.024 : 0.018, 0.068, 12), mats.bodyDark);
      brake.rotation.x = Math.PI * 0.5;
      brake.position.set(0, 0.036, barrelZ - barrelLen * 0.5);
      g.add(brake);
    }

    // Curved magazine profile with baseplate lip
    const mag = new THREE.Mesh(
      beveledProfile(
        isSniper
          ? [
              [0.12, -0.092],
              [0.2, -0.092],
              [0.195, -0.012],
              [0.12, -0.012]
            ]
          : [
              [0.135, -0.155],
              [0.188, -0.148],
              [0.172, -0.075],
              [0.165, -0.014],
              [0.105, -0.014],
              [0.112, -0.08]
            ],
        0.028,
        0.004,
        1
      ),
      mats.bodySlate
    );
    g.add(mag);

    // Sculpted knurled pistol grip + trigger guard
    const grip = new THREE.Mesh(
      beveledProfile(
        [
          [-0.085, -0.14],
          [-0.025, -0.138],
          [0.01, -0.018],
          [-0.055, -0.018]
        ],
        0.032,
        0.005,
        2
      ),
      mats.polymerGrip
    );
    g.add(grip);

    const tGuard = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0045, 8, 14, Math.PI), mats.bodyDark);
    tGuard.rotation.y = Math.PI * 0.5;
    tGuard.rotation.x = Math.PI;
    tGuard.position.set(0, -0.024, -0.042);
    g.add(tGuard);

    // Charging handle & side bolt knob (iconic sniper bolt!)
    const boltKnob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), mats.brushedSteel);
    boltKnob.position.set(0.044, 0.038, isSniper ? -0.035 : -0.16);
    g.add(boltKnob);
    const boltStem = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.026, 8), mats.brushedSteel);
    boltStem.rotation.z = Math.PI * 0.5;
    boltStem.position.set(0.032, 0.038, isSniper ? -0.035 : -0.16);
    g.add(boltStem);

    // Optics: high-poly Scope with turrets & tinted lens OR beveled Holo reflex sight!
    if (def.scope || isDmr) {
      const scopeR = isSniper ? 0.029 : 0.022;
      const scopeL = isSniper ? 0.28 : 0.17;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(scopeR * 0.85, scopeR, scopeL, 20), mats.bodyDark);
      tube.rotation.x = Math.PI * 0.5;
      tube.position.set(0, 0.132, -0.14);
      g.add(tube);
      const bell = new THREE.Mesh(new THREE.CylinderGeometry(scopeR * 1.15, scopeR * 0.85, 0.06, 20), mats.bodySlate);
      bell.rotation.x = Math.PI * 0.5;
      bell.position.set(0, 0.132, -0.14 - scopeL * 0.55);
      g.add(bell);
      // Scope elevation & windage turrets
      const turretTop = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.024, 14), mats.brushedSteel);
      turretTop.position.set(0, 0.132 + scopeR * 0.95, -0.14);
      g.add(turretTop);
      const turretSide = turretTop.clone();
      turretSide.rotation.z = Math.PI * 0.5;
      turretSide.position.set(scopeR * 0.95, 0.132, -0.14);
      g.add(turretSide);
      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(scopeR * 1.02, 20),
        new THREE.MeshPhysicalMaterial({ color: 0x22e6c3, roughness: 0.08, metalness: 0.8, transparent: true, opacity: 0.72 })
      );
      lens.position.set(0, 0.132, -0.14 - scopeL * 0.55 - 0.032);
      lens.rotation.y = Math.PI;
      g.add(lens);
      // Dual scope rings
      [-0.08, -0.19].forEach((rz) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(scopeR * 0.92, 0.005, 8, 18), mats.brushedSteel);
        ring.position.set(0, 0.132, rz);
        g.add(ring);
        const mount = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.035, 0.018), mats.bodyDark);
        mount.position.set(0, 0.105, rz);
        g.add(mount);
      });
    } else {
      // Sleek curved open-arch reflex optic with dichroic coated lens & glowing reticle dot
      const opticBase = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.056), mats.bodyDark);
      opticBase.position.set(0, 0.098, -0.12);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.0045, 10, 22, Math.PI), mats.bodySlate);
      arch.position.set(0, 0.104, -0.12);
      const lens = new THREE.Mesh(
        new THREE.CircleGeometry(0.021, 18, 0, Math.PI),
        new THREE.MeshPhysicalMaterial({
          color: 0x3ad1f2,
          roughness: 0.08,
          metalness: 0.72,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide
        })
      );
      lens.position.set(0, 0.104, -0.12);
      const reticle = new THREE.Mesh(new THREE.CircleGeometry(0.0038, 12), sightGlow);
      reticle.position.set(0, 0.114, -0.118);
      g.add(opticBase, arch, lens, reticle);
    }

    // Gleaming brass bolt-carrier ejection port recessed on right side of receiver
    const ejPort = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.072), mats.brassMat);
    ejPort.position.set(0.028, 0.048, -0.14);
    g.add(ejPort);

    // Folded sniper bipod legs under front rail
    if (isSniper) {
      [-0.028, 0.028].forEach((bx) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.22, 10), mats.brushedSteel);
        leg.rotation.x = Math.PI * 0.5;
        leg.position.set(bx, -0.026, -len * 0.52);
        g.add(leg);
      });
    }

    // Sculpted rear trigger hand + front support hand
    g.add(buildTacticalHand(mats.sleeveMat, mats.gloveMat, accent, new THREE.Vector3(0.02, -0.08, 0.12), new THREE.Euler(0.18, 0.02, 0)));
    g.add(buildTacticalHand(mats.sleeveMat, mats.gloveMat, accent, new THREE.Vector3(-0.058, -0.042, -len * 0.28), new THREE.Euler(0.25, -0.45, 0.28)));

    g.userData.muzzleZ = barrelZ - barrelLen * 0.56;
    g.userData.muzzleY = 0.036;
    return g;
  }

  setWeapon(id: WeaponId) {
    if (this.currentId === id) return;
    this.currentId = id;
    this.meshMap.forEach((m, key) => {
      m.visible = key === id;
    });
    this.equipDrop = 0.22;
  }

  triggerFire(isKnife = false) {
    if (isKnife) {
      this.swingProgress = 1.0;
      return;
    }
    const def = WEAPONS[this.currentId];
    this.recoilZ = Math.min(0.11, this.recoilZ + (def.category === 'Sniper' ? 0.095 : 0.046));
    this.recoilPitch = Math.min(0.19, this.recoilPitch + (def.category === 'Sniper' ? 0.13 : 0.044));
    if (!def.suppressed) {
      const m = this.meshMap.get(this.currentId);
      this.muzzleFlash.position.set(0, (m?.userData.muzzleY ?? 0.036) + 0.004, m?.userData.muzzleZ ?? -0.46);
      this.muzzleFlash.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      const s = def.category === 'Sniper' ? 1.8 : def.category === 'Rifle' ? 1.3 : 0.88;
      this.muzzleFlash.scale.setScalar(s);
      this.muzzleFlash.visible = true;
      this.flashTimer = 0.046;
    }
  }

  update(
    dt: number,
    moveSpeedRatio: number,
    isAds: boolean,
    scoped: boolean,
    reloading: boolean,
    reloadProgress: number,
    ultKnivesActive: boolean
  ) {
    this.weaponHolder.visible = !scoped && !ultKnivesActive;
    this.ultKnives.visible = ultKnivesActive && !scoped;

    if (ultKnivesActive) {
      this.ultKnives.children.forEach((child, i) => {
        child.position.y = -0.055 + Math.sin(performance.now() * 0.006 + i * 1.1) * 0.022;
      });
      this.ultKnives.position.z = this.recoilZ * 0.6;
    }

    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) this.muzzleFlash.visible = false;
    }

    this.recoilZ = Math.max(0, this.recoilZ - dt * 0.42);
    this.recoilPitch = Math.max(0, this.recoilPitch - dt * 0.65);
    this.equipDrop = Math.max(0, this.equipDrop - dt * 0.85);
    if (this.swingProgress > 0) this.swingProgress = Math.max(0, this.swingProgress - dt * 4.5);

    const targetAds = isAds ? 1 : 0;
    this.adsBlend += (targetAds - this.adsBlend) * Math.min(1, dt * 14);

    this.bobPhase += dt * (moveSpeedRatio > 0.1 ? 10.5 * moveSpeedRatio : 1.6);
    const bobAmp = (moveSpeedRatio > 0.1 ? 0.011 * moveSpeedRatio : 0.002) * (1 - this.adsBlend * 0.72);
    const bobX = Math.cos(this.bobPhase * 0.5) * bobAmp;
    const bobY = Math.abs(Math.sin(this.bobPhase * 0.5)) * bobAmp * 0.9;

    let reloadY = 0;
    let reloadRotZ = 0;
    let reloadRotX = 0;
    if (reloading) {
      const wave = Math.sin(Math.min(1, reloadProgress) * Math.PI);
      reloadY = -0.14 * wave;
      reloadRotZ = 0.48 * wave;
      reloadRotX = -0.35 * wave;
    }

    const swing = Math.sin(this.swingProgress * Math.PI);

    this.weaponHolder.position.set(
      THREE.MathUtils.lerp(this.basePos.x, this.adsPos.x, this.adsBlend) + bobX - swing * 0.24,
      THREE.MathUtils.lerp(this.basePos.y, this.adsPos.y, this.adsBlend) - bobY - this.equipDrop + reloadY,
      THREE.MathUtils.lerp(this.basePos.z, this.adsPos.z, this.adsBlend) + this.recoilZ - swing * 0.16
    );
    this.weaponHolder.rotation.set(
      this.recoilPitch + reloadRotX - this.equipDrop * 1.4 - swing * 0.35,
      -swing * 0.55,
      reloadRotZ + swing * 0.4
    );
  }
}

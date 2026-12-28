import * as THREE from 'three';
import type { Vec3 } from './types';
import type { DynamicBarrierCollider } from './map';

interface Tracer {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface Spark {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export interface SmokeCloud {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface EnergyWall {
  mesh: THREE.Mesh;
  collider: DynamicBarrierCollider;
  life: number;
  hp: number;
}

export interface SlowZone {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  life: number;
}

interface PulseRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export class EffectsManager {
  private scene: THREE.Scene;
  private tracers: Tracer[] = [];
  private sparks: Spark[] = [];
  readonly smokes: SmokeCloud[] = [];
  readonly walls: EnergyWall[] = [];
  readonly slowZones: SlowZone[] = [];
  private rings: PulseRing[] = [];
  private sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
  readonly spikeGroup: THREE.Group;
  private spikeCore: THREE.Mesh;
  private spikeRing: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    // Animated Spike prop (glowing angular amber geometric bomb core)
    this.spikeGroup = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.38, 0.14, 6),
      new THREE.MeshStandardMaterial({ color: 0x1e2730, roughness: 0.4, metalness: 0.65 })
    );
    base.position.y = 0.07;
    this.spikeCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffb830,
        emissive: 0xff8c1a,
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.3
      })
    );
    this.spikeCore.position.y = 0.42;
    this.spikeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.52, 24),
      new THREE.MeshBasicMaterial({ color: 0xffb830, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
    );
    this.spikeRing.rotation.x = -Math.PI * 0.5;
    this.spikeRing.position.y = 0.03;
    this.spikeGroup.add(base, this.spikeCore, this.spikeRing);
    this.spikeGroup.visible = false;
    this.scene.add(this.spikeGroup);
  }

  spawnTracer(start: Vec3, end: Vec3, color: number) {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(start.x, start.y, start.z),
      new THREE.Vector3(end.x, end.y, end.z)
    ]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.075, maxLife: 0.075 });
  }

  spawnImpact(pos: Vec3, color: number, count = 5) {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sparkGeo, mat);
      m.position.set(pos.x, pos.y, pos.z);
      this.scene.add(m);
      this.sparks.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 6,
        vy: Math.random() * 4 + 1.2,
        vz: (Math.random() - 0.5) * 6,
        life: 0.22 + Math.random() * 0.16
      });
    }
  }

  private shells: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; rx: number; ry: number; life: number }[] = [];
  private shellGeo = new THREE.CylinderGeometry(0.009, 0.01, 0.042, 8);
  private shellMat = new THREE.MeshStandardMaterial({ color: 0xd4a44d, metalness: 0.9, roughness: 0.24 });

  spawnShellCasing(pos: Vec3, rightX: number, rightZ: number, fwdX: number, fwdZ: number) {
    const m = new THREE.Mesh(this.shellGeo, this.shellMat);
    m.position.set(pos.x, pos.y, pos.z);
    m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    this.scene.add(m);
    const sideSpd = 2.1 + Math.random() * 1.1;
    this.shells.push({
      mesh: m,
      vx: rightX * sideSpd + fwdX * (Math.random() * 0.5 - 0.15),
      vy: 1.55 + Math.random() * 0.65,
      vz: rightZ * sideSpd + fwdZ * (Math.random() * 0.5 - 0.15),
      rx: (Math.random() - 0.5) * 26,
      ry: (Math.random() - 0.5) * 26,
      life: 1.1
    });
    if (this.shells.length > 28) {
      const old = this.shells.shift()!;
      this.scene.remove(old.mesh);
    }
  }

  spawnSmoke(x: number, z: number, radius = 3.9, duration = 12, color = 0x263f4c) {
    const geo = new THREE.SphereGeometry(radius, 18, 14);
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.91,
      emissive: color,
      emissiveIntensity: 0.12
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, radius * 0.62, z);
    mesh.scale.setScalar(0.1);
    this.scene.add(mesh);
    this.smokes.push({ mesh, x, y: radius * 0.62, z, radius, life: duration, maxLife: duration });
  }

  spawnEnergyWall(x: number, z: number, yaw: number, width = 7.4, duration = 16, color = 0x2af598) {
    const geo = new THREE.BoxGeometry(width, 3.0, 0.55);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.4,
      transparent: true,
      opacity: 0.72,
      roughness: 0.2
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, 1.5, z);
    // Align perpendicular to player facing direction
    const snapAxisX = Math.abs(Math.cos(yaw)) > Math.abs(Math.sin(yaw));
    let minX: number;
    let maxX: number;
    let minZ: number;
    let maxZ: number;
    if (snapAxisX) {
      mesh.rotation.y = 0;
      minX = x - width * 0.5;
      maxX = x + width * 0.5;
      minZ = z - 0.35;
      maxZ = z + 0.35;
    } else {
      mesh.rotation.y = Math.PI * 0.5;
      minX = x - 0.35;
      maxX = x + 0.35;
      minZ = z - width * 0.5;
      maxZ = z + width * 0.5;
    }
    this.scene.add(mesh);
    this.walls.push({
      mesh,
      collider: { minX, maxX, minY: 0, maxY: 3.0, minZ, maxZ },
      life: duration,
      hp: 320
    });
  }

  spawnSlowZone(x: number, z: number, radius = 4.5, duration = 8) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.08, 20),
      new THREE.MeshBasicMaterial({
        color: 0x3ad1f2,
        transparent: true,
        opacity: 0.36
      })
    );
    mesh.position.set(x, 0.05, z);
    this.scene.add(mesh);
    this.slowZones.push({ mesh, x, z, radius, life: duration });
  }

  spawnPulseRing(x: number, y: number, z: number, color: number, maxScale = 18, maxLife = 0.85) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.0, 32),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false
      })
    );
    mesh.rotation.x = -Math.PI * 0.5;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.rings.push({ mesh, life: maxLife, maxLife, maxScale });
  }

  updateSpikeVisual(visible: boolean, pos: Vec3, planted: boolean, urgency: number, time: number) {
    this.spikeGroup.visible = visible;
    if (!visible) return;
    this.spikeGroup.position.set(pos.x, pos.y, pos.z);
    const spin = planted ? 2.5 + urgency * 9 : 1.0;
    this.spikeCore.rotation.y = time * spin;
    this.spikeCore.position.y = 0.42 + Math.sin(time * (planted ? 5 + urgency * 8 : 2.5)) * 0.06;
    const mat = this.spikeCore.material as THREE.MeshStandardMaterial;
    const pulse = planted ? (Math.sin(time * (6 + urgency * 18)) > 0 ? 1.8 : 0.4) : 0.75;
    mat.emissiveIntensity = pulse;
    mat.emissive.setHex(urgency > 0.7 ? 0xff2b3d : 0xff8c1a);
    const ringScale = planted ? 1 + ((time * (1.2 + urgency * 3.5)) % 1) * 4.2 : 1.1;
    this.spikeRing.scale.setScalar(ringScale);
    (this.spikeRing.material as THREE.MeshBasicMaterial).opacity = planted
      ? Math.max(0, 0.85 - (ringScale - 1) * 0.2)
      : 0.55;
  }

  getWallColliders(): DynamicBarrierCollider[] {
    return this.walls.map((w) => w.collider);
  }

  update(dt: number) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      (t.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, t.life / t.maxLife);
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vy -= 14 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y = Math.max(0.02, s.mesh.position.y + s.vy * dt);
      s.mesh.position.z += s.vz * dt;
      s.mesh.scale.setScalar(Math.max(0.1, s.life * 3));
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }

    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.life -= dt;
      sh.vy -= 13.5 * dt;
      sh.mesh.position.x += sh.vx * dt;
      sh.mesh.position.y += sh.vy * dt;
      sh.mesh.position.z += sh.vz * dt;
      if (sh.mesh.position.y < 0.025) {
        sh.mesh.position.y = 0.025;
        sh.vy = -sh.vy * 0.36;
        sh.vx *= 0.62;
        sh.vz *= 0.62;
      }
      sh.mesh.rotation.x += sh.rx * dt;
      sh.mesh.rotation.y += sh.ry * dt;
      if (sh.life <= 0) {
        this.scene.remove(sh.mesh);
        this.shells.splice(i, 1);
      }
    }

    for (let i = this.smokes.length - 1; i >= 0; i--) {
      const sm = this.smokes[i];
      sm.life -= dt;
      const age = sm.maxLife - sm.life;
      const scale = age < 0.35 ? 0.2 + (age / 0.35) * 0.8 : sm.life < 1.0 ? Math.max(0.05, sm.life) : 1;
      sm.mesh.scale.setScalar(scale);
      if (sm.life <= 0) {
        this.scene.remove(sm.mesh);
        sm.mesh.geometry.dispose();
        (sm.mesh.material as THREE.Material).dispose();
        this.smokes.splice(i, 1);
      }
    }

    for (let i = this.walls.length - 1; i >= 0; i--) {
      const w = this.walls[i];
      w.life -= dt;
      if (w.life < 1.0) {
        (w.mesh.material as THREE.MeshStandardMaterial).opacity = Math.max(0.1, w.life * 0.72);
      }
      if (w.life <= 0 || w.hp <= 0) {
        this.scene.remove(w.mesh);
        w.mesh.geometry.dispose();
        (w.mesh.material as THREE.Material).dispose();
        this.walls.splice(i, 1);
      }
    }

    for (let i = this.slowZones.length - 1; i >= 0; i--) {
      const z = this.slowZones[i];
      z.life -= dt;
      if (z.life <= 0) {
        this.scene.remove(z.mesh);
        z.mesh.geometry.dispose();
        (z.mesh.material as THREE.Material).dispose();
        this.slowZones.splice(i, 1);
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const p = 1 - r.life / r.maxLife;
      r.mesh.scale.setScalar(0.5 + p * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.82);
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
      }
    }
  }

  clearRound() {
    this.smokes.forEach((s) => this.scene.remove(s.mesh));
    this.smokes.length = 0;
    this.walls.forEach((w) => this.scene.remove(w.mesh));
    this.walls.length = 0;
    this.slowZones.forEach((z) => this.scene.remove(z.mesh));
    this.slowZones.length = 0;
    this.rings.forEach((r) => this.scene.remove(r.mesh));
    this.rings.length = 0;
    this.shells.forEach((sh) => this.scene.remove(sh.mesh));
    this.shells.length = 0;
    this.spikeGroup.visible = false;
  }
}

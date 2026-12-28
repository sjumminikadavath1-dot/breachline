import type { BarrierDef, BoxVolume, SiteZone, Team, Vec3 } from './types';

export const MAP_BOUNDS = {
  minX: -32,
  maxX: 32,
  minZ: -30,
  maxZ: 30,
  width: 64,
  depth: 60
};

export const SITE_ZONES: SiteZone[] = [
  {
    id: 'A',
    minX: 13.5,
    maxX: 25.5,
    minZ: -8.5,
    maxZ: 3.5,
    center: { x: 19.5, y: 0, z: -2.5 },
    color: '#F29E38'
  },
  {
    id: 'B',
    minX: -25.5,
    maxX: -13.5,
    minZ: -8.5,
    maxZ: 3.5,
    center: { x: -19.5, y: 0, z: -2.5 },
    color: '#22D3BE'
  }
];

export const SPAWNS: Record<Team, Vec3[]> = {
  attack: [
    { x: 0, y: 0, z: 23.5 },
    { x: -3.5, y: 0, z: 24.5 },
    { x: 3.5, y: 0, z: 24.5 },
    { x: -7.0, y: 0, z: 23.5 },
    { x: 7.0, y: 0, z: 23.5 }
  ],
  defend: [
    { x: 0, y: 0, z: -23.5 },
    { x: -3.5, y: 0, z: -24.5 },
    { x: 3.5, y: 0, z: -24.5 },
    { x: -7.0, y: 0, z: -23.5 },
    { x: 7.0, y: 0, z: -23.5 }
  ]
};

export const DEATHMATCH_SPAWNS: Vec3[] = [
  { x: 0, y: 0, z: 23 },
  { x: 0, y: 0, z: -23 },
  { x: 24, y: 0, z: 14 },
  { x: -24, y: 0, z: 14 },
  { x: 24, y: 0, z: -16 },
  { x: -24, y: 0, z: -16 },
  { x: 19, y: 0, z: 5 },
  { x: -19, y: 0, z: 5 },
  { x: 0, y: 0, z: 0 }
];

// Single source of truth for map visuals, player collision, bullet raycasts, AI LOS, and minimap
export const MAP_BOXES: BoxVolume[] = [
  // Outer perimeter walls (6.5m tall)
  { id: 'wall_n', x: 0, y: 3.25, z: -30.5, w: 66, h: 6.5, d: 1.5, mat: 'sandstoneDark', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'wall_s', x: 0, y: 3.25, z: 30.5, w: 66, h: 6.5, d: 1.5, mat: 'sandstoneDark', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'wall_w', x: -32.5, y: 3.25, z: 0, w: 1.5, h: 6.5, d: 62, mat: 'sandstoneDark', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'wall_e', x: 32.5, y: 3.25, z: 0, w: 1.5, h: 6.5, d: 62, mat: 'sandstoneDark', blocksBullet: true, blocksMove: true, minimap: true },

  // --- Attack Spawn Divider Pillars ---
  { id: 'atk_div_l', x: -11.5, y: 2.6, z: 18, w: 5.5, h: 5.2, d: 2.2, mat: 'sandstone', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'atk_div_r', x: 11.5, y: 2.6, z: 18, w: 5.5, h: 5.2, d: 2.2, mat: 'sandstone', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'atk_box_m', x: 0, y: 1.0, z: 17.5, w: 2.4, h: 2.0, d: 2.0, mat: 'crateWood', blocksBullet: true, blocksMove: true, minimap: true },

  // --- Defender Spawn Divider Walls ---
  { id: 'def_div_l', x: -11.5, y: 2.6, z: -18, w: 6.0, h: 5.2, d: 2.2, mat: 'sandstone', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'def_div_r', x: 11.5, y: 2.6, z: -18, w: 6.0, h: 5.2, d: 2.2, mat: 'sandstone', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'def_crate_c', x: 0, y: 1.0, z: -17.5, w: 2.2, h: 2.0, d: 2.0, mat: 'crateMetal', blocksBullet: true, blocksMove: true, minimap: true },

  // --- Mid Corridor Walls (separating Mid from Sites A & B, with wide A Short / B Link openings) ---
  { id: 'mid_east_s', x: 9.0, y: 2.8, z: 8.5, w: 2.4, h: 5.6, d: 10.5, mat: 'sandstone', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'mid_east_n', x: 9.0, y: 2.8, z: -11.0, w: 2.4, h: 5.6, d: 9.0, mat: 'sandstone', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'mid_west_s', x: -9.0, y: 2.8, z: 8.5, w: 2.4, h: 5.6, d: 10.5, mat: 'sandstone', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'mid_west_n', x: -9.0, y: 2.8, z: -11.0, w: 2.4, h: 5.6, d: 9.0, mat: 'sandstone', blocksBullet: true, blocksMove: true, minimap: true },

  // Mid tactical cover boxes (snappy peeking lanes)
  { id: 'mid_box_1', x: 2.0, y: 1.05, z: 2.6, w: 2.2, h: 2.1, d: 2.2, mat: 'crateWood', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'mid_box_2', x: -2.4, y: 1.05, z: -3.2, w: 2.2, h: 2.1, d: 2.2, mat: 'crateCyan', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'mid_low_c', x: 0.2, y: 0.65, z: -9.5, w: 3.4, h: 1.3, d: 1.2, mat: 'slate', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'mid_low_s', x: -3.5, y: 0.65, z: 9.5, w: 3.0, h: 1.3, d: 1.2, mat: 'slate', blocksBullet: true, blocksMove: true, minimap: true },

  // Overhead tactical concrete bridge across Mid (iconic silhouette from hero art!)
  { id: 'mid_bridge', x: 0, y: 4.8, z: -1.5, w: 18, h: 0.85, d: 3.2, mat: 'slate', blocksBullet: true, blocksMove: false, minimap: false },
  { id: 'mid_roof_e', x: 9.0, y: 5.8, z: 8.5, w: 3.2, h: 0.5, d: 11.4, mat: 'terracotta', blocksBullet: false, blocksMove: false, minimap: false },
  { id: 'mid_roof_w', x: -9.0, y: 5.8, z: 8.5, w: 3.2, h: 0.5, d: 11.4, mat: 'terracotta', blocksBullet: false, blocksMove: false, minimap: false },

  // --- SITE A (East: x 13.5..25.5, z -8.5..3.5) ---
  // Iconic double-stack glowing cyan energy crates!
  { id: 'a_crate_base1', x: 18.8, y: 1.05, z: -3.2, w: 2.2, h: 2.1, d: 2.2, mat: 'crateCyan', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'a_crate_base2', x: 21.0, y: 1.05, z: -3.2, w: 2.2, h: 2.1, d: 2.2, mat: 'crateCyan', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'a_crate_top', x: 19.9, y: 3.05, z: -3.2, w: 2.0, h: 1.9, d: 2.0, mat: 'crateCyan', blocksBullet: true, blocksMove: true, minimap: false },
  // Side cover near A Main
  { id: 'a_main_block', x: 22.8, y: 1.25, z: 6.2, w: 4.0, h: 2.5, d: 2.4, mat: 'sandstone', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'a_main_wall', x: 15.6, y: 2.6, z: 8.8, w: 3.8, h: 5.2, d: 1.8, mat: 'sandstone', blocksBullet: true, blocksMove: true, minimap: true },
  // Back site pillar & Heaven beam
  { id: 'a_back_pillar', x: 25.0, y: 1.4, z: -10.5, w: 3.0, h: 2.8, d: 2.4, mat: 'crateWood', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'a_cover_w', x: 15.0, y: 0.72, z: 0.8, w: 2.8, h: 1.44, d: 1.2, mat: 'slate', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'a_trim_e', x: 31.3, y: 2.6, z: -2.5, w: 0.5, h: 0.55, d: 14, mat: 'accentAmber', blocksBullet: false, blocksMove: false, minimap: false },
  { id: 'a_overpass', x: 22.5, y: 4.7, z: -12.5, w: 15.5, h: 0.85, d: 2.8, mat: 'slate', blocksBullet: true, blocksMove: false, minimap: false },
  // Corner crate in A Main staging
  { id: 'a_stage_box', x: 27.5, y: 0.95, z: 14.2, w: 2.4, h: 1.9, d: 2.4, mat: 'crateMetal', blocksBullet: true, blocksMove: true, minimap: true },
  // Back defender ramp wall A
  { id: 'a_def_cover', x: 18.2, y: 1.0, z: -15.5, w: 2.6, h: 2.0, d: 1.8, mat: 'crateMetal', blocksBullet: true, blocksMove: true, minimap: true },

  // --- SITE B (West: x -25.5..-13.5, z -8.5..3.5) ---
  // Central B pillar + crate stack
  { id: 'b_pillar', x: -19.5, y: 2.6, z: -2.5, w: 3.0, h: 5.2, d: 3.0, mat: 'pillar', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'b_crate_1', x: -23.4, y: 1.05, z: 1.2, w: 2.2, h: 2.1, d: 2.2, mat: 'crateCyan', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'b_crate_2', x: -15.8, y: 1.05, z: -6.8, w: 2.2, h: 2.1, d: 2.2, mat: 'crateWood', blocksBullet: true, blocksMove: true, minimap: true },
  // B Main entry cover
  { id: 'b_main_block', x: -22.8, y: 1.25, z: 6.2, w: 4.0, h: 2.5, d: 2.4, mat: 'sandstone', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'b_main_wall', x: -15.6, y: 2.6, z: 8.8, w: 3.8, h: 5.2, d: 1.8, mat: 'sandstone', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'b_cover_e', x: -15.2, y: 0.72, z: 0.6, w: 2.8, h: 1.44, d: 1.2, mat: 'slate', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'b_back_box', x: -26.0, y: 1.05, z: -10.5, w: 2.6, h: 2.1, d: 2.6, mat: 'crateMetal', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'b_trim_w', x: -31.3, y: 2.6, z: -2.5, w: 0.5, h: 0.55, d: 14, mat: 'accentTeal', blocksBullet: false, blocksMove: false, minimap: false },
  { id: 'b_overpass', x: -22.5, y: 4.7, z: -12.5, w: 15.5, h: 0.85, d: 2.8, mat: 'slate', blocksBullet: true, blocksMove: false, minimap: false },
  { id: 'b_stage_box', x: -27.5, y: 0.95, z: 14.2, w: 2.4, h: 1.9, d: 2.4, mat: 'crateWood', blocksBullet: true, blocksMove: true, minimap: true },
  { id: 'b_def_cover', x: -18.2, y: 1.0, z: -15.5, w: 2.6, h: 2.0, d: 1.8, mat: 'crateCyan', blocksBullet: true, blocksMove: true, minimap: true }
];

// Buy-phase translucent energy barriers
export const BUY_BARRIERS: BarrierDef[] = [
  { id: 'bar_atk_mid', x: 0, y: 2.2, z: 12.2, w: 16, h: 4.4, d: 0.35, team: 'attack' },
  { id: 'bar_atk_a', x: 24.5, y: 2.2, z: 10.5, w: 14.5, h: 4.4, d: 0.35, team: 'attack' },
  { id: 'bar_atk_b', x: -24.5, y: 2.2, z: 10.5, w: 14.5, h: 4.4, d: 0.35, team: 'attack' },
  { id: 'bar_def_mid', x: 0, y: 2.2, z: -12.2, w: 16, h: 4.4, d: 0.35, team: 'defend' },
  { id: 'bar_def_a', x: 21.0, y: 2.2, z: -12.2, w: 22, h: 4.4, d: 0.35, team: 'defend' },
  { id: 'bar_def_b', x: -21.0, y: 2.2, z: -12.2, w: 22, h: 4.4, d: 0.35, team: 'defend' }
];

// Tactical lane waypoints for bots to navigate smoothly across Solaris
export const NAV_WAYPOINTS: Record<string, Vec3> = {
  atk_spawn: { x: 0, y: 0, z: 22 },
  atk_a_lobby: { x: 20, y: 0, z: 18 },
  atk_a_main: { x: 20.5, y: 0, z: 10 },
  a_entry: { x: 19.5, y: 0, z: 4.5 },
  a_site: { x: 19.5, y: 0, z: -0.5 },
  a_back: { x: 24.5, y: 0, z: -6.5 },
  a_short: { x: 11.5, y: 0, z: -1.5 },
  mid_south: { x: 0, y: 0, z: 11 },
  mid_center: { x: 0, y: 0, z: 0 },
  mid_north: { x: 0, y: 0, z: -11 },
  atk_b_lobby: { x: -20, y: 0, z: 18 },
  atk_b_main: { x: -20.5, y: 0, z: 10 },
  b_entry: { x: -19.5, y: 0, z: 4.5 },
  b_site: { x: -20.5, y: 0, z: 1.5 },
  b_back: { x: -24.5, y: 0, z: -5.5 },
  b_link: { x: -11.5, y: 0, z: -1.5 },
  def_a_rot: { x: 22, y: 0, z: -18 },
  def_b_rot: { x: -22, y: 0, z: -18 },
  def_spawn: { x: 0, y: 0, z: -22 }
};

export const ROUTE_TO_A_ATK: Vec3[] = [
  NAV_WAYPOINTS.atk_a_lobby,
  NAV_WAYPOINTS.atk_a_main,
  NAV_WAYPOINTS.a_entry,
  NAV_WAYPOINTS.a_site
];
export const ROUTE_TO_B_ATK: Vec3[] = [
  NAV_WAYPOINTS.atk_b_lobby,
  NAV_WAYPOINTS.atk_b_main,
  NAV_WAYPOINTS.b_entry,
  NAV_WAYPOINTS.b_site
];
export const ROUTE_MID_TO_A: Vec3[] = [
  NAV_WAYPOINTS.mid_south,
  NAV_WAYPOINTS.mid_center,
  NAV_WAYPOINTS.a_short,
  NAV_WAYPOINTS.a_site
];
export const ROUTE_MID_TO_B: Vec3[] = [
  NAV_WAYPOINTS.mid_south,
  NAV_WAYPOINTS.mid_center,
  NAV_WAYPOINTS.b_link,
  NAV_WAYPOINTS.b_site
];

export interface DynamicBarrierCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export function getSiteAt(x: number, z: number): SiteZone | null {
  for (const s of SITE_ZONES) {
    if (x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
      return s;
    }
  }
  return null;
}

// Fast analytic slab intersection against an AABB
export function rayIntersectsAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  maxDist: number
): number | null {
  let tmin = 0;
  let tmax = maxDist;

  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dy) < 1e-8) {
    if (oy < minY || oy > maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - oy) * inv;
    let t2 = (maxY - oy) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin >= 0 && tmin <= maxDist ? tmin : null;
}

export function raycastMap(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number,
  extraBarriers: DynamicBarrierCollider[] = [],
  includeBuyBarriers = false
): number {
  let closest = maxDist;

  // Floor hit
  if (dy < -1e-6) {
    const tFloor = (0 - oy) / dy;
    if (tFloor >= 0 && tFloor < closest) closest = tFloor;
  }

  for (let i = 0; i < MAP_BOXES.length; i++) {
    const b = MAP_BOXES[i];
    if (!b.blocksBullet) continue;
    const t = rayIntersectsAABB(
      ox,
      oy,
      oz,
      dx,
      dy,
      dz,
      b.x - b.w * 0.5,
      b.y - b.h * 0.5,
      b.z - b.d * 0.5,
      b.x + b.w * 0.5,
      b.y + b.h * 0.5,
      b.z + b.d * 0.5,
      closest
    );
    if (t !== null && t < closest) closest = t;
  }

  for (let i = 0; i < extraBarriers.length; i++) {
    const eb = extraBarriers[i];
    const t = rayIntersectsAABB(
      ox,
      oy,
      oz,
      dx,
      dy,
      dz,
      eb.minX,
      eb.minY,
      eb.minZ,
      eb.maxX,
      eb.maxY,
      eb.maxZ,
      closest
    );
    if (t !== null && t < closest) closest = t;
  }

  if (includeBuyBarriers) {
    for (let i = 0; i < BUY_BARRIERS.length; i++) {
      const bb = BUY_BARRIERS[i];
      const t = rayIntersectsAABB(
        ox,
        oy,
        oz,
        dx,
        dy,
        dz,
        bb.x - bb.w * 0.5,
        bb.y - bb.h * 0.5,
        bb.z - bb.d * 0.5,
        bb.x + bb.w * 0.5,
        bb.y + bb.h * 0.5,
        bb.z + bb.d * 0.5,
        closest
      );
      if (t !== null && t < closest) closest = t;
    }
  }

  return closest;
}

// Segment vs sphere test for smoke LOS blocking
export function segmentIntersectsSphere(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
  r: number
): boolean {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (lenSq > 1e-6) {
    t = ((cx - ax) * abx + (cy - ay) * aby + (cz - az) * abz) / lenSq;
    t = Math.max(0, Math.min(1, t));
  }
  const px = ax + abx * t - cx;
  const py = ay + aby * t - cy;
  const pz = az + abz * t - cz;
  return px * px + py * py + pz * pz <= r * r;
}

// Resolve horizontal cylinder vs all map boxes and optional barriers, returning ground elevation
export function resolveMovementCollision(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  buyActive: boolean,
  extraBarriers: DynamicBarrierCollider[]
): { x: number; z: number; groundY: number } {
  let rx = Math.max(MAP_BOUNDS.minX + radius, Math.min(MAP_BOUNDS.maxX - radius, x));
  let rz = Math.max(MAP_BOUNDS.minZ + radius, Math.min(MAP_BOUNDS.maxZ - radius, z));
  let groundY = 0;

  const resolveBox = (minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number) => {
    // Allow stepping/standing on top of boxes when feet are near or above top
    if (y >= maxY - 0.55) {
      if (rx + radius > minX && rx - radius < maxX && rz + radius > minZ && rz - radius < maxZ) {
        if (maxY > groundY && y >= maxY - 0.65) groundY = maxY;
      }
      return;
    }
    if (y + height <= minY + 0.05) return;

    const closestX = Math.max(minX, Math.min(rx, maxX));
    const closestZ = Math.max(minZ, Math.min(rz, maxZ));
    const dx = rx - closestX;
    const dz = rz - closestZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < radius * radius) {
      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      } else {
        // Inside box center: push out via shortest axis
        const penL = Math.abs(rx - minX);
        const penR = Math.abs(maxX - rx);
        const penB = Math.abs(rz - minZ);
        const penF = Math.abs(maxZ - rz);
        const minPen = Math.min(penL, penR, penB, penF);
        if (minPen === penL) rx = minX - radius;
        else if (minPen === penR) rx = maxX + radius;
        else if (minPen === penB) rz = minZ - radius;
        else rz = maxZ + radius;
      }
    }
  };

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < MAP_BOXES.length; i++) {
      const b = MAP_BOXES[i];
      if (!b.blocksMove) continue;
      resolveBox(
        b.x - b.w * 0.5,
        b.y - b.h * 0.5,
        b.z - b.d * 0.5,
        b.x + b.w * 0.5,
        b.y + b.h * 0.5,
        b.z + b.d * 0.5
      );
    }
    if (buyActive) {
      for (let i = 0; i < BUY_BARRIERS.length; i++) {
        const bb = BUY_BARRIERS[i];
        resolveBox(
          bb.x - bb.w * 0.5,
          bb.y - bb.h * 0.5,
          bb.z - bb.d * 0.5,
          bb.x + bb.w * 0.5,
          bb.y + bb.h * 0.5,
          bb.z + bb.d * 0.5
        );
      }
    }
    for (let i = 0; i < extraBarriers.length; i++) {
      const eb = extraBarriers[i];
      resolveBox(eb.minX, eb.minY, eb.minZ, eb.maxX, eb.maxY, eb.maxZ);
    }
  }

  return { x: rx, z: rz, groundY };
}

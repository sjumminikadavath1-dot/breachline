export type Team = 'attack' | 'defend';
export type GameMode = 'tactical' | 'deathmatch';
export type Difficulty = 'rookie' | 'tactical' | 'radiant';
export type GraphicsQuality = 'high' | 'low';

export type WeaponId =
  | 'pulse'
  | 'sting'
  | 'viper'
  | 'guardian'
  | 'razor'
  | 'shade'
  | 'titan'
  | 'blade';

export type WeaponSlot = 'primary' | 'sidearm' | 'melee';
export type WeaponClass = 'Sidearm' | 'SMG' | 'Rifle' | 'Sniper' | 'Melee';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  slot: WeaponSlot;
  category: WeaponClass;
  cost: number;
  magSize: number;
  reserveAmmo: number;
  fireRate: number; // shots per second
  reloadTime: number; // seconds
  damageBody: number;
  damageHead: number;
  damageLeg: number;
  headshotRangeCutoff?: number; // e.g. Shade drops off past 18m
  damageHeadFar?: number;
  auto: boolean;
  spreadBase: number; // radians
  spreadMove: number; // added spread at full run speed
  spreadPerShot: number; // bloom per bullet
  maxSpread: number;
  recoilPitch: number; // radians per shot
  recoilYaw: number; // random max yaw per shot
  adsFov: number;
  adsSpreadMult: number;
  moveSpeedMult: number;
  range: number;
  suppressed?: boolean;
  scope?: boolean;
  pelletColor: number;
  modelStyle: 'pistol' | 'revolver' | 'smg' | 'dmr' | 'rifle' | 'silenced' | 'sniper' | 'knife';
}

export type AgentId = 'kestrel' | 'sable' | 'vita' | 'blitz';
export type AbilitySlot = 'C' | 'Q' | 'E' | 'X';

export interface AbilityDef {
  slot: AbilitySlot;
  name: string;
  shortDesc: string;
  charges: number;
  cost: number;
  ultPoints?: number;
  cooldown?: number;
  kind:
    | 'dash'
    | 'updraft'
    | 'smoke'
    | 'flash'
    | 'heal'
    | 'barrier'
    | 'slow'
    | 'recon'
    | 'frag'
    | 'ult_knives'
    | 'ult_wall'
    | 'ult_resurge'
    | 'ult_sweep';
}

export interface AgentDef {
  id: AgentId;
  name: string;
  role: 'Duelist' | 'Controller' | 'Sentinel' | 'Initiator';
  accent: string;
  accentHex: number;
  tagline: string;
  abilities: Record<AbilitySlot, AbilityDef>;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type MaterialKind =
  | 'sandstone'
  | 'sandstoneDark'
  | 'concrete'
  | 'slate'
  | 'terracotta'
  | 'crateCyan'
  | 'crateWood'
  | 'crateMetal'
  | 'floorMain'
  | 'floorSiteA'
  | 'floorSiteB'
  | 'pillar'
  | 'accentAmber'
  | 'accentTeal';

export interface BoxVolume {
  id: string;
  x: number; // center x
  y: number; // center y
  z: number; // center z
  w: number; // width (x)
  h: number; // height (y)
  d: number; // depth (z)
  mat: MaterialKind;
  blocksBullet: boolean;
  blocksMove: boolean;
  minimap?: boolean;
  elevationOnly?: boolean; // walkable top platform
}

export interface SiteZone {
  id: 'A' | 'B';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  center: Vec3;
  color: string;
}

export interface BarrierDef {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  team: Team;
}

export type RoundPhase =
  | 'menu'
  | 'buy'
  | 'live'
  | 'post'
  | 'halftime'
  | 'match_over';

export type SpikeState = 'carried' | 'dropped' | 'planting' | 'planted' | 'defused' | 'detonated';

export interface KillFeedEntry {
  id: number;
  killerName: string;
  killerTeam: Team;
  victimName: string;
  victimTeam: Team;
  weapon: WeaponId | 'spike' | 'frag';
  headshot: boolean;
  time: number;
}

export interface PlayerSettings {
  sensitivity: number; // 0.35 - 2.4
  autoFire: boolean;
  gyroAim: boolean;
  crosshairColor: string;
  crosshairGap: number;
  crosshairLength: number;
  quality: GraphicsQuality;
  muted: boolean;
  targetRounds: 5 | 7;
  difficulty: Difficulty;
  mode: GameMode;
  agentId: AgentId;
}

export interface BotSnapshot {
  id: string;
  name: string;
  team: Team;
  agentId: AgentId;
  alive: boolean;
  hp: number;
  shield: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  kills: number;
  deaths: number;
  assists: number;
  credits: number;
  weaponId: WeaponId;
  revealedUntil: number;
  isPlayer?: boolean;
}

export interface HudState {
  phase: RoundPhase;
  mode: GameMode;
  playerTeam: Team;
  roundNumber: number;
  targetRounds: number;
  scoreAttack: number;
  scoreDefend: number;
  timer: number;
  hp: number;
  shield: number;
  maxShield: number;
  credits: number;
  lossStreak: number;
  weaponId: WeaponId;
  slot: WeaponSlot;
  ammo: number;
  reserve: number;
  reloading: boolean;
  reloadProgress: number;
  hasPrimary: boolean;
  primaryId: WeaponId | null;
  sidearmId: WeaponId;
  hasSpike: boolean;
  spikeState: SpikeState;
  spikeSite: 'A' | 'B' | null;
  spikeTimer: number;
  plantProgress: number;
  defuseProgress: number;
  canPlant: boolean;
  canDefuse: boolean;
  isHoldingAction: boolean;
  isAlive: boolean;
  spectatingName: string | null;
  isAds: boolean;
  scoped: boolean;
  crouching: boolean;
  walking: boolean;
  spread: number;
  hitMarker: 'none' | 'body' | 'head' | 'kill';
  damageFlash: number;
  damageAngle: number | null;
  flashAlpha: number;
  healFlash: number;
  slowAmount: number;
  ultPoints: number;
  ultRequired: number;
  ultActive: boolean;
  abilityCharges: Record<AbilitySlot, number>;
  abilityCooldowns: Record<AbilitySlot, number>;
  bannerTitle: string;
  bannerSub: string;
  bannerTone: 'attack' | 'defend' | 'gold' | 'neutral';
  killFeed: KillFeedEntry[];
  roster: BotSnapshot[];
  roundKills: number;
  buyOpen: boolean;
  scoreboardOpen: boolean;
  isTouchDevice: boolean;
  pointerLocked: boolean;
  enemiesRevealedCount: number;
  kills: number;
  deaths: number;
  headshots: number;
}

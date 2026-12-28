import type { AgentDef, AgentId, Difficulty, PlayerSettings, WeaponDef, WeaponId } from './types';

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  blade: {
    id: 'blade',
    name: 'KINETIC BLADE',
    slot: 'melee',
    category: 'Melee',
    cost: 0,
    magSize: 0,
    reserveAmmo: 0,
    fireRate: 2.0,
    reloadTime: 0,
    damageBody: 55,
    damageHead: 100,
    damageLeg: 50,
    auto: false,
    spreadBase: 0,
    spreadMove: 0,
    spreadPerShot: 0,
    maxSpread: 0,
    recoilPitch: 0,
    recoilYaw: 0,
    adsFov: 74,
    adsSpreadMult: 1,
    moveSpeedMult: 1.24,
    range: 2.9,
    pelletColor: 0x22e6c3,
    modelStyle: 'knife'
  },
  pulse: {
    id: 'pulse',
    name: 'PULSE-9',
    slot: 'sidearm',
    category: 'Sidearm',
    cost: 0,
    magSize: 12,
    reserveAmmo: 36,
    fireRate: 6.2,
    reloadTime: 1.45,
    damageBody: 26,
    damageHead: 78,
    damageLeg: 22,
    auto: false,
    spreadBase: 0.004,
    spreadMove: 0.032,
    spreadPerShot: 0.007,
    maxSpread: 0.055,
    recoilPitch: 0.011,
    recoilYaw: 0.006,
    adsFov: 64,
    adsSpreadMult: 0.72,
    moveSpeedMult: 1.04,
    range: 80,
    pelletColor: 0xffd27d,
    modelStyle: 'pistol'
  },
  sting: {
    id: 'sting',
    name: 'STING .44',
    slot: 'sidearm',
    category: 'Sidearm',
    cost: 800,
    magSize: 6,
    reserveAmmo: 24,
    fireRate: 2.5,
    reloadTime: 1.9,
    damageBody: 55,
    damageHead: 159,
    damageLeg: 46,
    headshotRangeCutoff: 28,
    damageHeadFar: 138,
    auto: false,
    spreadBase: 0.0025,
    spreadMove: 0.044,
    spreadPerShot: 0.015,
    maxSpread: 0.075,
    recoilPitch: 0.028,
    recoilYaw: 0.009,
    adsFov: 60,
    adsSpreadMult: 0.65,
    moveSpeedMult: 0.99,
    range: 95,
    pelletColor: 0xffb830,
    modelStyle: 'revolver'
  },
  viper: {
    id: 'viper',
    name: 'VIPER SMG',
    slot: 'primary',
    category: 'SMG',
    cost: 1600,
    magSize: 30,
    reserveAmmo: 90,
    fireRate: 12.2,
    reloadTime: 1.85,
    damageBody: 24,
    damageHead: 66,
    damageLeg: 20,
    auto: true,
    spreadBase: 0.008,
    spreadMove: 0.022,
    spreadPerShot: 0.0055,
    maxSpread: 0.068,
    recoilPitch: 0.009,
    recoilYaw: 0.0085,
    adsFov: 58,
    adsSpreadMult: 0.72,
    moveSpeedMult: 0.98,
    range: 68,
    suppressed: true,
    pelletColor: 0xffe4a1,
    modelStyle: 'smg'
  },
  guardian: {
    id: 'guardian',
    name: 'WARDEN DMR',
    slot: 'primary',
    category: 'Rifle',
    cost: 2250,
    magSize: 12,
    reserveAmmo: 36,
    fireRate: 4.8,
    reloadTime: 2.1,
    damageBody: 65,
    damageHead: 195,
    damageLeg: 49,
    auto: false,
    spreadBase: 0.0012,
    spreadMove: 0.045,
    spreadPerShot: 0.006,
    maxSpread: 0.055,
    recoilPitch: 0.017,
    recoilYaw: 0.004,
    adsFov: 44,
    adsSpreadMult: 0.35,
    moveSpeedMult: 0.93,
    range: 120,
    pelletColor: 0xfff0c4,
    modelStyle: 'dmr'
  },
  razor: {
    id: 'razor',
    name: 'RAZOR AR',
    slot: 'primary',
    category: 'Rifle',
    cost: 2900,
    magSize: 25,
    reserveAmmo: 75,
    fireRate: 9.4,
    reloadTime: 2.15,
    damageBody: 40,
    damageHead: 160,
    damageLeg: 34,
    auto: true,
    spreadBase: 0.0022,
    spreadMove: 0.052,
    spreadPerShot: 0.0085,
    maxSpread: 0.08,
    recoilPitch: 0.0145,
    recoilYaw: 0.01,
    adsFov: 52,
    adsSpreadMult: 0.55,
    moveSpeedMult: 0.92,
    range: 115,
    pelletColor: 0xffd27d,
    modelStyle: 'rifle'
  },
  shade: {
    id: 'shade',
    name: 'SHADE-S',
    slot: 'primary',
    category: 'Rifle',
    cost: 2900,
    magSize: 30,
    reserveAmmo: 90,
    fireRate: 10.6,
    reloadTime: 2.05,
    damageBody: 38,
    damageHead: 156,
    headshotRangeCutoff: 20,
    damageHeadFar: 132,
    damageLeg: 31,
    auto: true,
    spreadBase: 0.0019,
    spreadMove: 0.044,
    spreadPerShot: 0.0068,
    maxSpread: 0.068,
    recoilPitch: 0.012,
    recoilYaw: 0.0075,
    adsFov: 52,
    adsSpreadMult: 0.52,
    moveSpeedMult: 0.93,
    range: 105,
    suppressed: true,
    pelletColor: 0xdffef7,
    modelStyle: 'silenced'
  },
  titan: {
    id: 'titan',
    name: 'TITAN .50',
    slot: 'primary',
    category: 'Sniper',
    cost: 4700,
    magSize: 5,
    reserveAmmo: 15,
    fireRate: 0.72,
    reloadTime: 2.9,
    damageBody: 150,
    damageHead: 255,
    damageLeg: 120,
    auto: false,
    spreadBase: 0.032,
    spreadMove: 0.095,
    spreadPerShot: 0.05,
    maxSpread: 0.12,
    recoilPitch: 0.042,
    recoilYaw: 0.006,
    adsFov: 26,
    adsSpreadMult: 0.025,
    moveSpeedMult: 0.85,
    range: 150,
    scope: true,
    pelletColor: 0xffe8a6,
    modelStyle: 'sniper'
  }
};

export const BUYABLE_WEAPONS: WeaponId[] = [
  'sting',
  'viper',
  'guardian',
  'razor',
  'shade',
  'titan'
];

export const SHIELD_OPTIONS = [
  { id: 'light' as const, name: 'LIGHT SHIELD', cost: 400, amount: 25, desc: '+25 Armor' },
  { id: 'heavy' as const, name: 'HEAVY SHIELD', cost: 1000, amount: 50, desc: '+50 Armor' }
];

export const AGENTS: Record<AgentId, AgentDef> = {
  kestrel: {
    id: 'kestrel',
    name: 'KESTREL',
    role: 'Duelist',
    accent: '#FF4655',
    accentHex: 0xff4655,
    tagline: 'Entry speed, instant dash & razor knives',
    abilities: {
      C: {
        slot: 'C',
        name: 'UPDRAFT',
        shortDesc: 'Vertical boost',
        charges: 2,
        cost: 150,
        kind: 'updraft'
      },
      Q: {
        slot: 'Q',
        name: 'GALE DASH',
        shortDesc: 'Burst dash',
        charges: 1,
        cost: 0,
        cooldown: 16,
        kind: 'dash'
      },
      E: {
        slot: 'E',
        name: 'NIMBUS',
        shortDesc: 'Quick smoke',
        charges: 2,
        cost: 200,
        kind: 'smoke'
      },
      X: {
        slot: 'X',
        name: 'BLADESTORM',
        shortDesc: 'Laser knives',
        charges: 0,
        cost: 0,
        ultPoints: 5,
        kind: 'ult_knives'
      }
    }
  },
  sable: {
    id: 'sable',
    name: 'SABLE',
    role: 'Controller',
    accent: '#22E6C3',
    accentHex: 0x22e6c3,
    tagline: 'Site smokes, curve flashes & cryo slow',
    abilities: {
      C: {
        slot: 'C',
        name: 'CRYO FIELD',
        shortDesc: 'Slow zone',
        charges: 2,
        cost: 200,
        kind: 'slow'
      },
      Q: {
        slot: 'Q',
        name: 'FLASH BURST',
        shortDesc: 'Blind orb',
        charges: 2,
        cost: 250,
        kind: 'flash'
      },
      E: {
        slot: 'E',
        name: 'UMBRA ORB',
        shortDesc: 'Smoke sphere',
        charges: 2,
        cost: 0,
        cooldown: 18,
        kind: 'smoke'
      },
      X: {
        slot: 'X',
        name: 'ECLIPSE WALL',
        shortDesc: 'Site curtain',
        charges: 0,
        cost: 0,
        ultPoints: 5,
        kind: 'ult_wall'
      }
    }
  },
  vita: {
    id: 'vita',
    name: 'VITA',
    role: 'Sentinel',
    accent: '#2AF598',
    accentHex: 0x2af598,
    tagline: 'Solid energy walls, rapid heal & armor pulse',
    abilities: {
      C: {
        slot: 'C',
        name: 'FLASH ORB',
        shortDesc: 'Pop blind',
        charges: 1,
        cost: 200,
        kind: 'flash'
      },
      Q: {
        slot: 'Q',
        name: 'NANO WALL',
        shortDesc: 'Bullet barrier',
        charges: 1,
        cost: 300,
        kind: 'barrier'
      },
      E: {
        slot: 'E',
        name: 'BIO-SURGE',
        shortDesc: 'Self heal',
        charges: 2,
        cost: 0,
        cooldown: 18,
        kind: 'heal'
      },
      X: {
        slot: 'X',
        name: 'RESURGE',
        shortDesc: 'Full HP+Shield',
        charges: 0,
        cost: 0,
        ultPoints: 5,
        kind: 'ult_resurge'
      }
    }
  },
  blitz: {
    id: 'blitz',
    name: 'BLITZ',
    role: 'Initiator',
    accent: '#FFB830',
    accentHex: 0xffb830,
    tagline: 'Recon scans, shock grenades & orbital sweep',
    abilities: {
      C: {
        slot: 'C',
        name: 'SHOCK FRAG',
        shortDesc: 'Area blast',
        charges: 2,
        cost: 200,
        kind: 'frag'
      },
      Q: {
        slot: 'Q',
        name: 'ARC FLASH',
        shortDesc: 'Fast blind',
        charges: 2,
        cost: 250,
        kind: 'flash'
      },
      E: {
        slot: 'E',
        name: 'SONAR BOLT',
        shortDesc: 'Wall reveal',
        charges: 1,
        cost: 0,
        cooldown: 20,
        kind: 'recon'
      },
      X: {
        slot: 'X',
        name: 'ORBITAL SWEEP',
        shortDesc: 'Map reveal',
        charges: 0,
        cost: 0,
        ultPoints: 5,
        kind: 'ult_sweep'
      }
    }
  }
};

export const AGENT_ORDER: AgentId[] = ['kestrel', 'sable', 'vita', 'blitz'];

export const ECONOMY = {
  startCredits: 800,
  maxCredits: 9000,
  winReward: 3000,
  lossRewards: [1900, 2400, 2900],
  killReward: 200,
  plantReward: 300,
  defuseReward: 300,
  buyDuration: 12,
  roundDuration: 75,
  postDuration: 3.6,
  spikeDuration: 35,
  plantDuration: 3.2,
  defuseDuration: 4.5
};

export const DIFFICULTY_TUNING: Record<
  Difficulty,
  {
    label: string;
    reactionMin: number;
    reactionMax: number;
    spreadMult: number;
    damageMult: number;
    headshotChance: number;
    moveSpeed: number;
  }
> = {
  rookie: {
    label: 'ROOKIE',
    reactionMin: 0.55,
    reactionMax: 0.95,
    spreadMult: 1.75,
    damageMult: 0.62,
    headshotChance: 0.08,
    moveSpeed: 4.3
  },
  tactical: {
    label: 'TACTICAL',
    reactionMin: 0.34,
    reactionMax: 0.62,
    spreadMult: 1.25,
    damageMult: 0.8,
    headshotChance: 0.16,
    moveSpeed: 4.85
  },
  radiant: {
    label: 'APEX',
    reactionMin: 0.18,
    reactionMax: 0.36,
    spreadMult: 0.82,
    damageMult: 1.0,
    headshotChance: 0.28,
    moveSpeed: 5.25
  }
};

export const DEFAULT_SETTINGS: PlayerSettings = {
  sensitivity: 1.0,
  autoFire: true,
  gyroAim: false,
  crosshairColor: '#22E6C3',
  crosshairGap: 5,
  crosshairLength: 7,
  quality: 'high',
  muted: false,
  targetRounds: 5,
  difficulty: 'tactical',
  mode: 'tactical',
  agentId: 'kestrel'
};

export const ALLY_NAMES = ['NOVA', 'ROOK', 'CYRA', 'ECHO'];
export const ENEMY_NAMES = ['VIPERX', 'DRAKE', 'KORA', 'ZED', 'PYRE'];

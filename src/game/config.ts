import type { DifficultyConfig, DifficultyId, ShipSkin } from './types';

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  rookie: {
    id: 'rookie',
    label: 'Rookie',
    description: 'Relaxed speed & fewer enemy squadrons',
    speedMultiplier: 0.82,
    spawnMultiplier: 0.8,
    enemyFireMultiplier: 0.65,
    scoreMultiplier: 1.0,
    accent: '#22d3ee',
  },
  pilot: {
    id: 'pilot',
    label: 'Pilot',
    description: 'Balanced classic arcade escalation',
    speedMultiplier: 1.0,
    spawnMultiplier: 1.0,
    enemyFireMultiplier: 1.0,
    scoreMultiplier: 1.25,
    accent: '#a855f7',
  },
  overdrive: {
    id: 'overdrive',
    label: 'Overdrive',
    description: 'Blistering velocity & relentless waves',
    speedMultiplier: 1.24,
    spawnMultiplier: 1.28,
    enemyFireMultiplier: 1.38,
    scoreMultiplier: 1.65,
    accent: '#ec4899',
  },
};

export const DIFFICULTY_LIST: DifficultyConfig[] = [
  DIFFICULTIES.rookie,
  DIFFICULTIES.pilot,
  DIFFICULTIES.overdrive,
];

export const SHIP_SKINS: ShipSkin[] = [
  {
    id: 'cyan-pulse',
    name: 'Cyan Pulse',
    hullLight: '#67e8f9',
    hullDark: '#0e7490',
    trim: '#e0f2fe',
    glow: '#22d3ee',
    thruster: '#38bdf8',
    laser: '#22d3ee',
    unlockType: 'default',
    unlockTarget: 0,
    unlockLabel: 'Starter hull',
  },
  {
    id: 'solar-flare',
    name: 'Solar Flare',
    hullLight: '#f472b6',
    hullDark: '#9d174d',
    trim: '#fce7f3',
    glow: '#ec4899',
    thruster: '#f97316',
    laser: '#f472b6',
    unlockType: 'best_score',
    unlockTarget: 500,
    unlockLabel: 'Reach 500 pts in a run',
  },
  {
    id: 'violet-phantom',
    name: 'Violet Phantom',
    hullLight: '#c084fc',
    hullDark: '#5b21b6',
    trim: '#f3e8ff',
    glow: '#a855f7',
    thruster: '#ec4899',
    laser: '#c084fc',
    unlockType: 'total_crystals',
    unlockTarget: 15,
    unlockLabel: 'Collect 15 total crystals',
  },
  {
    id: 'emerald-nova',
    name: 'Emerald Nova',
    hullLight: '#34d399',
    hullDark: '#047857',
    trim: '#d1fae5',
    glow: '#10b981',
    thruster: '#22d3ee',
    laser: '#34d399',
    unlockType: 'best_score',
    unlockTarget: 2000,
    unlockLabel: 'Reach 2,000 pts in a run',
  },
  {
    id: 'gold-hyperion',
    name: 'Gold Hyperion',
    hullLight: '#fbbf24',
    hullDark: '#92400e',
    trim: '#fef3c7',
    glow: '#f59e0b',
    thruster: '#f97316',
    laser: '#fde047',
    unlockType: 'total_crystals',
    unlockTarget: 50,
    unlockLabel: 'Collect 50 total crystals',
  },
  {
    id: 'prismatic-apex',
    name: 'Prismatic Apex',
    hullLight: '#67e8f9',
    hullDark: '#6d28d9',
    trim: '#fdf2f8',
    glow: '#e879f9',
    thruster: '#22d3ee',
    laser: '#e879f9',
    prismatic: true,
    unlockType: 'best_score',
    unlockTarget: 5000,
    unlockLabel: 'Reach 5,000 pts in a run',
  },
];

export function getSkinById(id: string): ShipSkin {
  return SHIP_SKINS.find((s) => s.id === id) ?? SHIP_SKINS[0];
}

export const MILESTONES: { score: number; title: string }[] = [
  { score: 500, title: 'Ignition' },
  { score: 1500, title: 'Velocity Surge' },
  { score: 3000, title: 'Warp Breaker' },
  { score: 5000, title: 'Nova Ace' },
  { score: 8000, title: 'Star Sovereign' },
  { score: 12000, title: 'Cosmic Legend' },
  { score: 18000, title: 'Infinite Rush' },
];

export const MAX_LIVES = 3;
export const PLAYER_FIRE_COOLDOWN = 0.145; // snappy twin blaster
export const COMBO_DURATION = 3.2; // seconds before combo decays
export const HIT_INVULNERABILITY_DURATION = 1.8; // seconds of blinking shield
export const SCORE_CRYSTAL = 100;
export const SCORE_ASTEROID_SMALL = 60;
export const SCORE_ASTEROID_LARGE = 120;
export const SCORE_ENEMY_SCOUT = 180;
export const SCORE_ENEMY_SNIPER = 260;
export const SCORE_ENEMY_HEAVY = 420;
export const NEBULA_BACKDROP_SRC = '/src/assets/images/neon_nebula_backdrop_1798698994444.jpg';

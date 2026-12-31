export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type DifficultyId = 'rookie' | 'pilot' | 'overdrive';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  description: string;
  speedMultiplier: number;
  spawnMultiplier: number;
  enemyFireMultiplier: number;
  scoreMultiplier: number;
  accent: string;
}

export interface ShipSkin {
  id: string;
  name: string;
  hullLight: string;
  hullDark: string;
  trim: string;
  glow: string;
  thruster: string;
  laser: string;
  prismatic?: boolean;
  unlockType: 'default' | 'best_score' | 'total_crystals';
  unlockTarget: number;
  unlockLabel: string;
}

export interface SaveData {
  bestScore: number;
  bestByDifficulty: Record<DifficultyId, number>;
  totalCrystals: number;
  totalKills: number;
  selectedSkinId: string;
  unlockedSkinIds: string[];
  difficulty: DifficultyId;
  muted: boolean;
}

export interface MilestoneEvent {
  id: number;
  score: number;
  title: string;
  bonusText: string;
}

export interface HudSnapshot {
  state: GameState;
  score: number;
  highScore: number;
  isNewBest: boolean;
  lives: number;
  maxLives: number;
  crystals: number;
  kills: number;
  combo: number;
  maxCombo: number;
  comboTimer: number; // 0..1
  speedLevel: number;
  nextMilestone: number;
  milestoneProgress: number; // 0..1
  difficulty: DifficultyId;
  skinId: string;
  muted: boolean;
  newlyUnlockedSkins: string[];
  activeMilestone: MilestoneEvent | null;
  invulnerable: boolean;
  survivalSeconds: number;
}

import { SHIP_SKINS } from './config';
import type { DifficultyId, SaveData } from './types';

const STORAGE_KEY = 'neon_rush_save_v1';

const DEFAULT_SAVE: SaveData = {
  bestScore: 0,
  bestByDifficulty: {
    rookie: 0,
    pilot: 0,
    overdrive: 0,
  },
  totalCrystals: 0,
  totalKills: 0,
  selectedSkinId: 'cyan-pulse',
  unlockedSkinIds: ['cyan-pulse'],
  difficulty: 'pilot',
  muted: false,
};

export function loadSaveData(): SaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, bestByDifficulty: { ...DEFAULT_SAVE.bestByDifficulty }, unlockedSkinIds: [...DEFAULT_SAVE.unlockedSkinIds] };
    const parsed = JSON.parse(raw) as Partial<SaveData>;

    const bestByDifficulty: Record<DifficultyId, number> = {
      rookie: Math.max(0, Number(parsed.bestByDifficulty?.rookie) || 0),
      pilot: Math.max(0, Number(parsed.bestByDifficulty?.pilot) || 0),
      overdrive: Math.max(0, Number(parsed.bestByDifficulty?.overdrive) || 0),
    };

    const validDifficulties: DifficultyId[] = ['rookie', 'pilot', 'overdrive'];
    const difficulty: DifficultyId = validDifficulties.includes(parsed.difficulty as DifficultyId)
      ? (parsed.difficulty as DifficultyId)
      : 'pilot';

    const unlockedSet = new Set<string>(['cyan-pulse']);
    if (Array.isArray(parsed.unlockedSkinIds)) {
      for (const id of parsed.unlockedSkinIds) {
        if (SHIP_SKINS.some((s) => s.id === id)) unlockedSet.add(id);
      }
    }

    const bestScore = Math.max(
      0,
      Number(parsed.bestScore) || 0,
      bestByDifficulty.rookie,
      bestByDifficulty.pilot,
      bestByDifficulty.overdrive
    );
    const totalCrystals = Math.max(0, Math.floor(Number(parsed.totalCrystals) || 0));
    const totalKills = Math.max(0, Math.floor(Number(parsed.totalKills) || 0));

    // Re-evaluate unlocks in case player met threshold
    for (const skin of SHIP_SKINS) {
      if (skin.unlockType === 'best_score' && bestScore >= skin.unlockTarget) {
        unlockedSet.add(skin.id);
      }
      if (skin.unlockType === 'total_crystals' && totalCrystals >= skin.unlockTarget) {
        unlockedSet.add(skin.id);
      }
    }

    const unlockedSkinIds = Array.from(unlockedSet);
    const selectedSkinId = unlockedSet.has(parsed.selectedSkinId ?? '')
      ? (parsed.selectedSkinId as string)
      : 'cyan-pulse';

    return {
      bestScore,
      bestByDifficulty,
      totalCrystals,
      totalKills,
      selectedSkinId,
      unlockedSkinIds,
      difficulty,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return {
      ...DEFAULT_SAVE,
      bestByDifficulty: { ...DEFAULT_SAVE.bestByDifficulty },
      unlockedSkinIds: [...DEFAULT_SAVE.unlockedSkinIds],
    };
  }
}

export function writeSaveData(data: SaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota or privacy-mode failures
  }
}

export function checkNewUnlocks(data: SaveData): string[] {
  const newlyUnlocked: string[] = [];
  for (const skin of SHIP_SKINS) {
    if (data.unlockedSkinIds.includes(skin.id)) continue;
    const met =
      (skin.unlockType === 'best_score' && data.bestScore >= skin.unlockTarget) ||
      (skin.unlockType === 'total_crystals' && data.totalCrystals >= skin.unlockTarget);
    if (met) {
      data.unlockedSkinIds.push(skin.id);
      newlyUnlocked.push(skin.id);
    }
  }
  return newlyUnlocked;
}

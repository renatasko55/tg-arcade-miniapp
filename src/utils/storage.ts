export type GameId = 'block-blast' | 'emoji-bounce' | 'flappy-neon' | 'bubble-shooter' | 'neon-dash';

const STORAGE_PREFIX = 'neon_arcade_best_';
const DASH_SKIN_KEY = 'neon_dash_skin';
const DASH_LEVEL_PREFIX = 'neon_dash_lvl_';

export interface NeonDashLevelStats {
  bestPercent: number;
  attempts: number;
  completed: boolean;
}

export function getBestScore(gameId: GameId): number {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${gameId}`);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function updateBestScore(gameId: GameId, score: number): number {
  const current = getBestScore(gameId);
  if (score > current) {
    try {
      localStorage.setItem(`${STORAGE_PREFIX}${gameId}`, String(score));
    } catch {
      // Ignore storage errors
    }
    return score;
  }
  return current;
}

export function getAllBestScores(): Record<GameId, number> {
  return {
    'block-blast': getBestScore('block-blast'),
    'emoji-bounce': getBestScore('emoji-bounce'),
    'flappy-neon': getBestScore('flappy-neon'),
    'bubble-shooter': getBestScore('bubble-shooter'),
    'neon-dash': getBestScore('neon-dash'),
  };
}

export function getNeonDashSkin(): string {
  try {
    return localStorage.getItem(DASH_SKIN_KEY) || 'classic';
  } catch {
    return 'classic';
  }
}

export function setNeonDashSkin(skinId: string): void {
  try {
    localStorage.setItem(DASH_SKIN_KEY, skinId);
  } catch {
    // Ignore
  }
}

export function getNeonDashLevelStats(levelId: number): NeonDashLevelStats {
  try {
    const raw = localStorage.getItem(`${DASH_LEVEL_PREFIX}${levelId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<NeonDashLevelStats>;
      return {
        bestPercent: Math.min(100, Math.max(0, Number(parsed.bestPercent) || 0)),
        attempts: Math.max(0, Number(parsed.attempts) || 0),
        completed: Boolean(parsed.completed),
      };
    }
  } catch {
    // Ignore
  }
  return { bestPercent: 0, attempts: 0, completed: false };
}

export function saveNeonDashLevelStats(levelId: number, stats: NeonDashLevelStats): void {
  try {
    localStorage.setItem(`${DASH_LEVEL_PREFIX}${levelId}`, JSON.stringify(stats));
  } catch {
    // Ignore
  }
}

export type GameId = 'block-blast' | 'emoji-bounce' | 'flappy-neon' | 'bubble-shooter';

const STORAGE_PREFIX = 'neon_arcade_best_';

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
  };
}

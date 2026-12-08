import { useEffect, useState, useCallback } from 'react';
import { MainMenu } from './components/MainMenu';
import { BlockBlast } from './games/BlockBlast';
import { EmojiBounce } from './games/EmojiBounce';
import { FlappyBird } from './games/FlappyBird';
import { BubbleShooter } from './games/BubbleShooter';
import { NeonDash } from './games/NeonDash';
import { type GameId, getAllBestScores } from './utils/storage';
import { getUserFirstName, initTelegram } from './utils/telegram';
import { sound } from './utils/sound';

export function App() {
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [firstName, setFirstName] = useState<string>('Игрок');
  const [bestScores, setBestScores] = useState<Record<GameId, number>>(() => getAllBestScores());
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());

  useEffect(() => {
    initTelegram();
    setFirstName(getUserFirstName());
  }, []);

  const refreshScores = useCallback(() => {
    setBestScores(getAllBestScores());
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = sound.toggleMute();
    setMuted(nextMuted);
    if (!nextMuted) {
      sound.playClick();
    }
  }, []);

  const handleBackToMenu = useCallback(() => {
    refreshScores();
    setActiveGame(null);
  }, [refreshScores]);

  return (
    <div className="h-[100dvh] w-full bg-[#090E1A] flex justify-center overflow-hidden">
      <main className="relative w-full max-w-[430px] h-full bg-[#0F172A] md:border-x md:border-slate-800/80 md:shadow-[0_0_80px_rgba(34,211,238,0.1)] overflow-hidden flex flex-col">
        {activeGame === null && (
          <MainMenu
            firstName={firstName}
            bestScores={bestScores}
            muted={muted}
            onToggleMute={handleToggleMute}
            onSelectGame={setActiveGame}
          />
        )}

        {activeGame === 'block-blast' && (
          <BlockBlast
            muted={muted}
            onToggleMute={handleToggleMute}
            onBack={handleBackToMenu}
            onScoreUpdate={refreshScores}
          />
        )}

        {activeGame === 'emoji-bounce' && (
          <EmojiBounce
            muted={muted}
            onToggleMute={handleToggleMute}
            onBack={handleBackToMenu}
            onScoreUpdate={refreshScores}
          />
        )}

        {activeGame === 'flappy-neon' && (
          <FlappyBird
            muted={muted}
            onToggleMute={handleToggleMute}
            onBack={handleBackToMenu}
            onScoreUpdate={refreshScores}
          />
        )}

        {activeGame === 'bubble-shooter' && (
          <BubbleShooter
            muted={muted}
            onToggleMute={handleToggleMute}
            onBack={handleBackToMenu}
            onScoreUpdate={refreshScores}
          />
        )}

        {activeGame === 'neon-dash' && (
          <NeonDash
            muted={muted}
            onToggleMute={handleToggleMute}
            onBack={handleBackToMenu}
            onScoreUpdate={refreshScores}
          />
        )}
      </main>
    </div>
  );
}

export default App;

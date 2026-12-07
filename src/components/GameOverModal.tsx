import React from 'react';
import { RotateCcw, Home, Trophy, Sparkles } from 'lucide-react';
import { hapticImpact } from '../utils/telegram';
import { sound } from '../utils/sound';

interface GameOverModalProps {
  isOpen: boolean;
  score: number;
  bestScore: number;
  isNewRecord: boolean;
  subtitle?: string;
  funMessage?: string;
  onRestart: () => void;
  onBackToMenu: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  isOpen,
  score,
  bestScore,
  isNewRecord,
  subtitle = 'Отличная попытка!',
  funMessage,
  onRestart,
  onBackToMenu,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm px-5 animate-fade-in">
      <div className="w-full max-w-[340px] rounded-3xl bg-slate-900 border border-slate-700/80 p-6 shadow-[0_0_50px_rgba(15,23,42,0.95)] text-center relative overflow-hidden">
        {/* Top neon accent */}
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-emerald-400" />

        {isNewRecord && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold mb-3">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Новый рекорд!</span>
          </div>
        )}

        <h2 className="text-2xl font-extrabold text-white tracking-tight">Игра окончена</h2>
        {funMessage ? (
          <p className="mt-2 text-lg font-extrabold bg-gradient-to-r from-fuchsia-400 via-pink-300 to-amber-300 bg-clip-text text-transparent animate-pulse drop-shadow-[0_0_12px_rgba(236,72,153,0.6)]">
            {funMessage}
          </p>
        ) : (
          <p className="text-xs text-slate-400 mt-1">{subtitle}</p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-slate-800/80 border border-slate-700/70 p-3">
            <div className="text-[11px] text-slate-400 uppercase tracking-wider">Счёт</div>
            <div className="text-2xl font-extrabold text-white tabular-nums mt-0.5">
              {score.toLocaleString('ru-RU')}
            </div>
          </div>
          <div className="rounded-2xl bg-slate-800/80 border border-slate-700/70 p-3">
            <div className="text-[11px] text-amber-300/80 uppercase tracking-wider flex items-center justify-center gap-1">
              <Trophy className="w-3 h-3 text-amber-400" />
              Рекорд
            </div>
            <div className="text-2xl font-extrabold text-amber-300 tabular-nums mt-0.5">
              {bestScore.toLocaleString('ru-RU')}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            onClick={() => {
              hapticImpact('medium');
              sound.playClick();
              onRestart();
            }}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(34,211,238,0.35)] active:scale-[0.98] transition-transform"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Играть снова</span>
          </button>

          <button
            onClick={() => {
              hapticImpact('light');
              sound.playClick();
              onBackToMenu();
            }}
            className="w-full py-3 rounded-2xl bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
          >
            <Home className="w-4 h-4" />
            <span>В главное меню</span>
          </button>
        </div>
      </div>
    </div>
  );
};

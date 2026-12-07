import React from 'react';
import { ArrowLeft, Trophy, Volume2, VolumeX } from 'lucide-react';
import { hapticImpact } from '../utils/telegram';
import { sound } from '../utils/sound';

interface GameHeaderProps {
  title: string;
  score: number;
  bestScore: number;
  muted: boolean;
  onToggleMute: () => void;
  onBack: () => void;
  rightSlot?: React.ReactNode;
}

export const GameHeader: React.FC<GameHeaderProps> = ({
  title,
  score,
  bestScore,
  muted,
  onToggleMute,
  onBack,
  rightSlot,
}) => {
  return (
    <header className="flex items-center justify-between px-3 py-2.5 bg-slate-900/85 border-b border-slate-800/90 backdrop-blur-md shrink-0 z-20">
      <button
        onClick={() => {
          hapticImpact('light');
          sound.playClick();
          onBack();
        }}
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-800/90 border border-slate-700/70 text-slate-200 text-xs font-semibold active:scale-95 transition-transform"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Меню</span>
      </button>

      <div className="flex flex-col items-center">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
          {title}
        </span>
        <div className="flex items-center gap-3">
          <span className="text-lg font-extrabold text-white tabular-nums leading-none">
            {score.toLocaleString('ru-RU')}
          </span>
          <span className="flex items-center gap-1 text-xs font-semibold text-amber-300/90 tabular-nums">
            <Trophy className="w-3.5 h-3.5 text-amber-400" />
            {bestScore.toLocaleString('ru-RU')}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        {rightSlot}
        <button
          onClick={() => {
            hapticImpact('light');
            onToggleMute();
          }}
          aria-label={muted ? 'Включить звук' : 'Выключить звук'}
          className="w-9 h-9 rounded-xl bg-slate-800/90 border border-slate-700/70 flex items-center justify-center text-slate-200 active:scale-95 transition-transform"
        >
          {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
        </button>
      </div>
    </header>
  );
};

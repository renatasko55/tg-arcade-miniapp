import React from 'react';
import { Trophy, Volume2, VolumeX, Sparkles, Grid3X3, CircleDot, Bird, Play, Target, Zap } from 'lucide-react';
import { type GameId } from '../utils/storage';
import { hapticImpact } from '../utils/telegram';
import { sound } from '../utils/sound';

interface MainMenuProps {
  firstName: string;
  bestScores: Record<GameId, number>;
  muted: boolean;
  onToggleMute: () => void;
  onSelectGame: (game: GameId) => void;
}

interface GameCardConfig {
  id: GameId;
  title: string;
  subtitle: string;
  tag: string;
  icon: React.ReactNode;
  gradient: string;
  borderGlow: string;
  badgeColor: string;
  iconBg: string;
}

const GAMES: GameCardConfig[] = [
  {
    id: 'block-blast',
    title: 'Block Blast',
    subtitle: 'Собирай линии 8×8, взрывай комбо без рекламы',
    tag: 'Головоломка',
    icon: <Grid3X3 className="w-7 h-7 text-emerald-300" />,
    gradient: 'from-emerald-500/20 via-teal-500/10 to-slate-900/90',
    borderGlow: 'border-emerald-400/30 hover:border-emerald-400/60 shadow-[0_0_25px_-6px_rgba(16,185,129,0.35)]',
    badgeColor: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
    iconBg: 'bg-emerald-500/20 border-emerald-400/40',
  },
  {
    id: 'emoji-bounce',
    title: 'Emoji Bounce',
    subtitle: 'Отбивай стикеры, смайлы и свои слова в туннеле',
    tag: 'Аркада',
    icon: <CircleDot className="w-7 h-7 text-fuchsia-300" />,
    gradient: 'from-fuchsia-500/20 via-violet-500/10 to-slate-900/90',
    borderGlow: 'border-fuchsia-400/30 hover:border-fuchsia-400/60 shadow-[0_0_25px_-6px_rgba(217,70,239,0.35)]',
    badgeColor: 'text-fuchsia-300 bg-fuchsia-500/15 border-fuchsia-400/30',
    iconBg: 'bg-fuchsia-500/20 border-fuchsia-400/40',
  },
  {
    id: 'flappy-neon',
    title: 'Flappy Neon',
    subtitle: 'Лети сквозь неоновые колонны ночного города',
    tag: 'Реакция',
    icon: <Bird className="w-6 h-6 text-cyan-300" />,
    gradient: 'from-cyan-500/20 via-sky-500/10 to-slate-900/90',
    borderGlow: 'border-cyan-400/30 hover:border-cyan-400/60 shadow-[0_0_25px_-6px_rgba(34,211,238,0.35)]',
    badgeColor: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/30',
    iconBg: 'bg-cyan-500/20 border-cyan-400/40',
  },
  {
    id: 'bubble-shooter',
    title: 'Bubble Shooter',
    subtitle: 'Стреляй шарами с рикошетом, взрывай кластеры',
    tag: 'Аркада',
    icon: <Target className="w-6 h-6 text-amber-300" />,
    gradient: 'from-amber-500/20 via-rose-500/10 to-slate-900/90',
    borderGlow: 'border-amber-400/30 hover:border-amber-400/60 shadow-[0_0_25px_-6px_rgba(245,158,11,0.35)]',
    badgeColor: 'text-amber-300 bg-amber-500/15 border-amber-400/30',
    iconBg: 'bg-amber-500/20 border-amber-400/40',
  },
  {
    id: 'neon-dash',
    title: 'Neon Dash',
    subtitle: 'Ритм-платформер, 8 скинов и неоновые уровни',
    tag: 'Ритм',
    icon: <Zap className="w-6 h-6 text-sky-300" />,
    gradient: 'from-sky-500/20 via-indigo-500/10 to-slate-900/90',
    borderGlow: 'border-sky-400/30 hover:border-sky-400/60 shadow-[0_0_25px_-6px_rgba(56,189,248,0.35)]',
    badgeColor: 'text-sky-300 bg-sky-500/15 border-sky-400/30',
    iconBg: 'bg-sky-500/20 border-sky-400/40',
  },
];

export const MainMenu: React.FC<MainMenuProps> = ({
  firstName,
  bestScores,
  muted,
  onToggleMute,
  onSelectGame,
}) => {
  const handleSelect = (id: GameId) => {
    hapticImpact('medium');
    sound.playClick();
    onSelectGame(id);
  };

  const handleMute = () => {
    hapticImpact('light');
    onToggleMute();
  };

  return (
    <div className="flex flex-col h-full w-full px-4 pt-3.5 pb-4 overflow-y-auto no-scrollbar">
      {/* Header */}
      <header className="flex items-center justify-between mb-3.5">
        <div className="flex flex-col">
          <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-cyan-400/90">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Neon Arcade Hub</span>
          </div>
          <h1 className="text-xl font-extrabold tracking-tight text-white mt-0.5">
            Привет, <span className="bg-gradient-to-r from-cyan-300 via-fuchsia-300 to-emerald-300 bg-clip-text text-transparent">{firstName}</span>!
          </h1>
        </div>

        <button
          onClick={handleMute}
          aria-label={muted ? 'Включить звук' : 'Выключить звук'}
          className="w-10 h-10 rounded-2xl bg-slate-800/80 border border-slate-700/80 flex items-center justify-center text-slate-200 active:scale-95 transition-transform shadow-lg"
        >
          {muted ? <VolumeX className="w-5 h-5 text-slate-400" /> : <Volume2 className="w-5 h-5 text-cyan-300" />}
        </button>
      </header>

      {/* Subtitle */}
      <p className="text-xs text-slate-400 mb-3">
        Выбери мини-игру и побей свой рекорд:
      </p>

      {/* Game Cards */}
      <div className="flex flex-col gap-2 flex-1 justify-center">
        {GAMES.map((game) => {
          const best = bestScores[game.id] ?? 0;
          return (
            <button
              key={game.id}
              onClick={() => handleSelect(game.id)}
              className={`group relative w-full text-left rounded-2xl p-3 bg-gradient-to-br ${game.gradient} border ${game.borderGlow} backdrop-blur-md transition-all duration-200 active:scale-[0.98]`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-2xl border ${game.iconBg} flex items-center justify-center shrink-0 shadow-inner`}
                >
                  {game.icon}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className={`text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded-full border ${game.badgeColor}`}>
                      {game.tag}
                    </span>
                  </div>
                  <h2 className="text-sm font-bold text-white leading-tight truncate">
                    {game.title}
                  </h2>
                  <p className="text-[11px] text-slate-300/80 line-clamp-1 mt-0.5">
                    {game.subtitle}
                  </p>
                </div>

                <div className="w-7 h-7 rounded-full bg-white/10 border border-white/15 flex items-center justify-center shrink-0 group-hover:bg-white/20 transition-colors">
                  <Play className="w-3 h-3 text-white fill-white ml-0.5" />
                </div>
              </div>

              <div className="mt-2 pt-1.5 border-t border-white/10 flex items-center justify-between text-[11px]">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Trophy className="w-3 h-3 text-amber-400" />
                  {game.id === 'neon-dash' ? 'Прогресс' : 'Лучший счёт'}
                </span>
                <span className="font-bold text-amber-300 tabular-nums text-xs">
                  {game.id === 'neon-dash' ? `${best}%` : best.toLocaleString('ru-RU')}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Footer */}
      <footer className="mt-3 text-center text-[11px] text-slate-500">
        60 FPS • Без рекламы • Telegram Mini App
      </footer>
    </div>
  );
};

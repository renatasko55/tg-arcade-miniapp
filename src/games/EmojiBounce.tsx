import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Pause, Play, Plus, Sparkles } from 'lucide-react';
import { GameHeader } from '../components/GameHeader';
import { GameOverModal } from '../components/GameOverModal';
import { getBestScore, updateBestScore } from '../utils/storage';
import { bindBackButton, hapticImpact, hapticNotification } from '../utils/telegram';
import { sound } from '../utils/sound';

interface EmojiBounceProps {
  muted: boolean;
  onToggleMute: () => void;
  onBack: () => void;
  onScoreUpdate: () => void;
}

interface BounceItem {
  id: string;
  kind: 'emoji' | 'word';
  value: string;
  label: string;
  accent: string;
}

const PRESET_ITEMS: BounceItem[] = [
  { id: 'heart', kind: 'emoji', value: '❤️', label: 'Сердце', accent: '#FB7185' },
  { id: 'fire', kind: 'emoji', value: '🔥', label: 'Огонь', accent: '#F97316' },
  { id: 'laugh', kind: 'emoji', value: '😂', label: 'Смех', accent: '#FACC15' },
  { id: 'car', kind: 'emoji', value: '🏎️', label: 'Болид', accent: '#EF4444' },
  { id: 'rocket', kind: 'emoji', value: '🚀', label: 'Ракета', accent: '#38BDF8' },
  { id: 'cat', kind: 'emoji', value: '🐱', label: 'Котик', accent: '#F472B6' },
  { id: 'dog', kind: 'emoji', value: '🐶', label: 'Пёсик', accent: '#FBBF24' },
  { id: 'panda', kind: 'emoji', value: '🐼', label: 'Панда', accent: '#A78BFA' },
  { id: 'word-yulia', kind: 'word', value: 'Юля', label: 'Юля', accent: '#EC4899' },
  { id: 'word-love', kind: 'word', value: 'LOVE', label: 'LOVE', accent: '#F43F5E' },
  { id: 'word-vip', kind: 'word', value: 'VIP', label: 'VIP', accent: '#F59E0B' },
];

interface TrailPoint {
  x: number;
  y: number;
  alpha: number;
  rotation: number;
}

export const EmojiBounce: React.FC<EmojiBounceProps> = ({
  muted,
  onToggleMute,
  onBack,
  onScoreUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => getBestScore('emoji-bounce'));
  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused' | 'gameover'>('ready');
  const [isNewRecord, setIsNewRecord] = useState(false);

  const [selectedItem, setSelectedItem] = useState<BounceItem>(PRESET_ITEMS[0]);
  const [customWord, setCustomWord] = useState('');
  const [showCustomInput, setShowCustomInput] = useState(false);

  const itemRef = useRef<BounceItem>(PRESET_ITEMS[0]);
  itemRef.current = selectedItem;

  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const gameRef = useRef({
    width: 360,
    height: 540,
    ballX: 180,
    ballY: 160,
    vx: 0,
    vy: 0,
    rotation: 0,
    vRot: 0,
    ballRadius: 26,
    paddleX: 180,
    paddleWidth: 112,
    paddleHeight: 14,
    paddleY: 480,
    score: 0,
    trail: [] as TrailPoint[],
    wallFlash: {
      left: 0,
      right: 0,
      top: 0,
    },
    paddleFlash: 0,
  });

  useEffect(() => {
    return bindBackButton(onBack);
  }, [onBack]);

  const resetBallAndPaddle = useCallback(() => {
    const g = gameRef.current;
    g.ballX = g.width / 2;
    g.ballY = Math.max(100, g.height * 0.25);
    g.vx = (Math.random() - 0.5) * 140;
    g.vy = -120;
    g.rotation = 0;
    g.vRot = 0;
    g.paddleX = g.width / 2;
    g.paddleWidth = Math.min(116, Math.max(92, g.width * 0.3));
    g.score = 0;
    g.trail = [];
    g.wallFlash = { left: 0, right: 0, top: 0 };
    g.paddleFlash = 0;
  }, []);

  const startGame = useCallback(() => {
    resetBallAndPaddle();
    setScore(0);
    setIsNewRecord(false);
    setPhase('playing');
    hapticImpact('medium');
    sound.playClick();
  }, [resetBallAndPaddle]);

  const resumeGame = useCallback(() => {
    setPhase('playing');
    hapticImpact('light');
    sound.playClick();
  }, []);

  // ResizeObserver for crisp 60fps canvas
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(360, Math.floor(rect.height));

      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      const g = gameRef.current;
      g.width = w;
      g.height = h;
      g.paddleY = h - 42;
      if (phaseRef.current === 'ready') {
        g.ballX = w / 2;
        g.ballY = h * 0.28;
        g.paddleX = w / 2;
        g.paddleWidth = Math.min(116, Math.max(92, w * 0.3));
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  // 60 FPS Simulation + Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const drawItem = (
      ctx: CanvasRenderingContext2D,
      item: BounceItem,
      x: number,
      y: number,
      rot: number,
      alpha = 1,
      scale = 1
    ) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(scale, scale);

      if (item.kind === 'emoji') {
        ctx.font = '44px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.value, 0, 2);
      } else {
        ctx.font = '800 18px Inter, system-ui, sans-serif';
        const textW = Math.max(46, ctx.measureText(item.value).width + 24);
        const h = 34;
        const r = 17;

        ctx.beginPath();
        ctx.roundRect(-textW / 2, -h / 2, textW, h, r);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = item.accent;
        ctx.shadowColor = item.accent;
        ctx.shadowBlur = 12;
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(item.value, 0, 1);
      }

      ctx.restore();
    };

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const g = gameRef.current;
      const currentPhase = phaseRef.current;
      const item = itemRef.current;

      // Update physics only while playing
      if (currentPhase === 'playing') {
        const speedMult = 1 + Math.min(g.score * 0.025, 0.9);
        const gravity = 980 * speedMult;
        const wallPad = 8;

        g.vy += gravity * dt;
        g.ballX += g.vx * dt;
        g.ballY += g.vy * dt;
        g.rotation += g.vRot * dt;

        // Effective collision radius
        const rx = item.kind === 'word' ? Math.max(30, item.value.length * 7 + 12) : g.ballRadius;
        const ry = item.kind === 'word' ? 19 : g.ballRadius;

        // Left wall
        if (g.ballX - rx < wallPad) {
          g.ballX = wallPad + rx;
          g.vx = Math.abs(g.vx) * 0.98;
          g.vRot = -g.vRot * 0.8;
          g.wallFlash.left = 1;
          sound.playWallHit();
        }
        // Right wall
        if (g.ballX + rx > g.width - wallPad) {
          g.ballX = g.width - wallPad - rx;
          g.vx = -Math.abs(g.vx) * 0.98;
          g.vRot = -g.vRot * 0.8;
          g.wallFlash.right = 1;
          sound.playWallHit();
        }
        // Ceiling
        if (g.ballY - ry < wallPad) {
          g.ballY = wallPad + ry;
          g.vy = Math.abs(g.vy) * 0.92;
          g.wallFlash.top = 1;
          sound.playWallHit();
        }

        // Paddle collision
        const pLeft = g.paddleX - g.paddleWidth / 2;
        const pRight = g.paddleX + g.paddleWidth / 2;
        const pTop = g.paddleY;

        if (
          g.vy > 0 &&
          g.ballY + ry >= pTop &&
          g.ballY + ry <= pTop + g.paddleHeight + Math.max(18, g.vy * dt * 1.4) &&
          g.ballX + rx * 0.65 >= pLeft &&
          g.ballX - rx * 0.65 <= pRight
        ) {
          g.ballY = pTop - ry;
          const hitOffset = (g.ballX - g.paddleX) / (g.paddleWidth / 2); // -1 to 1
          const clampedOffset = Math.max(-1, Math.min(1, hitOffset));
          const randomJitter = (Math.random() - 0.5) * 45;

          const bounceSpeed = (660 + Math.min(g.score * 10, 260)) * (1 + Math.abs(clampedOffset) * 0.08);
          g.vy = -bounceSpeed;
          g.vx = clampedOffset * 360 + randomJitter;
          g.vRot = clampedOffset * 5.5;

          g.score += 1;
          g.paddleFlash = 1;
          // Smoothly narrow paddle
          g.paddleWidth = Math.max(58, 114 - g.score * 1.15);

          setScore(g.score);
          const prevBest = getBestScore('emoji-bounce');
          if (g.score > prevBest) {
            updateBestScore('emoji-bounce', g.score);
            setBestScore(g.score);
            setIsNewRecord(true);
            onScoreUpdate();
          }

          hapticImpact('medium');
          sound.playBounce(g.score);
        }

        // Trail
        g.trail.push({ x: g.ballX, y: g.ballY, alpha: 0.5, rotation: g.rotation });
        if (g.trail.length > 14) g.trail.shift();

        // Floor -> Game Over
        if (g.ballY - ry > g.height + 20) {
          setPhase('gameover');
          hapticNotification('error');
          sound.playGameOver();
        }
      }

      // Decay flashes & trail
      g.wallFlash.left = Math.max(0, g.wallFlash.left - dt * 3.5);
      g.wallFlash.right = Math.max(0, g.wallFlash.right - dt * 3.5);
      g.wallFlash.top = Math.max(0, g.wallFlash.top - dt * 3.5);
      g.paddleFlash = Math.max(0, g.paddleFlash - dt * 4);
      g.trail.forEach((t) => {
        t.alpha = Math.max(0, t.alpha - dt * 2.4);
      });

      // Render
      if (canvas && ctx) {
        ctx.clearRect(0, 0, g.width, g.height);

        // Subtle tunnel grid lines
        ctx.strokeStyle = 'rgba(51, 65, 85, 0.25)';
        ctx.lineWidth = 1;
        for (let y = 60; y < g.height; y += 60) {
          ctx.beginPath();
          ctx.moveTo(8, y);
          ctx.lineTo(g.width - 8, y);
          ctx.stroke();
        }

        // Giant semi-transparent streak counter in background
        ctx.save();
        ctx.font = '900 120px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.fillText(String(g.score), g.width / 2, g.height * 0.48);
        ctx.restore();

        // Tunnel walls (left, right, ceiling) with hit flash
        const drawWall = (x1: number, y1: number, x2: number, y2: number, flash: number) => {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.lineWidth = 4 + flash * 4;
          ctx.strokeStyle = flash > 0.05 ? item.accent : 'rgba(56, 189, 248, 0.35)';
          ctx.shadowColor = item.accent;
          ctx.shadowBlur = flash * 20;
          ctx.stroke();
          ctx.restore();
        };

        drawWall(4, 4, 4, g.height, g.wallFlash.left);
        drawWall(g.width - 4, 4, g.width - 4, g.height, g.wallFlash.right);
        drawWall(4, 4, g.width - 4, 4, g.wallFlash.top);

        // Trail
        g.trail.forEach((t, idx) => {
          if (t.alpha <= 0.02) return;
          const s = 0.45 + (idx / g.trail.length) * 0.45;
          drawItem(ctx, item, t.x, t.y, t.rotation, t.alpha * 0.32, s);
        });

        // Ball / Item
        drawItem(ctx, item, g.ballX, g.ballY, g.rotation, 1, 1);

        // Paddle
        ctx.save();
        const px = g.paddleX - g.paddleWidth / 2;
        const py = g.paddleY;
        ctx.beginPath();
        ctx.roundRect(px, py, g.paddleWidth, g.paddleHeight, 7);
        const pGrad = ctx.createLinearGradient(px, py, px + g.paddleWidth, py);
        pGrad.addColorStop(0, '#22D3EE');
        pGrad.addColorStop(0.5, '#E879F9');
        pGrad.addColorStop(1, '#22D3EE');
        ctx.fillStyle = pGrad;
        ctx.shadowColor = g.paddleFlash > 0.1 ? '#FFFFFF' : item.accent;
        ctx.shadowBlur = 14 + g.paddleFlash * 16;
        ctx.fill();
        ctx.restore();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [onScoreUpdate]);

  const movePaddle = (clientX: number, target: HTMLCanvasElement) => {
    const rect = target.getBoundingClientRect();
    const x = clientX - rect.left;
    const g = gameRef.current;
    const half = g.paddleWidth / 2 + 8;
    g.paddleX = Math.max(half, Math.min(g.width - half, x));
  };

  const handleApplyCustomWord = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customWord.trim().slice(0, 12);
    if (!trimmed) return;
    const newItem: BounceItem = {
      id: `custom-${trimmed}`,
      kind: 'word',
      value: trimmed,
      label: trimmed,
      accent: '#22D3EE',
    };
    setSelectedItem(newItem);
    setShowCustomInput(false);
    hapticImpact('light');
    sound.playClick();
  };

  const pauseButton =
    phase === 'playing' || phase === 'paused' ? (
      <button
        onClick={() => {
          hapticImpact('light');
          sound.playClick();
          setPhase(phase === 'playing' ? 'paused' : 'playing');
        }}
        aria-label={phase === 'playing' ? 'Пауза' : 'Продолжить'}
        className="w-9 h-9 rounded-xl bg-slate-800/90 border border-slate-700/70 flex items-center justify-center text-slate-200 active:scale-95 transition-transform"
      >
        {phase === 'playing' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 text-emerald-400" />}
      </button>
    ) : null;

  return (
    <div className="flex flex-col h-full w-full bg-[#0F172A]">
      <GameHeader
        title="Emoji Bounce"
        score={score}
        bestScore={bestScore}
        muted={muted}
        onToggleMute={onToggleMute}
        onBack={onBack}
        rightSlot={pauseButton}
      />

      <div ref={containerRef} className="relative flex-1 w-full overflow-hidden touch-none">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            if (phase === 'playing') {
              e.currentTarget.setPointerCapture(e.pointerId);
              movePaddle(e.clientX, e.currentTarget);
            }
          }}
          onPointerMove={(e) => {
            if (phase === 'playing') {
              movePaddle(e.clientX, e.currentTarget);
            }
          }}
          className="block w-full h-full touch-none"
        />

        {/* Ready / Pause Overlay with Item Selector Carousel */}
        {(phase === 'ready' || phase === 'paused') && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-end pb-7 px-4 bg-slate-950/60 backdrop-blur-[3px]">
            <div className="w-full max-w-[380px] rounded-3xl bg-slate-900/95 border border-slate-700/80 p-4 shadow-2xl">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
                  Выбери предмет
                </span>
                <button
                  onClick={() => setShowCustomInput((v) => !v)}
                  className="text-[11px] font-semibold text-cyan-300 flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/30"
                >
                  <Plus className="w-3 h-3" />
                  Своё слово
                </button>
              </div>

              {showCustomInput && (
                <form onSubmit={handleApplyCustomWord} className="flex gap-2 mb-3">
                  <input
                    type="text"
                    maxLength={12}
                    value={customWord}
                    onChange={(e) => setCustomWord(e.target.value)}
                    placeholder="Например: ТОП"
                    className="flex-1 rounded-xl bg-slate-800 border border-slate-600 px-3 py-1.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-xl bg-cyan-500 text-slate-950 font-bold text-xs"
                  >
                    OK
                  </button>
                </form>
              )}

              {/* Horizontal Carousel */}
              <div className="flex gap-2 overflow-x-auto no-scrollbar py-1 pb-2">
                {PRESET_ITEMS.map((item) => {
                  const active = selectedItem.id === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setSelectedItem(item);
                        hapticImpact('light');
                        sound.playClick();
                      }}
                      className={`shrink-0 flex flex-col items-center justify-center rounded-2xl px-3 py-2 min-w-[66px] border transition-all ${
                        active
                          ? 'bg-fuchsia-500/20 border-fuchsia-400 shadow-[0_0_14px_rgba(232,121,249,0.4)] scale-105'
                          : 'bg-slate-800/80 border-slate-700/70 opacity-80 hover:opacity-100'
                      }`}
                    >
                      {item.kind === 'emoji' ? (
                        <span className="text-2xl leading-none">{item.value}</span>
                      ) : (
                        <span
                          className="text-xs font-extrabold px-2 py-1 rounded-full border text-white bg-slate-900"
                          style={{ borderColor: item.accent }}
                        >
                          {item.value}
                        </span>
                      )}
                      <span className="text-[10px] text-slate-300 mt-1 font-medium">{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                onClick={phase === 'ready' ? startGame : resumeGame}
                className="mt-3 w-full py-3.5 rounded-2xl bg-gradient-to-r from-fuchsia-500 to-cyan-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_0_22px_rgba(217,70,239,0.4)] active:scale-[0.98] transition-transform"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                <span>{phase === 'ready' ? 'Начать игру' : 'Продолжить'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <GameOverModal
        isOpen={phase === 'gameover'}
        score={score}
        bestScore={bestScore}
        isNewRecord={isNewRecord}
        subtitle="Предмет упал мимо платформы"
        onRestart={startGame}
        onBackToMenu={onBack}
      />
    </div>
  );
};

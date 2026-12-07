import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GameHeader } from '../components/GameHeader';
import { GameOverModal } from '../components/GameOverModal';
import { getBestScore, updateBestScore } from '../utils/storage';
import { bindBackButton, hapticImpact, hapticNotification } from '../utils/telegram';
import { sound } from '../utils/sound';

interface FlappyBirdProps {
  muted: boolean;
  onToggleMute: () => void;
  onBack: () => void;
  onScoreUpdate: () => void;
}

interface Pipe {
  x: number;
  gapY: number;
  gapH: number;
  passed: boolean;
}

interface Star {
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
}

interface Building {
  x: number;
  w: number;
  h: number;
  windows: boolean[];
}

export const FlappyBird: React.FC<FlappyBirdProps> = ({
  muted,
  onToggleMute,
  onBack,
  onScoreUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => getBestScore('flappy-neon'));
  const [phase, setPhase] = useState<'ready' | 'playing' | 'gameover'>('ready');
  const [isNewRecord, setIsNewRecord] = useState(false);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const gameRef = useRef({
    width: 360,
    height: 540,
    birdX: 96,
    birdY: 250,
    birdVy: 0,
    birdAngle: 0,
    wingTime: 0,
    pipes: [] as Pipe[],
    stars: [] as Star[],
    buildings: [] as Building[],
    groundOffset: 0,
    score: 0,
    pipeTimer: 0,
  });

  useEffect(() => {
    return bindBackButton(onBack);
  }, [onBack]);

  const initParallax = useCallback((w: number, h: number) => {
    const g = gameRef.current;
    g.stars = Array.from({ length: 38 }, () => ({
      x: Math.random() * w,
      y: Math.random() * (h * 0.65),
      r: 0.8 + Math.random() * 1.6,
      speed: 8 + Math.random() * 14,
      phase: Math.random() * Math.PI * 2,
    }));

    const buildings: Building[] = [];
    let bx = 0;
    while (bx < w + 120) {
      const bw = 34 + Math.random() * 34;
      const bh = 60 + Math.random() * 110;
      const windows = Array.from({ length: 12 }, () => Math.random() > 0.45);
      buildings.push({ x: bx, w: bw, h: bh, windows });
      bx += bw + 6;
    }
    g.buildings = buildings;
  }, []);

  const resetGame = useCallback(() => {
    const g = gameRef.current;
    g.birdX = Math.max(82, g.width * 0.26);
    g.birdY = g.height * 0.44;
    g.birdVy = 0;
    g.birdAngle = 0;
    g.pipes = [];
    g.pipeTimer = 0.6;
    g.score = 0;
    setScore(0);
    setIsNewRecord(false);
    setPhase('ready');
  }, []);

  const flap = useCallback(() => {
    const current = phaseRef.current;
    if (current === 'gameover') return;

    const g = gameRef.current;
    if (current === 'ready') {
      setPhase('playing');
      g.pipeTimer = 0.2;
    }

    g.birdVy = -355;
    g.birdAngle = -0.48;
    g.wingTime = 0.24;
    hapticImpact('light');
    sound.playFlap();
  }, []);

  // Keyboard space / ArrowUp support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        flap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flap]);

  // ResizeObserver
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
      g.birdX = Math.max(82, w * 0.26);
      if (phaseRef.current === 'ready') {
        g.birdY = h * 0.44;
      }
      initParallax(w, h);
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [initParallax]);

  // 60 FPS Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const g = gameRef.current;
      const currentPhase = phaseRef.current;
      const groundH = 44;

      // Speed tier increases every 15 points
      const speedTier = Math.floor(g.score / 15);
      const pipeSpeed = 168 + speedTier * 26;

      // Update parallax
      const bgFactor = currentPhase === 'gameover' ? 0 : currentPhase === 'ready' ? 0.35 : 1;
      g.stars.forEach((st) => {
        st.x -= st.speed * bgFactor * dt;
        st.phase += dt * 3;
        if (st.x < -4) st.x = g.width + 4;
      });

      g.buildings.forEach((b) => {
        b.x -= 32 * bgFactor * dt;
      });
      if (g.buildings.length > 0 && g.buildings[0].x + g.buildings[0].w < -10) {
        const first = g.buildings.shift()!;
        const last = g.buildings[g.buildings.length - 1];
        first.x = last.x + last.w + 6;
        g.buildings.push(first);
      }

      if (currentPhase !== 'gameover') {
        g.groundOffset = (g.groundOffset + pipeSpeed * bgFactor * dt) % 32;
      }

      // Bird idle bobbing in ready state
      if (currentPhase === 'ready') {
        g.birdY = g.height * 0.44 + Math.sin(now * 0.005) * 8;
        g.wingTime += dt;
      }

      // Active gameplay physics
      if (currentPhase === 'playing') {
        const gravity = 1040;
        g.birdVy += gravity * dt;
        g.birdY += g.birdVy * dt;
        g.wingTime += dt * (g.birdVy < 0 ? 14 : 6);

        // Smooth nose rotation
        const targetAngle = Math.max(-0.5, Math.min(1.25, g.birdVy / 420));
        g.birdAngle += (targetAngle - g.birdAngle) * Math.min(1, dt * 10);

        // Spawn pipes
        g.pipeTimer -= dt;
        if (g.pipeTimer <= 0) {
          const gapH = Math.max(122, 152 - speedTier * 6);
          const minCenter = 86 + gapH / 2;
          const maxCenter = g.height - groundH - 86 - gapH / 2;
          const gapY = minCenter + Math.random() * Math.max(40, maxCenter - minCenter);

          g.pipes.push({
            x: g.width + 40,
            gapY,
            gapH,
            passed: false,
          });
          g.pipeTimer = Math.max(1.15, 1.62 - speedTier * 0.09);
        }

        // Move pipes & check collisions (fair hitbox slightly smaller than visual)
        const pipeW = 56;
        const hitRadius = 11.5; // visual radius ~16

        for (let i = g.pipes.length - 1; i >= 0; i--) {
          const p = g.pipes[i];
          p.x -= pipeSpeed * dt;

          // Score check
          if (!p.passed && p.x + pipeW / 2 < g.birdX) {
            p.passed = true;
            g.score += 1;
            setScore(g.score);
            const prevBest = getBestScore('flappy-neon');
            if (g.score > prevBest) {
              updateBestScore('flappy-neon', g.score);
              setBestScore(g.score);
              setIsNewRecord(true);
              onScoreUpdate();
            }
            sound.playScore();
          }

          // Collision with pipe
          const gapTop = p.gapY - p.gapH / 2;
          const gapBottom = p.gapY + p.gapH / 2;
          const inPipeX = g.birdX + hitRadius > p.x && g.birdX - hitRadius < p.x + pipeW;

          if (inPipeX && (g.birdY - hitRadius < gapTop || g.birdY + hitRadius > gapBottom)) {
            setPhase('gameover');
            hapticNotification('error');
            sound.playGameOver();
          }

          if (p.x + pipeW < -20) {
            g.pipes.splice(i, 1);
          }
        }

        // Ceiling / Ground collision
        if (g.birdY - hitRadius < 0) {
          g.birdY = hitRadius;
          g.birdVy = 0;
        }
        if (g.birdY + hitRadius >= g.height - groundH) {
          g.birdY = g.height - groundH - hitRadius;
          setPhase('gameover');
          hapticNotification('error');
          sound.playGameOver();
        }
      }

      // Render
      if (canvas && ctx) {
        // Night sky gradient
        const skyGrad = ctx.createLinearGradient(0, 0, 0, g.height);
        skyGrad.addColorStop(0, '#090D1A');
        skyGrad.addColorStop(0.65, '#0F172A');
        skyGrad.addColorStop(1, '#1E1B4B');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, g.width, g.height);

        // Stars
        g.stars.forEach((st) => {
          const alpha = 0.35 + 0.5 * Math.sin(st.phase);
          ctx.fillStyle = `rgba(226, 232, 240, ${alpha})`;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
          ctx.fill();
        });

        // Distant City Silhouette
        const cityBase = g.height - groundH;
        g.buildings.forEach((b) => {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fillRect(b.x, cityBase - b.h, b.w, b.h);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.lineWidth = 1;
          ctx.strokeRect(b.x, cityBase - b.h, b.w, b.h);

          // Tiny neon windows
          ctx.fillStyle = 'rgba(56, 189, 248, 0.2)';
          let wi = 0;
          for (let wy = cityBase - b.h + 10; wy < cityBase - 12; wy += 16) {
            for (let wx = b.x + 7; wx < b.x + b.w - 10; wx += 12) {
              if (b.windows[wi % b.windows.length]) {
                ctx.fillRect(wx, wy, 5, 7);
              }
              wi++;
            }
          }
        });

        // Pipes
        const pipeW = 56;
        g.pipes.forEach((p) => {
          const topH = p.gapY - p.gapH / 2;
          const botY = p.gapY + p.gapH / 2;
          const botH = g.height - groundH - botY;

          const drawPipe = (x: number, y: number, w: number, h: number, capAtBottom: boolean) => {
            if (h <= 0) return;
            const grad = ctx.createLinearGradient(x, 0, x + w, 0);
            grad.addColorStop(0, '#0891B2');
            grad.addColorStop(0.35, '#22D3EE');
            grad.addColorStop(1, '#0E7490');

            ctx.fillStyle = grad;
            ctx.fillRect(x, y, w, h);

            ctx.strokeStyle = 'rgba(165, 243, 252, 0.6)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(x, y, w, h);

            // Neon Pipe Cap
            const capH = 18;
            const capY = capAtBottom ? y + h - capH : y;
            ctx.fillStyle = '#22D3EE';
            ctx.beginPath();
            ctx.roundRect(x - 4, capY, w + 8, capH, 5);
            ctx.fill();
            ctx.strokeStyle = '#CFFAFE';
            ctx.stroke();
          };

          drawPipe(p.x, 0, pipeW, topH, true);
          drawPipe(p.x, botY, pipeW, botH, false);
        });

        // Neon Ground
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(0, g.height - groundH, g.width, groundH);
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, g.height - groundH);
        ctx.lineTo(g.width, g.height - groundH);
        ctx.stroke();

        // Ground stripes
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
        ctx.lineWidth = 2;
        for (let gx = -g.groundOffset; gx < g.width + 32; gx += 32) {
          ctx.beginPath();
          ctx.moveTo(gx, g.height - groundH + 4);
          ctx.lineTo(gx - 14, g.height);
          ctx.stroke();
        }

        // Bird
        ctx.save();
        ctx.translate(g.birdX, g.birdY);
        ctx.rotate(g.birdAngle);

        // Glow
        ctx.shadowColor = '#22D3EE';
        ctx.shadowBlur = 16;

        // Body
        ctx.fillStyle = '#06B6D4';
        ctx.beginPath();
        ctx.ellipse(0, 0, 17, 13.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#A5F3FC';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Wing (animated flap)
        ctx.shadowBlur = 0;
        const wingOffset = Math.sin(g.wingTime * 2) * 5;
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.ellipse(-3, 2 + wingOffset * 0.5, 8.5, 5, -0.2 + wingOffset * 0.05, 0, Math.PI * 2);
        ctx.fill();

        // Eye
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(7, -4, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(8.5, -4, 2, 0, Math.PI * 2);
        ctx.fill();

        // Beak
        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        ctx.moveTo(14, -1);
        ctx.lineTo(23, 2);
        ctx.lineTo(14, 6);
        ctx.closePath();
        ctx.fill();

        ctx.restore();

        // Ready Prompt
        if (currentPhase === 'ready') {
          ctx.save();
          ctx.font = '700 16px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
          ctx.fillText('Нажми на экран или Пробел', g.width / 2, g.height * 0.65);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [onScoreUpdate]);

  return (
    <div className="flex flex-col h-full w-full bg-[#0F172A]">
      <GameHeader
        title="Flappy Neon"
        score={score}
        bestScore={bestScore}
        muted={muted}
        onToggleMute={onToggleMute}
        onBack={onBack}
      />

      <div ref={containerRef} className="relative flex-1 w-full overflow-hidden touch-none">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            e.preventDefault();
            flap();
          }}
          className="block w-full h-full touch-none cursor-pointer"
        />
      </div>

      <GameOverModal
        isOpen={phase === 'gameover'}
        score={score}
        bestScore={bestScore}
        isNewRecord={isNewRecord}
        subtitle="Столкновение с неоновым препятствием"
        onRestart={resetGame}
        onBackToMenu={onBack}
      />
    </div>
  );
};

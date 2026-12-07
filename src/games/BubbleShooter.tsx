import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GameHeader } from '../components/GameHeader';
import { GameOverModal } from '../components/GameOverModal';
import { getBestScore, updateBestScore } from '../utils/storage';
import { bindBackButton, hapticImpact, hapticNotification } from '../utils/telegram';
import { sound } from '../utils/sound';

interface BubbleShooterProps {
  muted: boolean;
  onToggleMute: () => void;
  onBack: () => void;
  onScoreUpdate: () => void;
}

interface BubbleColor {
  name: string;
  main: string;
  light: string;
  dark: string;
  glow: string;
}

const BUBBLE_COLORS: BubbleColor[] = [
  { name: 'red', main: '#EF4444', light: '#FCA5A5', dark: '#991B1B', glow: 'rgba(239, 68, 68, 0.55)' },
  { name: 'yellow', main: '#FACC15', light: '#FEF08A', dark: '#A16207', glow: 'rgba(250, 204, 21, 0.55)' },
  { name: 'blue', main: '#3B82F6', light: '#93C5FD', dark: '#1E40AF', glow: 'rgba(59, 130, 246, 0.55)' },
  { name: 'green', main: '#10B981', light: '#6EE7B7', dark: '#065F46', glow: 'rgba(16, 185, 129, 0.55)' },
  { name: 'purple', main: '#A855F7', light: '#D8B4FE', dark: '#6B21A8', glow: 'rgba(168, 85, 247, 0.55)' },
  { name: 'cyan', main: '#06B6D4', light: '#67E8F9', dark: '#155E75', glow: 'rgba(6, 182, 212, 0.55)' },
];

const COLS = 9;
const MAX_ROWS = 16;
const MAX_AIM_ANGLE = (76 * Math.PI) / 180;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  alpha: number;
  decay: number;
  gravity: number;
}

interface FallingBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  colorIdx: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
}

interface AllClearBanner {
  elapsed: number;
  duration: number;
}

type Grid = (number | null)[][];

function rowColCount(row: number, parityShift: number): number {
  return (row + parityShift) % 2 === 1 ? COLS - 1 : COLS;
}

function getNeighbors(row: number, col: number, parityShift: number): [number, number][] {
  const isOdd = (row + parityShift) % 2 === 1;
  const deltas: [number, number][] = isOdd
    ? [
        [0, -1],
        [0, 1],
        [-1, 0],
        [-1, 1],
        [1, 0],
        [1, 1],
      ]
    : [
        [0, -1],
        [0, 1],
        [-1, -1],
        [-1, 0],
        [1, -1],
        [1, 0],
      ];

  const result: [number, number][] = [];
  for (const [dr, dc] of deltas) {
    const nr = row + dr;
    const nc = col + dc;
    if (nr >= 0 && nr < MAX_ROWS && nc >= 0 && nc < rowColCount(nr, parityShift)) {
      result.push([nr, nc]);
    }
  }
  return result;
}

function createEmptyGrid(): Grid {
  return Array.from({ length: MAX_ROWS }, () => Array<number | null>(COLS).fill(null));
}

function getActiveColorIndices(grid: Grid): number[] {
  const set = new Set<number>();
  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const val = grid[r][c];
      if (val !== null) set.add(val);
    }
  }
  return Array.from(set);
}

function pickRandomActiveColor(grid: Grid, fallbackMax = 5): number {
  const active = getActiveColorIndices(grid);
  if (active.length > 0) {
    return active[Math.floor(Math.random() * active.length)];
  }
  return Math.floor(Math.random() * fallbackMax);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawGlossyBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: BubbleColor,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha = alpha;

  const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.1, x, y, r);
  grad.addColorStop(0, color.light);
  grad.addColorStop(0.55, color.main);
  grad.addColorStop(1, color.dark);

  ctx.beginPath();
  ctx.arc(x, y, r - 0.8, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(x - r * 0.3, y - r * 0.34, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fill();

  ctx.restore();
}

export const BubbleShooter: React.FC<BubbleShooterProps> = ({
  muted,
  onToggleMute,
  onBack,
  onScoreUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => getBestScore('bubble-shooter'));
  const [level, setLevel] = useState(1);
  const [shotsSinceDrop, setShotsSinceDrop] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);

  const stateRef = useRef({
    grid: createEmptyGrid(),
    parityShift: 0,
    level: 1,
    score: 0,
    shotsSinceDrop: 0,
    aimAngle: 0,
    isAiming: false,
    currentColor: 0,
    nextColor: 1,
    projectile: null as null | { x: number; y: number; vx: number; vy: number; colorIdx: number },
    particles: [] as Particle[],
    falling: [] as FallingBubble[],
    floatingTexts: [] as FloatingText[],
    allClearBanner: null as AllClearBanner | null,
    dropOffsetY: 0,
    shakeTime: 0,
    gameOver: false,
    layout: {
      width: 360,
      height: 560,
      boardLeft: 8,
      boardRight: 352,
      ceilingY: 14,
      radius: 19,
      rowHeight: 32.9,
      cannonX: 180,
      cannonY: 512,
      dangerY: 454,
      nextX: 62,
      nextY: 520,
    },
  });

  useEffect(() => {
    return bindBackButton(onBack);
  }, [onBack]);

  const populateLevel = useCallback((lvl: number) => {
    const s = stateRef.current;
    s.grid = createEmptyGrid();
    s.parityShift = 0;
    s.shotsSinceDrop = 0;
    s.projectile = null;
    s.dropOffsetY = 0;
    setShotsSinceDrop(0);

    const initialRows = Math.min(6, 4 + Math.floor((lvl - 1) / 2));
    const colorCount = Math.min(BUBBLE_COLORS.length, 4 + Math.floor((lvl - 1) / 2));

    for (let r = 0; r < initialRows; r++) {
      const cols = rowColCount(r, s.parityShift);
      for (let c = 0; c < cols; c++) {
        s.grid[r][c] = Math.floor(Math.random() * colorCount);
      }
    }

    s.currentColor = pickRandomActiveColor(s.grid, colorCount);
    s.nextColor = pickRandomActiveColor(s.grid, colorCount);
  }, []);

  const restartGame = useCallback(() => {
    const s = stateRef.current;
    s.score = 0;
    s.level = 1;
    s.aimAngle = 0;
    s.isAiming = false;
    s.particles = [];
    s.falling = [];
    s.floatingTexts = [];
    s.allClearBanner = null;
    s.dropOffsetY = 0;
    s.shakeTime = 0;
    s.gameOver = false;
    populateLevel(1);
    setScore(0);
    setLevel(1);
    setGameOver(false);
    setIsNewRecord(false);
  }, [populateLevel]);

  useEffect(() => {
    populateLevel(1);
  }, [populateLevel]);

  // ResizeObserver for crisp 60fps canvas
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(400, Math.floor(rect.height));

      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      const padX = 10;
      const playableW = w - padX * 2;
      const radius = playableW / (COLS * 2);
      const rowHeight = radius * Math.sqrt(3);
      const cannonY = h - 46;
      const dangerY = cannonY - 58;

      stateRef.current.layout = {
        width: w,
        height: h,
        boardLeft: padX,
        boardRight: w - padX,
        ceilingY: 12,
        radius,
        rowHeight,
        cannonX: w / 2,
        cannonY,
        dangerY,
        nextX: Math.max(40, w / 2 - 86),
        nextY: cannonY + 2,
      };
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  const getCellCenter = (row: number, col: number) => {
    const { boardLeft, ceilingY, radius, rowHeight } = stateRef.current.layout;
    const { parityShift } = stateRef.current;
    const isOdd = (row + parityShift) % 2 === 1;
    return {
      x: boardLeft + radius + col * (radius * 2) + (isOdd ? radius : 0),
      y: ceilingY + radius + row * rowHeight,
    };
  };

  const addScore = useCallback(
    (points: number) => {
      const s = stateRef.current;
      s.score += points;
      setScore(s.score);
      const prevBest = getBestScore('bubble-shooter');
      if (s.score > prevBest) {
        updateBestScore('bubble-shooter', s.score);
        setBestScore(s.score);
        setIsNewRecord(true);
        onScoreUpdate();
      }
    },
    [onScoreUpdate]
  );

  const checkDangerLine = useCallback(() => {
    const s = stateRef.current;
    const { radius, dangerY } = s.layout;
    for (let r = 0; r < MAX_ROWS; r++) {
      const cols = rowColCount(r, s.parityShift);
      for (let c = 0; c < cols; c++) {
        if (s.grid[r][c] !== null) {
          const { y } = getCellCenter(r, c);
          if (y + radius >= dangerY) {
            s.gameOver = true;
            hapticNotification('error');
            sound.playGameOver();
            setGameOver(true);
            return true;
          }
        }
      }
    }
    return false;
  }, []);

  // Push a new row from the ceiling after every shot while preserving hex parity
  const pushTopRow = useCallback(() => {
    const s = stateRef.current;
    for (let r = MAX_ROWS - 1; r >= 1; r--) {
      for (let c = 0; c < COLS; c++) {
        s.grid[r][c] = s.grid[r - 1][c];
      }
    }
    s.parityShift = (s.parityShift + 1) % 2;

    const active = getActiveColorIndices(s.grid);
    const colorCount = Math.min(BUBBLE_COLORS.length, 4 + Math.floor((s.level - 1) / 2));
    const cols = rowColCount(0, s.parityShift);

    for (let c = 0; c < cols; c++) {
      s.grid[0][c] =
        active.length > 0
          ? active[Math.floor(Math.random() * active.length)]
          : Math.floor(Math.random() * colorCount);
    }
    for (let c = cols; c < COLS; c++) {
      s.grid[0][c] = null;
    }

    // Smoothly slide down from -rowHeight to 0
    s.dropOffsetY = -s.layout.rowHeight;
    checkDangerLine();
  }, [checkDangerLine]);

  const spawnAllClearFireworks = useCallback(() => {
    const s = stateRef.current;
    const { width, height } = s.layout;
    const bursts = 6;
    for (let b = 0; b < bursts; b++) {
      const cx = width * (0.18 + Math.random() * 0.64);
      const cy = height * (0.16 + Math.random() * 0.48);
      const col = BUBBLE_COLORS[b % BUBBLE_COLORS.length];
      for (let i = 0; i < 24; i++) {
        const ang = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.2;
        const spd = 90 + Math.random() * 210;
        s.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 45,
          r: 3 + Math.random() * 3.5,
          color: i % 2 === 0 ? col.light : col.main,
          alpha: 1,
          decay: 0.75 + Math.random() * 0.5,
          gravity: 170,
        });
      }
    }
  }, []);

  const settleProjectile = useCallback(
    (px: number, py: number, colorIdx: number) => {
      const s = stateRef.current;
      const { radius, ceilingY, rowHeight } = s.layout;

      let bestR = 0;
      let bestC = 0;
      let bestDist = Infinity;

      const approxR = Math.max(0, Math.min(MAX_ROWS - 1, Math.round((py - ceilingY - radius) / rowHeight)));
      const minR = Math.max(0, approxR - 2);
      const maxR = Math.min(MAX_ROWS - 1, approxR + 2);

      for (let r = minR; r <= maxR; r++) {
        const cols = rowColCount(r, s.parityShift);
        for (let c = 0; c < cols; c++) {
          if (s.grid[r][c] !== null) continue;
          const center = getCellCenter(r, c);
          const dx = center.x - px;
          const dy = center.y - py;
          const d = dx * dx + dy * dy;
          if (d < bestDist) {
            bestDist = d;
            bestR = r;
            bestC = c;
          }
        }
      }

      s.grid[bestR][bestC] = colorIdx;
      s.projectile = null;
      hapticImpact('light');
      sound.playPlace();

      // 1. BFS for Match-3 same color
      const visited = new Set<string>();
      const queue: [number, number][] = [[bestR, bestC]];
      const cluster: [number, number][] = [];
      visited.add(`${bestR},${bestC}`);

      while (queue.length > 0) {
        const [cr, cc] = queue.shift()!;
        cluster.push([cr, cc]);
        for (const [nr, nc] of getNeighbors(cr, cc, s.parityShift)) {
          const key = `${nr},${nc}`;
          if (!visited.has(key) && s.grid[nr][nc] === colorIdx) {
            visited.add(key);
            queue.push([nr, nc]);
          }
        }
      }

      if (cluster.length >= 3) {
        const bColor = BUBBLE_COLORS[colorIdx];

        for (const [cr, cc] of cluster) {
          const center = getCellCenter(cr, cc);
          s.grid[cr][cc] = null;
          for (let i = 0; i < 6; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 60 + Math.random() * 140;
            s.particles.push({
              x: center.x,
              y: center.y,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 30,
              r: 3 + Math.random() * 3.5,
              color: bColor.light,
              alpha: 1,
              decay: 1.8,
              gravity: 280,
            });
          }
        }

        // 2. BFS from top row (row === 0) to detect floating islands
        const anchored = new Set<string>();
        const anchorQueue: [number, number][] = [];
        const topCols = rowColCount(0, s.parityShift);
        for (let c = 0; c < topCols; c++) {
          if (s.grid[0][c] !== null) {
            anchored.add(`0,${c}`);
            anchorQueue.push([0, c]);
          }
        }

        while (anchorQueue.length > 0) {
          const [ar, ac] = anchorQueue.shift()!;
          for (const [nr, nc] of getNeighbors(ar, ac, s.parityShift)) {
            const key = `${nr},${nc}`;
            if (!anchored.has(key) && s.grid[nr][nc] !== null) {
              anchored.add(key);
              anchorQueue.push([nr, nc]);
            }
          }
        }

        let droppedCount = 0;
        for (let r = 0; r < MAX_ROWS; r++) {
          const cols = rowColCount(r, s.parityShift);
          for (let c = 0; c < cols; c++) {
            const val = s.grid[r][c];
            if (val !== null && !anchored.has(`${r},${c}`)) {
              const center = getCellCenter(r, c);
              s.falling.push({
                x: center.x,
                y: center.y,
                vx: (Math.random() - 0.5) * 90,
                vy: -40 - Math.random() * 50,
                colorIdx: val,
              });
              s.grid[r][c] = null;
              droppedCount++;
            }
          }
        }

        const popPoints = cluster.length * 10 + droppedCount * 20;
        addScore(popPoints);

        const targetCenter = getCellCenter(bestR, bestC);
        s.floatingTexts.push({
          x: targetCenter.x,
          y: targetCenter.y,
          text: droppedCount > 0 ? `+${popPoints} ОБВАЛ!` : `+${popPoints}`,
          color: droppedCount > 0 ? '#FACC15' : '#6EE7B7',
          alpha: 1,
        });

        hapticImpact(droppedCount > 0 ? 'heavy' : 'medium');
        sound.playPop(cluster.length + Math.min(2, droppedCount));
      }

      // Check All Clear (0 bubbles left on the board)
      const remaining = getActiveColorIndices(s.grid);
      if (remaining.length === 0) {
        addScore(1000);
        s.allClearBanner = { elapsed: 0, duration: 2.8 };
        spawnAllClearFireworks();
        hapticNotification('success');
        sound.playCombo(4);
        return;
      }

      // Push a new row from the top every 3rd shot (2 safe shots, 3rd drops)
      s.shotsSinceDrop += 1;
      if (s.shotsSinceDrop >= 3) {
        s.shotsSinceDrop = 0;
        setShotsSinceDrop(0);
        pushTopRow();
        if (s.gameOver) return;
      } else {
        setShotsSinceDrop(s.shotsSinceDrop);
      }

      // Ensure current/next colors exist on the board
      const updatedActive = getActiveColorIndices(s.grid);
      const activeSet = new Set(updatedActive);
      if (!activeSet.has(s.currentColor)) {
        s.currentColor = pickRandomActiveColor(s.grid);
      }
      if (!activeSet.has(s.nextColor)) {
        s.nextColor = pickRandomActiveColor(s.grid);
      }
    },
    [addScore, pushTopRow, spawnAllClearFireworks]
  );

  // 60 FPS Simulation & Render Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      const s = stateRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');

      // Smoothly ease ceiling drop offset back to 0
      if (s.dropOffsetY < 0) {
        s.dropOffsetY = Math.min(0, s.dropOffsetY + dt * 210);
      }

      // Advance All Clear celebration banner and start next round when finished
      if (s.allClearBanner) {
        s.allClearBanner.elapsed += dt;
        if (s.allClearBanner.elapsed >= s.allClearBanner.duration) {
          s.allClearBanner = null;
          s.level += 1;
          setLevel(s.level);
          populateLevel(s.level);
        }
      }

      // Update projectile with sub-steps for accurate collision
      if (s.projectile && !s.gameOver && !s.allClearBanner) {
        const steps = 4;
        const subDt = dt / steps;
        const { boardLeft, boardRight, ceilingY, radius } = s.layout;

        for (let step = 0; step < steps; step++) {
          if (!s.projectile) break;
          s.projectile.x += s.projectile.vx * subDt;
          s.projectile.y += s.projectile.vy * subDt;

          if (s.projectile.x - radius < boardLeft) {
            s.projectile.x = boardLeft + radius;
            s.projectile.vx = Math.abs(s.projectile.vx);
            sound.playWallHit();
          } else if (s.projectile.x + radius > boardRight) {
            s.projectile.x = boardRight - radius;
            s.projectile.vx = -Math.abs(s.projectile.vx);
            sound.playWallHit();
          }

          if (s.projectile.y - radius <= ceilingY) {
            s.projectile.y = ceilingY + radius;
            settleProjectile(s.projectile.x, s.projectile.y, s.projectile.colorIdx);
            break;
          }

          let hit = false;
          for (let r = 0; r < MAX_ROWS && !hit; r++) {
            const cols = rowColCount(r, s.parityShift);
            for (let c = 0; c < cols; c++) {
              if (s.grid[r][c] === null) continue;
              const center = getCellCenter(r, c);
              const dx = s.projectile.x - center.x;
              const dy = s.projectile.y - (center.y + s.dropOffsetY);
              if (dx * dx + dy * dy <= (radius * 1.84) ** 2) {
                hit = true;
                settleProjectile(s.projectile.x, s.projectile.y, s.projectile.colorIdx);
                break;
              }
            }
          }
          if (hit) break;
        }
      }

      // Update particles
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.gravity * dt;
        p.alpha -= p.decay * dt;
        if (p.alpha <= 0) s.particles.splice(i, 1);
      }

      // Update falling island bubbles
      for (let i = s.falling.length - 1; i >= 0; i--) {
        const fb = s.falling[i];
        fb.x += fb.vx * dt;
        fb.y += fb.vy * dt;
        fb.vy += 680 * dt;
        if (fb.y > s.layout.height + 40) {
          s.falling.splice(i, 1);
        }
      }

      // Update floating texts
      for (let i = s.floatingTexts.length - 1; i >= 0; i--) {
        const ft = s.floatingTexts[i];
        ft.y -= 38 * dt;
        ft.alpha -= dt * 1.1;
        if (ft.alpha <= 0) s.floatingTexts.splice(i, 1);
      }

      if (s.shakeTime > 0) {
        s.shakeTime = Math.max(0, s.shakeTime - dt);
      }

      // Render
      if (canvas && ctx) {
        const { width, height, boardLeft, boardRight, ceilingY, radius, cannonX, cannonY, dangerY, nextX, nextY } =
          s.layout;

        ctx.clearRect(0, 0, width, height);
        ctx.save();

        if (s.shakeTime > 0) {
          const mag = s.shakeTime * 16;
          ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
        }

        // Playfield background & side walls
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(boardLeft, ceilingY);
        ctx.lineTo(boardLeft, dangerY);
        ctx.moveTo(boardRight, ceilingY);
        ctx.lineTo(boardRight, dangerY);
        ctx.moveTo(boardLeft, ceilingY);
        ctx.lineTo(boardRight, ceilingY);
        ctx.stroke();

        // Danger line
        ctx.save();
        ctx.setLineDash([8, 6]);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(boardLeft, dangerY);
        ctx.lineTo(boardRight, dangerY);
        ctx.stroke();
        ctx.restore();

        // Draw hex grid bubbles (with smooth dropOffsetY)
        for (let r = 0; r < MAX_ROWS; r++) {
          const cols = rowColCount(r, s.parityShift);
          for (let c = 0; c < cols; c++) {
            const colorIdx = s.grid[r][c];
            if (colorIdx === null) continue;
            const center = getCellCenter(r, c);
            const drawY = center.y + s.dropOffsetY;
            if (drawY + radius < ceilingY) continue;
            drawGlossyBubble(ctx, center.x, drawY, radius, BUBBLE_COLORS[colorIdx]);
          }
        }

        // Draw aiming trajectory with wall ricochet
        if (s.isAiming && !s.projectile && !s.gameOver && !s.allClearBanner) {
          let rx = cannonX;
          let ry = cannonY;
          let dx = Math.sin(s.aimAngle);
          let dy = -Math.cos(s.aimAngle);
          const stepLen = 8;
          const maxSteps = 95;

          const points: { x: number; y: number }[] = [{ x: rx, y: ry }];
          for (let i = 0; i < maxSteps; i++) {
            rx += dx * stepLen;
            ry += dy * stepLen;

            if (rx - radius < boardLeft) {
              rx = boardLeft + radius;
              dx = Math.abs(dx);
              points.push({ x: rx, y: ry });
            } else if (rx + radius > boardRight) {
              rx = boardRight - radius;
              dx = -Math.abs(dx);
              points.push({ x: rx, y: ry });
            }

            if (ry - radius <= ceilingY) {
              points.push({ x: rx, y: ceilingY + radius });
              break;
            }

            let hitBubble = false;
            for (let r = 0; r < MAX_ROWS && !hitBubble; r++) {
              const cols = rowColCount(r, s.parityShift);
              for (let c = 0; c < cols; c++) {
                if (s.grid[r][c] === null) continue;
                const center = getCellCenter(r, c);
                if ((rx - center.x) ** 2 + (ry - (center.y + s.dropOffsetY)) ** 2 <= (radius * 1.8) ** 2) {
                  hitBubble = true;
                  break;
                }
              }
            }
            if (hitBubble) {
              points.push({ x: rx, y: ry });
              break;
            }
            if (i === maxSteps - 1) {
              points.push({ x: rx, y: ry });
            }
          }

          ctx.save();
          ctx.setLineDash([5, 7]);
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = BUBBLE_COLORS[s.currentColor].light;
          ctx.globalAlpha = 0.78;
          ctx.beginPath();
          points.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();
          ctx.restore();
        }

        // Draw falling island bubbles
        for (const fb of s.falling) {
          drawGlossyBubble(ctx, fb.x, fb.y, radius, BUBBLE_COLORS[fb.colorIdx], 0.9);
        }

        // Draw flying projectile
        if (s.projectile) {
          drawGlossyBubble(
            ctx,
            s.projectile.x,
            s.projectile.y,
            radius,
            BUBBLE_COLORS[s.projectile.colorIdx]
          );
        }

        // Draw particles (including fireworks)
        for (const p of s.particles) {
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Draw NEXT bubble
        ctx.save();
        ctx.font = '700 10px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#94A3B8';
        ctx.textAlign = 'center';
        ctx.fillText('NEXT', nextX, nextY - radius * 0.9 - 6);
        drawGlossyBubble(ctx, nextX, nextY, radius * 0.76, BUBBLE_COLORS[s.nextColor]);
        ctx.restore();

        // Hint badge on the right side
        const infoX = Math.min(width - 42, cannonX + 76);
        ctx.save();
        ctx.font = '700 10px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#94A3B8';
        ctx.textAlign = 'center';
        ctx.fillText('РАУНД', infoX, nextY - 10);
        ctx.font = '800 14px Inter, system-ui, sans-serif';
        ctx.fillStyle = '#38BDF8';
        ctx.fillText(`${s.level}`, infoX, nextY + 7);
        ctx.restore();

        // Draw Cannon barrel
        ctx.save();
        ctx.translate(cannonX, cannonY);
        ctx.rotate(s.aimAngle);
        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-12, -34, 24, 34, 6);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Cannon base ring & current loaded bubble
        ctx.save();
        ctx.beginPath();
        ctx.arc(cannonX, cannonY, radius + 5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();

        if (!s.projectile && !s.allClearBanner) {
          drawGlossyBubble(ctx, cannonX, cannonY, radius, BUBBLE_COLORS[s.currentColor]);
        }

        // Floating texts
        for (const ft of s.floatingTexts) {
          ctx.save();
          ctx.globalAlpha = ft.alpha;
          ctx.font = '800 17px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = ft.color;
          ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
          ctx.shadowBlur = 6;
          ctx.fillText(ft.text, ft.x, ft.y);
          ctx.restore();
        }

        // All Clear Victory Banner
        if (s.allClearBanner) {
          const b = s.allClearBanner;
          const progress = b.elapsed / b.duration;
          const alpha =
            progress < 0.15
              ? progress / 0.15
              : progress > 0.8
              ? Math.max(0, (1 - progress) / 0.2)
              : 1;
          const scale =
            progress < 0.15
              ? 0.65 + 0.38 * (progress / 0.15)
              : 1.03 - 0.03 * Math.min(1, (progress - 0.15) / 0.15);

          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(width / 2, height * 0.44);
          ctx.scale(scale, scale);

          const bannerW = Math.min(width - 28, 330);
          const bannerH = 68;
          drawRoundedRect(ctx, -bannerW / 2, -bannerH / 2, bannerW, bannerH, 20);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fill();
          ctx.strokeStyle = '#F472B6';
          ctx.lineWidth = 2;
          ctx.shadowColor = '#EC4899';
          ctx.shadowBlur = 24;
          ctx.stroke();

          ctx.shadowColor = '#F472B6';
          ctx.shadowBlur = 14;
          ctx.font = '800 18px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText('Юлечка самая лучшая девочка ❤️', 0, 1);
          ctx.restore();
        }

        ctx.restore();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [populateLevel, settleProjectile]);

  const updateAimFromPointer = (clientX: number, clientY: number, target: HTMLCanvasElement) => {
    const rect = target.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const s = stateRef.current;
    const { cannonX, cannonY } = s.layout;

    const dx = x - cannonX;
    const dy = cannonY - y;
    if (dy <= 14) return;
    const rawAngle = Math.atan2(dx, dy);
    s.aimAngle = Math.max(-MAX_AIM_ANGLE, Math.min(MAX_AIM_ANGLE, rawAngle));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (s.gameOver || s.projectile || s.allClearBanner) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const { cannonX, cannonY, nextX, nextY, radius } = s.layout;

    const distCannon = Math.hypot(x - cannonX, y - cannonY);
    const distNext = Math.hypot(x - nextX, y - nextY);
    if (distCannon <= radius + 16 || distNext <= radius + 16) {
      const tmp = s.currentColor;
      s.currentColor = s.nextColor;
      s.nextColor = tmp;
      hapticImpact('light');
      sound.playClick();
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    s.isAiming = true;
    updateAimFromPointer(e.clientX, e.clientY, e.currentTarget);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!stateRef.current.isAiming) return;
    updateAimFromPointer(e.clientX, e.clientY, e.currentTarget);
  };

  const handlePointerUp = () => {
    const s = stateRef.current;
    if (!s.isAiming) return;
    s.isAiming = false;

    if (s.projectile || s.gameOver || s.allClearBanner) return;

    const speed = 780;
    const { cannonX, cannonY } = s.layout;
    s.projectile = {
      x: cannonX,
      y: cannonY,
      vx: Math.sin(s.aimAngle) * speed,
      vy: -Math.cos(s.aimAngle) * speed,
      colorIdx: s.currentColor,
    };

    s.currentColor = s.nextColor;
    s.nextColor = pickRandomActiveColor(s.grid);

    hapticImpact('light');
    sound.playShoot();
  };

  return (
    <div className="flex flex-col h-full w-full bg-[#0F172A] touch-none overscroll-none">
      <GameHeader
        title={`Bubble Shooter • Ур.${level}`}
        score={score}
        bestScore={bestScore}
        muted={muted}
        onToggleMute={onToggleMute}
        onBack={onBack}
      />

      <div className="flex items-center justify-center gap-2 py-1.5 px-3 bg-slate-900/70 border-b border-slate-800/70 shrink-0">
        <div className="flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full transition-colors ${
              shotsSinceDrop < 2
                ? 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]'
                : 'bg-rose-500 shadow-[0_0_8px_#f43f5e] animate-pulse'
            }`}
          />
          <span
            className={`text-[11px] font-semibold tracking-wide ${
              shotsSinceDrop < 2 ? 'text-slate-300' : 'text-rose-300'
            }`}
          >
            {shotsSinceDrop === 0
              ? 'До сдвига: 2'
              : shotsSinceDrop === 1
              ? 'До сдвига: 1'
              : 'Следующий выстрел: Сдвиг!'}
          </span>
        </div>
      </div>

      <div ref={containerRef} className="relative flex-1 w-full overflow-hidden touch-none overscroll-none">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="block w-full h-full touch-none cursor-crosshair"
        />
      </div>

      <GameOverModal
        isOpen={gameOver}
        score={score}
        bestScore={bestScore}
        isNewRecord={isNewRecord}
        subtitle={`Достигнут уровень ${level}`}
        onRestart={restartGame}
        onBackToMenu={onBack}
      />
    </div>
  );
};

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GameHeader } from '../components/GameHeader';
import { GameOverModal } from '../components/GameOverModal';
import { getBestScore, updateBestScore } from '../utils/storage';
import { bindBackButton, hapticImpact, hapticNotification } from '../utils/telegram';
import { sound } from '../utils/sound';

interface BlockBlastProps {
  muted: boolean;
  onToggleMute: () => void;
  onBack: () => void;
  onScoreUpdate: () => void;
}

interface BlockColor {
  main: string;
  light: string;
  dark: string;
  glow: string;
}

// High-contrast vibrant neon-glossy palette
const PALETTE: BlockColor[] = [
  // Neon Emerald
  { main: '#10F9A1', light: '#A7F3D0', dark: '#047857', glow: 'rgba(16, 249, 161, 0.7)' },
  // Neon Coral / Pink-Red
  { main: '#FF4D79', light: '#FDA4AF', dark: '#BE123C', glow: 'rgba(255, 77, 121, 0.7)' },
  // Neon Violet
  { main: '#C056FF', light: '#E9D5FF', dark: '#6B21A8', glow: 'rgba(192, 86, 255, 0.7)' },
  // Neon Amber / Gold
  { main: '#FFB800', light: '#FEF08A', dark: '#B45309', glow: 'rgba(255, 184, 0, 0.7)' },
  // Neon Cyan
  { main: '#00E5FF', light: '#A5F3FC', dark: '#0E7490', glow: 'rgba(0, 229, 255, 0.7)' },
];

type ShapeMatrix = number[][];

const SHAPES: ShapeMatrix[] = [
  [[1]],
  [[1, 1]],
  [[1], [1]],
  [[1, 1, 1]],
  [[1], [1], [1]],
  [[1, 1, 1, 1]],
  [[1], [1], [1], [1]],
  [[1, 1, 1, 1, 1]],
  [[1], [1], [1], [1], [1]],
  [
    [1, 1],
    [1, 1],
  ],
  [
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 1],
  ],
  [
    [1, 0],
    [1, 1],
  ],
  [
    [0, 1],
    [1, 1],
  ],
  [
    [1, 1],
    [1, 0],
  ],
  [
    [1, 1],
    [0, 1],
  ],
  [
    [1, 0],
    [1, 0],
    [1, 1],
  ],
  [
    [0, 1],
    [0, 1],
    [1, 1],
  ],
  [
    [1, 1, 1],
    [1, 0, 0],
  ],
  [
    [1, 1, 1],
    [0, 0, 1],
  ],
  [
    [1, 1, 1],
    [0, 1, 0],
  ],
  [
    [0, 1, 0],
    [1, 1, 1],
  ],
  [
    [1, 0],
    [1, 1],
    [1, 0],
  ],
  [
    [0, 1],
    [1, 1],
    [0, 1],
  ],
];

interface Piece {
  matrix: ShapeMatrix;
  color: BlockColor;
  used: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
  gravity: number;
}

interface LineFlash {
  type: 'row' | 'col';
  index: number;
  alpha: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
  vy: number;
}

interface AllClearBanner {
  elapsed: number;
  duration: number;
}

const GRID_SIZE = 8;
const DOCK_PAD_X = 22; // Safe margin from iPhone left/right edges

function createEmptyGrid(): (BlockColor | null)[][] {
  return Array.from({ length: GRID_SIZE }, () => Array<BlockColor | null>(GRID_SIZE).fill(null));
}

function isGridEmpty(grid: (BlockColor | null)[][]): boolean {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] !== null) return false;
    }
  }
  return true;
}

function randomPiece(): Piece {
  const matrix = SHAPES[Math.floor(Math.random() * SHAPES.length)];
  const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
  return { matrix, color, used: false };
}

function canPlacePiece(
  grid: (BlockColor | null)[][],
  matrix: ShapeMatrix,
  startRow: number,
  startCol: number
): boolean {
  const rows = matrix.length;
  const cols = matrix[0].length;
  if (startRow < 0 || startCol < 0 || startRow + rows > GRID_SIZE || startCol + cols > GRID_SIZE) {
    return false;
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (matrix[r][c] && grid[startRow + r][startCol + c] !== null) {
        return false;
      }
    }
  }
  return true;
}

function hasAnyValidMove(grid: (BlockColor | null)[][], hand: Piece[]): boolean {
  for (const piece of hand) {
    if (piece.used) continue;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (canPlacePiece(grid, piece.matrix, r, c)) {
          return true;
        }
      }
    }
  }
  return false;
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

function drawGlossyBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: BlockColor,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const pad = Math.max(1.5, size * 0.05);
  const bx = x + pad;
  const by = y + pad;
  const bs = size - pad * 2;
  const rad = Math.max(4, bs * 0.22);

  // Vivid diagonal neon gradient
  const grad = ctx.createLinearGradient(bx, by, bx + bs, by + bs);
  grad.addColorStop(0, color.light);
  grad.addColorStop(0.32, color.main);
  grad.addColorStop(1, color.dark);

  drawRoundedRect(ctx, bx, by, bs, bs, rad);
  ctx.fillStyle = grad;
  ctx.fill();

  // Inner top-left specular gloss
  const hiH = bs * 0.34;
  drawRoundedRect(ctx, bx + 2.5, by + 2, bs - 5, hiH, Math.max(2, rad - 2));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.fill();

  // Bright bevel rim
  drawRoundedRect(ctx, bx, by, bs, bs, rad);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.restore();
}

export const BlockBlast: React.FC<BlockBlastProps> = ({
  muted,
  onToggleMute,
  onBack,
  onScoreUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => getBestScore('block-blast'));
  const [gameOver, setGameOver] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);

  const stateRef = useRef({
    grid: createEmptyGrid(),
    hand: [randomPiece(), randomPiece(), randomPiece()] as Piece[],
    score: 0,
    comboStreak: 0,
    particles: [] as Particle[],
    lineFlashes: [] as LineFlash[],
    floatingTexts: [] as FloatingText[],
    allClearBanner: null as AllClearBanner | null,
    shakeTime: 0,
    shakeMag: 0,
    drag: null as null | {
      pieceIndex: number;
      clampedX: number;
      clampedY: number;
      offsetY: number;
      snapRow: number | null;
      snapCol: number | null;
    },
    layout: {
      width: 360,
      height: 560,
      boardX: 20,
      boardY: 16,
      boardSize: 320,
      cellSize: 40,
      dockY: 360,
      dockHeight: 160,
    },
    gameOver: false,
  });

  useEffect(() => {
    return bindBackButton(onBack);
  }, [onBack]);

  // Prevent Safari / iOS WebView from intercepting touch swipes on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const prevent = (e: TouchEvent) => {
      e.preventDefault();
    };
    canvas.addEventListener('touchstart', prevent, { passive: false });
    canvas.addEventListener('touchmove', prevent, { passive: false });
    return () => {
      canvas.removeEventListener('touchstart', prevent);
      canvas.removeEventListener('touchmove', prevent);
    };
  }, []);

  const restartGame = useCallback(() => {
    const s = stateRef.current;
    s.grid = createEmptyGrid();
    s.hand = [randomPiece(), randomPiece(), randomPiece()];
    s.score = 0;
    s.comboStreak = 0;
    s.particles = [];
    s.lineFlashes = [];
    s.floatingTexts = [];
    s.allClearBanner = null;
    s.shakeTime = 0;
    s.shakeMag = 0;
    s.drag = null;
    s.gameOver = false;
    setScore(0);
    setGameOver(false);
    setIsNewRecord(false);
  }, []);

  // Compute layout on resize with safe iPhone horizontal margins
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

      const maxBoardByW = w - 40; // 20px safe margin on each side
      const maxBoardByH = h * 0.62;
      const boardSize = Math.floor(Math.min(maxBoardByW, maxBoardByH));
      const cellSize = boardSize / GRID_SIZE;
      const boardX = Math.floor((w - boardSize) / 2);
      const boardY = Math.max(12, Math.floor((h - boardSize - 142) / 2));
      const dockY = boardY + boardSize + 18;
      const dockHeight = Math.max(100, h - dockY - 12);

      stateRef.current.layout = {
        width: w,
        height: h,
        boardX,
        boardY,
        boardSize,
        cellSize,
        dockY,
        dockHeight,
      };
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  // 60 FPS Render & Animation Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const s = stateRef.current;
        const { width, height, boardX, boardY, boardSize, cellSize, dockY, dockHeight } = s.layout;

        ctx.clearRect(0, 0, width, height);
        ctx.save();

        // Micro screen shake
        if (s.shakeTime > 0) {
          s.shakeTime = Math.max(0, s.shakeTime - dt);
          const mag = s.shakeMag * (s.shakeTime / 0.22);
          ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
        }

        // Board outer glow container
        ctx.save();
        drawRoundedRect(ctx, boardX - 7, boardY - 7, boardSize + 14, boardSize + 14, 18);
        ctx.fillStyle = '#091020';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 1.8;
        ctx.shadowColor = 'rgba(56, 189, 248, 0.18)';
        ctx.shadowBlur = 18;
        ctx.stroke();
        ctx.restore();

        // Compute lines that would clear if current ghost is placed
        const clearRows = new Set<number>();
        const clearCols = new Set<number>();
        const drag = s.drag;
        if (drag && drag.snapRow !== null && drag.snapCol !== null) {
          const piece = s.hand[drag.pieceIndex];
          const m = piece.matrix;
          for (let r = 0; r < GRID_SIZE; r++) {
            let fullRow = true;
            for (let c = 0; c < GRID_SIZE; c++) {
              const inPiece =
                r >= drag.snapRow &&
                r < drag.snapRow + m.length &&
                c >= drag.snapCol &&
                c < drag.snapCol + m[0].length &&
                m[r - drag.snapRow][c - drag.snapCol] === 1;
              if (!s.grid[r][c] && !inPiece) {
                fullRow = false;
                break;
              }
            }
            if (fullRow) clearRows.add(r);
          }
          for (let c = 0; c < GRID_SIZE; c++) {
            let fullCol = true;
            for (let r = 0; r < GRID_SIZE; r++) {
              const inPiece =
                r >= drag.snapRow &&
                r < drag.snapRow + m.length &&
                c >= drag.snapCol &&
                c < drag.snapCol + m[0].length &&
                m[r - drag.snapRow][c - drag.snapCol] === 1;
              if (!s.grid[r][c] && !inPiece) {
                fullCol = false;
                break;
              }
            }
            if (fullCol) clearCols.add(c);
          }
        }

        // Draw 8x8 cells
        for (let r = 0; r < GRID_SIZE; r++) {
          for (let c = 0; c < GRID_SIZE; c++) {
            const cx = boardX + c * cellSize;
            const cy = boardY + r * cellSize;

            drawRoundedRect(ctx, cx + 2, cy + 2, cellSize - 4, cellSize - 4, 6);
            ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(30, 41, 59, 0.85)' : 'rgba(23, 33, 52, 0.85)';
            ctx.fill();

            const cellColor = s.grid[r][c];
            if (cellColor) {
              const isClearingPreview = clearRows.has(r) || clearCols.has(c);
              drawGlossyBlock(ctx, cx, cy, cellSize, cellColor, isClearingPreview ? 0.82 : 1);
              if (isClearingPreview) {
                ctx.save();
                drawRoundedRect(ctx, cx + 2, cy + 2, cellSize - 4, cellSize - 4, 6);
                ctx.strokeStyle = '#FFFFFF';
                ctx.shadowColor = '#FFFFFF';
                ctx.shadowBlur = 10;
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.restore();
              }
            }
          }
        }

        // Bright pulsing ghost preview
        if (drag && drag.snapRow !== null && drag.snapCol !== null) {
          const piece = s.hand[drag.pieceIndex];
          const m = piece.matrix;
          const pulse = 0.45 + 0.15 * Math.sin(now * 0.01);
          for (let r = 0; r < m.length; r++) {
            for (let c = 0; c < m[0].length; c++) {
              if (!m[r][c]) continue;
              const gx = boardX + (drag.snapCol + c) * cellSize;
              const gy = boardY + (drag.snapRow + r) * cellSize;
              drawGlossyBlock(ctx, gx, gy, cellSize, piece.color, pulse);

              ctx.save();
              drawRoundedRect(ctx, gx + 2, gy + 2, cellSize - 4, cellSize - 4, 6);
              ctx.strokeStyle = piece.color.light;
              ctx.shadowColor = piece.color.glow;
              ctx.shadowBlur = 10;
              ctx.lineWidth = 1.6;
              ctx.stroke();
              ctx.restore();
            }
          }
        }

        // Line clear flash beams
        for (let i = s.lineFlashes.length - 1; i >= 0; i--) {
          const lf = s.lineFlashes[i];
          lf.alpha -= dt * 3.2;
          if (lf.alpha <= 0) {
            s.lineFlashes.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = lf.alpha;
          ctx.fillStyle = lf.color;
          ctx.shadowColor = '#FFFFFF';
          ctx.shadowBlur = 20;
          if (lf.type === 'row') {
            drawRoundedRect(ctx, boardX, boardY + lf.index * cellSize + 2, boardSize, cellSize - 4, 8);
          } else {
            drawRoundedRect(ctx, boardX + lf.index * cellSize + 2, boardY, cellSize - 4, boardSize, 8);
          }
          ctx.fill();
          ctx.restore();
        }

        // Draw 3 dock slots inside safe horizontal margins
        const dockUsableW = width - DOCK_PAD_X * 2;
        const slotWidth = dockUsableW / 3;
        const previewCell = Math.min(cellSize * 0.5, 21);

        s.hand.forEach((piece, idx) => {
          if (piece.used) return;
          if (drag && drag.pieceIndex === idx) return;

          const rows = piece.matrix.length;
          const cols = piece.matrix[0].length;
          const pw = cols * previewCell;
          const ph = rows * previewCell;
          const centerX = DOCK_PAD_X + slotWidth * idx + slotWidth / 2;
          const centerY = dockY + Math.min(dockHeight * 0.45, 56);
          const startX = centerX - pw / 2;
          const startY = centerY - ph / 2;

          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              if (!piece.matrix[r][c]) continue;
              drawGlossyBlock(
                ctx,
                startX + c * previewCell,
                startY + r * previewCell,
                previewCell,
                piece.color,
                1
              );
            }
          }
        });

        // Draw actively dragged piece (clamped inside canvas bounds)
        if (drag) {
          const piece = s.hand[drag.pieceIndex];
          const rows = piece.matrix.length;
          const cols = piece.matrix[0].length;
          const dragCell = cellSize * 0.96;

          ctx.save();
          ctx.shadowColor = piece.color.glow;
          ctx.shadowBlur = 18;
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              if (!piece.matrix[r][c]) continue;
              drawGlossyBlock(
                ctx,
                drag.clampedX + c * dragCell,
                drag.clampedY + r * dragCell,
                dragCell,
                piece.color,
                0.98
              );
            }
          }
          ctx.restore();
        }

        // Update & draw particles
        for (let i = s.particles.length - 1; i >= 0; i--) {
          const p = s.particles[i];
          p.x += p.vx * dt * 60;
          p.y += p.vy * dt * 60;
          p.vy += p.gravity * dt * 60;
          p.alpha -= p.decay * dt * 60;
          if (p.alpha <= 0) {
            s.particles.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 10;
          drawRoundedRect(ctx, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size, 3);
          ctx.fill();
          ctx.restore();
        }

        // Floating combo texts
        for (let i = s.floatingTexts.length - 1; i >= 0; i--) {
          const ft = s.floatingTexts[i];
          ft.y += ft.vy * dt * 60;
          ft.alpha -= 0.018 * dt * 60;
          if (ft.alpha <= 0) {
            s.floatingTexts.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = ft.alpha;
          ctx.font = '800 20px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = ft.color;
          ctx.shadowColor = 'rgba(0,0,0,0.9)';
          ctx.shadowBlur = 8;
          ctx.fillText(ft.text, ft.x, ft.y);
          ctx.restore();
        }

        // All Clear Easter Egg Banner (non-blocking)
        if (s.allClearBanner) {
          const b = s.allClearBanner;
          b.elapsed += dt;
          if (b.elapsed >= b.duration) {
            s.allClearBanner = null;
          } else {
            const progress = b.elapsed / b.duration;
            // Smooth scale-in (first 15%) and fade-out (last 20%)
            const alpha =
              progress < 0.15
                ? progress / 0.15
                : progress > 0.8
                ? Math.max(0, (1 - progress) / 0.2)
                : 1;
            const scale =
              progress < 0.15 ? 0.65 + 0.38 * (progress / 0.15) : 1.03 - 0.03 * Math.min(1, (progress - 0.15) / 0.15);

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(boardX + boardSize / 2, boardY + boardSize / 2);
            ctx.scale(scale, scale);

            // Soft dark pill backdrop for legibility
            const bannerW = Math.min(width - 28, 330);
            const bannerH = 66;
            drawRoundedRect(ctx, -bannerW / 2, -bannerH / 2, bannerW, bannerH, 20);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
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
        }

        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  // Clamp dragged piece top-left inside canvas boundaries and compute grid snap
  const computeClampedAndSnap = (piece: Piece, pointerX: number, pointerY: number, offsetY: number) => {
    const { width, height, boardX, boardY, cellSize } = stateRef.current.layout;
    const rows = piece.matrix.length;
    const cols = piece.matrix[0].length;
    const dragCell = cellSize * 0.96;
    const pw = cols * dragCell;
    const ph = rows * dragCell;
    const margin = 6;

    const rawX = pointerX - pw / 2;
    const rawY = pointerY + offsetY - ph / 2;

    const clampedX = Math.max(margin, Math.min(width - pw - margin, rawX));
    const clampedY = Math.max(margin, Math.min(height - ph - margin, rawY));

    const snapCol = Math.round((clampedX - boardX) / cellSize);
    const snapRow = Math.round((clampedY - boardY) / cellSize);

    if (canPlacePiece(stateRef.current.grid, piece.matrix, snapRow, snapCol)) {
      return { clampedX, clampedY, snapRow, snapCol };
    }
    return { clampedX, clampedY, snapRow: null, snapCol: null };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (s.gameOver) return;

    const pt = getCanvasPoint(e);
    const { width, dockY } = s.layout;

    if (pt.y < dockY - 14) return;

    const dockUsableW = width - DOCK_PAD_X * 2;
    const slotWidth = dockUsableW / 3;
    const relX = pt.x - DOCK_PAD_X;
    const idx = Math.min(2, Math.max(0, Math.floor(relX / slotWidth)));
    const piece = s.hand[idx];
    if (!piece || piece.used) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const offsetY = e.pointerType === 'touch' ? -64 : -42;
    const res = computeClampedAndSnap(piece, pt.x, pt.y, offsetY);

    s.drag = {
      pieceIndex: idx,
      clampedX: res.clampedX,
      clampedY: res.clampedY,
      offsetY,
      snapRow: res.snapRow,
      snapCol: res.snapCol,
    };

    hapticImpact('light');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s.drag) return;
    const pt = getCanvasPoint(e);
    const piece = s.hand[s.drag.pieceIndex];
    const res = computeClampedAndSnap(piece, pt.x, pt.y, s.drag.offsetY);
    s.drag.clampedX = res.clampedX;
    s.drag.clampedY = res.clampedY;
    s.drag.snapRow = res.snapRow;
    s.drag.snapCol = res.snapCol;
  };

  const spawnAllClearFireworks = () => {
    const s = stateRef.current;
    const { width, height } = s.layout;
    const bursts = 5;
    for (let b = 0; b < bursts; b++) {
      const cx = width * (0.2 + Math.random() * 0.6);
      const cy = height * (0.18 + Math.random() * 0.45);
      const col = PALETTE[b % PALETTE.length];
      for (let i = 0; i < 24; i++) {
        const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.2;
        const speed = 2.2 + Math.random() * 4.8;
        s.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2,
          size: 4 + Math.random() * 5,
          color: i % 2 === 0 ? col.light : col.main,
          alpha: 1,
          decay: 0.012 + Math.random() * 0.01,
          gravity: 0.08,
        });
      }
    }
  };

  const handlePointerUp = () => {
    const s = stateRef.current;
    if (!s.drag) return;
    const { pieceIndex, snapRow, snapCol } = s.drag;
    s.drag = null;

    if (snapRow === null || snapCol === null) return;

    const piece = s.hand[pieceIndex];
    if (!canPlacePiece(s.grid, piece.matrix, snapRow, snapCol)) return;

    let placedCells = 0;
    for (let r = 0; r < piece.matrix.length; r++) {
      for (let c = 0; c < piece.matrix[0].length; c++) {
        if (piece.matrix[r][c]) {
          s.grid[snapRow + r][snapCol + c] = piece.color;
          placedCells++;
        }
      }
    }
    piece.used = true;

    const fullRows: number[] = [];
    const fullCols: number[] = [];

    for (let r = 0; r < GRID_SIZE; r++) {
      if (s.grid[r].every((cell) => cell !== null)) {
        fullRows.push(r);
      }
    }
    for (let c = 0; c < GRID_SIZE; c++) {
      let full = true;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (s.grid[r][c] === null) {
          full = false;
          break;
        }
      }
      if (full) fullCols.push(c);
    }

    const linesCleared = fullRows.length + fullCols.length;
    const { boardX, boardY, boardSize, cellSize } = s.layout;

    if (linesCleared > 0) {
      s.comboStreak += 1;

      fullRows.forEach((r) => {
        s.lineFlashes.push({ type: 'row', index: r, alpha: 0.9, color: '#FFFFFF' });
      });
      fullCols.forEach((c) => {
        s.lineFlashes.push({ type: 'col', index: c, alpha: 0.9, color: '#FFFFFF' });
      });

      const toClear = new Set<string>();
      fullRows.forEach((r) => {
        for (let c = 0; c < GRID_SIZE; c++) toClear.add(`${r},${c}`);
      });
      fullCols.forEach((c) => {
        for (let r = 0; r < GRID_SIZE; r++) toClear.add(`${r},${c}`);
      });

      toClear.forEach((key) => {
        const [rStr, cStr] = key.split(',');
        const r = Number(rStr);
        const c = Number(cStr);
        const cellColor = s.grid[r][c];
        const px = boardX + c * cellSize + cellSize / 2;
        const py = boardY + r * cellSize + cellSize / 2;
        const mainC = cellColor?.main || '#00E5FF';
        const lightC = cellColor?.light || '#FFFFFF';

        for (let i = 0; i < 12; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 1.8 + Math.random() * 5.2;
          s.particles.push({
            x: px,
            y: py,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 1.8,
            size: 3.5 + Math.random() * 5.5,
            color: i % 3 === 0 ? lightC : mainC,
            alpha: 1,
            decay: 0.018 + Math.random() * 0.018,
            gravity: 0.16,
          });
        }
        s.grid[r][c] = null;
      });

      const lineBonus = linesCleared * linesCleared * 15 + s.comboStreak * 10;
      s.score += placedCells + lineBonus;

      // Micro screen shake
      s.shakeTime = 0.22;
      s.shakeMag = Math.min(10, 4 + linesCleared * 2.5);

      const label =
        linesCleared >= 3
          ? `MEGA x${linesCleared}! +${lineBonus}`
          : linesCleared === 2
          ? `COMBO x2! +${lineBonus}`
          : s.comboStreak > 1
          ? `STREAK x${s.comboStreak}! +${lineBonus}`
          : `+${lineBonus}`;

      s.floatingTexts.push({
        x: boardX + boardSize / 2,
        y: boardY + boardSize / 2,
        text: label,
        color: linesCleared >= 2 ? '#FEF08A' : '#A7F3D0',
        alpha: 1,
        vy: -1.4,
      });

      // All Clear Easter Egg check
      if (isGridEmpty(s.grid)) {
        s.score += 500;
        s.allClearBanner = { elapsed: 0, duration: 2.8 };
        spawnAllClearFireworks();
        hapticImpact('heavy');
        sound.playCombo(4);
      } else {
        hapticImpact(linesCleared >= 2 ? 'heavy' : 'medium');
        sound.playCombo(linesCleared);
      }
    } else {
      s.comboStreak = 0;
      s.score += placedCells;
      hapticImpact('medium');
      sound.playPlace();
    }

    setScore(s.score);
    const prevBest = getBestScore('block-blast');
    if (s.score > prevBest) {
      updateBestScore('block-blast', s.score);
      setBestScore(s.score);
      setIsNewRecord(true);
      onScoreUpdate();
    }

    if (s.hand.every((p) => p.used)) {
      s.hand = [randomPiece(), randomPiece(), randomPiece()];
    }

    if (!hasAnyValidMove(s.grid, s.hand)) {
      s.gameOver = true;
      hapticNotification('error');
      sound.playGameOver();
      setGameOver(true);
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-[#0F172A] touch-none overscroll-none">
      <GameHeader
        title="Block Blast"
        score={score}
        bestScore={bestScore}
        muted={muted}
        onToggleMute={onToggleMute}
        onBack={onBack}
      />

      <div ref={containerRef} className="relative flex-1 w-full overflow-hidden touch-none overscroll-none">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onTouchStart={(e) => e.preventDefault()}
          onTouchMove={(e) => e.preventDefault()}
          className="block w-full h-full touch-none"
        />
      </div>

      <GameOverModal
        isOpen={gameOver}
        score={score}
        bestScore={bestScore}
        isNewRecord={isNewRecord}
        subtitle="Свободных ходов больше нет"
        onRestart={restartGame}
        onBackToMenu={onBack}
      />
    </div>
  );
};

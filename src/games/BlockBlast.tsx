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

const PALETTE: BlockColor[] = [
  // Emerald
  { main: '#10B981', light: '#6EE7B7', dark: '#047857', glow: 'rgba(16, 185, 129, 0.5)' },
  // Coral
  { main: '#FB7185', light: '#FDA4AF', dark: '#BE123C', glow: 'rgba(251, 113, 133, 0.5)' },
  // Violet
  { main: '#A855F7', light: '#D8B4FE', dark: '#6B21A8', glow: 'rgba(168, 85, 247, 0.5)' },
  // Amber
  { main: '#F59E0B', light: '#FCD34D', dark: '#B45309', glow: 'rgba(245, 158, 11, 0.5)' },
  // Cyan
  { main: '#06B6D4', light: '#67E8F9', dark: '#0E7490', glow: 'rgba(6, 182, 212, 0.5)' },
];

type ShapeMatrix = number[][];

const SHAPES: ShapeMatrix[] = [
  // Single
  [[1]],
  // Lines 1x2, 2x1
  [[1, 1]],
  [[1], [1]],
  // Lines 1x3, 3x1
  [[1, 1, 1]],
  [[1], [1], [1]],
  // Lines 1x4, 4x1
  [[1, 1, 1, 1]],
  [[1], [1], [1], [1]],
  // Lines 1x5, 5x1
  [[1, 1, 1, 1, 1]],
  [[1], [1], [1], [1], [1]],
  // Squares 2x2, 3x3
  [
    [1, 1],
    [1, 1],
  ],
  [
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 1],
  ],
  // Small L-shapes (2x2 corners)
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
  // Big L-shapes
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
  // T-shapes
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
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
  vy: number;
}

const GRID_SIZE = 8;

function createEmptyGrid(): (BlockColor | null)[][] {
  return Array.from({ length: GRID_SIZE }, () => Array<BlockColor | null>(GRID_SIZE).fill(null));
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
  const pad = Math.max(1.5, size * 0.055);
  const bx = x + pad;
  const by = y + pad;
  const bs = size - pad * 2;
  const rad = Math.max(4, bs * 0.2);

  // Base fill
  const grad = ctx.createLinearGradient(bx, by, bx, by + bs);
  grad.addColorStop(0, color.light);
  grad.addColorStop(0.25, color.main);
  grad.addColorStop(1, color.dark);

  drawRoundedRect(ctx, bx, by, bs, bs, rad);
  ctx.fillStyle = grad;
  ctx.fill();

  // Inner glossy top highlight
  const hiH = bs * 0.36;
  drawRoundedRect(ctx, bx + 2, by + 2, bs - 4, hiH, Math.max(2, rad - 2));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fill();

  // Crisp subtle border
  drawRoundedRect(ctx, bx, by, bs, bs, rad);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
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

  // Mutable game state for 60fps loop
  const stateRef = useRef({
    grid: createEmptyGrid(),
    hand: [randomPiece(), randomPiece(), randomPiece()] as Piece[],
    score: 0,
    comboStreak: 0,
    particles: [] as Particle[],
    floatingTexts: [] as FloatingText[],
    drag: null as null | {
      pieceIndex: number;
      pointerX: number;
      pointerY: number;
      offsetY: number;
      snapRow: number | null;
      snapCol: number | null;
    },
    layout: {
      width: 360,
      height: 560,
      boardX: 16,
      boardY: 16,
      boardSize: 328,
      cellSize: 41,
      dockY: 360,
      dockHeight: 160,
    },
    gameOver: false,
  });

  useEffect(() => {
    return bindBackButton(onBack);
  }, [onBack]);

  const restartGame = useCallback(() => {
    const s = stateRef.current;
    s.grid = createEmptyGrid();
    s.hand = [randomPiece(), randomPiece(), randomPiece()];
    s.score = 0;
    s.comboStreak = 0;
    s.particles = [];
    s.floatingTexts = [];
    s.drag = null;
    s.gameOver = false;
    setScore(0);
    setGameOver(false);
    setIsNewRecord(false);
  }, []);

  // Compute layout on resize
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

      const maxBoardByW = w - 28;
      const maxBoardByH = h * 0.63;
      const boardSize = Math.floor(Math.min(maxBoardByW, maxBoardByH));
      const cellSize = boardSize / GRID_SIZE;
      const boardX = Math.floor((w - boardSize) / 2);
      const boardY = Math.max(12, Math.floor((h - boardSize - 138) / 2));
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

  // 60 FPS Render & Particle Loop
  useEffect(() => {
    let rafId = 0;

    const render = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const s = stateRef.current;
        const { width, height, boardX, boardY, boardSize, cellSize, dockY, dockHeight } = s.layout;

        ctx.clearRect(0, 0, width, height);

        // Board background container
        drawRoundedRect(ctx, boardX - 6, boardY - 6, boardSize + 12, boardSize + 12, 16);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(51, 65, 85, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Compute lines that would clear if current ghost is placed
        const clearRows = new Set<number>();
        const clearCols = new Set<number>();
        const drag = s.drag;
        if (drag && drag.snapRow !== null && drag.snapCol !== null) {
          const piece = s.hand[drag.pieceIndex];
          const m = piece.matrix;
          // Simulate placement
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
            ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(30, 41, 59, 0.72)' : 'rgba(30, 41, 59, 0.52)';
            ctx.fill();

            const cellColor = s.grid[r][c];
            if (cellColor) {
              const isClearingPreview = clearRows.has(r) || clearCols.has(c);
              drawGlossyBlock(ctx, cx, cy, cellSize, cellColor, isClearingPreview ? 0.75 : 1);
              if (isClearingPreview) {
                drawRoundedRect(ctx, cx + 2, cy + 2, cellSize - 4, cellSize - 4, 6);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
                ctx.lineWidth = 2;
                ctx.stroke();
              }
            }
          }
        }

        // Ghost preview
        if (drag && drag.snapRow !== null && drag.snapCol !== null) {
          const piece = s.hand[drag.pieceIndex];
          const m = piece.matrix;
          for (let r = 0; r < m.length; r++) {
            for (let c = 0; c < m[0].length; c++) {
              if (!m[r][c]) continue;
              const gx = boardX + (drag.snapCol + c) * cellSize;
              const gy = boardY + (drag.snapRow + r) * cellSize;
              drawGlossyBlock(ctx, gx, gy, cellSize, piece.color, 0.38);
            }
          }
        }

        // Draw 3 dock slots
        const slotWidth = width / 3;
        const previewCell = Math.min(cellSize * 0.52, 22);
        s.hand.forEach((piece, idx) => {
          if (piece.used) return;
          if (drag && drag.pieceIndex === idx) return;

          const rows = piece.matrix.length;
          const cols = piece.matrix[0].length;
          const pw = cols * previewCell;
          const ph = rows * previewCell;
          const centerX = slotWidth * idx + slotWidth / 2;
          const centerY = dockY + Math.min(dockHeight * 0.45, 58);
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

        // Draw actively dragged piece
        if (drag) {
          const piece = s.hand[drag.pieceIndex];
          const rows = piece.matrix.length;
          const cols = piece.matrix[0].length;
          const dragCell = cellSize * 0.96;
          const pw = cols * dragCell;
          const ph = rows * dragCell;
          const startX = drag.pointerX - pw / 2;
          const startY = drag.pointerY + drag.offsetY - ph / 2;

          ctx.save();
          ctx.shadowColor = piece.color.glow;
          ctx.shadowBlur = 16;
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              if (!piece.matrix[r][c]) continue;
              drawGlossyBlock(
                ctx,
                startX + c * dragCell,
                startY + r * dragCell,
                dragCell,
                piece.color,
                0.96
              );
            }
          }
          ctx.restore();
        }

        // Update & draw particles
        for (let i = s.particles.length - 1; i >= 0; i--) {
          const p = s.particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.14;
          p.alpha -= p.decay;
          if (p.alpha <= 0) {
            s.particles.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 8;
          drawRoundedRect(ctx, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size, 3);
          ctx.fill();
          ctx.restore();
        }

        // Floating combo texts
        for (let i = s.floatingTexts.length - 1; i >= 0; i--) {
          const ft = s.floatingTexts[i];
          ft.y += ft.vy;
          ft.alpha -= 0.018;
          if (ft.alpha <= 0) {
            s.floatingTexts.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = ft.alpha;
          ctx.font = '800 20px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = ft.color;
          ctx.shadowColor = 'rgba(0,0,0,0.8)';
          ctx.shadowBlur = 6;
          ctx.fillText(ft.text, ft.x, ft.y);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Pointer handlers
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const computeSnap = (piece: Piece, pointerX: number, pointerY: number, offsetY: number) => {
    const { boardX, boardY, cellSize } = stateRef.current.layout;
    const rows = piece.matrix.length;
    const cols = piece.matrix[0].length;
    const pw = cols * cellSize;
    const ph = rows * cellSize;
    const topLeftX = pointerX - pw / 2;
    const topLeftY = pointerY + offsetY - ph / 2;

    const snapCol = Math.round((topLeftX - boardX) / cellSize);
    const snapRow = Math.round((topLeftY - boardY) / cellSize);

    if (canPlacePiece(stateRef.current.grid, piece.matrix, snapRow, snapCol)) {
      return { snapRow, snapCol };
    }
    return { snapRow: null, snapCol: null };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (s.gameOver) return;

    const pt = getCanvasPoint(e);
    const { width, dockY } = s.layout;

    if (pt.y < dockY - 12) return;

    const slotWidth = width / 3;
    const idx = Math.min(2, Math.max(0, Math.floor(pt.x / slotWidth)));
    const piece = s.hand[idx];
    if (!piece || piece.used) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const offsetY = e.pointerType === 'touch' ? -64 : -42;
    const snap = computeSnap(piece, pt.x, pt.y, offsetY);

    s.drag = {
      pieceIndex: idx,
      pointerX: pt.x,
      pointerY: pt.y,
      offsetY,
      snapRow: snap.snapRow,
      snapCol: snap.snapCol,
    };

    hapticImpact('light');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s.drag) return;
    const pt = getCanvasPoint(e);
    const piece = s.hand[s.drag.pieceIndex];
    const snap = computeSnap(piece, pt.x, pt.y, s.drag.offsetY);
    s.drag.pointerX = pt.x;
    s.drag.pointerY = pt.y;
    s.drag.snapRow = snap.snapRow;
    s.drag.snapCol = snap.snapCol;
  };

  const handlePointerUp = () => {
    const s = stateRef.current;
    if (!s.drag) return;
    const { pieceIndex, snapRow, snapCol } = s.drag;
    s.drag = null;

    if (snapRow === null || snapCol === null) return;

    const piece = s.hand[pieceIndex];
    if (!canPlacePiece(s.grid, piece.matrix, snapRow, snapCol)) return;

    // Place blocks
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

    // Check full rows & columns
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
        const pColor = cellColor?.main || '#38BDF8';
        for (let i = 0; i < 6; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 1.5 + Math.random() * 4;
          s.particles.push({
            x: px,
            y: py,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 1.5,
            size: 4 + Math.random() * 5,
            color: pColor,
            alpha: 1,
            decay: 0.02 + Math.random() * 0.02,
          });
        }
        s.grid[r][c] = null;
      });

      const lineBonus = linesCleared * linesCleared * 12 + s.comboStreak * 8;
      s.score += placedCells + lineBonus;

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
        color: linesCleared >= 2 ? '#FCD34D' : '#6EE7B7',
        alpha: 1,
        vy: -1.3,
      });

      hapticImpact(linesCleared >= 2 ? 'heavy' : 'medium');
      sound.playCombo(linesCleared);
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

    // Refill hand if all 3 used
    if (s.hand.every((p) => p.used)) {
      s.hand = [randomPiece(), randomPiece(), randomPiece()];
    }

    // Check game over
    if (!hasAnyValidMove(s.grid, s.hand)) {
      s.gameOver = true;
      hapticNotification('error');
      sound.playGameOver();
      setGameOver(true);
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-[#0F172A]">
      <GameHeader
        title="Block Blast"
        score={score}
        bestScore={bestScore}
        muted={muted}
        onToggleMute={onToggleMute}
        onBack={onBack}
      />

      <div ref={containerRef} className="relative flex-1 w-full overflow-hidden touch-none">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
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

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ArrowLeft, Crown, Play, RotateCcw, Sparkles, Trophy, Volume2, VolumeX, CheckCircle2, ChevronRight } from 'lucide-react';
import {
  getNeonDashLevelStats,
  getNeonDashSkin,
  saveNeonDashLevelStats,
  setNeonDashSkin,
  updateBestScore,
  type NeonDashLevelStats,
} from '../utils/storage';
import { bindBackButton, hapticImpact, hapticNotification } from '../utils/telegram';
import { sound } from '../utils/sound';

interface NeonDashProps {
  muted: boolean;
  onToggleMute: () => void;
  onBack: () => void;
  onScoreUpdate: () => void;
}

interface CubeSkin {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  trail: string;
  glow: string;
}

const SKINS: CubeSkin[] = [
  { id: 'classic', name: 'Классик', primary: '#22D3EE', secondary: '#0F172A', trail: '#22D3EE', glow: 'rgba(34,211,238,0.65)' },
  { id: 'cyber', name: 'Киборг', primary: '#94A3B8', secondary: '#EF4444', trail: '#F87171', glow: 'rgba(248,113,113,0.65)' },
  { id: 'creeper', name: 'Крипер', primary: '#22C55E', secondary: '#052E16', trail: '#4ADE80', glow: 'rgba(74,222,128,0.65)' },
  { id: 'lightning', name: 'Молния', primary: '#3B82F6', secondary: '#FACC15', trail: '#60A5FA', glow: 'rgba(96,165,250,0.65)' },
  { id: 'love', name: 'Love', primary: '#EC4899', secondary: '#FCE7F3', trail: '#F472B6', glow: 'rgba(244,114,182,0.7)' },
  { id: 'fire', name: 'Огонь', primary: '#F97316', secondary: '#FEF08A', trail: '#FB923C', glow: 'rgba(251,146,60,0.7)' },
  { id: 'ice', name: 'Лёд', primary: '#38BDF8', secondary: '#E0F2FE', trail: '#7DD3FC', glow: 'rgba(125,211,252,0.7)' },
  { id: 'vip', name: 'VIP', primary: '#F59E0B', secondary: '#FEF08A', trail: '#FBBF24', glow: 'rgba(251,191,36,0.75)' },
];

type Difficulty = 'Easy' | 'Normal' | 'Hard' | 'Insane';

type Obstacle =
  | { type: 'spike'; x: number; y: number } // x, y in tiles above ground
  | { type: 'block'; x: number; y: number; w: number; h: number }
  | { type: 'pad'; x: number; y: number }
  | { type: 'orb'; x: number; y: number; used?: boolean };

interface LevelConfig {
  id: number;
  name: string;
  difficulty: Difficulty;
  speed: number;
  bgTop: string;
  bgBottom: string;
  accent: string;
  lengthTiles: number;
  obstacles: Obstacle[];
}

function buildLevels(): LevelConfig[] {
  return [
    {
      id: 1,
      name: 'Neon Genesis',
      difficulty: 'Easy',
      speed: 295,
      bgTop: '#081226',
      bgBottom: '#0F172A',
      accent: '#22D3EE',
      lengthTiles: 78,
      obstacles: [
        { type: 'spike', x: 14, y: 0 },
        { type: 'spike', x: 23, y: 0 },
        { type: 'block', x: 32, y: 0, w: 3, h: 1 },
        { type: 'spike', x: 42, y: 0 },
        { type: 'spike', x: 43, y: 0 },
        { type: 'block', x: 52, y: 0, w: 2, h: 1 },
        { type: 'block', x: 56, y: 0, w: 2, h: 2 },
        { type: 'spike', x: 66, y: 0 },
        { type: 'spike', x: 67, y: 0 },
      ],
    },
    {
      id: 2,
      name: 'Cyber Pulse',
      difficulty: 'Easy',
      speed: 315,
      bgTop: '#061B1A',
      bgBottom: '#0F172A',
      accent: '#10B981',
      lengthTiles: 88,
      obstacles: [
        { type: 'spike', x: 13, y: 0 },
        { type: 'pad', x: 21, y: 0 },
        { type: 'block', x: 25, y: 0, w: 3, h: 2 },
        { type: 'spike', x: 35, y: 0 },
        { type: 'spike', x: 36, y: 0 },
        { type: 'block', x: 44, y: 0, w: 4, h: 1 },
        { type: 'spike', x: 46, y: 1 },
        { type: 'pad', x: 56, y: 0 },
        { type: 'block', x: 61, y: 0, w: 3, h: 2 },
        { type: 'spike', x: 72, y: 0 },
        { type: 'spike', x: 73, y: 0 },
      ],
    },
    {
      id: 3,
      name: 'Violet Sky',
      difficulty: 'Normal',
      speed: 335,
      bgTop: '#160B2E',
      bgBottom: '#0F172A',
      accent: '#A855F7',
      lengthTiles: 96,
      obstacles: [
        { type: 'spike', x: 13, y: 0 },
        { type: 'spike', x: 14, y: 0 },
        { type: 'orb', x: 23, y: 2.2 },
        { type: 'spike', x: 24, y: 0 },
        { type: 'spike', x: 25, y: 0 },
        { type: 'block', x: 33, y: 0, w: 2, h: 1 },
        { type: 'block', x: 37, y: 0, w: 2, h: 2 },
        { type: 'block', x: 41, y: 0, w: 2, h: 3 },
        { type: 'orb', x: 49, y: 3.2 },
        { type: 'spike', x: 52, y: 0 },
        { type: 'spike', x: 53, y: 0 },
        { type: 'pad', x: 62, y: 0 },
        { type: 'block', x: 67, y: 0, w: 3, h: 2 },
        { type: 'spike', x: 78, y: 0 },
        { type: 'spike', x: 79, y: 0 },
        { type: 'spike', x: 80, y: 0 },
      ],
    },
    {
      id: 4,
      name: 'Solar Flare',
      difficulty: 'Normal',
      speed: 355,
      bgTop: '#241106',
      bgBottom: '#0F172A',
      accent: '#F59E0B',
      lengthTiles: 104,
      obstacles: [
        { type: 'pad', x: 12, y: 0 },
        { type: 'orb', x: 17, y: 3.3 },
        { type: 'spike', x: 20, y: 0 },
        { type: 'spike', x: 21, y: 0 },
        { type: 'block', x: 29, y: 0, w: 3, h: 1 },
        { type: 'spike', x: 30, y: 1 },
        { type: 'block', x: 36, y: 0, w: 3, h: 2 },
        { type: 'orb', x: 44, y: 2.5 },
        { type: 'spike', x: 46, y: 0 },
        { type: 'spike', x: 47, y: 0 },
        { type: 'spike', x: 48, y: 0 },
        { type: 'block', x: 58, y: 0, w: 2, h: 1 },
        { type: 'pad', x: 58.5, y: 1 },
        { type: 'block', x: 64, y: 0, w: 3, h: 3 },
        { type: 'spike', x: 76, y: 0 },
        { type: 'spike', x: 77, y: 0 },
        { type: 'orb', x: 85, y: 2.3 },
        { type: 'spike', x: 88, y: 0 },
        { type: 'spike', x: 89, y: 0 },
      ],
    },
    {
      id: 5,
      name: 'Crimson Beat',
      difficulty: 'Hard',
      speed: 380,
      bgTop: '#270A16',
      bgBottom: '#0F172A',
      accent: '#F43F5E',
      lengthTiles: 112,
      obstacles: [
        { type: 'spike', x: 13, y: 0 },
        { type: 'spike', x: 14, y: 0 },
        { type: 'spike', x: 15, y: 0 },
        { type: 'block', x: 23, y: 0, w: 2, h: 1 },
        { type: 'orb', x: 28, y: 2.4 },
        { type: 'block', x: 32, y: 0, w: 3, h: 2 },
        { type: 'spike', x: 33, y: 2 },
        { type: 'pad', x: 42, y: 0 },
        { type: 'orb', x: 47, y: 3.4 },
        { type: 'block', x: 52, y: 0, w: 3, h: 2 },
        { type: 'spike', x: 62, y: 0 },
        { type: 'spike', x: 63, y: 0 },
        { type: 'orb', x: 69, y: 2.2 },
        { type: 'orb', x: 75, y: 2.8 },
        { type: 'block', x: 80, y: 0, w: 3, h: 2 },
        { type: 'spike', x: 91, y: 0 },
        { type: 'spike', x: 92, y: 0 },
        { type: 'spike', x: 93, y: 0 },
      ],
    },
    {
      id: 6,
      name: 'Frostbite',
      difficulty: 'Hard',
      speed: 400,
      bgTop: '#071D2E',
      bgBottom: '#0F172A',
      accent: '#38BDF8',
      lengthTiles: 118,
      obstacles: [
        { type: 'block', x: 13, y: 0, w: 2, h: 1 },
        { type: 'block', x: 18, y: 0, w: 2, h: 2 },
        { type: 'orb', x: 24, y: 3.0 },
        { type: 'block', x: 28, y: 0, w: 3, h: 3 },
        { type: 'spike', x: 39, y: 0 },
        { type: 'spike', x: 40, y: 0 },
        { type: 'spike', x: 41, y: 0 },
        { type: 'pad', x: 49, y: 0 },
        { type: 'block', x: 54, y: 0, w: 2, h: 2 },
        { type: 'orb', x: 59, y: 3.2 },
        { type: 'spike', x: 63, y: 0 },
        { type: 'spike', x: 64, y: 0 },
        { type: 'block', x: 72, y: 0, w: 4, h: 1 },
        { type: 'spike', x: 74, y: 1 },
        { type: 'orb', x: 83, y: 2.3 },
        { type: 'orb', x: 89, y: 3.1 },
        { type: 'block', x: 94, y: 0, w: 3, h: 2 },
        { type: 'spike', x: 105, y: 0 },
        { type: 'spike', x: 106, y: 0 },
      ],
    },
    {
      id: 7,
      name: 'Hyperdrive',
      difficulty: 'Insane',
      speed: 425,
      bgTop: '#1E0829',
      bgBottom: '#0F172A',
      accent: '#E879F9',
      lengthTiles: 126,
      obstacles: [
        { type: 'spike', x: 13, y: 0 },
        { type: 'spike', x: 14, y: 0 },
        { type: 'orb', x: 20, y: 2.2 },
        { type: 'block', x: 24, y: 0, w: 2, h: 2 },
        { type: 'pad', x: 24.5, y: 2 },
        { type: 'orb', x: 31, y: 4.1 },
        { type: 'block', x: 36, y: 0, w: 3, h: 2 },
        { type: 'spike', x: 46, y: 0 },
        { type: 'spike', x: 47, y: 0 },
        { type: 'spike', x: 48, y: 0 },
        { type: 'orb', x: 55, y: 2.3 },
        { type: 'orb', x: 61, y: 3.0 },
        { type: 'block', x: 66, y: 0, w: 3, h: 2 },
        { type: 'spike', x: 67, y: 2 },
        { type: 'pad', x: 77, y: 0 },
        { type: 'block', x: 83, y: 0, w: 2, h: 3 },
        { type: 'orb', x: 90, y: 3.2 },
        { type: 'spike', x: 94, y: 0 },
        { type: 'spike', x: 95, y: 0 },
        { type: 'spike', x: 96, y: 0 },
        { type: 'block', x: 105, y: 0, w: 3, h: 1 },
        { type: 'spike', x: 114, y: 0 },
        { type: 'spike', x: 115, y: 0 },
      ],
    },
    {
      id: 8,
      name: "Yulia's Crown",
      difficulty: 'Insane',
      speed: 445,
      bgTop: '#241706',
      bgBottom: '#0F172A',
      accent: '#FBBF24',
      lengthTiles: 136,
      obstacles: [
        { type: 'pad', x: 12, y: 0 },
        { type: 'orb', x: 18, y: 3.4 },
        { type: 'block', x: 23, y: 0, w: 2, h: 2 },
        { type: 'spike', x: 32, y: 0 },
        { type: 'spike', x: 33, y: 0 },
        { type: 'spike', x: 34, y: 0 },
        { type: 'orb', x: 41, y: 2.3 },
        { type: 'block', x: 45, y: 0, w: 2, h: 2 },
        { type: 'pad', x: 45.5, y: 2 },
        { type: 'orb', x: 52, y: 4.0 },
        { type: 'block', x: 57, y: 0, w: 3, h: 2 },
        { type: 'spike', x: 68, y: 0 },
        { type: 'spike', x: 69, y: 0 },
        { type: 'orb', x: 75, y: 2.4 },
        { type: 'orb', x: 81, y: 3.1 },
        { type: 'orb', x: 87, y: 2.5 },
        { type: 'block', x: 92, y: 0, w: 3, h: 2 },
        { type: 'spike', x: 93, y: 2 },
        { type: 'pad', x: 103, y: 0 },
        { type: 'block', x: 109, y: 0, w: 2, h: 3 },
        { type: 'spike', x: 119, y: 0 },
        { type: 'spike', x: 120, y: 0 },
        { type: 'spike', x: 121, y: 0 },
      ],
    },
  ];
}

const LEVELS = buildLevels();

const DIFF_COLORS: Record<Difficulty, string> = {
  Easy: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
  Normal: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/30',
  Hard: 'text-amber-300 bg-amber-500/15 border-amber-400/30',
  Insane: 'text-rose-300 bg-rose-500/15 border-rose-400/30',
};

function drawCubeSkin(ctx: CanvasRenderingContext2D, size: number, skin: CubeSkin) {
  const half = size / 2;
  const r = size * 0.16;

  // Base cube with glow
  ctx.save();
  ctx.shadowColor = skin.glow;
  ctx.shadowBlur = 12;

  const grad = ctx.createLinearGradient(-half, -half, half, half);
  grad.addColorStop(0, skin.primary);
  grad.addColorStop(1, skin.id === 'fire' ? '#DC2626' : skin.id === 'vip' ? '#D97706' : skin.primary);

  ctx.beginPath();
  ctx.roundRect(-half, -half, size, size, r);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 2;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
  ctx.restore();

  // Inner icon details per skin
  ctx.save();
  ctx.fillStyle = skin.secondary;
  ctx.strokeStyle = skin.secondary;

  switch (skin.id) {
    case 'classic': {
      // Geometry Dash style smiley face
      ctx.fillRect(-half * 0.52, -half * 0.42, size * 0.18, size * 0.18);
      ctx.fillRect(half * 0.16, -half * 0.42, size * 0.18, size * 0.18);
      ctx.fillRect(-half * 0.52, half * 0.12, size * 0.52, size * 0.16);
      break;
    }
    case 'cyber': {
      // Visor + skull/robot teeth
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-half * 0.65, -half * 0.45, size * 0.65, size * 0.28);
      ctx.fillStyle = skin.secondary;
      ctx.fillRect(-half * 0.48, -half * 0.36, size * 0.18, size * 0.1);
      ctx.fillRect(half * 0.14, -half * 0.36, size * 0.18, size * 0.1);
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-half * 0.42, half * 0.18, size * 0.09, size * 0.22);
      ctx.fillRect(-half * 0.08, half * 0.18, size * 0.09, size * 0.22);
      ctx.fillRect(half * 0.26, half * 0.18, size * 0.09, size * 0.22);
      break;
    }
    case 'creeper': {
      // Creeper face
      ctx.fillRect(-half * 0.55, -half * 0.45, size * 0.22, size * 0.22);
      ctx.fillRect(half * 0.11, -half * 0.45, size * 0.22, size * 0.22);
      ctx.fillRect(-half * 0.16, -half * 0.08, size * 0.16, size * 0.24);
      ctx.fillRect(-half * 0.42, half * 0.12, size * 0.42, size * 0.22);
      break;
    }
    case 'lightning': {
      // Bolt
      ctx.beginPath();
      ctx.moveTo(half * 0.15, -half * 0.62);
      ctx.lineTo(-half * 0.38, half * 0.04);
      ctx.lineTo(0, half * 0.04);
      ctx.lineTo(-half * 0.15, half * 0.62);
      ctx.lineTo(half * 0.4, -half * 0.04);
      ctx.lineTo(0, -half * 0.04);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'love': {
      // Heart
      const s = size * 0.28;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.8);
      ctx.bezierCurveTo(-s * 1.4, -s * 0.1, -s * 0.8, -s * 1.1, 0, -s * 0.35);
      ctx.bezierCurveTo(s * 0.8, -s * 1.1, s * 1.4, -s * 0.1, 0, s * 0.8);
      ctx.fill();
      break;
    }
    case 'fire': {
      // Flame
      ctx.beginPath();
      ctx.moveTo(0, -half * 0.62);
      ctx.quadraticCurveTo(half * 0.55, 0, half * 0.25, half * 0.55);
      ctx.lineTo(-half * 0.25, half * 0.55);
      ctx.quadraticCurveTo(-half * 0.55, 0, 0, -half * 0.62);
      ctx.fill();
      break;
    }
    case 'ice': {
      // Diamond crystal
      ctx.beginPath();
      ctx.moveTo(0, -half * 0.6);
      ctx.lineTo(half * 0.55, 0);
      ctx.lineTo(0, half * 0.6);
      ctx.lineTo(-half * 0.55, 0);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'vip': {
      // Crown
      ctx.beginPath();
      ctx.moveTo(-half * 0.55, half * 0.35);
      ctx.lineTo(-half * 0.55, -half * 0.32);
      ctx.lineTo(-half * 0.2, half * 0.02);
      ctx.lineTo(0, -half * 0.48);
      ctx.lineTo(half * 0.2, half * 0.02);
      ctx.lineTo(half * 0.55, -half * 0.32);
      ctx.lineTo(half * 0.55, half * 0.35);
      ctx.closePath();
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

const SkinPreviewCanvas: React.FC<{ skin: CubeSkin }> = ({ skin }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const sz = 44;
    c.width = sz * dpr;
    c.height = sz * dpr;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, sz, sz);
    ctx.translate(sz / 2, sz / 2);
    drawCubeSkin(ctx, 28, skin);
  }, [skin]);

  return <canvas ref={ref} className="w-11 h-11 block" />;
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
}

interface TrailDot {
  x: number;
  y: number;
  alpha: number;
}

const TILE = 38;
const GRAVITY = 2350;
const JUMP_VY = -730;
const PAD_VY = -1040;
const ORB_VY = -720;

export const NeonDash: React.FC<NeonDashProps> = ({
  muted,
  onToggleMute,
  onBack,
  onScoreUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [view, setView] = useState<'hub' | 'playing'>('hub');
  const [selectedSkinId, setSelectedSkinId] = useState<string>(() => getNeonDashSkin());
  const [selectedLevelIdx, setSelectedLevelIdx] = useState<number>(0);
  const [levelStats, setLevelStats] = useState<Record<number, NeonDashLevelStats>>(() => {
    const map: Record<number, NeonDashLevelStats> = {};
    LEVELS.forEach((l) => {
      map[l.id] = getNeonDashLevelStats(l.id);
    });
    return map;
  });

  const [runPercent, setRunPercent] = useState(0);
  const [attempt, setAttempt] = useState(1);
  const [wonLevel, setWonLevel] = useState(false);

  const selectedSkin = SKINS.find((s) => s.id === selectedSkinId) || SKINS[0];
  const skinRef = useRef(selectedSkin);
  skinRef.current = selectedSkin;

  const viewRef = useRef(view);
  viewRef.current = view;

  const gameRef = useRef({
    width: 360,
    height: 540,
    groundY: 400,
    cubeScreenX: 84,
    levelIdx: 0,
    worldX: 0,
    cubeY: 0, // offset relative to groundY - TILE (0 = on ground, negative = above ground)
    vy: 0,
    angle: 0,
    onGround: true,
    holding: false,
    orbTapBuffer: 0,
    deadTimer: 0,
    won: false,
    attempt: 1,
    obstacles: [] as Obstacle[],
    particles: [] as Particle[],
    trail: [] as TrailDot[],
    groundScroll: 0,
  });

  const refreshAllStats = useCallback(() => {
    const map: Record<number, NeonDashLevelStats> = {};
    let total = 0;
    LEVELS.forEach((l) => {
      const st = getNeonDashLevelStats(l.id);
      map[l.id] = st;
      total += st.bestPercent;
    });
    setLevelStats(map);
    updateBestScore('neon-dash', total);
    onScoreUpdate();
  }, [onScoreUpdate]);

  useEffect(() => {
    const handleBack = () => {
      if (viewRef.current === 'playing') {
        setView('hub');
      } else {
        onBack();
      }
    };
    return bindBackButton(handleBack);
  }, [onBack]);

  const initLevelRun = useCallback((lvlIdx: number, keepAttempt = false) => {
    const g = gameRef.current;
    const lvl = LEVELS[lvlIdx];
    g.levelIdx = lvlIdx;
    g.worldX = 0;
    g.cubeY = 0;
    g.vy = 0;
    g.angle = 0;
    g.onGround = true;
    g.orbTapBuffer = 0;
    g.deadTimer = 0;
    g.won = false;
    g.particles = [];
    g.trail = [];
    g.obstacles = lvl.obstacles.map((o) => ({ ...o, used: false }));

    const currentStats = getNeonDashLevelStats(lvl.id);
    const nextAttempt = keepAttempt ? g.attempt + 1 : Math.max(1, currentStats.attempts + 1);
    g.attempt = nextAttempt;
    saveNeonDashLevelStats(lvl.id, { ...currentStats, attempts: nextAttempt });

    setAttempt(nextAttempt);
    setRunPercent(0);
    setWonLevel(false);
    refreshAllStats();
  }, [refreshAllStats]);

  const startLevel = useCallback(
    (idx: number) => {
      setSelectedLevelIdx(idx);
      setView('playing');
      initLevelRun(idx, false);
      hapticImpact('medium');
      sound.playClick();
    },
    [initLevelRun]
  );

  // Trigger jump or orb buffer
  const pressJump = useCallback(() => {
    const g = gameRef.current;
    if (viewRef.current !== 'playing' || g.deadTimer > 0 || g.won) return;

    g.holding = true;
    g.orbTapBuffer = 0.14;

    if (g.onGround) {
      g.vy = JUMP_VY;
      g.onGround = false;
      hapticImpact('light');
      sound.playDashJump();
    }
  }, []);

  const releaseJump = useCallback(() => {
    gameRef.current.holding = false;
  }, []);

  // Keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        if (viewRef.current === 'playing') {
          e.preventDefault();
          if (!e.repeat) pressJump();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        releaseJump();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [pressJump, releaseJump]);

  // ResizeObserver for playing canvas
  useEffect(() => {
    if (view !== 'playing') return;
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
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const g = gameRef.current;
      g.width = w;
      g.height = h;
      g.groundY = Math.floor(h * 0.74);
      g.cubeScreenX = Math.max(68, Math.floor(w * 0.22));
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [view]);

  // 60 FPS Simulation & Render Loop
  useEffect(() => {
    if (view !== 'playing') return;
    let rafId = 0;
    let lastTime = performance.now();

    const triggerDeath = () => {
      const g = gameRef.current;
      const lvl = LEVELS[g.levelIdx];
      const pct = Math.min(99, Math.floor((g.worldX / (lvl.lengthTiles * TILE)) * 100));
      const prev = getNeonDashLevelStats(lvl.id);
      if (pct > prev.bestPercent) {
        saveNeonDashLevelStats(lvl.id, { ...prev, bestPercent: pct });
        refreshAllStats();
      }

      g.deadTimer = 0.55;
      const cy = g.groundY - TILE + g.cubeY + TILE / 2;
      const sk = skinRef.current;
      for (let i = 0; i < 22; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 120 + Math.random() * 280;
        g.particles.push({
          x: g.cubeScreenX + TILE / 2,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 80,
          size: 4 + Math.random() * 6,
          color: i % 2 === 0 ? sk.primary : '#FFFFFF',
          alpha: 1,
        });
      }
      hapticImpact('heavy');
      sound.playDashDeath();
    };

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;

      const g = gameRef.current;
      const lvl = LEVELS[g.levelIdx];
      const skin = skinRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');

      if (g.deadTimer > 0) {
        g.deadTimer -= dt;
        if (g.deadTimer <= 0) {
          initLevelRun(g.levelIdx, true);
        }
      } else if (!g.won) {
        g.orbTapBuffer = Math.max(0, g.orbTapBuffer - dt);
        g.worldX += lvl.speed * dt;
        g.groundScroll = (g.groundScroll + lvl.speed * dt) % TILE;

        const totalLen = lvl.lengthTiles * TILE;
        const pct = Math.min(100, Math.floor((g.worldX / totalLen) * 100));
        setRunPercent(pct);

        // Physics
        const prevCubeY = g.cubeY;
        g.vy += GRAVITY * dt;
        g.cubeY += g.vy * dt;

        // Ground collision
        let landedOnSomething = false;
        if (g.cubeY >= 0) {
          g.cubeY = 0;
          g.vy = 0;
          landedOnSomething = true;
        }

        // Cube world bounds
        const cLeft = g.worldX;
        const cRight = g.worldX + TILE;
        const prevBottom = prevCubeY + TILE;
        const cTop = g.cubeY;
        const cBottom = g.cubeY + TILE;

        // Check obstacles
        let died = false;
        for (const obs of g.obstacles) {
          if (obs.type === 'block') {
            const bLeft = obs.x * TILE;
            const bRight = (obs.x + obs.w) * TILE;
            const bTop = -(obs.y + obs.h) * TILE;
            const bBottom = -obs.y * TILE;

            if (cRight > bLeft + 4 && cLeft < bRight - 4) {
              // Landing on top
              if (prevBottom <= bTop + 12 && cBottom >= bTop && g.vy >= 0) {
                g.cubeY = bTop - TILE;
                g.vy = 0;
                landedOnSomething = true;
              } else if (cBottom > bTop + 8 && cTop < bBottom - 4) {
                died = true;
                break;
              }
            }
          } else if (obs.type === 'spike') {
            // Forgiving hitbox (~22% inset)
            const sLeft = obs.x * TILE + TILE * 0.24;
            const sRight = (obs.x + 1) * TILE - TILE * 0.24;
            const sTop = -(obs.y * TILE + TILE * 0.72);
            const sBottom = -obs.y * TILE;

            if (cRight > sLeft && cLeft < sRight && cBottom > sTop + 4 && cTop < sBottom) {
              died = true;
              break;
            }
          } else if (obs.type === 'pad') {
            const pLeft = obs.x * TILE + 4;
            const pRight = (obs.x + 1) * TILE - 4;
            const pTop = -(obs.y * TILE + 12);
            const pBottom = -obs.y * TILE;

            if (cRight > pLeft && cLeft < pRight && cBottom >= pTop && cTop <= pBottom) {
              g.vy = PAD_VY;
              g.onGround = false;
              landedOnSomething = false;
              hapticImpact('medium');
              sound.playDashPad();
            }
          } else if (obs.type === 'orb' && !obs.used) {
            const ox = (obs.x + 0.5) * TILE;
            const oy = -(obs.y + 0.5) * TILE;
            const cx = g.worldX + TILE / 2;
            const cy = g.cubeY + TILE / 2;
            const dist = Math.hypot(cx - ox, cy - oy);
            if (dist <= TILE * 0.95 && g.orbTapBuffer > 0) {
              obs.used = true;
              g.orbTapBuffer = 0;
              g.vy = ORB_VY;
              g.onGround = false;
              hapticImpact('medium');
              sound.playDashOrb();
              // Orb burst
              const screenOx = g.cubeScreenX + (ox - g.worldX);
              const screenOy = g.groundY + oy;
              for (let i = 0; i < 10; i++) {
                const a = Math.random() * Math.PI * 2;
                g.particles.push({
                  x: screenOx,
                  y: screenOy,
                  vx: Math.cos(a) * 140,
                  vy: Math.sin(a) * 140,
                  size: 4,
                  color: '#FACC15',
                  alpha: 1,
                });
              }
            }
          }
        }

        if (died) {
          triggerDeath();
        } else {
          g.onGround = landedOnSomething;
          if (g.onGround) {
            // Snap angle to nearest 90 degrees
            const snap = Math.round(g.angle / (Math.PI / 2)) * (Math.PI / 2);
            g.angle += (snap - g.angle) * Math.min(1, dt * 22);

            // Auto-jump while holding finger/key
            if (g.holding) {
              g.vy = JUMP_VY;
              g.onGround = false;
              hapticImpact('light');
              sound.playDashJump();
            } else if (Math.random() < 0.45) {
              // Slide sparks
              g.particles.push({
                x: g.cubeScreenX + 4,
                y: g.groundY + g.cubeY + TILE - 2,
                vx: -90 - Math.random() * 60,
                vy: -20 - Math.random() * 45,
                size: 3,
                color: skin.trail,
                alpha: 0.85,
              });
            }
          } else {
            g.angle += 5.4 * dt;
          }

          // Trail
          g.trail.push({
            x: g.cubeScreenX + TILE / 2,
            y: g.groundY + g.cubeY + TILE / 2,
            alpha: 0.55,
          });
          if (g.trail.length > 14) g.trail.shift();

          // Check Finish Portal (100%)
          if (g.worldX >= totalLen) {
            g.won = true;
            setRunPercent(100);
            setWonLevel(true);
            const prev = getNeonDashLevelStats(lvl.id);
            saveNeonDashLevelStats(lvl.id, { ...prev, bestPercent: 100, completed: true });
            refreshAllStats();
            hapticNotification('success');
            sound.playCombo(4);

            // Victory fireworks
            for (let b = 0; b < 4; b++) {
              const fx = g.width * (0.2 + Math.random() * 0.6);
              const fy = g.height * (0.2 + Math.random() * 0.4);
              for (let i = 0; i < 18; i++) {
                const a = (Math.PI * 2 * i) / 18;
                g.particles.push({
                  x: fx,
                  y: fy,
                  vx: Math.cos(a) * (100 + Math.random() * 140),
                  vy: Math.sin(a) * (100 + Math.random() * 140),
                  size: 4.5,
                  color: i % 2 === 0 ? lvl.accent : '#FACC15',
                  alpha: 1,
                });
              }
            }
          }
        }
      }

      // Update particles & trail
      for (let i = g.particles.length - 1; i >= 0; i--) {
        const p = g.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 450 * dt;
        p.alpha -= dt * 1.9;
        if (p.alpha <= 0) g.particles.splice(i, 1);
      }
      g.trail.forEach((t, idx) => {
        t.x -= lvl.speed * dt;
        t.alpha = ((idx + 1) / g.trail.length) * 0.45;
      });

      // Render
      if (canvas && ctx) {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, g.height);
        bgGrad.addColorStop(0, lvl.bgTop);
        bgGrad.addColorStop(1, lvl.bgBottom);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, g.width, g.height);

        // Background parallax grid lines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.lineWidth = 1;
        const bgShift = (g.worldX * 0.25) % 48;
        for (let x = -bgShift; x < g.width; x += 48) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, g.groundY);
          ctx.stroke();
        }

        // Ground & Neon line
        ctx.fillStyle = '#070B14';
        ctx.fillRect(0, g.groundY, g.width, g.height - g.groundY);
        ctx.strokeStyle = lvl.accent;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = lvl.accent;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(0, g.groundY);
        ctx.lineTo(g.width, g.groundY);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Ground grid squares
        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1;
        for (let gx = -g.groundScroll; gx < g.width + TILE; gx += TILE) {
          ctx.beginPath();
          ctx.moveTo(gx, g.groundY);
          ctx.lineTo(gx, g.height);
          ctx.stroke();
        }

        // Helper: world X to screen X
        const toScreenX = (wx: number) => g.cubeScreenX + (wx - g.worldX);

        // Finish Portal
        const portalX = toScreenX(lvl.lengthTiles * TILE);
        if (portalX > -60 && portalX < g.width + 60) {
          ctx.save();
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 4;
          ctx.shadowColor = '#FACC15';
          ctx.shadowBlur = 20;
          ctx.beginPath();
          ctx.ellipse(portalX, g.groundY - TILE * 1.6, 16, TILE * 1.5, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Obstacles
        for (const obs of g.obstacles) {
          const sx = toScreenX(obs.x * TILE);
          if (sx < -TILE * 5 || sx > g.width + TILE * 2) continue;

          if (obs.type === 'block') {
            const bw = obs.w * TILE;
            const bh = obs.h * TILE;
            const by = g.groundY - (obs.y + obs.h) * TILE;
            ctx.save();
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(sx, by, bw, bh);
            ctx.strokeStyle = lvl.accent;
            ctx.lineWidth = 2;
            ctx.strokeRect(sx + 1, by + 1, bw - 2, bh - 2);
            ctx.restore();
          } else if (obs.type === 'spike') {
            const sy = g.groundY - obs.y * TILE;
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(sx + 2, sy);
            ctx.lineTo(sx + TILE / 2, sy - TILE * 0.92);
            ctx.lineTo(sx + TILE - 2, sy);
            ctx.closePath();
            ctx.fillStyle = '#0F172A';
            ctx.fill();
            ctx.strokeStyle = '#FB7185';
            ctx.lineWidth = 2;
            ctx.shadowColor = '#F43F5E';
            ctx.shadowBlur = 8;
            ctx.stroke();
            ctx.restore();
          } else if (obs.type === 'pad') {
            const py = g.groundY - obs.y * TILE;
            ctx.save();
            ctx.fillStyle = '#FACC15';
            ctx.shadowColor = '#FACC15';
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.roundRect(sx + 4, py - 9, TILE - 8, 9, 4);
            ctx.fill();
            ctx.restore();
          } else if (obs.type === 'orb') {
            const ox = sx + TILE / 2;
            const oy = g.groundY - (obs.y + 0.5) * TILE;
            const pulse = 1 + 0.1 * Math.sin(now * 0.008);
            ctx.save();
            ctx.globalAlpha = obs.used ? 0.3 : 1;
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 3;
            ctx.shadowColor = '#FACC15';
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.arc(ox, oy, 13 * pulse, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
            ctx.fill();
            ctx.restore();
          }
        }

        // Trail
        if (g.deadTimer <= 0) {
          g.trail.forEach((t, idx) => {
            const sz = TILE * (0.28 + (idx / g.trail.length) * 0.45);
            ctx.save();
            ctx.globalAlpha = t.alpha * 0.55;
            ctx.fillStyle = skin.trail;
            ctx.fillRect(t.x - sz / 2, t.y - sz / 2, sz, sz);
            ctx.restore();
          });

          // Cube
          ctx.save();
          ctx.translate(g.cubeScreenX + TILE / 2, g.groundY + g.cubeY + TILE / 2);
          ctx.rotate(g.angle);
          drawCubeSkin(ctx, TILE, skin);
          ctx.restore();
        }

        // Particles
        for (const p of g.particles) {
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 8;
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [view, initLevelRun, refreshAllStats]);

  if (view === 'hub') {
    const completedCount = LEVELS.filter((l) => levelStats[l.id]?.completed).length;

    return (
      <div className="flex flex-col h-full w-full bg-[#0F172A]">
        {/* Header */}
        <header className="flex items-center justify-between px-3 py-2.5 bg-slate-900/85 border-b border-slate-800/90 shrink-0">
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
            <span className="text-sm font-extrabold text-white tracking-tight">Neon Dash</span>
            <span className="text-[10px] text-amber-300 font-semibold flex items-center gap-1">
              <Trophy className="w-3 h-3" />
              Пройдено: {completedCount} / {LEVELS.length}
            </span>
          </div>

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
        </header>

        {/* Skins Garage */}
        <section className="px-3.5 pt-3 pb-2 border-b border-slate-800/70 shrink-0">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              Гараж скинов
            </span>
            <span className="text-[11px] font-semibold text-cyan-300">{selectedSkin.name}</span>
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {SKINS.map((skin) => {
              const active = skin.id === selectedSkinId;
              return (
                <button
                  key={skin.id}
                  onClick={() => {
                    setSelectedSkinId(skin.id);
                    setNeonDashSkin(skin.id);
                    hapticImpact('light');
                    sound.playClick();
                  }}
                  className={`shrink-0 flex flex-col items-center rounded-2xl p-1.5 border transition-all ${
                    active
                      ? 'bg-cyan-500/20 border-cyan-400 shadow-[0_0_14px_rgba(34,211,238,0.35)] scale-105'
                      : 'bg-slate-800/70 border-slate-700/70 opacity-80'
                  }`}
                >
                  <SkinPreviewCanvas skin={skin} />
                  <span className="text-[10px] text-slate-200 font-medium mt-0.5">{skin.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Level List */}
        <section className="flex-1 overflow-y-auto no-scrollbar px-3.5 py-3 flex flex-col gap-2.5">
          {LEVELS.map((lvl, idx) => {
            const st = levelStats[lvl.id] || { bestPercent: 0, attempts: 0, completed: false };
            return (
              <button
                key={lvl.id}
                onClick={() => startLevel(idx)}
                className="w-full text-left rounded-2xl p-3 bg-slate-900/90 border border-slate-800 hover:border-slate-600 active:scale-[0.98] transition-all flex items-center gap-3"
              >
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center font-extrabold text-base text-slate-950 shrink-0 shadow-inner"
                  style={{ backgroundColor: lvl.accent }}
                >
                  {st.completed ? <CheckCircle2 className="w-6 h-6 text-slate-950" /> : lvl.id}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-white truncate">{lvl.name}</span>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${DIFF_COLORS[lvl.difficulty]}`}>
                      {lvl.difficulty}
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${st.bestPercent}%`, backgroundColor: lvl.accent }}
                      />
                    </div>
                    <span className="text-[11px] font-bold text-slate-300 tabular-nums w-9 text-right">
                      {st.bestPercent}%
                    </span>
                  </div>

                  <div className="mt-1 text-[10px] text-slate-400">
                    Attempt {st.attempts}
                  </div>
                </div>

                <Play className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            );
          })}
        </section>
      </div>
    );
  }

  const currentLevel = LEVELS[selectedLevelIdx];
  const hasNextLevel = selectedLevelIdx < LEVELS.length - 1;

  return (
    <div className="flex flex-col h-full w-full bg-[#0F172A] touch-none overscroll-none">
      {/* Top Progress HUD */}
      <header className="flex items-center gap-2.5 px-3 py-2 bg-slate-900/90 border-b border-slate-800 shrink-0 z-20">
        <button
          onClick={() => {
            hapticImpact('light');
            sound.playClick();
            setView('hub');
          }}
          className="px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 active:scale-95"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Уровни</span>
        </button>

        <div className="flex-1 flex flex-col">
          <div className="flex items-center justify-between text-[10px] font-bold mb-1">
            <span className="text-slate-300 truncate">{currentLevel.name}</span>
            <span className="text-cyan-300 tabular-nums">
              {runPercent}% • Attempt {attempt}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-75"
              style={{ width: `${runPercent}%`, backgroundColor: currentLevel.accent }}
            />
          </div>
        </div>

        <button
          onClick={() => {
            hapticImpact('light');
            onToggleMute();
          }}
          className="w-8 h-8 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-200"
        >
          {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-cyan-300" />}
        </button>
      </header>

      {/* Canvas Playfield */}
      <div ref={containerRef} className="relative flex-1 w-full overflow-hidden touch-none">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            e.preventDefault();
            pressJump();
          }}
          onPointerUp={releaseJump}
          onPointerCancel={releaseJump}
          className="block w-full h-full touch-none cursor-pointer"
        />

        {/* Level Complete Overlay */}
        {wonLevel && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm px-5">
            <div className="w-full max-w-[330px] rounded-3xl bg-slate-900 border border-amber-400/40 p-6 text-center shadow-2xl">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center mx-auto mb-3">
                <Crown className="w-6 h-6 text-amber-300" />
              </div>
              <h2 className="text-xl font-extrabold text-white">Уровень пройден!</h2>
              <p className="text-xs text-slate-300 mt-1">
                {currentLevel.name} • 100% • Attempt {attempt}
              </p>

              <div className="mt-5 flex flex-col gap-2.5">
                {hasNextLevel && (
                  <button
                    onClick={() => startLevel(selectedLevelIdx + 1)}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-1.5 active:scale-[0.98]"
                  >
                    <span>Следующий уровень</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={() => initLevelRun(selectedLevelIdx, false)}
                  className="w-full py-3 rounded-2xl bg-slate-800 border border-slate-700 text-white font-semibold text-sm flex items-center justify-center gap-2 active:scale-[0.98]"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Повторить</span>
                </button>
                <button
                  onClick={() => setView('hub')}
                  className="w-full py-2.5 rounded-2xl bg-slate-800/60 text-slate-300 font-semibold text-xs active:scale-[0.98]"
                >
                  К списку уровней
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

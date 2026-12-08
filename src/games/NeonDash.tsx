import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ArrowLeft,
  Crown,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  CheckCircle2,
  ChevronRight,
} from 'lucide-react';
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
  | { type: 'spike'; x: number; y: number }
  | { type: 'block'; x: number; y: number; w: number; h: number }
  | { type: 'pad'; x: number; y: number }
  | { type: 'orb'; x: number; y: number; used?: boolean };

interface ColorPhase {
  atPercent: number;
  bgTop: string;
  accent: string;
}

interface LevelConfig {
  id: number;
  name: string;
  difficulty: Difficulty;
  speed: number; // px/s
  phases: ColorPhase[];
  lengthBlocks: number;
  obstacles: Obstacle[];
}

// Grid-based physics constants (1 block = 40px)
const BLOCK_SIZE = 40;
const GRAVITY = 4000; // px/s^2
const JUMP_VY = -840; // ~2.205 blocks height, ~0.42s air time
const PAD_VY = -1058; // ~3.5 blocks height
const ORB_VY = -840; // ~2.2 blocks mid-air jump
const AIR_SPIN_SPEED = Math.PI / 0.42; // 180 deg per standard jump

// Pattern helpers for rhythmic Geometry Dash level design
function spikeRun(obs: Obstacle[], startX: number, count: number, y = 0) {
  for (let i = 0; i < count; i++) {
    obs.push({ type: 'spike', x: startX + i, y });
  }
}

function stairsUp(obs: Obstacle[], startX: number, steps: number, stepW = 2, gap = 2, baseH = 1) {
  let cx = startX;
  for (let i = 0; i < steps; i++) {
    obs.push({ type: 'block', x: cx, y: 0, w: stepW, h: baseH + i });
    cx += stepW + gap;
  }
}

function pitWithOrbs(obs: Obstacle[], startX: number, spikeCount: number, orbCount: number, orbHeight = 2.0) {
  spikeRun(obs, startX, spikeCount, 0);
  const spacing = spikeCount / (orbCount + 1);
  for (let i = 1; i <= orbCount; i++) {
    obs.push({ type: 'orb', x: startX + spacing * i - 0.5, y: orbHeight + (i % 2 === 0 ? 0.8 : 0) });
  }
}

function buildLevels(): LevelConfig[] {
  const phases1: ColorPhase[] = [
    { atPercent: 0, bgTop: '#081833', accent: '#38BDF8' },
    { atPercent: 30, bgTop: '#1A0B33', accent: '#A855F7' },
    { atPercent: 60, bgTop: '#2D0A1B', accent: '#F43F5E' },
    { atPercent: 82, bgTop: '#062620', accent: '#10B981' },
  ];

  // Level 1: Stereo Neon (Easy, ~195 blocks, ~47s)
  const l1: Obstacle[] = [];
  spikeRun(l1, 14, 1);
  spikeRun(l1, 24, 1);
  l1.push({ type: 'block', x: 34, y: 0, w: 3, h: 1 });
  spikeRun(l1, 45, 2);
  l1.push({ type: 'block', x: 56, y: 0, w: 2, h: 1 });
  l1.push({ type: 'block', x: 60, y: 0, w: 2, h: 2 });
  spikeRun(l1, 70, 2);
  l1.push({ type: 'pad', x: 80, y: 0 });
  l1.push({ type: 'block', x: 85, y: 0, w: 4, h: 2 });
  spikeRun(l1, 96, 1);
  spikeRun(l1, 105, 2);
  stairsUp(l1, 116, 3, 2, 2, 1);
  spikeRun(l1, 134, 2);
  l1.push({ type: 'block', x: 145, y: 0, w: 5, h: 1 });
  spikeRun(l1, 147, 1, 1);
  l1.push({ type: 'pad', x: 158, y: 0 });
  l1.push({ type: 'block', x: 163, y: 0, w: 3, h: 2 });
  spikeRun(l1, 174, 2);
  spikeRun(l1, 184, 2);

  // Level 2: Back On Neon (Easy, ~210 blocks, ~49s)
  const l2: Obstacle[] = [];
  spikeRun(l2, 13, 1);
  l2.push({ type: 'pad', x: 22, y: 0 });
  l2.push({ type: 'block', x: 27, y: 0, w: 3, h: 2 });
  spikeRun(l2, 38, 2);
  l2.push({ type: 'block', x: 48, y: 0, w: 4, h: 1 });
  spikeRun(l2, 50, 1, 1);
  l2.push({ type: 'pad', x: 60, y: 0 });
  l2.push({ type: 'block', x: 65, y: 0, w: 3, h: 2 });
  l2.push({ type: 'block', x: 70, y: 0, w: 3, h: 3 });
  spikeRun(l2, 81, 2);
  stairsUp(l2, 92, 3, 2, 2, 1);
  l2.push({ type: 'orb', x: 108, y: 2.3 });
  spikeRun(l2, 109, 2);
  l2.push({ type: 'block', x: 120, y: 0, w: 5, h: 1 });
  spikeRun(l2, 122, 1, 1);
  l2.push({ type: 'pad', x: 133, y: 0 });
  l2.push({ type: 'block', x: 138, y: 0, w: 4, h: 2 });
  spikeRun(l2, 150, 2);
  l2.push({ type: 'orb', x: 160, y: 2.2 });
  spikeRun(l2, 161, 3);
  stairsUp(l2, 173, 3, 2, 2, 1);
  spikeRun(l2, 193, 2);

  // Level 3: Polargeist Pulse (Normal, ~225 blocks, ~51s)
  const l3: Obstacle[] = [];
  spikeRun(l3, 13, 2);
  pitWithOrbs(l3, 23, 4, 1, 2.0);
  l3.push({ type: 'block', x: 35, y: 0, w: 3, h: 1 });
  l3.push({ type: 'block', x: 40, y: 0, w: 3, h: 2 });
  spikeRun(l3, 41, 1, 2);
  l3.push({ type: 'pad', x: 51, y: 0 });
  l3.push({ type: 'orb', x: 56, y: 3.6 });
  l3.push({ type: 'block', x: 61, y: 0, w: 3, h: 3 });
  spikeRun(l3, 72, 3);
  stairsUp(l3, 84, 4, 2, 2, 1);
  pitWithOrbs(l3, 105, 5, 2, 2.2);
  l3.push({ type: 'block', x: 118, y: 0, w: 4, h: 1 });
  spikeRun(l3, 120, 1, 1);
  l3.push({ type: 'pad', x: 130, y: 0 });
  l3.push({ type: 'block', x: 135, y: 0, w: 3, h: 2 });
  spikeRun(l3, 146, 2);
  l3.push({ type: 'orb', x: 156, y: 2.1 });
  spikeRun(l3, 157, 3);
  l3.push({ type: 'block', x: 169, y: 0, w: 3, h: 2 });
  l3.push({ type: 'block', x: 174, y: 0, w: 3, h: 3 });
  spikeRun(l3, 186, 3);
  l3.push({ type: 'orb', x: 198, y: 2.2 });
  spikeRun(l3, 200, 2);

  // Level 4: Dry Out Horizon (Normal, ~240 blocks, ~54s)
  const l4: Obstacle[] = [];
  l4.push({ type: 'pad', x: 12, y: 0 });
  l4.push({ type: 'orb', x: 17, y: 3.5 });
  l4.push({ type: 'block', x: 22, y: 0, w: 3, h: 2 });
  spikeRun(l4, 33, 3);
  stairsUp(l4, 44, 4, 2, 2, 1);
  pitWithOrbs(l4, 64, 5, 2, 2.1);
  l4.push({ type: 'block', x: 77, y: 0, w: 4, h: 2 });
  spikeRun(l4, 79, 1, 2);
  l4.push({ type: 'pad', x: 89, y: 0 });
  l4.push({ type: 'block', x: 94, y: 0, w: 3, h: 2 });
  l4.push({ type: 'pad', x: 95, y: 2 });
  l4.push({ type: 'block', x: 101, y: 0, w: 3, h: 4 });
  spikeRun(l4, 113, 3);
  pitWithOrbs(l4, 125, 6, 2, 2.3);
  l4.push({ type: 'block', x: 139, y: 0, w: 3, h: 1 });
  l4.push({ type: 'block', x: 144, y: 0, w: 3, h: 2 });
  spikeRun(l4, 145, 1, 2);
  l4.push({ type: 'orb', x: 155, y: 2.4 });
  spikeRun(l4, 157, 3);
  stairsUp(l4, 169, 4, 2, 2, 1);
  spikeRun(l4, 190, 3);
  l4.push({ type: 'pad', x: 202, y: 0 });
  l4.push({ type: 'orb', x: 207, y: 3.6 });
  spikeRun(l4, 213, 3);

  // Level 5: Base After Base (Hard, ~255 blocks, ~56s)
  const l5: Obstacle[] = [];
  spikeRun(l5, 13, 3);
  l5.push({ type: 'block', x: 24, y: 0, w: 2, h: 1 });
  l5.push({ type: 'orb', x: 29, y: 2.2 });
  l5.push({ type: 'block', x: 33, y: 0, w: 3, h: 2 });
  spikeRun(l5, 34, 1, 2);
  pitWithOrbs(l5, 44, 6, 2, 2.2);
  l5.push({ type: 'block', x: 58, y: 0, w: 3, h: 1 });
  l5.push({ type: 'pad', x: 59, y: 1 });
  l5.push({ type: 'block', x: 65, y: 0, w: 3, h: 3 });
  spikeRun(l5, 76, 3);
  stairsUp(l5, 87, 4, 2, 2, 1);
  l5.push({ type: 'orb', x: 106, y: 3.8 });
  spikeRun(l5, 108, 3);
  l5.push({ type: 'block', x: 119, y: 0, w: 4, h: 2 });
  spikeRun(l5, 121, 1, 2);
  pitWithOrbs(l5, 131, 6, 2, 2.3);
  l5.push({ type: 'pad', x: 145, y: 0 });
  l5.push({ type: 'orb', x: 150, y: 3.7 });
  l5.push({ type: 'block', x: 155, y: 0, w: 3, h: 3 });
  spikeRun(l5, 166, 3);
  stairsUp(l5, 177, 4, 2, 2, 1);
  pitWithOrbs(l5, 198, 5, 2, 2.1);
  spikeRun(l5, 212, 3);
  l5.push({ type: 'orb', x: 224, y: 2.2 });
  spikeRun(l5, 226, 3);

  // Level 6: Jumper Overdrive (Hard, ~270 blocks, ~59s)
  const l6: Obstacle[] = [];
  stairsUp(l6, 13, 4, 2, 2, 1);
  pitWithOrbs(l6, 32, 6, 2, 2.4);
  l6.push({ type: 'block', x: 46, y: 0, w: 3, h: 2 });
  spikeRun(l6, 47, 1, 2);
  l6.push({ type: 'pad', x: 57, y: 0 });
  l6.push({ type: 'orb', x: 62, y: 3.7 });
  l6.push({ type: 'block', x: 67, y: 0, w: 3, h: 3 });
  spikeRun(l6, 78, 3);
  l6.push({ type: 'block', x: 89, y: 0, w: 4, h: 1 });
  spikeRun(l6, 91, 1, 1);
  pitWithOrbs(l6, 101, 7, 3, 2.2);
  l6.push({ type: 'block', x: 116, y: 0, w: 3, h: 2 });
  l6.push({ type: 'pad', x: 117, y: 2 });
  l6.push({ type: 'block', x: 123, y: 0, w: 3, h: 4 });
  spikeRun(l6, 135, 3);
  stairsUp(l6, 146, 4, 2, 2, 1);
  l6.push({ type: 'orb', x: 165, y: 3.8 });
  l6.push({ type: 'block', x: 170, y: 0, w: 4, h: 2 });
  spikeRun(l6, 172, 1, 2);
  spikeRun(l6, 183, 3);
  pitWithOrbs(l6, 194, 6, 2, 2.3);
  l6.push({ type: 'pad', x: 208, y: 0 });
  l6.push({ type: 'block', x: 213, y: 0, w: 3, h: 2 });
  spikeRun(l6, 224, 3);
  l6.push({ type: 'orb', x: 236, y: 2.2 });
  spikeRun(l6, 238, 3);

  // Level 7: Hyperdrive (Insane, ~285 blocks, ~61s)
  const l7: Obstacle[] = [];
  spikeRun(l7, 13, 3);
  pitWithOrbs(l7, 24, 6, 2, 2.2);
  l7.push({ type: 'block', x: 38, y: 0, w: 2, h: 2 });
  l7.push({ type: 'pad', x: 38.5, y: 2 });
  l7.push({ type: 'orb', x: 45, y: 4.1 });
  l7.push({ type: 'block', x: 50, y: 0, w: 3, h: 3 });
  spikeRun(l7, 51, 1, 3);
  spikeRun(l7, 62, 3);
  stairsUp(l7, 73, 4, 2, 2, 1);
  pitWithOrbs(l7, 92, 7, 3, 2.3);
  l7.push({ type: 'block', x: 108, y: 0, w: 3, h: 2 });
  spikeRun(l7, 109, 1, 2);
  l7.push({ type: 'pad', x: 119, y: 0 });
  l7.push({ type: 'orb', x: 124, y: 3.7 });
  l7.push({ type: 'block', x: 129, y: 0, w: 3, h: 3 });
  spikeRun(l7, 140, 3);
  pitWithOrbs(l7, 151, 6, 2, 2.2);
  l7.push({ type: 'block', x: 165, y: 0, w: 4, h: 2 });
  spikeRun(l7, 167, 1, 2);
  stairsUp(l7, 178, 4, 2, 2, 1);
  l7.push({ type: 'orb', x: 197, y: 3.9 });
  spikeRun(l7, 199, 3);
  l7.push({ type: 'pad', x: 210, y: 0 });
  l7.push({ type: 'block', x: 215, y: 0, w: 3, h: 2 });
  pitWithOrbs(l7, 226, 6, 2, 2.4);
  spikeRun(l7, 241, 3);
  l7.push({ type: 'orb', x: 253, y: 2.3 });
  spikeRun(l7, 255, 3);

  // Level 8: Yulia's Crown (Insane, ~305 blocks, ~64s)
  const l8: Obstacle[] = [];
  l8.push({ type: 'pad', x: 12, y: 0 });
  l8.push({ type: 'orb', x: 17, y: 3.6 });
  l8.push({ type: 'block', x: 22, y: 0, w: 3, h: 2 });
  spikeRun(l8, 23, 1, 2);
  spikeRun(l8, 34, 3);
  pitWithOrbs(l8, 45, 7, 3, 2.2);
  l8.push({ type: 'block', x: 60, y: 0, w: 2, h: 2 });
  l8.push({ type: 'pad', x: 60.5, y: 2 });
  l8.push({ type: 'orb', x: 67, y: 4.1 });
  l8.push({ type: 'block', x: 72, y: 0, w: 3, h: 3 });
  spikeRun(l8, 83, 3);
  stairsUp(l8, 94, 4, 2, 2, 1);
  pitWithOrbs(l8, 113, 7, 3, 2.4);
  l8.push({ type: 'block', x: 128, y: 0, w: 4, h: 2 });
  spikeRun(l8, 130, 1, 2);
  l8.push({ type: 'pad', x: 140, y: 0 });
  l8.push({ type: 'orb', x: 145, y: 3.7 });
  l8.push({ type: 'block', x: 150, y: 0, w: 3, h: 3 });
  spikeRun(l8, 161, 3);
  pitWithOrbs(l8, 172, 7, 3, 2.3);
  l8.push({ type: 'block', x: 187, y: 0, w: 3, h: 2 });
  spikeRun(l8, 188, 1, 2);
  stairsUp(l8, 199, 4, 2, 2, 1);
  l8.push({ type: 'orb', x: 218, y: 3.9 });
  spikeRun(l8, 220, 3);
  l8.push({ type: 'pad', x: 231, y: 0 });
  l8.push({ type: 'block', x: 236, y: 0, w: 3, h: 2 });
  pitWithOrbs(l8, 247, 7, 3, 2.2);
  spikeRun(l8, 262, 3);
  l8.push({ type: 'orb', x: 274, y: 2.3 });
  spikeRun(l8, 276, 3);

  return [
    { id: 1, name: 'Stereo Neon', difficulty: 'Easy', speed: 415, phases: phases1, lengthBlocks: 196, obstacles: l1 },
    { id: 2, name: 'Back On Neon', difficulty: 'Easy', speed: 425, phases: phases1, lengthBlocks: 208, obstacles: l2 },
    { id: 3, name: 'Polargeist Pulse', difficulty: 'Normal', speed: 435, phases: phases1, lengthBlocks: 218, obstacles: l3 },
    { id: 4, name: 'Dry Out Horizon', difficulty: 'Normal', speed: 445, phases: phases1, lengthBlocks: 228, obstacles: l4 },
    { id: 5, name: 'Base After Base', difficulty: 'Hard', speed: 455, phases: phases1, lengthBlocks: 242, obstacles: l5 },
    { id: 6, name: 'Jumper Overdrive', difficulty: 'Hard', speed: 465, phases: phases1, lengthBlocks: 254, obstacles: l6 },
    { id: 7, name: 'Hyperdrive', difficulty: 'Insane', speed: 475, phases: phases1, lengthBlocks: 270, obstacles: l7 },
    { id: 8, name: "Yulia's Crown", difficulty: 'Insane', speed: 485, phases: phases1, lengthBlocks: 292, obstacles: l8 },
  ];
}

const LEVELS = buildLevels();

const DIFF_COLORS: Record<Difficulty, string> = {
  Easy: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30',
  Normal: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/30',
  Hard: 'text-amber-300 bg-amber-500/15 border-amber-400/30',
  Insane: 'text-rose-300 bg-rose-500/15 border-rose-400/30',
};

function getPhaseForPercent(phases: ColorPhase[], percent: number): ColorPhase {
  let active = phases[0];
  for (const p of phases) {
    if (percent >= p.atPercent) active = p;
  }
  return active;
}

function drawCubeSkin(ctx: CanvasRenderingContext2D, size: number, skin: CubeSkin) {
  const half = size / 2;
  const r = size * 0.14;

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

  ctx.save();
  ctx.fillStyle = skin.secondary;
  ctx.strokeStyle = skin.secondary;

  switch (skin.id) {
    case 'classic': {
      ctx.fillRect(-half * 0.52, -half * 0.42, size * 0.18, size * 0.18);
      ctx.fillRect(half * 0.16, -half * 0.42, size * 0.18, size * 0.18);
      ctx.fillRect(-half * 0.52, half * 0.12, size * 0.52, size * 0.16);
      break;
    }
    case 'cyber': {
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
      ctx.fillRect(-half * 0.55, -half * 0.45, size * 0.22, size * 0.22);
      ctx.fillRect(half * 0.11, -half * 0.45, size * 0.22, size * 0.22);
      ctx.fillRect(-half * 0.16, -half * 0.08, size * 0.16, size * 0.24);
      ctx.fillRect(-half * 0.42, half * 0.12, size * 0.42, size * 0.22);
      break;
    }
    case 'lightning': {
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
      const s = size * 0.28;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.8);
      ctx.bezierCurveTo(-s * 1.4, -s * 0.1, -s * 0.8, -s * 1.1, 0, -s * 0.35);
      ctx.bezierCurveTo(s * 0.8, -s * 1.1, s * 1.4, -s * 0.1, 0, s * 0.8);
      ctx.fill();
      break;
    }
    case 'fire': {
      ctx.beginPath();
      ctx.moveTo(0, -half * 0.62);
      ctx.quadraticCurveTo(half * 0.55, 0, half * 0.25, half * 0.55);
      ctx.lineTo(-half * 0.25, half * 0.55);
      ctx.quadraticCurveTo(-half * 0.55, 0, 0, -half * 0.62);
      ctx.fill();
      break;
    }
    case 'ice': {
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

  // Screen-space Y physics: cube.y is top of cube, groundY is top of ground surface
  const gameRef = useRef({
    width: 360,
    height: 540,
    groundY: 416,
    cubeScreenX: 84,
    levelIdx: 0,
    worldX: 0,
    cubeY: 376, // groundY - BLOCK_SIZE
    vy: 0,
    angle: 0,
    isGrounded: true,
    holding: false,
    freshTapTimer: 0, // allows responsive orb tap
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

  const initLevelRun = useCallback(
    (lvlIdx: number, keepAttempt = false) => {
      const g = gameRef.current;
      const lvl = LEVELS[lvlIdx];
      g.levelIdx = lvlIdx;
      g.worldX = 0;
      g.cubeY = g.groundY - BLOCK_SIZE;
      g.vy = 0;
      g.angle = 0;
      g.isGrounded = true;
      g.freshTapTimer = 0;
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
    },
    [refreshAllStats]
  );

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

  const pressJump = useCallback(() => {
    const g = gameRef.current;
    if (viewRef.current !== 'playing' || g.deadTimer > 0 || g.won) return;

    g.holding = true;
    g.freshTapTimer = 0.14; // fresh tap for air jump orbs

    if (g.isGrounded) {
      g.vy = JUMP_VY;
      g.isGrounded = false;
      hapticImpact('light');
      sound.playDashJump();
    }
  }, []);

  const releaseJump = useCallback(() => {
    gameRef.current.holding = false;
  }, []);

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

  // ResizeObserver for crisp 60fps canvas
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
      const oldGroundY = g.groundY;
      g.width = w;
      g.height = h;
      g.groundY = Math.floor(h * 0.77); // lower third of screen
      g.cubeScreenX = Math.max(68, Math.floor(w * 0.22));
      // Keep cube relative offset above ground consistent on resize
      const offsetAboveGround = oldGroundY - g.cubeY;
      g.cubeY = g.groundY - Math.max(BLOCK_SIZE, offsetAboveGround);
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
      const pct = Math.min(99, Math.floor((g.worldX / (lvl.lengthBlocks * BLOCK_SIZE)) * 100));
      const prev = getNeonDashLevelStats(lvl.id);
      if (pct > prev.bestPercent) {
        saveNeonDashLevelStats(lvl.id, { ...prev, bestPercent: pct });
        refreshAllStats();
      }

      g.deadTimer = 0.5;
      const cy = g.cubeY + BLOCK_SIZE / 2;
      const sk = skinRef.current;
      for (let i = 0; i < 24; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 140 + Math.random() * 290;
        g.particles.push({
          x: g.cubeScreenX + BLOCK_SIZE / 2,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 90,
          size: 4 + Math.random() * 6,
          color: i % 2 === 0 ? sk.primary : '#FFFFFF',
          alpha: 1,
        });
      }
      hapticImpact('heavy');
      sound.playDashDeath();
    };

    const loop = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.025);
      lastTime = now;

      const g = gameRef.current;
      const lvl = LEVELS[g.levelIdx];
      const skin = skinRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');

      const totalLen = lvl.lengthBlocks * BLOCK_SIZE;
      const pct = Math.min(100, Math.floor((g.worldX / totalLen) * 100));
      const phase = getPhaseForPercent(lvl.phases, pct);

      if (g.deadTimer > 0) {
        g.deadTimer -= dt;
        if (g.deadTimer <= 0) {
          initLevelRun(g.levelIdx, true);
        }
      } else if (!g.won) {
        g.freshTapTimer = Math.max(0, g.freshTapTimer - dt);

        // 2 sub-steps per frame for rock-solid platform & spike collision
        const subSteps = 2;
        const subDt = dt / subSteps;
        let died = false;

        for (let step = 0; step < subSteps && !died; step++) {
          g.worldX += lvl.speed * subDt;
          g.groundScroll = (g.groundScroll + lvl.speed * subDt) % BLOCK_SIZE;

          const prevCubeBottom = g.cubeY + BLOCK_SIZE;
          g.vy += GRAVITY * subDt;
          g.cubeY += g.vy * subDt;

          let groundedNow = false;

          // Floor collision: bottom edge sits cleanly on groundY
          if (g.cubeY + BLOCK_SIZE >= g.groundY) {
            g.cubeY = g.groundY - BLOCK_SIZE;
            g.vy = 0;
            groundedNow = true;
          }

          const cLeft = g.worldX;
          const cRight = g.worldX + BLOCK_SIZE;
          const cTop = g.cubeY;
          const cBottom = g.cubeY + BLOCK_SIZE;

          for (const obs of g.obstacles) {
            if (obs.type === 'block') {
              const bLeft = obs.x * BLOCK_SIZE;
              const bRight = (obs.x + obs.w) * BLOCK_SIZE;
              const bTop = g.groundY - (obs.y + obs.h) * BLOCK_SIZE;
              const bBottom = g.groundY - obs.y * BLOCK_SIZE;

              if (cRight > bLeft + 3 && cLeft < bRight - 3) {
                // Land on top face
                if (prevCubeBottom <= bTop + 12 && cBottom >= bTop && g.vy >= 0) {
                  g.cubeY = bTop - BLOCK_SIZE;
                  g.vy = 0;
                  groundedNow = true;
                } else if (cBottom > bTop + 8 && cTop < bBottom - 4) {
                  // Left-wall impact -> crash!
                  died = true;
                  break;
                }
              }
            } else if (obs.type === 'spike') {
              // Central narrow rectangle hitbox (40% width, 55% height)
              const baseY = g.groundY - obs.y * BLOCK_SIZE;
              const sLeft = obs.x * BLOCK_SIZE + BLOCK_SIZE * 0.3;
              const sRight = (obs.x + 1) * BLOCK_SIZE - BLOCK_SIZE * 0.3;
              const sTop = baseY - BLOCK_SIZE * 0.55;
              const sBottom = baseY;

              if (cRight > sLeft && cLeft < sRight && cBottom > sTop && cTop < sBottom) {
                died = true;
                break;
              }
            } else if (obs.type === 'pad') {
              const baseY = g.groundY - obs.y * BLOCK_SIZE;
              const pLeft = obs.x * BLOCK_SIZE + 4;
              const pRight = (obs.x + 1) * BLOCK_SIZE - 4;
              const pTop = baseY - 11;
              const pBottom = baseY;

              if (cRight > pLeft && cLeft < pRight && cBottom >= pTop && cTop <= pBottom) {
                g.vy = PAD_VY;
                groundedNow = false;
                hapticImpact('medium');
                sound.playDashPad();
              }
            } else if (obs.type === 'orb' && !obs.used) {
              const ox = (obs.x + 0.5) * BLOCK_SIZE;
              const oy = g.groundY - (obs.y + 0.5) * BLOCK_SIZE;
              const cx = g.worldX + BLOCK_SIZE / 2;
              const cy = g.cubeY + BLOCK_SIZE / 2;
              if (Math.hypot(cx - ox, cy - oy) <= BLOCK_SIZE * 1.05 && g.freshTapTimer > 0) {
                obs.used = true;
                g.freshTapTimer = 0;
                g.vy = ORB_VY;
                groundedNow = false;
                hapticImpact('medium');
                sound.playDashOrb();

                const screenOx = g.cubeScreenX + (ox - g.worldX);
                for (let i = 0; i < 12; i++) {
                  const a = Math.random() * Math.PI * 2;
                  g.particles.push({
                    x: screenOx,
                    y: oy,
                    vx: Math.cos(a) * 160,
                    vy: Math.sin(a) * 160,
                    size: 4,
                    color: '#FACC15',
                    alpha: 1,
                  });
                }
              }
            }
          }

          if (died) break;

          g.isGrounded = groundedNow;
          if (g.isGrounded) {
            // Instant snap to nearest 90 degrees so cube slides flat
            g.angle = Math.round(g.angle / (Math.PI / 2)) * (Math.PI / 2);

            // Auto-jump on the exact landing frame if finger/key is held
            if (g.holding) {
              g.vy = JUMP_VY;
              g.isGrounded = false;
              hapticImpact('light');
              sound.playDashJump();
            }
          } else {
            g.angle += AIR_SPIN_SPEED * subDt;
          }
        }

        if (died) {
          triggerDeath();
        } else {
          setRunPercent(pct);

          // Ground sliding sparks
          if (g.isGrounded && Math.random() < 0.45) {
            g.particles.push({
              x: g.cubeScreenX + 4,
              y: g.cubeY + BLOCK_SIZE - 2,
              vx: -110 - Math.random() * 60,
              vy: -25 - Math.random() * 45,
              size: 3,
              color: skin.trail,
              alpha: 0.85,
            });
          }

          // Trail
          g.trail.push({
            x: g.cubeScreenX + BLOCK_SIZE / 2,
            y: g.cubeY + BLOCK_SIZE / 2,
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

            for (let b = 0; b < 5; b++) {
              const fx = g.width * (0.2 + Math.random() * 0.6);
              const fy = g.height * (0.18 + Math.random() * 0.4);
              for (let i = 0; i < 18; i++) {
                const a = (Math.PI * 2 * i) / 18;
                g.particles.push({
                  x: fx,
                  y: fy,
                  vx: Math.cos(a) * (100 + Math.random() * 140),
                  vy: Math.sin(a) * (100 + Math.random() * 140),
                  size: 4.5,
                  color: i % 2 === 0 ? phase.accent : '#FACC15',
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
        bgGrad.addColorStop(0, phase.bgTop);
        bgGrad.addColorStop(1, '#0F172A');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, g.width, g.height);

        // Background parallax grid lines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.lineWidth = 1;
        const bgShift = (g.worldX * 0.25) % 48;
        for (let x = -bgShift; x < g.width; x += 48) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, g.groundY);
          ctx.stroke();
        }

        // Ground surface below groundY
        ctx.fillStyle = '#070B14';
        ctx.fillRect(0, g.groundY, g.width, g.height - g.groundY);

        // Ground grid squares
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        for (let gx = -g.groundScroll; gx < g.width + BLOCK_SIZE; gx += BLOCK_SIZE) {
          ctx.beginPath();
          ctx.moveTo(gx, g.groundY);
          ctx.lineTo(gx, g.height);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(0, g.groundY + BLOCK_SIZE);
        ctx.lineTo(g.width, g.groundY + BLOCK_SIZE);
        ctx.stroke();

        // Neon top floor line
        ctx.save();
        ctx.strokeStyle = phase.accent;
        ctx.lineWidth = 3;
        ctx.shadowColor = phase.accent;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(0, g.groundY);
        ctx.lineTo(g.width, g.groundY);
        ctx.stroke();
        ctx.restore();

        const toScreenX = (wx: number) => g.cubeScreenX + (wx - g.worldX);

        // Finish Portal
        const portalX = toScreenX(totalLen);
        if (portalX > -60 && portalX < g.width + 60) {
          ctx.save();
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 4;
          ctx.shadowColor = '#FACC15';
          ctx.shadowBlur = 20;
          ctx.beginPath();
          ctx.ellipse(portalX, g.groundY - BLOCK_SIZE * 1.6, 16, BLOCK_SIZE * 1.5, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Obstacles (all anchored on top of groundY and growing upward)
        for (const obs of g.obstacles) {
          const sx = toScreenX(obs.x * BLOCK_SIZE);
          if (sx < -BLOCK_SIZE * 6 || sx > g.width + BLOCK_SIZE * 2) continue;

          if (obs.type === 'block') {
            const bw = obs.w * BLOCK_SIZE;
            const bh = obs.h * BLOCK_SIZE;
            const by = g.groundY - (obs.y + obs.h) * BLOCK_SIZE;
            ctx.save();
            ctx.fillStyle = '#0B1325';
            ctx.fillRect(sx, by, bw, bh);
            ctx.strokeStyle = phase.accent;
            ctx.lineWidth = 2;
            ctx.strokeRect(sx + 1, by + 1, bw - 2, bh - 2);
            // Inner block highlight
            ctx.strokeStyle = 'rgba(255,255,255,0.12)';
            ctx.strokeRect(sx + 5, by + 5, bw - 10, bh - 10);
            ctx.restore();
          } else if (obs.type === 'spike') {
            const baseY = g.groundY - obs.y * BLOCK_SIZE;
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(sx + 2, baseY);
            ctx.lineTo(sx + BLOCK_SIZE / 2, baseY - BLOCK_SIZE);
            ctx.lineTo(sx + BLOCK_SIZE - 2, baseY);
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
            const baseY = g.groundY - obs.y * BLOCK_SIZE;
            ctx.save();
            ctx.fillStyle = '#FACC15';
            ctx.shadowColor = '#FACC15';
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.roundRect(sx + 4, baseY - 10, BLOCK_SIZE - 8, 10, 4);
            ctx.fill();
            ctx.restore();
          } else if (obs.type === 'orb') {
            const ox = sx + BLOCK_SIZE / 2;
            const oy = g.groundY - (obs.y + 0.5) * BLOCK_SIZE;
            const pulse = 1 + 0.1 * Math.sin(now * 0.008);
            ctx.save();
            ctx.globalAlpha = obs.used ? 0.3 : 1;
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 3;
            ctx.shadowColor = '#FACC15';
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.arc(ox, oy, 14 * pulse, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
            ctx.fill();
            ctx.restore();
          }
        }

        // Trail & Cube
        if (g.deadTimer <= 0) {
          g.trail.forEach((t, idx) => {
            const sz = BLOCK_SIZE * (0.28 + (idx / g.trail.length) * 0.45);
            ctx.save();
            ctx.globalAlpha = t.alpha * 0.55;
            ctx.fillStyle = skin.trail;
            ctx.fillRect(t.x - sz / 2, t.y - sz / 2, sz, sz);
            ctx.restore();
          });

          ctx.save();
          ctx.translate(g.cubeScreenX + BLOCK_SIZE / 2, g.cubeY + BLOCK_SIZE / 2);
          ctx.rotate(g.angle);
          drawCubeSkin(ctx, BLOCK_SIZE, skin);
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
            const accent = lvl.phases[0].accent;
            return (
              <button
                key={lvl.id}
                onClick={() => startLevel(idx)}
                className="w-full text-left rounded-2xl p-3 bg-slate-900/90 border border-slate-800 hover:border-slate-600 active:scale-[0.98] transition-all flex items-center gap-3"
              >
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center font-extrabold text-base text-slate-950 shrink-0 shadow-inner"
                  style={{ backgroundColor: accent }}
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
                        style={{ width: `${st.bestPercent}%`, backgroundColor: accent }}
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
  const currentPhase = getPhaseForPercent(currentLevel.phases, runPercent);
  const hasNextLevel = selectedLevelIdx < LEVELS.length - 1;

  return (
    <div className="flex flex-col h-full w-full bg-[#0F172A] touch-none overscroll-none">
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
              style={{ width: `${runPercent}%`, backgroundColor: currentPhase.accent }}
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

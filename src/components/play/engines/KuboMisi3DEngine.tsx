import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  Check,
  Copy,
  Flag,
  Home,
  Maximize2,
  Minimize2,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  GameRunResult,
  KuboMisi3DConfig,
  KuboMisiTierKey,
} from '../../../types/play';
import { playKuboMisiSfx } from '../../../utils/playSound';

interface KuboMisi3DEngineProps {
  config: KuboMisi3DConfig;
  muted: boolean;
  onToggleMute: () => void;
  onComplete: (result: GameRunResult) => void;
  onLoadProgress?: (percent: number, stageText?: string) => void;
  onReady?: () => void;
}

type TileType = 'normal' | 'goal' | 'switch' | 'bridge' | 'fragile' | 'portal';

interface TileData {
  x: number;
  z: number;
  type: TileType;
  pair?: string;
}

interface LevelData {
  hint: string;
  start: { x: number; z: number };
  goal: { x: number; z: number };
  maxMoves?: number | null;
  tiles: TileData[];
}

interface RescueQuestion {
  subject: string;
  q: string;
  opts: string[];
  ans: number;
}

interface LivePlayerSnapshot {
  id: string;
  room: string;
  name: string;
  tier: KuboMisiTierKey;
  level: number;
  moves: number;
  time: number;
  color: string;
  pos: { x: number; z: number };
  switchOn: boolean;
  broken: string[];
  tiles: Array<{ x: number; z: number; type: TileType }>;
  updatedAt: number;
}

interface RoomScoreEntry {
  id: string;
  room: string;
  name: string;
  tier: KuboMisiTierKey;
  level: number;
  moves: number;
  time: number;
  color: string;
  points: number;
  updatedAt: number;
}

interface ResultModalState {
  kind: 'win' | 'fall' | 'out_of_moves';
  title: string;
  desc: string;
  canRescue: boolean;
  moves: number;
  timeSec: number;
}

type Direction = 'up' | 'down' | 'left' | 'right';
type ScreenMode = 'menu' | 'playing';

const PROGRESS_STORAGE_KEY = 'tata_play_kubomisi_progress_v1';
const ROOM_LIVE_STORAGE_PREFIX = 'tata_play_kubomisi_live_';
const ROOM_SCORE_STORAGE_PREFIX = 'tata_play_kubomisi_scores_';
const CHANNEL_NAME = 'tata-play-kubomisi-room';
const TILE_STEP = 1.15;

const CUBE_COLORS = [
  { name: 'Biru Langit', hex: 0x38bdf8, css: '#38bdf8' },
  { name: 'Hijau Zamrud', hex: 0x10b981, css: '#10b981' },
  { name: 'Merah Mawar', hex: 0xf43f5e, css: '#f43f5e' },
  { name: 'Kuning Emas', hex: 0xfacc15, css: '#facc15' },
  { name: 'Ungu Nebula', hex: 0xa855f7, css: '#a855f7' },
  { name: 'Putih Mutiara', hex: 0xf1f5f9, css: '#f1f5f9' },
] as const;

const TIER_META: Record<
  KuboMisiTierKey,
  {
    label: string;
    emoji: string;
    desc: string;
    bg: string;
    badgeClass: string;
    activeCardClass: string;
  }
> = {
  SD: {
    label: 'SD (Mudah)',
    emoji: '☀️',
    desc: 'Langit cerah, balok batu berlumut & belokan',
    bg: 'linear-gradient(180deg, #0ea5e9 0%, #7dd3fc 52%, #e0f2fe 100%)',
    badgeClass: 'bg-sky-500 text-white',
    activeCardClass: 'border-sky-400 bg-sky-500/20',
  },
  SMP: {
    label: 'SMP (Sedang)',
    emoji: '🌅',
    desc: 'Senja, saklar & jembatan',
    bg: 'linear-gradient(180deg, #312e81 0%, #7c3aed 38%, #f472b6 70%, #fdba74 100%)',
    badgeClass: 'bg-fuchsia-500 text-white',
    activeCardClass: 'border-fuchsia-400 bg-fuchsia-500/20',
  },
  SMA: {
    label: 'SMA (Sulit)',
    emoji: '🪐',
    desc: 'Angkasa, portal & balok rapuh',
    bg: 'radial-gradient(circle at top right, #3b0764 0%, #0f172a 50%, #020617 100%)',
    badgeClass: 'bg-indigo-500 text-white',
    activeCardClass: 'border-indigo-400 bg-indigo-500/25',
  },
};

const QUESTION_BANK: Record<KuboMisiTierKey, RescueQuestion[]> = {
  SD: [
    { subject: 'Matematika', q: 'Hasil dari 12 × 6 adalah...', opts: ['62', '72', '82', '68'], ans: 1 },
    { subject: 'Matematika', q: 'Bangun datar yang memiliki 3 sisi disebut...', opts: ['Persegi', 'Lingkaran', 'Segitiga', 'Trapesium'], ans: 2 },
    { subject: 'IPA', q: 'Hewan pemakan tumbuhan disebut...', opts: ['Karnivora', 'Herbivora', 'Omnivora', 'Insektivora'], ans: 1 },
    { subject: 'IPA', q: 'Sumber energi panas terbesar di bumi adalah...', opts: ['Bulan', 'Angin', 'Matahari', 'Bintang'], ans: 2 },
    { subject: 'IPS', q: 'Ibu kota negara Indonesia saat ini adalah...', opts: ['Bandung', 'Jakarta', 'Surabaya', 'Medan'], ans: 1 },
    { subject: 'B. Indonesia', q: 'Antonim (lawan kata) dari "panjang" adalah...', opts: ['Tinggi', 'Lebar', 'Pendek', 'Luas'], ans: 2 },
    { subject: 'B. Inggris', q: 'Bahasa Inggris dari "kucing" adalah...', opts: ['Dog', 'Bird', 'Cat', 'Fish'], ans: 2 },
    { subject: 'PPKn', q: 'Lambang sila pertama Pancasila adalah...', opts: ['Bintang', 'Rantai', 'Pohon Beringin', 'Banteng'], ans: 0 },
  ],
  SMP: [
    { subject: 'Matematika', q: 'Nilai x dari persamaan 3x + 5 = 20 adalah...', opts: ['3', '4', '5', '6'], ans: 2 },
    { subject: 'Fisika', q: 'Satuan SI untuk gaya adalah...', opts: ['Joule', 'Watt', 'Newton', 'Pascal'], ans: 2 },
    { subject: 'Biologi', q: 'Proses tumbuhan membuat makanan sendiri dengan cahaya disebut...', opts: ['Respirasi', 'Fotosintesis', 'Transpirasi', 'Adaptasi'], ans: 1 },
    { subject: 'IPS', q: 'Peristiwa Rengasdengklok terjadi menjelang...', opts: ['Sumpah Pemuda', 'Proklamasi Kemerdekaan', 'Bandung Lautan Api', 'Budi Utomo'], ans: 1 },
    { subject: 'B. Indonesia', q: 'Kalimat yang menggunakan kata kerja aktif biasanya berimbuhan...', opts: ['di-', 'ter-', 'me-', 'ke-an'], ans: 2 },
    { subject: 'B. Inggris', q: 'She ___ to school every day.', opts: ['go', 'goes', 'going', 'gone'], ans: 1 },
    { subject: 'Informatika', q: 'Urutan langkah-langkah logis untuk menyelesaikan masalah disebut...', opts: ['Algoritma', 'Hardware', 'Browser', 'Jaringan'], ans: 0 },
    { subject: 'PPKn', q: 'Semboyan negara Indonesia adalah...', opts: ['Tut Wuri Handayani', 'Bhinneka Tunggal Ika', 'Ing Ngarsa Sung Tulada', 'Bersatu Kita Teguh'], ans: 1 },
  ],
  SMA: [
    { subject: 'Matematika', q: 'Turunan pertama dari f(x) = 3x² + 4x - 5 adalah...', opts: ['6x + 4', '3x + 4', '6x - 5', 'x² + 4'], ans: 0 },
    { subject: 'Fisika', q: 'Hukum II Newton dirumuskan dengan...', opts: ['F = m / a', 'F = m × a', 'P = W / t', 'E = m × c²'], ans: 1 },
    { subject: 'Kimia', q: 'Lambang unsur kimia untuk Emas adalah...', opts: ['Ag', 'Fe', 'Au', 'Cu'], ans: 2 },
    { subject: 'Biologi', q: 'Organel sel yang berfungsi menghasilkan energi (ATP) adalah...', opts: ['Ribosom', 'Lisosom', 'Mitokondria', 'Vakuola'], ans: 2 },
    { subject: 'Ekonomi', q: 'Jika harga naik dan jumlah barang yang diminta turun, itu sesuai hukum...', opts: ['Penawaran', 'Permintaan', 'Keseimbangan', 'Produksi'], ans: 1 },
    { subject: 'Sejarah', q: 'Organisasi pergerakan nasional pertama di Indonesia yang berdiri tahun 1908 adalah...', opts: ['Sarekat Islam', 'Indische Partij', 'Budi Utomo', 'Muhammadiyah'], ans: 2 },
    { subject: 'B. Inggris', q: 'The report ___ by the team yesterday.', opts: ['is finished', 'was finished', 'will finish', 'has finish'], ans: 1 },
    { subject: 'Informatika', q: 'Struktur data dengan prinsip LIFO (Last In, First Out) adalah...', opts: ['Queue', 'Stack', 'Tree', 'Graph'], ans: 1 },
  ],
};

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const HANDCRAFTED_LEVELS: Record<KuboMisiTierKey, LevelData[]> = {
  SD: [
    {
      hint: 'Melangkahlah lurus menuju balok kuning!',
      start: { x: 0, z: 0 },
      goal: { x: 3, z: 0 },
      tiles: [
        { x: 0, z: 0, type: 'normal' },
        { x: 1, z: 0, type: 'normal' },
        { x: 2, z: 0, type: 'normal' },
        { x: 3, z: 0, type: 'goal' },
      ],
    },
    {
      hint: 'Belok dengan hati-hati mengikuti lintasan L.',
      start: { x: 0, z: 0 },
      goal: { x: 3, z: 2 },
      tiles: [
        { x: 0, z: 0, type: 'normal' },
        { x: 1, z: 0, type: 'normal' },
        { x: 2, z: 0, type: 'normal' },
        { x: 2, z: 1, type: 'normal' },
        { x: 2, z: 2, type: 'normal' },
        { x: 3, z: 2, type: 'goal' },
      ],
    },
    {
      hint: 'Lintasan zig-zag! Putar kamera jika perlu.',
      start: { x: 0, z: 0 },
      goal: { x: 4, z: 2 },
      tiles: [
        { x: 0, z: 0, type: 'normal' },
        { x: 1, z: 0, type: 'normal' },
        { x: 1, z: 1, type: 'normal' },
        { x: 1, z: 2, type: 'normal' },
        { x: 2, z: 2, type: 'normal' },
        { x: 3, z: 2, type: 'normal' },
        { x: 3, z: 1, type: 'normal' },
        { x: 4, z: 1, type: 'normal' },
        { x: 4, z: 2, type: 'goal' },
      ],
    },
    {
      hint: 'Hati-hati jalur bercabang menuju balok kuning.',
      start: { x: 0, z: 2 },
      goal: { x: 4, z: 0 },
      tiles: [
        { x: 0, z: 2, type: 'normal' },
        { x: 1, z: 2, type: 'normal' },
        { x: 2, z: 2, type: 'normal' },
        { x: 2, z: 1, type: 'normal' },
        { x: 2, z: 0, type: 'normal' },
        { x: 3, z: 0, type: 'normal' },
        { x: 4, z: 0, type: 'goal' },
        { x: 3, z: 2, type: 'normal' },
        { x: 1, z: 1, type: 'normal' },
      ],
    },
  ],
  SMP: [
    {
      hint: 'Injak tombol saklar biru untuk membuka jembatan!',
      start: { x: 0, z: 0 },
      goal: { x: 4, z: 0 },
      tiles: [
        { x: 0, z: 0, type: 'normal' },
        { x: 1, z: 0, type: 'normal' },
        { x: 1, z: 1, type: 'switch' },
        { x: 2, z: 0, type: 'bridge' },
        { x: 3, z: 0, type: 'normal' },
        { x: 4, z: 0, type: 'goal' },
      ],
    },
    {
      hint: 'Aktifkan saklar di utara lalu seberangi jembatan.',
      start: { x: 0, z: 2 },
      goal: { x: 4, z: 2 },
      tiles: [
        { x: 0, z: 2, type: 'normal' },
        { x: 1, z: 2, type: 'normal' },
        { x: 1, z: 1, type: 'normal' },
        { x: 1, z: 0, type: 'switch' },
        { x: 2, z: 2, type: 'bridge' },
        { x: 3, z: 2, type: 'bridge' },
        { x: 4, z: 2, type: 'goal' },
      ],
    },
    {
      hint: 'Jembatan terbuka setelah saklar diinjak.',
      start: { x: 0, z: 0 },
      goal: { x: 4, z: 3 },
      tiles: [
        { x: 0, z: 0, type: 'normal' },
        { x: 1, z: 0, type: 'normal' },
        { x: 2, z: 0, type: 'normal' },
        { x: 2, z: 1, type: 'normal' },
        { x: 3, z: 1, type: 'switch' },
        { x: 2, z: 2, type: 'bridge' },
        { x: 2, z: 3, type: 'normal' },
        { x: 3, z: 3, type: 'normal' },
        { x: 4, z: 3, type: 'goal' },
      ],
    },
    {
      hint: 'Perhatikan arah langkah agar efisien!',
      start: { x: 0, z: 3 },
      goal: { x: 5, z: 0 },
      tiles: [
        { x: 0, z: 3, type: 'normal' },
        { x: 1, z: 3, type: 'normal' },
        { x: 2, z: 3, type: 'normal' },
        { x: 2, z: 2, type: 'normal' },
        { x: 1, z: 2, type: 'switch' },
        { x: 3, z: 2, type: 'bridge' },
        { x: 4, z: 2, type: 'normal' },
        { x: 4, z: 1, type: 'bridge' },
        { x: 4, z: 0, type: 'normal' },
        { x: 5, z: 0, type: 'goal' },
      ],
    },
  ],
  SMA: [
    {
      hint: 'Gunakan portal ungu & hati-hati balok retak!',
      start: { x: 0, z: 0 },
      goal: { x: 5, z: 2 },
      maxMoves: 10,
      tiles: [
        { x: 0, z: 0, type: 'normal' },
        { x: 1, z: 0, type: 'fragile' },
        { x: 2, z: 0, type: 'portal', pair: 'A' },
        { x: 3, z: 2, type: 'portal', pair: 'A' },
        { x: 4, z: 2, type: 'fragile' },
        { x: 5, z: 2, type: 'goal' },
      ],
    },
    {
      hint: 'Saklar membuka jembatan setelah keluar dari portal.',
      start: { x: 0, z: 1 },
      goal: { x: 5, z: 3 },
      maxMoves: 14,
      tiles: [
        { x: 0, z: 1, type: 'normal' },
        { x: 1, z: 1, type: 'fragile' },
        { x: 1, z: 0, type: 'switch' },
        { x: 2, z: 1, type: 'portal', pair: 'A' },
        { x: 3, z: 3, type: 'portal', pair: 'A' },
        { x: 4, z: 3, type: 'bridge' },
        { x: 5, z: 3, type: 'goal' },
      ],
    },
    {
      hint: 'Balok retak langsung jatuh setelah dilewati sekali.',
      start: { x: 0, z: 0 },
      goal: { x: 5, z: 0 },
      maxMoves: 15,
      tiles: [
        { x: 0, z: 0, type: 'normal' },
        { x: 1, z: 0, type: 'fragile' },
        { x: 1, z: 1, type: 'fragile' },
        { x: 2, z: 1, type: 'normal' },
        { x: 2, z: 2, type: 'switch' },
        { x: 3, z: 1, type: 'bridge' },
        { x: 4, z: 1, type: 'fragile' },
        { x: 4, z: 0, type: 'normal' },
        { x: 5, z: 0, type: 'goal' },
      ],
    },
    {
      hint: 'Gabungan portal, balok rapuh, dan jembatan!',
      start: { x: 0, z: 2 },
      goal: { x: 6, z: 0 },
      maxMoves: 18,
      tiles: [
        { x: 0, z: 2, type: 'normal' },
        { x: 1, z: 2, type: 'fragile' },
        { x: 2, z: 2, type: 'portal', pair: 'A' },
        { x: 3, z: 0, type: 'portal', pair: 'A' },
        { x: 4, z: 0, type: 'normal' },
        { x: 4, z: 1, type: 'switch' },
        { x: 5, z: 0, type: 'bridge' },
        { x: 6, z: 0, type: 'goal' },
      ],
    },
  ],
};

function generateProceduralLevel(tier: KuboMisiTierKey, levelNum: number): LevelData {
  const tierOffset = tier === 'SD' ? 100 : tier === 'SMP' ? 2000 : 5000;
  const rand = seededRandom(tierOffset + levelNum * 97);
  const pathLen = Math.min(
    18,
    (tier === 'SD' ? 6 : tier === 'SMP' ? 7 : 8) + Math.floor(levelNum / 3)
  );

  const visited = new Set<string>(['0,0']);
  const path: Array<{ x: number; z: number }> = [{ x: 0, z: 0 }];
  const dirs = [
    { dx: 1, dz: 0 },
    { dx: 0, dz: 1 },
    { dx: 0, dz: -1 },
    { dx: -1, dz: 0 },
  ];

  let cx = 0;
  let cz = 0;
  let attempts = 0;
  while (path.length < pathLen && attempts < 200) {
    attempts += 1;
    const candidates = dirs.filter((d) => {
      const nx = cx + d.dx;
      const nz = cz + d.dz;
      if (Math.abs(nz) > 3 || nx < -1 || nx > 8) return false;
      return !visited.has(`${nx},${nz}`);
    });
    if (candidates.length === 0) break;
    const pick = candidates[Math.floor(rand() * candidates.length)];
    cx += pick.dx;
    cz += pick.dz;
    visited.add(`${cx},${cz}`);
    path.push({ x: cx, z: cz });
  }

  const tiles: TileData[] = path.map((p, i) => ({
    x: p.x,
    z: p.z,
    type: i === path.length - 1 ? 'goal' : 'normal',
  }));

  let hint = `Level ${levelNum}: Ikuti jalur menuju balok kuning.`;
  let maxMoves: number | null = null;

  if (tier === 'SMP' && path.length >= 5) {
    const swIdx = Math.max(1, Math.floor(path.length * 0.35));
    const brIdx = Math.min(path.length - 2, swIdx + 2);
    tiles[swIdx].type = 'switch';
    tiles[brIdx].type = 'bridge';
    if (brIdx + 1 < path.length - 1 && levelNum >= 12) tiles[brIdx + 1].type = 'bridge';
    hint = `Level ${levelNum}: Injak saklar biru untuk membuka jembatan!`;
  } else if (tier === 'SMA' && path.length >= 6) {
    const usePortal = levelNum % 2 === 0;
    const swIdx = Math.max(1, Math.floor(path.length * 0.3));
    const brIdx = Math.min(path.length - 2, path.length - 3);
    tiles[swIdx].type = 'switch';
    tiles[brIdx].type = 'bridge';

    for (let i = 1; i < path.length - 1; i += 1) {
      if (tiles[i].type === 'normal' && rand() < 0.35) {
        tiles[i].type = 'fragile';
      }
    }
    if (usePortal) {
      const p1 = Math.max(1, Math.floor(path.length * 0.45));
      const p2 = Math.min(path.length - 2, p1 + 2);
      if (p1 !== swIdx && p2 !== brIdx && p1 !== p2) {
        tiles[p1].type = 'portal';
        tiles[p1].pair = 'A';
        tiles[p2].type = 'portal';
        tiles[p2].pair = 'A';
      }
    }
    maxMoves = path.length + 6;
    hint = `Level ${levelNum}: Awas balok retak & batas ${maxMoves} langkah!`;
  }

  return {
    hint,
    start: { x: path[0].x, z: path[0].z },
    goal: { x: path[path.length - 1].x, z: path[path.length - 1].z },
    maxMoves,
    tiles,
  };
}

function buildLevels(): Record<KuboMisiTierKey, LevelData[]> {
  const result: Record<KuboMisiTierKey, LevelData[]> = { SD: [], SMP: [], SMA: [] };
  (['SD', 'SMP', 'SMA'] as KuboMisiTierKey[]).forEach((tier) => {
    HANDCRAFTED_LEVELS[tier].forEach((lvl) => result[tier].push(lvl));
    for (let n = 5; n <= 30; n += 1) {
      result[tier].push(generateProceduralLevel(tier, n));
    }
  });
  return result;
}

const LEVELS = buildLevels();

function keyOf(x: number, z: number): string {
  return `${x},${z}`;
}

function loadUnlockedProgress(): Record<KuboMisiTierKey, number> {
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return { SD: 1, SMP: 1, SMA: 1 };
    const parsed = JSON.parse(raw) as Partial<Record<KuboMisiTierKey, number>>;
    return {
      SD: Math.max(1, Math.min(30, Number(parsed.SD) || 1)),
      SMP: Math.max(1, Math.min(30, Number(parsed.SMP) || 1)),
      SMA: Math.max(1, Math.min(30, Number(parsed.SMA) || 1)),
    };
  } catch {
    return { SD: 1, SMP: 1, SMA: 1 };
  }
}

function saveUnlockedProgress(progress: Record<KuboMisiTierKey, number>): void {
  try {
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Abaikan jika penyimpanan diblokir
  }
}

function readRoomLivePlayers(room: string): LivePlayerSnapshot[] {
  try {
    const raw = window.localStorage.getItem(`${ROOM_LIVE_STORAGE_PREFIX}${room}`);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, LivePlayerSnapshot>;
    return Object.values(map);
  } catch {
    return [];
  }
}

function writeRoomLivePlayer(room: string, snap: LivePlayerSnapshot): void {
  try {
    const key = `${ROOM_LIVE_STORAGE_PREFIX}${room}`;
    const raw = window.localStorage.getItem(key);
    const map: Record<string, LivePlayerSnapshot> = raw ? JSON.parse(raw) : {};
    map[snap.id] = snap;
    window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // Abaikan
  }
}

function readRoomScores(room: string): RoomScoreEntry[] {
  try {
    const raw = window.localStorage.getItem(`${ROOM_SCORE_STORAGE_PREFIX}${room}`);
    if (!raw) return [];
    const list = JSON.parse(raw) as RoomScoreEntry[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeRoomScore(room: string, entry: RoomScoreEntry): void {
  try {
    const key = `${ROOM_SCORE_STORAGE_PREFIX}${room}`;
    const list = readRoomScores(room);
    const idx = list.findIndex((s) => s.id === entry.id);
    if (idx >= 0) {
      if (entry.points >= list[idx].points) list[idx] = entry;
    } else {
      list.push(entry);
    }
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Abaikan
  }
}

function disposeObjectTree(group: THREE.Object3D): void {
  const seenGeo = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();
  const seenTex = new Set<THREE.Texture>();
  const disposeTex = (tex: unknown) => {
    if (tex instanceof THREE.Texture && !seenTex.has(tex)) {
      seenTex.add(tex);
      tex.dispose();
    }
  };
  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.userData?.sharedGeo !== true && mesh.geometry && !seenGeo.has(mesh.geometry)) {
      seenGeo.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    if (mesh.userData?.sharedMat !== true && mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (m.userData?.shared !== true && !seenMat.has(m)) {
          seenMat.add(m);
          const std = m as THREE.MeshStandardMaterial;
          disposeTex(std.map);
          disposeTex(std.bumpMap);
          disposeTex(std.roughnessMap);
          m.dispose();
        }
      });
    }
  });
}

function drawJaggedCrack(
  ctx: CanvasRenderingContext2D,
  rand: () => number,
  startX: number,
  startY: number,
  angle: number,
  segments: number,
  stepLen: number,
  width: number
): void {
  let x = startX;
  let y = startY;
  let dir = angle;

  ctx.beginPath();
  ctx.moveTo(x, y);

  const pts: Array<{ x: number; y: number }> = [{ x, y }];
  for (let i = 0; i < segments; i += 1) {
    dir += (rand() - 0.5) * 1.15;
    x += Math.cos(dir) * (stepLen * (0.7 + rand() * 0.6));
    y += Math.sin(dir) * (stepLen * (0.7 + rand() * 0.6));
    pts.push({ x, y });
    ctx.lineTo(x, y);
  }

  // Painted relief highlight rim so sunlight appears to catch crack edges without bumpMap shaders
  ctx.strokeStyle = 'rgba(155, 172, 202, 0.44)';
  ctx.lineWidth = width + 3.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Deep crevice line
  ctx.strokeStyle = '#151b26';
  ctx.lineWidth = width;
  ctx.stroke();

  // Inner crisp shadow core
  ctx.strokeStyle = 'rgba(8, 12, 20, 0.94)';
  ctx.lineWidth = Math.max(1, width * 0.5);
  ctx.stroke();

  // Occasional branching hairline crack
  if (pts.length >= 3 && rand() > 0.25) {
    const fork = pts[Math.floor(pts.length * 0.45)];
    const branchDir = dir + (rand() > 0.5 ? 0.95 : -0.95);
    let bx = fork.x;
    let by = fork.y;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    for (let j = 0; j < 2; j += 1) {
      bx += Math.cos(branchDir + (rand() - 0.5) * 0.6) * (stepLen * 0.65);
      by += Math.sin(branchDir + (rand() - 0.5) * 0.6) * (stepLen * 0.65);
      ctx.lineTo(bx, by);
    }
    ctx.strokeStyle = 'rgba(148, 163, 194, 0.28)';
    ctx.lineWidth = Math.max(2.2, width * 0.95);
    ctx.stroke();
    ctx.strokeStyle = '#18202f';
    ctx.lineWidth = Math.max(1.2, width * 0.55);
    ctx.stroke();
  }
}

function drawMossPatch(
  ctx: CanvasRenderingContext2D,
  rand: () => number,
  cx: number,
  cy: number,
  radius: number
): void {
  const blobs = 5 + Math.floor(rand() * 5);
  // Subtle contact shadow beneath moss cluster
  ctx.fillStyle = 'rgba(12, 22, 16, 0.34)';
  ctx.beginPath();
  ctx.arc(cx + 2, cy + 3, radius * 0.92, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < blobs; i += 1) {
    const ox = (rand() - 0.5) * radius * 1.15;
    const oy = (rand() - 0.5) * radius * 1.15;
    const r = radius * (0.28 + rand() * 0.42);
    const shade = rand();
    ctx.fillStyle =
      shade < 0.35
        ? 'rgba(54, 110, 38, 0.94)'
        : shade < 0.75
          ? 'rgba(84, 158, 48, 0.92)'
          : 'rgba(132, 204, 22, 0.88)';
    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function createStoneFaceMaterial(
  seed: number,
  isTop: boolean,
  maxAnisotropy: number
): THREE.MeshStandardMaterial {
  const size = 256;
  const rand = seededRandom(seed);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const grad = isTop
      ? ctx.createLinearGradient(0, 0, size, size)
      : ctx.createLinearGradient(0, 0, 0, size);
    if (isTop) {
      grad.addColorStop(0, '#5e6982');
      grad.addColorStop(0.55, '#475066');
      grad.addColorStop(1, '#343c4f');
    } else {
      grad.addColorStop(0, '#515c74');
      grad.addColorStop(0.42, '#3b4356');
      grad.addColorStop(1, '#252c3b');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Chiseled subtle rock facets / weathered blotches
    for (let i = 0; i < 42; i += 1) {
      const px = rand() * size;
      const py = rand() * size;
      const rx = 14 + rand() * 38;
      const ry = 10 + rand() * 26;
      const light = rand() > 0.5;
      ctx.fillStyle = light
        ? `rgba(160, 176, 206, ${0.06 + rand() * 0.09})`
        : `rgba(17, 23, 35, ${0.09 + rand() * 0.11})`;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine stone grain speckles
    for (let i = 0; i < 520; i += 1) {
      const gx = rand() * size;
      const gy = rand() * size;
      const gs = 1 + rand() * 2.5;
      const bright = rand() > 0.48;
      ctx.fillStyle = bright
        ? `rgba(218, 226, 244, ${0.06 + rand() * 0.12})`
        : `rgba(13, 17, 27, ${0.14 + rand() * 0.19})`;
      ctx.fillRect(gx, gy, gs, gs);
    }

    // Soft chiseled bevel frame along block edges
    ctx.strokeStyle = 'rgba(18, 24, 36, 0.62)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, size - 10, size - 10);
    ctx.strokeStyle = 'rgba(176, 190, 218, 0.34)';
    ctx.lineWidth = 3;
    ctx.strokeRect(11, 11, size - 22, size - 22);

    // Jagged cracks (top has 2-3 clear cracks; side has 1-2 cracks)
    const crackCount = isTop ? 2 + Math.floor(rand() * 2) : 1 + Math.floor(rand() * 2);
    for (let c = 0; c < crackCount; c += 1) {
      if (isTop) {
        const edge = Math.floor(rand() * 4);
        const sx =
          edge === 0 ? rand() * size : edge === 1 ? size - 6 : edge === 2 ? rand() * size : 6;
        const sy =
          edge === 0 ? 6 : edge === 1 ? rand() * size : edge === 2 ? size - 6 : rand() * size;
        const baseAngle =
          edge === 0
            ? Math.PI / 2
            : edge === 1
              ? Math.PI
              : edge === 2
                ? -Math.PI / 2
                : 0;
        drawJaggedCrack(
          ctx,
          rand,
          sx,
          sy,
          baseAngle + (rand() - 0.5) * 0.7,
          4 + Math.floor(rand() * 2),
          28,
          2.8 + rand() * 1.4
        );
      } else {
        const sx = 28 + rand() * (size - 56);
        const sy = rand() > 0.35 ? 6 : 22 + rand() * 50;
        drawJaggedCrack(
          ctx,
          rand,
          sx,
          sy,
          Math.PI / 2 + (rand() - 0.5) * 0.65,
          3 + Math.floor(rand() * 2),
          26,
          2.6 + rand() * 1.3
        );
      }
    }

    // Lush moss patches concentrated around corners & top rims
    if (isTop) {
      const cornerPts: Array<[number, number]> = [
        [24, 24],
        [size - 24, 24],
        [24, size - 24],
        [size - 24, size - 24],
        [size * 0.5, 16],
        [16, size * 0.5],
        [size - 16, size * 0.5],
        [size * 0.5, size - 16],
      ];
      const patchCount = 2 + Math.floor(rand() * 3);
      for (let m = 0; m < patchCount; m += 1) {
        const pt = cornerPts[Math.floor(rand() * cornerPts.length)];
        drawMossPatch(ctx, rand, pt[0], pt[1], 18 + rand() * 16);
      }
    } else {
      const sideMossCount = 1 + Math.floor(rand() * 3);
      for (let m = 0; m < sideMossCount; m += 1) {
        const mx = 24 + rand() * (size - 48);
        drawMossPatch(ctx, rand, mx, 18 + rand() * 20, 14 + rand() * 14);
      }
    }
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = Math.max(1, Math.min(4, maxAnisotropy || 1));

  const mat = new THREE.MeshStandardMaterial({
    map,
    roughness: 0.86,
    metalness: 0.06,
  });
  mat.userData.shared = true;
  return mat;
}

interface StoneAssetPool {
  blockGeo: THREE.BoxGeometry;
  skirtGeo: THREE.BoxGeometry;
  puffGeo: THREE.DodecahedronGeometry;
  bladeGeo: THREE.ConeGeometry;
  topMats: THREE.MeshStandardMaterial[];
  sideMats: THREE.MeshStandardMaterial[];
  bottomMat: THREE.MeshStandardMaterial;
  skirtMat: THREE.MeshStandardMaterial;
  mossMats: THREE.MeshStandardMaterial[];
  bladeMats: THREE.MeshStandardMaterial[];
}

function createStoneAssetPool(maxAnisotropy: number): StoneAssetPool {
  const h = 0.42;
  const topMats = [101, 207, 313, 419].map((seed) =>
    createStoneFaceMaterial(seed, true, maxAnisotropy)
  );
  const sideMats = [521, 631, 743, 857].map((seed) =>
    createStoneFaceMaterial(seed, false, maxAnisotropy)
  );

  const bottomMat = new THREE.MeshStandardMaterial({
    color: 0x1f2533,
    roughness: 0.92,
    metalness: 0.05,
  });
  bottomMat.userData.shared = true;

  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x1f2534,
    roughness: 0.9,
    flatShading: true,
  });
  skirtMat.userData.shared = true;

  const mossMats = [0x3f8f2d, 0x56b23a, 0x7acc35].map((color) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true });
    m.userData.shared = true;
    return m;
  });

  const bladeMats = [0x65b832, 0x84cc16].map((color) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true });
    m.userData.shared = true;
    return m;
  });

  return {
    blockGeo: new THREE.BoxGeometry(1.0, h, 1.0),
    skirtGeo: new THREE.BoxGeometry(0.92, 0.14, 0.92),
    puffGeo: new THREE.DodecahedronGeometry(0.065, 0),
    bladeGeo: new THREE.ConeGeometry(0.022, 0.12, 4),
    topMats,
    sideMats,
    bottomMat,
    skirtMat,
    mossMats,
    bladeMats,
  };
}

function disposeStoneAssetPool(pool: StoneAssetPool): void {
  pool.blockGeo.dispose();
  pool.skirtGeo.dispose();
  pool.puffGeo.dispose();
  pool.bladeGeo.dispose();
  const allMats = [
    ...pool.topMats,
    ...pool.sideMats,
    pool.bottomMat,
    pool.skirtMat,
    ...pool.mossMats,
    ...pool.bladeMats,
  ];
  allMats.forEach((m) => {
    m.map?.dispose();
    m.dispose();
  });
}

function buildMossyStoneTileMesh(
  tile: TileData,
  levelIndex: number,
  h: number,
  pool: StoneAssetPool,
  castShadow: boolean
): THREE.Mesh {
  const baseSeed = (levelIndex + 1) * 1319 + (tile.x + 17) * 97 + (tile.z + 23) * 193;
  const rand = seededRandom(baseSeed);

  const topMat = pool.topMats[Math.floor(rand() * pool.topMats.length)];
  const sideA = pool.sideMats[Math.floor(rand() * pool.sideMats.length)];
  const sideB = pool.sideMats[Math.floor(rand() * pool.sideMats.length)];

  // BoxGeometry material order: +X, -X, +Y (top), -Y (bottom), +Z, -Z
  const materials = [sideA, sideB, topMat, pool.bottomMat, sideB, sideA];
  const mesh = new THREE.Mesh(pool.blockGeo, materials);
  mesh.userData.sharedGeo = true;
  mesh.userData.sharedMat = true;

  // Subtle recessed darker stone base skirt to accentuate carved block silhouette
  const skirt = new THREE.Mesh(pool.skirtGeo, pool.skirtMat);
  skirt.userData.sharedGeo = true;
  skirt.userData.sharedMat = true;
  skirt.position.set(0, -h / 2 - 0.05, 0);
  skirt.castShadow = castShadow;
  skirt.receiveShadow = castShadow;
  mesh.add(skirt);

  // 3D moss cushions & miniature grass tufts around outer corners/edges (keeping center clear for cube)
  const cornerSpots: Array<[number, number]> = [
    [-0.39, -0.39],
    [0.39, -0.39],
    [-0.39, 0.39],
    [0.39, 0.39],
    [-0.43, 0],
    [0.43, 0],
    [0, -0.43],
    [0, 0.43],
  ];

  for (let i = cornerSpots.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [cornerSpots[i], cornerSpots[j]] = [cornerSpots[j], cornerSpots[i]];
  }

  const cushionCount = 1 + Math.floor(rand() * 3);
  for (let i = 0; i < cushionCount; i += 1) {
    const [sx, sz] = cornerSpots[i];
    const cluster = new THREE.Group();
    cluster.position.set(sx, h / 2, sz);

    const puffs = 2 + Math.floor(rand() * 2);
    for (let p = 0; p < puffs; p += 1) {
      const s = 0.72 + rand() * 0.62;
      const puffMat = pool.mossMats[Math.floor(rand() * pool.mossMats.length)];
      const puff = new THREE.Mesh(pool.puffGeo, puffMat);
      puff.userData.sharedGeo = true;
      puff.userData.sharedMat = true;
      puff.scale.set(1.25 * s, 0.55 * s, 1.15 * s);
      puff.position.set((rand() - 0.5) * 0.12, 0.018 * s, (rand() - 0.5) * 0.12);
      puff.castShadow = castShadow;
      puff.receiveShadow = castShadow;
      cluster.add(puff);
    }

    if (rand() > 0.35) {
      const bladeCount = 1 + Math.floor(rand() * 2);
      for (let b = 0; b < bladeCount; b += 1) {
        const bs = 0.75 + rand() * 0.65;
        const bladeMat = pool.bladeMats[Math.floor(rand() * pool.bladeMats.length)];
        const blade = new THREE.Mesh(pool.bladeGeo, bladeMat);
        blade.userData.sharedGeo = true;
        blade.userData.sharedMat = true;
        blade.scale.set(1, bs, 1);
        blade.position.set((rand() - 0.5) * 0.1, 0.058 * bs, (rand() - 0.5) * 0.1);
        blade.rotation.set((rand() - 0.5) * 0.32, rand() * Math.PI, (rand() - 0.5) * 0.32);
        blade.castShadow = castShadow;
        cluster.add(blade);
      }
    }

    mesh.add(cluster);
  }

  return mesh;
}

function TeacherMiniBoard({ player }: { player: LivePlayerSnapshot }) {
  const tiles = player.tiles || [];
  if (tiles.length === 0) {
    return <div className="text-[11px] text-slate-400">Menunggu papan...</div>;
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  tiles.forEach((t) => {
    minX = Math.min(minX, t.x);
    maxX = Math.max(maxX, t.x);
    minZ = Math.min(minZ, t.z);
    maxZ = Math.max(maxZ, t.z);
  });
  const cols = Math.max(1, maxX - minX + 1);
  const brokenSet = new Set(player.broken || []);

  const cells: Array<{ key: string; bg: string; isPlayer: boolean }> = [];
  for (let z = minZ; z <= maxZ; z += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const t = tiles.find((it) => it.x === x && it.z === z);
      const isPlayer = player.pos && player.pos.x === x && player.pos.z === z;
      let bg = 'bg-transparent';
      if (t) {
        if (t.type === 'goal') bg = 'bg-yellow-400';
        else if (t.type === 'switch') bg = 'bg-blue-500';
        else if (t.type === 'bridge') {
          bg = player.switchOn
            ? 'bg-sky-400'
            : 'bg-slate-700/40 border border-dashed border-sky-400/50';
        } else if (t.type === 'fragile') {
          bg = brokenSet.has(`${x},${z}`) ? 'bg-rose-950/30' : 'bg-orange-400';
        } else if (t.type === 'portal') bg = 'bg-purple-500';
        else bg = player.tier === 'SD' ? 'bg-slate-700 border border-emerald-500/45' : 'bg-slate-200/85';
      }
      cells.push({ key: `${x},${z}`, bg, isPlayer });
    }
  }

  return (
    <div
      className="grid gap-1 p-2 rounded-xl bg-slate-950/80 border border-white/10"
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        maxHeight: 130,
      }}
    >
      {cells.map((cell) => (
        <div
          key={cell.key}
          className={`aspect-square rounded-[4px] ${cell.bg} flex items-center justify-center`}
        >
          {cell.isPlayer && (
            <div
              className="w-3/4 h-3/4 rounded-[3px] border border-slate-900 shadow"
              style={{ background: player.color || '#38bdf8' }}
            />
          )}
        </div>
      ))}
    </div>
  );
}

interface AnimationState {
  type: 'hop' | 'fall';
  start: number;
  dur: number;
  fromX: number;
  fromZ: number;
  toX: number;
  toZ: number;
  onDone: () => void;
}

interface ThreeRuntime {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  ambientLight: THREE.AmbientLight;
  dirLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  boardGroup: THREE.Group;
  decorGroup: THREE.Group;
  starPoints: THREE.Points;
  starMat: THREE.PointsMaterial;
  playerMesh: THREE.Group;
  playerBodyMat: THREE.MeshStandardMaterial;
  playerVisualGroup: THREE.Group;
  playerEyes: THREE.Group[];
  playerArms: THREE.Mesh[];
  playerSprout: THREE.Group;
  nextBlinkAt: number;
  cloudMeshes: THREE.Group[];
  floatingIslands: THREE.Mesh[];
  planetRingMesh: THREE.Mesh | null;
  goalCrystal: THREE.Mesh | null;
  tileMeshes: Map<string, { mesh: THREE.Mesh; tile: TileData }>;
  boardCenter: { x: number; z: number };
  camAngle: number;
  camPitch: number;
  animState: AnimationState | null;
  rafId: number | null;
  isSoftwareGl: boolean;
  stonePool: StoneAssetPool;
}

export function KuboMisi3DEngine({
  config,
  muted,
  onToggleMute,
  onComplete,
  onLoadProgress,
  onReady,
}: KuboMisi3DEngineProps) {
  const initialTier: KuboMisiTierKey = config.defaultTier ?? 'SD';

  const [screen, setScreen] = useState<ScreenMode>('menu');
  const [tier, setTier] = useState<KuboMisiTierKey>(initialTier);
  const [unlocked, setUnlocked] = useState<Record<KuboMisiTierKey, number>>(loadUnlockedProgress);
  const [levelIndex, setLevelIndex] = useState(0);
  const [selectedLevelNum, setSelectedLevelNum] = useState<number>(() => {
    const p = loadUnlockedProgress();
    return p[initialTier] || 1;
  });
  const [cubeColorIdx, setCubeColorIdx] = useState(0);
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState('');

  // HUD state
  const [moves, setMoves] = useState(0);
  const [timeSec, setTimeSec] = useState(0);
  const [currentHint, setCurrentHint] = useState('');
  const [currentMaxMoves, setCurrentMaxMoves] = useState<number | null>(null);

  // Modals & notifications
  const [resultModal, setResultModal] = useState<ResultModalState | null>(null);
  const [quizItem, setQuizItem] = useState<RescueQuestion | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [quizLocked, setQuizLocked] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Teacher mode
  const [teacherOpen, setTeacherOpen] = useState(false);
  const [teacherRoom, setTeacherRoom] = useState('');
  const [teacherPlayers, setTeacherPlayers] = useState<LivePlayerSnapshot[]>([]);
  const [teacherScores, setTeacherScores] = useState<RoomScoreEntry[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);

  // Session aggregates for Tata Play Leaderboard
  const sessionStartRef = useRef<number>(Date.now());
  const totalLevelsWonRef = useRef<number>(0);
  const totalSessionScoreRef = useRef<number>(0);
  const rescueSuccessRef = useRef<number>(0);
  const rescueTotalRef = useRef<number>(0);
  const playerIdRef = useRef<string>(
    `km-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`
  );

  // Mutable gameplay refs for smooth 60fps Three.js callbacks
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && wrapperRef.current?.requestFullscreen) {
        await wrapperRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Abaikan jika browser iframe menolak fullscreen
    }
  }, []);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const threeRef = useRef<ThreeRuntime | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const quizTimeoutRef = useRef<number | null>(null);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const tierRef = useRef(tier);
  tierRef.current = tier;
  const levelIndexRef = useRef(levelIndex);
  levelIndexRef.current = levelIndex;
  const cubeColorIdxRef = useRef(cubeColorIdx);
  cubeColorIdxRef.current = cubeColorIdx;
  const playerNameRef = useRef(playerName);
  playerNameRef.current = playerName;
  const roomCodeRef = useRef(roomCode);
  roomCodeRef.current = roomCode;
  const unlockedRef = useRef(unlocked);
  unlockedRef.current = unlocked;
  const teacherOpenRef = useRef(teacherOpen);
  teacherOpenRef.current = teacherOpen;
  const teacherRoomRef = useRef(teacherRoom);
  teacherRoomRef.current = teacherRoom;

  const isPlayingRef = useRef(false);
  const isAnimatingRef = useRef(false);
  const switchOnRef = useRef(false);
  const brokenSetRef = useRef<Set<string>>(new Set());
  const playerPosRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const lastSafePosRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const movesRef = useRef(0);
  const timeSecRef = useRef(0);
  const currentLevelRef = useRef<LevelData | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const syncPlayerState = useCallback(() => {
    const room = roomCodeRef.current.trim().toUpperCase();
    const lvl = currentLevelRef.current;
    if (!room || !lvl) return;

    const payload: LivePlayerSnapshot = {
      id: playerIdRef.current,
      room,
      name: playerNameRef.current.trim() || 'Siswa',
      tier: tierRef.current,
      level: levelIndexRef.current + 1,
      moves: movesRef.current,
      time: timeSecRef.current,
      color: CUBE_COLORS[cubeColorIdxRef.current].css,
      pos: { ...playerPosRef.current },
      switchOn: switchOnRef.current,
      broken: Array.from(brokenSetRef.current),
      tiles: lvl.tiles.map((t) => ({ x: t.x, z: t.z, type: t.type })),
      updatedAt: Date.now(),
    };

    writeRoomLivePlayer(room, payload);
    try {
      channelRef.current?.postMessage({ type: 'live', payload });
    } catch {
      // Abaikan
    }
  }, []);

  const submitRoomScore = useCallback((won: boolean) => {
    if (!won) return;
    const points = Math.max(10, 150 - movesRef.current * 4 - timeSecRef.current);
    totalLevelsWonRef.current += 1;
    totalSessionScoreRef.current += points;

    const room = roomCodeRef.current.trim().toUpperCase();
    if (!room) return;

    const entry: RoomScoreEntry = {
      id: `${playerIdRef.current}_${tierRef.current}_${levelIndexRef.current}`,
      room,
      name: playerNameRef.current.trim() || 'Siswa',
      tier: tierRef.current,
      level: levelIndexRef.current + 1,
      moves: movesRef.current,
      time: timeSecRef.current,
      color: CUBE_COLORS[cubeColorIdxRef.current].css,
      points,
      updatedAt: Date.now(),
    };

    writeRoomScore(room, entry);
    try {
      channelRef.current?.postMessage({ type: 'score', payload: entry });
    } catch {
      // Abaikan
    }
  }, []);

  const applyTheme = useCallback((targetTier: KuboMisiTierKey) => {
    const rt = threeRef.current;
    if (!rt) return;

    disposeObjectTree(rt.decorGroup);
    while (rt.decorGroup.children.length > 0) {
      rt.decorGroup.remove(rt.decorGroup.children[0]);
    }
    rt.cloudMeshes = [];
    rt.floatingIslands = [];
    rt.planetRingMesh = null;

    if (targetTier === 'SD') {
      rt.ambientLight.color.setHex(0xffffff);
      rt.ambientLight.intensity = 0.85;
      rt.dirLight.color.setHex(0xfffbeb);
      rt.dirLight.intensity = 1.0;
      rt.rimLight.color.setHex(0x38bdf8);
      rt.rimLight.intensity = 0.35;
      rt.starMat.opacity = 0;

      const sun = new THREE.Mesh(
        new THREE.SphereGeometry(2.3, 24, 24),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      sun.position.set(-14, 11, -18);
      rt.decorGroup.add(sun);

      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.9,
        flatShading: true,
      });
      for (let i = 0; i < 8; i += 1) {
        const cloud = new THREE.Group();
        for (let p = 0; p < 3; p += 1) {
          const puff = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.9 + (p === 1 ? 0.35 : 0), 0),
            cloudMat
          );
          puff.position.set((p - 1) * 1.1, p === 1 ? 0.25 : 0, (p % 2) * 0.2);
          cloud.add(puff);
        }
        cloud.position.set(
          (i - 3.5) * 6.5,
          -2.5 + (i % 3) * 3.6,
          -12 - (i % 4) * 3.2
        );
        cloud.userData = {
          speed: 0.004 + (i % 3) * 0.002,
          baseY: cloud.position.y,
          phase: i * 1.1,
        };
        rt.decorGroup.add(cloud);
        rt.cloudMeshes.push(cloud);
      }
    } else if (targetTier === 'SMP') {
      rt.ambientLight.color.setHex(0xfde68a);
      rt.ambientLight.intensity = 0.72;
      rt.dirLight.color.setHex(0xfdba74);
      rt.dirLight.intensity = 0.98;
      rt.rimLight.color.setHex(0xc084fc);
      rt.rimLight.intensity = 0.45;
      rt.starMat.opacity = 0.3;

      const sunset = new THREE.Mesh(
        new THREE.SphereGeometry(3.1, 24, 24),
        new THREE.MeshBasicMaterial({ color: 0xfed7aa })
      );
      sunset.position.set(12, 4.5, -20);
      rt.decorGroup.add(sunset);

      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xfbcfe8,
        roughness: 0.9,
        flatShading: true,
      });
      for (let i = 0; i < 7; i += 1) {
        const cloud = new THREE.Group();
        for (let p = 0; p < 3; p += 1) {
          const puff = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.95 + (p === 1 ? 0.3 : 0), 0),
            cloudMat
          );
          puff.position.set((p - 1) * 1.2, p === 1 ? 0.25 : 0, 0);
          cloud.add(puff);
        }
        cloud.position.set((i - 3) * 7, -1.8 + (i % 3) * 3.2, -13 - (i % 3) * 4);
        cloud.userData = {
          speed: 0.003 + (i % 2) * 0.002,
          baseY: cloud.position.y,
          phase: i * 1.4,
        };
        rt.decorGroup.add(cloud);
        rt.cloudMeshes.push(cloud);
      }
    } else {
      rt.ambientLight.color.setHex(0xcbd5e1);
      rt.ambientLight.intensity = 0.65;
      rt.dirLight.color.setHex(0xe0f2fe);
      rt.dirLight.intensity = 0.92;
      rt.rimLight.color.setHex(0xa855f7);
      rt.rimLight.intensity = 0.55;
      rt.starMat.opacity = 0.88;

      const planetGroup = new THREE.Group();
      planetGroup.position.set(-13, 7, -20);
      const planet = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 24, 24),
        new THREE.MeshStandardMaterial({
          color: 0x6366f1,
          emissive: 0x312e81,
          emissiveIntensity: 0.35,
          roughness: 0.6,
        })
      );
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(4.1, 0.22, 8, 48),
        new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.68 })
      );
      ring.rotation.x = Math.PI / 2.6;
      ring.rotation.y = 0.3;
      planetGroup.add(planet);
      planetGroup.add(ring);
      rt.decorGroup.add(planetGroup);
      rt.planetRingMesh = ring;
    }

    const islandColor =
      targetTier === 'SD' ? 0xbae6fd : targetTier === 'SMP' ? 0x6d28d9 : 0x1e293b;
    const islandMat = new THREE.MeshStandardMaterial({
      color: islandColor,
      roughness: 0.7,
      flatShading: true,
    });
    const coords: Array<[number, number, number]> = [
      [-8, -5.5, -7],
      [9, -6.2, -6],
      [-7.5, -4.8, 7.5],
      [8.5, -5.8, 6.5],
      [0, -7.2, -10],
    ];
    coords.forEach(([ix, iy, iz], idx) => {
      const s = 0.9 + (idx % 3) * 0.45;
      const island = new THREE.Mesh(new THREE.BoxGeometry(s, s * 1.9, s), islandMat);
      island.position.set(ix, iy, iz);
      island.userData = { baseY: iy, phase: idx * 1.3 };
      rt.decorGroup.add(island);
      rt.floatingIslands.push(island);
    });
  }, []);

  const updateTileVisuals = useCallback(() => {
    const rt = threeRef.current;
    const lvl = currentLevelRef.current;
    if (!rt || !lvl) return;

    lvl.tiles.forEach((t) => {
      const entry = rt.tileMeshes.get(keyOf(t.x, t.z));
      if (!entry) return;
      if (t.type === 'bridge') {
        entry.mesh.visible = switchOnRef.current;
      }
      if (t.type === 'fragile') {
        entry.mesh.visible = !brokenSetRef.current.has(keyOf(t.x, t.z));
      }
    });
  }, []);

  const stopTimer = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);

  const loadLevel = useCallback(
    (targetTier: KuboMisiTierKey, idx: number) => {
      const rt = threeRef.current;
      if (!rt) return;

      stopTimer();
      disposeObjectTree(rt.boardGroup);
      while (rt.boardGroup.children.length > 0) {
        rt.boardGroup.remove(rt.boardGroup.children[0]);
      }
      rt.tileMeshes.clear();
      rt.goalCrystal = null;
      rt.animState = null;

      applyTheme(targetTier);

      const safeIdx = Math.max(0, Math.min(29, idx));
      const lvl = LEVELS[targetTier][safeIdx];

      tierRef.current = targetTier;
      levelIndexRef.current = safeIdx;
      currentLevelRef.current = lvl;
      movesRef.current = 0;
      timeSecRef.current = 0;
      switchOnRef.current = false;
      brokenSetRef.current = new Set();
      playerPosRef.current = { ...lvl.start };
      lastSafePosRef.current = { ...lvl.start };
      isAnimatingRef.current = false;
      isPlayingRef.current = true;

      setTier(targetTier);
      setLevelIndex(safeIdx);
      setMoves(0);
      setTimeSec(0);
      setCurrentHint(lvl.hint);
      setCurrentMaxMoves(lvl.maxMoves ?? null);
      setResultModal(null);
      setQuizItem(null);
      setQuizFeedback(null);
      setQuizLocked(false);

      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      lvl.tiles.forEach((t) => {
        minX = Math.min(minX, t.x);
        maxX = Math.max(maxX, t.x);
        minZ = Math.min(minZ, t.z);
        maxZ = Math.max(maxZ, t.z);
      });
      rt.boardCenter = {
        x: ((minX + maxX) / 2) * TILE_STEP,
        z: ((minZ + maxZ) / 2) * TILE_STEP,
      };

      lvl.tiles.forEach((t) => {
        const h = t.type === 'bridge' ? 0.22 : 0.42;
        let mesh: THREE.Mesh;

        if (targetTier === 'SD' && t.type === 'normal') {
          mesh = buildMossyStoneTileMesh(t, safeIdx, h, rt.stonePool, !rt.isSoftwareGl);
        } else {
          let color = targetTier === 'SD' ? 0x3b4356 : 0xf8fafc;
          if (t.type === 'goal') color = 0xfacc15;
          else if (t.type === 'switch') color = 0x3b82f6;
          else if (t.type === 'bridge') color = 0x60a5fa;
          else if (t.type === 'fragile') color = 0xfb923c;
          else if (t.type === 'portal') color = 0xa855f7;

          mesh = new THREE.Mesh(
            new THREE.BoxGeometry(1.0, h, 1.0),
            new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.08 })
          );
        }

        mesh.position.set(t.x * TILE_STEP, -h / 2, t.z * TILE_STEP);
        mesh.castShadow = !rt.isSoftwareGl;
        mesh.receiveShadow = !rt.isSoftwareGl;
        rt.boardGroup.add(mesh);
        rt.tileMeshes.set(keyOf(t.x, t.z), { mesh, tile: t });

        if (t.type === 'goal') {
          const crystal = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.28, 0),
            new THREE.MeshStandardMaterial({
              color: 0xfde047,
              emissive: 0xeab308,
              emissiveIntensity: 0.55,
              roughness: 0.15,
            })
          );
          crystal.position.set(t.x * TILE_STEP, 0.85, t.z * TILE_STEP);
          rt.boardGroup.add(crystal);
          rt.goalCrystal = crystal;
        }
        if (t.type === 'portal') {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.32, 0.05, 8, 24),
            new THREE.MeshBasicMaterial({ color: 0xe879f9 })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.set(t.x * TILE_STEP, 0.08, t.z * TILE_STEP);
          rt.boardGroup.add(ring);
        }
        if (t.type === 'switch') {
          const pad = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.32, 0.12, 16),
            new THREE.MeshStandardMaterial({
              color: 0x0ea5e9,
              emissive: 0x0284c7,
              emissiveIntensity: 0.35,
            })
          );
          pad.position.set(t.x * TILE_STEP, 0.06, t.z * TILE_STEP);
          rt.boardGroup.add(pad);
        }
      });

      rt.playerBodyMat.color.setHex(CUBE_COLORS[cubeColorIdxRef.current].hex);
      rt.playerMesh.position.set(lvl.start.x * TILE_STEP, 0.36, lvl.start.z * TILE_STEP);
      rt.playerMesh.rotation.set(0, 0, 0);
      updateTileVisuals();

      timerIntervalRef.current = window.setInterval(() => {
        if (!isPlayingRef.current) return;
        timeSecRef.current += 1;
        setTimeSec(timeSecRef.current);
      }, 1000);

      syncPlayerState();
    },
    [applyTheme, stopTimer, syncPlayerState, updateTileVisuals]
  );

  const handleWin = useCallback(() => {
    isPlayingRef.current = false;
    stopTimer();
    playKuboMisiSfx('win', mutedRef.current);
    submitRoomScore(true);

    const activeTier = tierRef.current;
    const activeIdx = levelIndexRef.current;
    const prevOpen = unlockedRef.current[activeTier] || 1;
    if (activeIdx + 2 > prevOpen && prevOpen < 30) {
      const nextProgress = { ...unlockedRef.current, [activeTier]: activeIdx + 2 };
      unlockedRef.current = nextProgress;
      setUnlocked(nextProgress);
      saveUnlockedProgress(nextProgress);
    }

    setResultModal({
      kind: 'win',
      title: `Level ${activeIdx + 1} Selesai!`,
      desc:
        activeIdx < 29
          ? `Hebat! Level ${activeIdx + 2} kini sudah terbuka.`
          : `Luar biasa! Kamu menamatkan semua 30 level ${activeTier}!`,
      canRescue: false,
      moves: movesRef.current,
      timeSec: timeSecRef.current,
    });
  }, [stopTimer, submitRoomScore]);

  const attemptMove = useCallback(
    (dx: number, dz: number) => {
      const rt = threeRef.current;
      const lvl = currentLevelRef.current;
      if (!rt || !lvl || !isPlayingRef.current || isAnimatingRef.current) return;

      rt.playerMesh.rotation.set(0, Math.atan2(dx, dz), 0);

      const fromX = playerPosRef.current.x;
      const fromZ = playerPosRef.current.z;
      const toX = fromX + dx;
      const toZ = fromZ + dz;
      const dest = lvl.tiles.find((t) => t.x === toX && t.z === toZ);

      const isValid =
        dest &&
        !(dest.type === 'bridge' && !switchOnRef.current) &&
        !(dest.type === 'fragile' && brokenSetRef.current.has(keyOf(toX, toZ)));

      isAnimatingRef.current = true;

      if (!isValid) {
        playKuboMisiSfx('fall', mutedRef.current);
        rt.animState = {
          type: 'fall',
          start: performance.now(),
          dur: 720,
          fromX: fromX * TILE_STEP,
          fromZ: fromZ * TILE_STEP,
          toX: toX * TILE_STEP,
          toZ: toZ * TILE_STEP,
          onDone: () => {
            isAnimatingRef.current = false;
            isPlayingRef.current = false;
            setResultModal({
              kind: 'fall',
              title: 'Kubus Jatuh!',
              desc: 'Ups! Kamu melangkah ke area tanpa pijakan. Hati-hati ya!',
              canRescue: true,
              moves: movesRef.current,
              timeSec: timeSecRef.current,
            });
          },
        };
        return;
      }

      const curTile = lvl.tiles.find((t) => t.x === fromX && t.z === fromZ);
      if (curTile && curTile.type !== 'fragile') {
        lastSafePosRef.current = { x: fromX, z: fromZ };
      }
      if (curTile && curTile.type === 'fragile') {
        brokenSetRef.current.add(keyOf(fromX, fromZ));
      }

      movesRef.current += 1;
      setMoves(movesRef.current);
      playKuboMisiSfx('move', mutedRef.current);

      rt.animState = {
        type: 'hop',
        start: performance.now(),
        dur: 180,
        fromX: fromX * TILE_STEP,
        fromZ: fromZ * TILE_STEP,
        toX: toX * TILE_STEP,
        toZ: toZ * TILE_STEP,
        onDone: () => {
          playerPosRef.current = { x: toX, z: toZ };
          updateTileVisuals();

          if (dest.type === 'switch') {
            switchOnRef.current = !switchOnRef.current;
            playKuboMisiSfx('switch', mutedRef.current);
            updateTileVisuals();
            showToast(switchOnRef.current ? '🔓 Jembatan terbuka!' : '🔒 Jembatan tertutup!');
          }

          if (dest.type === 'portal' && dest.pair) {
            const pairTile = lvl.tiles.find(
              (t) =>
                t.type === 'portal' &&
                t.pair === dest.pair &&
                (t.x !== toX || t.z !== toZ)
            );
            if (pairTile) {
              playKuboMisiSfx('portal', mutedRef.current);
              playerPosRef.current = { x: pairTile.x, z: pairTile.z };
              rt.playerMesh.position.set(
                pairTile.x * TILE_STEP,
                0.36,
                pairTile.z * TILE_STEP
              );
            }
          }

          syncPlayerState();
          isAnimatingRef.current = false;

          if (dest.type === 'goal') {
            handleWin();
          } else if (lvl.maxMoves && movesRef.current >= lvl.maxMoves) {
            isPlayingRef.current = false;
            setResultModal({
              kind: 'out_of_moves',
              title: 'Langkah Habis!',
              desc: 'Kamu mencapai batas langkah di level ini.',
              canRescue: false,
              moves: movesRef.current,
              timeSec: timeSecRef.current,
            });
          }
        },
      };
    },
    [handleWin, showToast, syncPlayerState, updateTileVisuals]
  );

  const moveRelativeToCamera = useCallback(
    (dir: Direction) => {
      const rt = threeRef.current;
      if (!rt) return;
      const forward = { x: -Math.sin(rt.camAngle), z: -Math.cos(rt.camAngle) };
      const right = { x: Math.cos(rt.camAngle), z: -Math.sin(rt.camAngle) };
      let vec = { x: 0, z: 0 };
      if (dir === 'up') vec = forward;
      if (dir === 'down') vec = { x: -forward.x, z: -forward.z };
      if (dir === 'right') vec = right;
      if (dir === 'left') vec = { x: -right.x, z: -right.z };
      if (Math.abs(vec.x) > Math.abs(vec.z)) {
        attemptMove(vec.x > 0 ? 1 : -1, 0);
      } else {
        attemptMove(0, vec.z > 0 ? 1 : -1);
      }
    },
    [attemptMove]
  );

  // Initialize Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    onLoadProgress?.(35, 'Menyiapkan arena isometrik 3D...');

    const scene = new THREE.Scene();
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(320, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    const isSoftwareGl = (() => {
      const gl = renderer.getContext();
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const stonePool = createStoneAssetPool(maxAnisotropy);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.0);
    dirLight.position.set(10, 18, 12);
    dirLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      dirLight.shadow.mapSize.width = 1024;
      dirLight.shadow.mapSize.height = 1024;
    }
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.35);
    rimLight.position.set(-10, 6, -12);
    scene.add(rimLight);

    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    const decorGroup = new THREE.Group();
    scene.add(decorGroup);

    const starGeo = new THREE.BufferGeometry();
    const starCount = 180;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      starPos[i * 3] = (Math.random() - 0.5) * 48;
      starPos[i * 3 + 1] = (Math.random() - 0.5) * 28;
      starPos[i * 3 + 2] = (Math.random() - 0.5) * 48;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.16,
      transparent: true,
      opacity: 0,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    scene.add(starPoints);

    // Super-cute rounded toy cube character (blunt rounded edges, chubby feet, nub arms, sprout, glossy 3D face)
    const playerMesh = new THREE.Group();
    const playerVisualGroup = new THREE.Group();
    playerMesh.add(playerVisualGroup);

    const playerBodyMat = new THREE.MeshStandardMaterial({
      color: CUBE_COLORS[0].hex,
      roughness: 0.22,
      metalness: 0.08,
    });

    // Main rounded cube body with soft pillowy corners
    const playerBody = new THREE.Mesh(
      new RoundedBoxGeometry(0.68, 0.62, 0.64, 5, 0.145),
      playerBodyMat
    );
    playerBody.position.set(0, 0.04, 0);
    playerBody.castShadow = !isSoftwareGl;
    playerBody.receiveShadow = !isSoftwareGl;
    playerVisualGroup.add(playerBody);

    // Stubby chubby rounded feet tucked underneath
    const footGeo = new THREE.CapsuleGeometry(0.082, 0.055, 6, 12);
    [-0.17, 0.17].forEach((fx) => {
      const foot = new THREE.Mesh(footGeo, playerBodyMat);
      foot.position.set(fx, -0.25, 0.04);
      foot.castShadow = !isSoftwareGl;
      foot.receiveShadow = !isSoftwareGl;
      playerVisualGroup.add(foot);
    });

    // Tiny soft rounded side arms/nubs
    const playerArms: THREE.Mesh[] = [];
    const armGeo = new THREE.CapsuleGeometry(0.068, 0.08, 6, 10);
    [-1, 1].forEach((side) => {
      const arm = new THREE.Mesh(armGeo, playerBodyMat);
      arm.position.set(side * 0.355, -0.02, 0.02);
      arm.rotation.z = side * 0.62;
      arm.castShadow = !isSoftwareGl;
      playerVisualGroup.add(arm);
      playerArms.push(arm);
    });

    // Cute mini leaf sprout on top of the head
    const playerSprout = new THREE.Group();
    playerSprout.position.set(0, 0.35, 0.0);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.55 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.42 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.11, 8), stemMat);
    stem.position.set(0, 0.05, 0);
    playerSprout.add(stem);

    const leafGeo = new THREE.SphereGeometry(0.068, 12, 10);
    [-1, 1].forEach((side) => {
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.scale.set(1.25, 0.36, 0.72);
      leaf.position.set(side * 0.068, 0.108, 0);
      leaf.rotation.z = side * 0.42;
      leaf.rotation.y = side * 0.25;
      leaf.castShadow = !isSoftwareGl;
      playerSprout.add(leaf);
    });
    playerVisualGroup.add(playerSprout);

    // Expressive 3D kawaii face on the front (+Z)
    const faceGroup = new THREE.Group();
    faceGroup.position.set(0, 0.04, 0.312);
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.15,
      metalness: 0.1,
    });
    const blushMat = new THREE.MeshBasicMaterial({
      color: 0xff8fab,
      transparent: true,
      opacity: 0.85,
    });

    const playerEyes: THREE.Group[] = [];
    const eyeSphereGeo = new THREE.SphereGeometry(0.064, 14, 12);
    const bigShineGeo = new THREE.SphereGeometry(0.022, 10, 8);
    const tinyShineGeo = new THREE.SphereGeometry(0.011, 8, 8);
    const cheekGeo = new THREE.SphereGeometry(0.052, 12, 10);

    [-0.145, 0.145].forEach((ex) => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(ex, 0.055, 0);

      // Glossy 3D dark oval eye
      const eyeBall = new THREE.Mesh(eyeSphereGeo, darkMat);
      eyeBall.scale.set(0.95, 1.12, 0.42);
      eyeGroup.add(eyeBall);

      // Primary bright sparkle highlight (top-right)
      const bigShine = new THREE.Mesh(bigShineGeo, whiteMat);
      bigShine.scale.set(1, 1, 0.5);
      bigShine.position.set(0.022, 0.026, 0.026);
      eyeGroup.add(bigShine);

      // Secondary tiny bottom-left sparkle dot for anime-style cuteness
      const tinyShine = new THREE.Mesh(tinyShineGeo, whiteMat);
      tinyShine.scale.set(1, 1, 0.5);
      tinyShine.position.set(-0.02, -0.022, 0.026);
      eyeGroup.add(tinyShine);

      faceGroup.add(eyeGroup);
      playerEyes.push(eyeGroup);

      // Soft rosy oval cheek blush
      const cheek = new THREE.Mesh(cheekGeo, blushMat);
      cheek.scale.set(1.22, 0.68, 0.25);
      cheek.position.set(ex * 1.46, -0.052, 0.002);
      faceGroup.add(cheek);
    });

    // Sweet rounded smile arc with rounded end-caps
    const smileRadius = 0.068;
    const smileTube = 0.0145;
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(smileRadius, smileTube, 10, 24, Math.PI),
      darkMat
    );
    smile.position.set(0, -0.036, 0.012);
    smile.rotation.z = Math.PI;
    faceGroup.add(smile);

    const capGeo = new THREE.SphereGeometry(smileTube, 8, 8);
    [-smileRadius, smileRadius].forEach((cx) => {
      const cap = new THREE.Mesh(capGeo, darkMat);
      cap.position.set(cx, -0.036, 0.012);
      faceGroup.add(cap);
    });

    playerVisualGroup.add(faceGroup);
    playerMesh.position.set(0, 0.36, 0);
    scene.add(playerMesh);

    const runtime: ThreeRuntime = {
      scene,
      camera,
      renderer,
      ambientLight,
      dirLight,
      rimLight,
      boardGroup,
      decorGroup,
      starPoints,
      starMat,
      playerMesh,
      playerBodyMat,
      playerVisualGroup,
      playerEyes,
      playerArms,
      playerSprout,
      nextBlinkAt: performance.now() + 2200,
      cloudMeshes: [],
      floatingIslands: [],
      planetRingMesh: null,
      goalCrystal: null,
      tileMeshes: new Map(),
      boardCenter: { x: 2, z: 1 },
      camAngle: Math.PI / 4,
      camPitch: 0.72,
      animState: null,
      rafId: null,
      isSoftwareGl,
      stonePool,
    };
    threeRef.current = runtime;

    // Preview initial theme behind menu
    applyTheme(initialTier);

    const camDist = 11.5;
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;

    const handlePointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const handlePointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      runtime.camAngle -= (e.clientX - lastX) * 0.008;
      runtime.camPitch = Math.max(
        0.35,
        Math.min(1.25, runtime.camPitch + (e.clientY - lastY) * 0.006)
      );
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const handlePointerUp = () => {
      isDragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(300, entry.contentRect.width);
        const h = Math.max(300, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    const animate = (now: number) => {
      runtime.rafId = window.requestAnimationFrame(animate);

      const x =
        runtime.boardCenter.x +
        Math.sin(runtime.camAngle) * Math.cos(runtime.camPitch) * camDist;
      const y = Math.sin(runtime.camPitch) * camDist;
      const z =
        runtime.boardCenter.z +
        Math.cos(runtime.camAngle) * Math.cos(runtime.camPitch) * camDist;
      camera.position.set(x, y, z);
      camera.lookAt(runtime.boardCenter.x, 0, runtime.boardCenter.z);

      if (runtime.goalCrystal) {
        runtime.goalCrystal.rotation.y += 0.025;
        runtime.goalCrystal.position.y = 0.85 + Math.sin(now * 0.004) * 0.1;
      }

      runtime.cloudMeshes.forEach((c) => {
        c.position.x += Number(c.userData.speed) || 0.004;
        c.position.y =
          (Number(c.userData.baseY) || 0) +
          Math.sin(now * 0.001 + (Number(c.userData.phase) || 0)) * 0.25;
        if (c.position.x > 26) c.position.x = -26;
      });
      runtime.floatingIslands.forEach((isl) => {
        isl.position.y =
          (Number(isl.userData.baseY) || 0) +
          Math.sin(now * 0.0012 + (Number(isl.userData.phase) || 0)) * 0.35;
      });
      if (runtime.planetRingMesh) runtime.planetRingMesh.rotation.z += 0.003;
      if (runtime.starMat.opacity > 0) runtime.starPoints.rotation.y += 0.00025;

      const anim = runtime.animState;
      if (anim) {
        const t = Math.min(1, (now - anim.start) / anim.dur);
        if (anim.type === 'hop') {
          const px = anim.fromX + (anim.toX - anim.fromX) * t;
          const pz = anim.fromZ + (anim.toZ - anim.fromZ) * t;
          const py = 0.36 + Math.sin(t * Math.PI) * 0.55;
          runtime.playerMesh.position.set(px, py, pz);
          // Playful squash & stretch during hop arc
          const stretch = Math.sin(t * Math.PI) * 0.16;
          runtime.playerVisualGroup.scale.set(1 - stretch * 0.5, 1 + stretch, 1 - stretch * 0.5);
          runtime.playerArms.forEach((arm, idx) => {
            const side = idx === 0 ? -1 : 1;
            arm.rotation.z = side * (0.62 + Math.sin(t * Math.PI) * 0.65);
          });
          runtime.playerSprout.rotation.z = Math.sin(t * Math.PI * 2) * 0.18;
        } else {
          const px = anim.fromX + (anim.toX - anim.fromX) * Math.min(1, t * 1.4);
          const pz = anim.fromZ + (anim.toZ - anim.fromZ) * Math.min(1, t * 1.4);
          const py =
            0.36 +
            Math.sin(Math.min(1, t * 2) * Math.PI) * 0.45 -
            Math.pow(t, 2) * 8.5;
          runtime.playerMesh.position.set(px, py, pz);
          runtime.playerMesh.rotation.x += 0.14;
          runtime.playerMesh.rotation.z += 0.11;
          runtime.playerVisualGroup.scale.set(1, 1, 1);
          runtime.playerArms.forEach((arm, idx) => {
            arm.rotation.z = (idx === 0 ? -1 : 1) * 1.35;
          });
        }
        if (t >= 1) {
          const done = anim.onDone;
          runtime.animState = null;
          runtime.playerVisualGroup.scale.set(1, 1, 1);
          done();
        }
      } else {
        // Gentle idle breathing bob + arm wiggle + sprout sway
        const breathe = Math.sin(now * 0.0042) * 0.032;
        runtime.playerVisualGroup.scale.set(1 - breathe * 0.6, 1 + breathe, 1 - breathe * 0.6);
        runtime.playerVisualGroup.position.y = Math.max(0, breathe * 0.18);
        runtime.playerArms.forEach((arm, idx) => {
          const side = idx === 0 ? -1 : 1;
          arm.rotation.z = side * (0.58 + Math.sin(now * 0.0042 + idx) * 0.12);
        });
        runtime.playerSprout.rotation.z = Math.sin(now * 0.0032) * 0.14;
      }

      // Cute periodic eye blink
      if (now >= runtime.nextBlinkAt) {
        const blinkElapsed = now - runtime.nextBlinkAt;
        if (blinkElapsed < 140) {
          const p = blinkElapsed / 140;
          const eyeY = Math.max(0.1, Math.abs(Math.cos(p * Math.PI)));
          runtime.playerEyes.forEach((eye) => {
            eye.scale.y = eyeY;
          });
        } else {
          runtime.playerEyes.forEach((eye) => {
            eye.scale.y = 1;
          });
          runtime.nextBlinkAt = now + 2600 + Math.random() * 2400;
        }
      }

      renderer.render(scene, camera);
    };

    onLoadProgress?.(92, 'Merender panggung KuboMisi 3D...');
    runtime.rafId = window.requestAnimationFrame(animate);
    window.requestAnimationFrame(() => onReady?.());

    return () => {
      stopTimer();
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (quizTimeoutRef.current !== null) window.clearTimeout(quizTimeoutRef.current);
      if (runtime.rafId !== null) window.cancelAnimationFrame(runtime.rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      disposeObjectTree(scene);
      disposeStoneAssetPool(stonePool);
      renderer.dispose();
      threeRef.current = null;
    };
  }, [applyTheme, initialTier, onLoadProgress, onReady, stopTimer]);

  // BroadcastChannel for same-browser multi-tab Mode Guru sync
  useEffect(() => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return;
    const ch = new BroadcastChannel(CHANNEL_NAME);
    channelRef.current = ch;

    ch.onmessage = (event) => {
      const data = event.data as
        | { type: 'live'; payload: LivePlayerSnapshot }
        | { type: 'score'; payload: RoomScoreEntry }
        | undefined;
      if (!data || !teacherOpenRef.current) return;
      const room = teacherRoomRef.current.trim().toUpperCase();
      if (!room) return;

      if (data.type === 'live' && data.payload.room === room) {
        setTeacherPlayers((prev) => {
          const next = prev.filter((p) => p.id !== data.payload.id);
          return [...next, data.payload];
        });
      }
      if (data.type === 'score' && data.payload.room === room) {
        setTeacherScores((prev) => {
          const idx = prev.findIndex((s) => s.id === data.payload.id);
          if (idx >= 0) {
            if (data.payload.points < prev[idx].points) return prev;
            const clone = [...prev];
            clone[idx] = data.payload;
            return clone;
          }
          return [...prev, data.payload];
        });
      }
    };

    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, []);

  // Poll localStorage while Teacher Mode is open so updates reflect reliably
  useEffect(() => {
    if (!teacherOpen) return;
    const room = teacherRoom.trim().toUpperCase();
    if (!room) return;

    const refresh = () => {
      setTeacherPlayers(readRoomLivePlayers(room));
      setTeacherScores(readRoomScores(room));
    };
    refresh();
    const id = window.setInterval(refresh, 1500);
    return () => window.clearInterval(id);
  }, [teacherOpen, teacherRoom]);

  // Keyboard controls (Arrow keys + WASD)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!isPlayingRef.current) return;
      const key = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        e.preventDefault();
      }
      if (e.key === 'ArrowUp' || key === 'w') moveRelativeToCamera('up');
      if (e.key === 'ArrowDown' || key === 's') moveRelativeToCamera('down');
      if (e.key === 'ArrowLeft' || key === 'a') moveRelativeToCamera('left');
      if (e.key === 'ArrowRight' || key === 'd') moveRelativeToCamera('right');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moveRelativeToCamera]);

  const handleSelectTier = (nextTier: KuboMisiTierKey) => {
    setTier(nextTier);
    tierRef.current = nextTier;
    const nextOpen = unlockedRef.current[nextTier] || 1;
    setSelectedLevelNum(nextOpen);
    applyTheme(nextTier);
  };

  const handlePickColor = (idx: number) => {
    setCubeColorIdx(idx);
    cubeColorIdxRef.current = idx;
    const rt = threeRef.current;
    if (rt) rt.playerBodyMat.color.setHex(CUBE_COLORS[idx].hex);
  };

  const handleStartAdventure = () => {
    sessionStartRef.current = Date.now();
    const startIdx = Math.max(0, Math.min((unlockedRef.current[tier] || 1) - 1, selectedLevelNum - 1));
    setScreen('playing');
    loadLevel(tier, startIdx);
  };

  const handleOpenRescueQuiz = () => {
    const bank = QUESTION_BANK[tierRef.current];
    const item = bank[Math.floor(Math.random() * bank.length)];
    setResultModal(null);
    setQuizItem(item);
    setQuizFeedback(null);
    setQuizLocked(false);
  };

  const handleAnswerRescue = (choiceIdx: number) => {
    if (!quizItem || quizLocked) return;
    setQuizLocked(true);
    rescueTotalRef.current += 1;

    if (choiceIdx === quizItem.ans) {
      rescueSuccessRef.current += 1;
      playKuboMisiSfx('rescue', mutedRef.current);
      setQuizFeedback({
        text: '✅ Benar! Kubus diselamatkan ke posisi aman terakhir!',
        ok: true,
      });
      quizTimeoutRef.current = window.setTimeout(() => {
        setQuizItem(null);
        setQuizFeedback(null);
        setQuizLocked(false);
        const rt = threeRef.current;
        if (rt) {
          playerPosRef.current = { ...lastSafePosRef.current };
          rt.playerMesh.position.set(
            lastSafePosRef.current.x * TILE_STEP,
            0.36,
            lastSafePosRef.current.z * TILE_STEP
          );
          rt.playerMesh.rotation.set(0, 0, 0);
        }
        isPlayingRef.current = true;
      }, 900);
    } else {
      playKuboMisiSfx('wrong', mutedRef.current);
      setQuizFeedback({
        text: '❌ Kurang tepat! Level diulang dari awal.',
        ok: false,
      });
      quizTimeoutRef.current = window.setTimeout(() => {
        setQuizItem(null);
        setQuizFeedback(null);
        setQuizLocked(false);
        loadLevel(tierRef.current, levelIndexRef.current);
      }, 1100);
    }
  };

  const handleBackToMenu = () => {
    stopTimer();
    isPlayingRef.current = false;
    setResultModal(null);
    setQuizItem(null);
    setScreen('menu');
    setSelectedLevelNum(unlockedRef.current[tierRef.current] || 1);
  };

  const handleFinishSession = () => {
    stopTimer();
    isPlayingRef.current = false;
    const durationSpentSec = Math.max(
      1,
      Math.round((Date.now() - sessionStartRef.current) / 1000)
    );
    const levelsWon = totalLevelsWonRef.current;
    const rawScore = totalSessionScoreRef.current;
    const maxScore = Math.max(150, levelsWon * 150);
    const accuracy =
      levelsWon > 0
        ? Math.min(100, Math.round((rawScore / maxScore) * 100))
        : rescueTotalRef.current > 0
          ? Math.round((rescueSuccessRef.current / rescueTotalRef.current) * 100)
          : 0;

    onComplete({
      score: rawScore,
      maxScore,
      accuracy,
      durationSpentSec,
      correctCount: levelsWon,
      totalCount: Math.max(levelsWon, 1),
      summaryText:
        levelsWon > 0
          ? `Kamu menyelesaikan ${levelsWon} level di KuboMisi 3D (${tierRef.current}) dengan total ${rawScore} poin.`
          : `Sesi KuboMisi 3D (${tierRef.current}) selesai pada Level ${levelIndexRef.current + 1}.`,
    });
  };

  const handleOpenTeacherMode = () => {
    const code =
      roomCode.trim().toUpperCase() ||
      teacherRoom.trim().toUpperCase() ||
      `KM${Math.floor(100 + Math.random() * 899)}`;
    setTeacherRoom(code);
    setTeacherOpen(true);
  };

  const handleCopyRoomCode = async () => {
    const code = teacherRoom.trim().toUpperCase();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      showToast(`Kode kelas ${code} disalin!`);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      showToast(`Salin kode kelas manual: ${code}`);
    }
  };

  const sortedTeacherScores = useMemo(
    () => [...teacherScores].sort((a, b) => b.points - a.points),
    [teacherScores]
  );

  const openCount = unlocked[tier] || 1;
  const tierMeta = TIER_META[tier];

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full h-[78vh] min-h-[540px] max-h-[820px] rounded-2xl overflow-hidden border border-white/15 shadow-2xl select-none text-slate-50 transition-[background] duration-700 ${
        isFullscreen ? '!fixed !inset-0 !z-50 !h-screen !max-h-none !rounded-none' : ''
      }`}
      style={{ background: tierMeta.bg }}
    >
      {/* Kanvas 3D Three.js */}
      <div
        ref={mountRef}
        className="absolute inset-0 w-full h-full touch-none cursor-grab active:cursor-grabbing"
      />

      {/* Toast Ringan */}
      {toast && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-slate-900/95 border border-white/20 text-white text-xs font-bold shadow-xl pointer-events-none">
          {toast}
        </div>
      )}

      {/* Tombol Fullscreen di Menu Utama */}
      {screen === 'menu' && (
        <button
          type="button"
          title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
          onClick={handleToggleFullscreen}
          className="absolute top-4 right-4 z-40 w-10 h-10 rounded-xl bg-slate-900/90 hover:bg-slate-700 border border-white/20 flex items-center justify-center text-white shadow-lg transition cursor-pointer"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      )}

      {/* ==================== 1. OVERLAY MENU UTAMA ==================== */}
      {screen === 'menu' && (
        <div className="relative z-30 w-full h-full flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-3xl p-5 sm:p-6 bg-slate-900/80 backdrop-blur-md border border-white/15 shadow-2xl my-auto space-y-4">
            {/* Header Judul */}
            <div className="text-center">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-semibold mb-2">
                <span>🧩</span> Puzzle Isometrik 3D Interaktif
              </div>
              <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white drop-shadow">
                KuboMisi <span className="text-amber-300">3D</span>
              </h2>
              <p className="text-slate-300 text-xs sm:text-sm mt-1">
                Putar sudut pandang, hati-hati melangkah, dan capai balok kuning!
              </p>
            </div>

            {/* Tab Mode Murid & Mode Guru */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-950/65 border border-white/10">
              <button
                type="button"
                className="py-2.5 px-3 rounded-xl font-bold text-sm bg-sky-500 text-white shadow cursor-pointer"
              >
                🎒 Mode Murid
              </button>
              <button
                type="button"
                onClick={handleOpenTeacherMode}
                className="py-2.5 px-3 rounded-xl font-bold text-sm text-slate-300 hover:text-white hover:bg-white/5 transition cursor-pointer"
              >
                👩‍🏫 Mode Guru
              </button>
            </div>

            {/* Form Mode Murid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nama Pemain
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="Contoh: Budi"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/75 border border-white/15 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Kode Kelas (Opsional)
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="Kosongkan untuk Solo"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/75 border border-white/15 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400 text-sm uppercase"
                />
              </div>
            </div>

            {/* Pilihan Jenjang */}
            <div>
              <div className="flex items-center justify-between mb-1.5 gap-2">
                <label className="text-xs font-semibold text-slate-300">
                  Pilih Jenjang (30 Level Bertahap)
                </label>
                <span className="text-[11px] font-bold text-amber-300 bg-amber-400/15 border border-amber-300/30 px-2.5 py-0.5 rounded-full">
                  Terbuka: {openCount} / 30 {openCount < 30 ? '🔒' : '🏆'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(['SD', 'SMP', 'SMA'] as KuboMisiTierKey[]).map((key) => {
                  const meta = TIER_META[key];
                  const active = tier === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectTier(key)}
                      className={`rounded-2xl p-3 text-left border-2 transition cursor-pointer ${
                        active
                          ? meta.activeCardClass
                          : 'border-white/10 bg-slate-950/55 hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="font-extrabold text-sm text-white flex items-center justify-between">
                        <span>{meta.label}</span>
                        <span>{meta.emoji}</span>
                      </div>
                      <p className="text-[11px] text-slate-200/80 mt-0.5">{meta.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pilihan Warna Kubus */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Pilih Warna Kubus
              </label>
              <div className="grid grid-cols-6 gap-2">
                {CUBE_COLORS.map((c, idx) => (
                  <button
                    key={c.name}
                    type="button"
                    title={c.name}
                    onClick={() => handlePickColor(idx)}
                    className={`h-9 rounded-xl border-2 transition cursor-pointer ${
                      idx === cubeColorIdx
                        ? 'border-white ring-2 ring-amber-300 scale-105'
                        : 'border-white/20 opacity-80 hover:opacity-100'
                    }`}
                    style={{ background: c.css }}
                  />
                ))}
              </div>
            </div>

            {/* Strip Progres Level (1..30) — klik level terbuka untuk memilih */}
            <div className="bg-slate-950/55 border border-white/10 rounded-2xl p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 mb-1.5">
                <span className="font-semibold text-white">
                  Siap memulai Level {selectedLevelNum}
                </span>
                <span>Klik nomor terbuka untuk memilih level</span>
              </div>
              <div className="grid grid-cols-10 sm:grid-cols-[repeat(15,minmax(0,1fr))] gap-1">
                {Array.from({ length: 30 }, (_, i) => i + 1).map((num) => {
                  const isUnlocked = num <= openCount;
                  const isSelected = num === selectedLevelNum;
                  return (
                    <button
                      key={num}
                      type="button"
                      disabled={!isUnlocked}
                      onClick={() => isUnlocked && setSelectedLevelNum(num)}
                      className={`h-5 rounded flex items-center justify-center text-[9px] font-bold transition ${
                        !isUnlocked
                          ? 'bg-slate-800/80 text-slate-500 cursor-not-allowed'
                          : isSelected
                            ? 'bg-amber-400 text-slate-950 ring-1 ring-white cursor-pointer'
                            : 'bg-emerald-500/80 hover:bg-emerald-400 text-white cursor-pointer'
                      }`}
                    >
                      {isUnlocked ? num : '🔒'}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleStartAdventure}
              className="w-full py-3.5 rounded-2xl font-extrabold text-base bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 shadow-lg shadow-orange-500/30 transition active:scale-[0.99] cursor-pointer"
            >
              🚀 Mulai Petualangan 3D (Level {selectedLevelNum})
            </button>
          </div>
        </div>
      )}

      {/* ==================== 2. HUD SAAT BERMAIN ==================== */}
      {screen === 'playing' && (
        <div className="absolute inset-0 z-20 pointer-events-none">
          {/* Bar Atas */}
          <div className="flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4">
            <div className="bg-slate-900/80 backdrop-blur-md border border-white/15 rounded-2xl px-3.5 py-2.5 pointer-events-auto shadow-lg">
              <div className="flex items-center gap-2">
                <span
                  className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${tierMeta.badgeClass}`}
                >
                  {tier}
                </span>
                <span className="text-sm font-extrabold text-white">
                  Level {levelIndex + 1} / 30
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5 max-w-[240px] sm:max-w-xs truncate">
                {currentHint}
              </p>
            </div>

            {/* Statistik & Tombol Kontrol Cepat */}
            <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
              <div className="bg-slate-900/80 backdrop-blur-md border border-white/15 rounded-2xl px-3 py-2 flex items-center gap-3 text-xs sm:text-sm font-bold shadow-lg">
                <div>
                  👣 {moves}
                  {currentMaxMoves ? (
                    <span className="text-slate-400 text-xs"> / {currentMaxMoves}</span>
                  ) : null}
                </div>
                <div>⏱️ {timeSec}s</div>
                {roomCode.trim() && (
                  <div className="text-amber-300 text-xs">🏫 {roomCode.trim()}</div>
                )}
              </div>

              <button
                type="button"
                title="Putar Kamera Kiri"
                onClick={() => {
                  if (threeRef.current) threeRef.current.camAngle += Math.PI / 4;
                }}
                className="w-10 h-10 rounded-xl bg-slate-900/90 hover:bg-sky-600/80 border border-white/20 flex items-center justify-center text-white shadow-lg transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Putar Kamera Kanan"
                onClick={() => {
                  if (threeRef.current) threeRef.current.camAngle -= Math.PI / 4;
                }}
                className="w-10 h-10 rounded-xl bg-slate-900/90 hover:bg-sky-600/80 border border-white/20 flex items-center justify-center text-white shadow-lg transition cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Ulangi Level"
                onClick={() => loadLevel(tier, levelIndex)}
                className="w-10 h-10 rounded-xl bg-slate-900/90 hover:bg-amber-500/80 border border-white/20 flex items-center justify-center text-white font-bold text-base shadow-lg transition cursor-pointer"
              >
                ↻
              </button>
              <button
                type="button"
                title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
                onClick={handleToggleFullscreen}
                className="w-10 h-10 rounded-xl bg-slate-900/90 hover:bg-slate-700 border border-white/20 flex items-center justify-center text-white shadow-lg transition cursor-pointer"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                title={muted ? 'Nyalakan Suara' : 'Bisukan Suara'}
                onClick={onToggleMute}
                className="w-10 h-10 rounded-xl bg-slate-900/90 hover:bg-slate-700 border border-white/20 flex items-center justify-center text-white shadow-lg transition cursor-pointer"
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                title="Kembali ke Menu"
                onClick={handleBackToMenu}
                className="w-10 h-10 rounded-xl bg-slate-900/90 hover:bg-slate-700 border border-white/20 flex items-center justify-center text-white shadow-lg transition cursor-pointer"
              >
                <Home className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="Selesai & Simpan Skor"
                onClick={handleFinishSession}
                className="h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-300/40 flex items-center gap-1.5 text-white text-xs font-bold shadow-lg transition cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Selesai</span>
              </button>
            </div>
          </div>

          {/* D-Pad Bawah Tengah */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 pointer-events-auto flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={() => moveRelativeToCamera('up')}
              className="w-14 h-12 rounded-2xl bg-slate-900/90 hover:bg-sky-500 active:scale-95 border border-white/20 text-white font-black text-lg flex items-center justify-center shadow-lg transition cursor-pointer"
            >
              ▲
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => moveRelativeToCamera('left')}
                className="w-14 h-12 rounded-2xl bg-slate-900/90 hover:bg-sky-500 active:scale-95 border border-white/20 text-white font-black text-lg flex items-center justify-center shadow-lg transition cursor-pointer"
              >
                ◀
              </button>
              <button
                type="button"
                onClick={() => moveRelativeToCamera('down')}
                className="w-14 h-12 rounded-2xl bg-slate-900/90 hover:bg-sky-500 active:scale-95 border border-white/20 text-white font-black text-lg flex items-center justify-center shadow-lg transition cursor-pointer"
              >
                ▼
              </button>
              <button
                type="button"
                onClick={() => moveRelativeToCamera('right')}
                className="w-14 h-12 rounded-2xl bg-slate-900/90 hover:bg-sky-500 active:scale-95 border border-white/20 text-white font-black text-lg flex items-center justify-center shadow-lg transition cursor-pointer"
              >
                ▶
              </button>
            </div>
            <div className="text-[10px] font-semibold text-white/90 bg-slate-900/65 px-2.5 py-0.5 rounded-full whitespace-nowrap">
              Geser layar untuk putar 3D • Panah / WASD untuk jalan
            </div>
          </div>
        </div>
      )}

      {/* ==================== 3. MODAL MENANG / JATUH ==================== */}
      {resultModal && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl p-6 text-center bg-slate-900/90 border border-white/15 shadow-2xl">
            <div className="text-5xl mb-2">
              {resultModal.kind === 'win'
                ? '🎉'
                : resultModal.canRescue
                  ? '😵'
                  : '⏳'}
            </div>
            <h3 className="text-2xl font-black text-white">{resultModal.title}</h3>
            <p className="text-slate-300 text-sm mt-1 mb-5">{resultModal.desc}</p>
            <div className="grid grid-cols-2 gap-2 mb-5 bg-slate-950/60 rounded-2xl p-3 border border-white/10 text-xs">
              <div>
                <div className="text-slate-400">Langkah</div>
                <div className="text-lg font-black text-amber-300">{resultModal.moves}</div>
              </div>
              <div>
                <div className="text-slate-400">Waktu</div>
                <div className="text-lg font-black text-sky-300">{resultModal.timeSec}s</div>
              </div>
            </div>
            <div className="space-y-2.5">
              {resultModal.canRescue && (
                <button
                  type="button"
                  onClick={handleOpenRescueQuiz}
                  className="w-full py-3 rounded-2xl font-extrabold text-sm bg-gradient-to-r from-emerald-400 to-teal-500 hover:from-emerald-300 hover:to-teal-400 text-slate-950 shadow-lg transition cursor-pointer"
                >
                  🧠 Jawab Soal untuk Menyelamatkan
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (resultModal.kind === 'win') {
                    const nextIdx = levelIndex < 29 ? levelIndex + 1 : 0;
                    loadLevel(tier, nextIdx);
                  } else {
                    loadLevel(tier, levelIndex);
                  }
                }}
                className="w-full py-3 rounded-2xl font-extrabold text-sm bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 shadow-lg transition cursor-pointer"
              >
                {resultModal.kind === 'win'
                  ? levelIndex < 29
                    ? 'Level Berikutnya →'
                    : 'Main Lagi dari Awal'
                  : '↻ Ulangi Level'}
              </button>
              {resultModal.kind === 'win' && (
                <button
                  type="button"
                  onClick={handleFinishSession}
                  className="w-full py-2.5 rounded-2xl font-bold text-xs bg-emerald-600/90 hover:bg-emerald-500 text-white transition cursor-pointer"
                >
                  Selesai & Simpan Skor
                </button>
              )}
              <button
                type="button"
                onClick={handleBackToMenu}
                className="w-full py-2.5 rounded-2xl font-bold text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition cursor-pointer"
              >
                Kembali ke Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 4. MODAL KUIS PENYELAMATAN ==================== */}
      {quizItem && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md">
          <div className="w-full max-w-md rounded-3xl p-6 bg-slate-900/95 border border-white/15 shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-extrabold uppercase px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">
                {tier} • {quizItem.subject}
              </span>
              <span className="text-xs text-amber-300 font-bold">Misi Penyelamatan 🛟</span>
            </div>
            <h4 className="text-base sm:text-lg font-bold text-white leading-snug mb-4">
              {quizItem.q}
            </h4>
            <div className="grid grid-cols-1 gap-2.5">
              {quizItem.opts.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  disabled={quizLocked}
                  onClick={() => handleAnswerRescue(idx)}
                  className="w-full text-left px-4 py-3 rounded-xl bg-slate-800 hover:bg-sky-600/80 disabled:opacity-70 border border-white/15 text-sm font-semibold text-white transition cursor-pointer"
                >
                  {String.fromCharCode(65 + idx)}. {opt}
                </button>
              ))}
            </div>
            {quizFeedback && (
              <p
                className={`text-center text-sm font-bold mt-4 ${
                  quizFeedback.ok ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {quizFeedback.text}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ==================== 5. MODE GURU FULL OVERLAY ==================== */}
      {teacherOpen && (
        <div className="absolute inset-0 z-50 flex flex-col bg-slate-950 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-slate-900/95 border-b border-white/10">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-slate-950 font-black text-lg">
                👩‍🏫
              </div>
              <div>
                <h3 className="font-black text-base sm:text-lg leading-tight">
                  Dashboard Guru • Pantau Langsung
                </h3>
                <p className="text-[11px] text-slate-400">
                  Sinkron otomatis antar tab browser untuk kode kelas yang sama
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 bg-slate-800 border border-white/15 rounded-xl px-3 py-1.5">
                <span className="text-[11px] text-slate-400 font-semibold">KODE:</span>
                <input
                  type="text"
                  maxLength={10}
                  value={teacherRoom}
                  onChange={(e) => setTeacherRoom(e.target.value.toUpperCase())}
                  className="w-24 bg-transparent text-amber-300 font-black text-sm uppercase focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyRoomCode}
                  className="inline-flex items-center gap-1 text-xs font-bold bg-sky-500 hover:bg-sky-400 text-white px-2.5 py-1 rounded-lg transition cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Tersalin' : 'Salin'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setTeacherOpen(false)}
                className="inline-flex items-center gap-1 text-xs font-bold bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 px-3 py-2 rounded-xl transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Kembali
              </button>
            </div>
          </div>

          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
            <div className="lg:col-span-8 p-4 overflow-y-auto border-b lg:border-b-0 lg:border-r border-white/10">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-extrabold text-sm text-sky-300">
                  🖥️ Layar Masing-Masing Pemain
                </h4>
                <span className="text-xs text-slate-400 font-semibold">
                  {teacherPlayers.length} pemain aktif
                </span>
              </div>
              {teacherPlayers.length === 0 ? (
                <div className="text-center py-12 px-4 text-slate-400 text-sm bg-slate-900/50 rounded-2xl border border-dashed border-white/15">
                  Belum ada pemain yang masuk dengan kode kelas{' '}
                  <span className="text-amber-300 font-bold">{teacherRoom}</span>.
                  <br />
                  Buka tab baru, masukkan kode kelas tersebut di Mode Murid, lalu mulai bermain.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                  {teacherPlayers.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl p-3 bg-slate-900/90 border border-white/15 shadow-lg"
                    >
                      <div className="flex items-center justify-between mb-2 gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-3 h-3 rounded-sm shrink-0"
                            style={{ background: p.color || '#38bdf8' }}
                          />
                          <span className="font-extrabold text-sm truncate">{p.name}</span>
                        </div>
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300 border border-sky-400/30 shrink-0">
                          {p.tier} L{p.level}
                        </span>
                      </div>
                      <TeacherMiniBoard player={p} />
                      <div className="flex items-center justify-between text-[11px] text-slate-300 mt-2">
                        <span>👣 {p.moves} langkah</span>
                        <span>⏱️ {p.time}s</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-4 p-4 overflow-y-auto bg-slate-900/50">
              <div className="flex items-center justify-between mb-3">
                <h4 className="font-extrabold text-sm text-amber-300">
                  🏆 Leaderboard Kelas
                </h4>
                <span className="text-[11px] text-slate-400">Urutan skor terbaik</span>
              </div>
              {sortedTeacherScores.length === 0 ? (
                <div className="text-center py-8 text-slate-400 text-xs">
                  Belum ada skor selesai.
                </div>
              ) : (
                <div className="space-y-2">
                  {sortedTeacherScores.map((s, idx) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-800/80 border border-white/10"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : idx === 1
                                ? 'bg-slate-300 text-slate-950'
                                : idx === 2
                                  ? 'bg-orange-400 text-slate-950'
                                  : 'bg-slate-700 text-white'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-xs truncate">{s.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {s.tier} Level {s.level} • {s.moves} langkah
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-black text-sm text-amber-300">{s.points}</div>
                        <div className="text-[9px] text-slate-400">POIN</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

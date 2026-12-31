import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Camera,
  Check,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  Gem,
  RotateCcw,
  RotateCw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  GameRunResult,
  MenaraWarna3DConfig,
  MenaraWarnaDifficultyKey,
} from '../../../types/play';
import { playMenaraSfx } from '../../../utils/playSound';

interface MenaraWarna3DEngineProps {
  config: MenaraWarna3DConfig;
  muted: boolean;
  onToggleMute: () => void;
  onComplete: (result: GameRunResult) => void;
  onLoadProgress?: (percent: number, stageText?: string) => void;
  onReady?: () => void;
}

type ScreenView = 'menu' | 'wait' | 'teacher' | 'game';
type PlayMode = 'menu' | 'solo' | 'student' | 'teacher';
type BlockShape = 'cube' | 'rect' | 'tri';

interface BlockInfo {
  colorIdx: number;
  shape: BlockShape;
  transparent: boolean;
}

interface HistoryEntry {
  action: 'add' | 'remove';
  key: string;
  info?: BlockInfo;
  prev?: BlockInfo;
  gx?: number;
  gy?: number;
  gz?: number;
  shifted?: Array<{ from: number; to: number }>;
}

interface StudentRoomEntry {
  id: string;
  name: string;
  score: number;
  round: number;
  status: 'waiting' | 'playing' | 'done';
  updatedAt: number;
}

interface MenaraRoomState {
  code: string;
  difficulty: MenaraWarnaDifficultyKey;
  maxRounds: number;
  status: 'waiting' | 'playing' | 'finished';
  students: Record<string, StudentRoomEntry>;
  createdAt: number;
}

interface ModalState {
  icon: string;
  title: string;
  lines: string[];
  summaryHighlight?: string;
  btnText: string;
  secondaryBtnText?: string;
  onPrimary?: () => void;
  onSecondary?: () => void;
}

interface ToastItem {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'warn' | 'error';
}

const COLORS = [
  { id: 'red', name: 'Merah', hex: 0xef4444, css: '#ef4444' },
  { id: 'blue', name: 'Biru', hex: 0x3b82f6, css: '#3b82f6' },
  { id: 'yellow', name: 'Kuning', hex: 0xfacc15, css: '#facc15' },
  { id: 'green', name: 'Hijau', hex: 0x22c55e, css: '#22c55e' },
  { id: 'purple', name: 'Ungu', hex: 0xa855f7, css: '#a855f7' },
  { id: 'orange', name: 'Oranye', hex: 0xf97316, css: '#f97316' },
  { id: 'pink', name: 'Pink', hex: 0xec4899, css: '#ec4899' },
  { id: 'cyan', name: 'Cyan', hex: 0x06b6d4, css: '#06b6d4' },
] as const;

const DIFFICULTIES: Record<
  MenaraWarnaDifficultyKey,
  {
    label: string;
    shortLabel: string;
    grid: number;
    maxH: number;
    colorCount: number;
    minBlocks: number;
    maxBlocks: number;
  }
> = {
  sd: { label: 'SD (Mudah)', shortLabel: 'SD', grid: 2, maxH: 4, colorCount: 4, minBlocks: 4, maxBlocks: 6 },
  smp: { label: 'SMP (Sedang)', shortLabel: 'SMP', grid: 3, maxH: 4, colorCount: 6, minBlocks: 6, maxBlocks: 9 },
  sma: { label: 'SMA (Sulit)', shortLabel: 'SMA', grid: 3, maxH: 4, colorCount: 8, minBlocks: 8, maxBlocks: 12 },
};

const SHAPE_LABELS: Record<BlockShape, string> = {
  cube: 'Kubus',
  rect: 'Persegi Panjang',
  tri: 'Segitiga',
};

const ROOM_STORAGE_PREFIX = 'menara_warna_room_v1_';
const BC_CHANNEL_NAME = 'menara_warna_3d_v1';

function keyOf(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

function formatTime(totalSec: number): string {
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function readRoom(code: string): MenaraRoomState | null {
  try {
    const raw = window.localStorage.getItem(`${ROOM_STORAGE_PREFIX}${code}`);
    if (!raw) return null;
    return JSON.parse(raw) as MenaraRoomState;
  } catch {
    return null;
  }
}

function writeRoom(room: MenaraRoomState): void {
  try {
    window.localStorage.setItem(`${ROOM_STORAGE_PREFIX}${room.code}`, JSON.stringify(room));
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

function rectStepX(rot: number): number {
  if (rot === 1 || rot === 2) return -1;
  return 1;
}

function rectStepY(rot: number): number {
  if (rot === 2 || rot === 3) return -1;
  return 1;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      obj.geometry?.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else {
        mat?.dispose();
      }
    }
  });
}

function createBlockGeometry(shape: BlockShape): THREE.BufferGeometry {
  if (shape === 'rect') {
    return new THREE.BoxGeometry(1.92, 0.92, 0.92);
  }
  if (shape === 'tri') {
    const triShape = new THREE.Shape();
    triShape.moveTo(-0.46, -0.46);
    triShape.lineTo(0.46, -0.46);
    triShape.lineTo(0, 0.42);
    triShape.closePath();

    const geo = new THREE.ExtrudeGeometry(triShape, {
      depth: 0.92,
      bevelEnabled: false,
    });
    geo.translate(0, 0, -0.46);
    return geo;
  }
  return new THREE.BoxGeometry(0.92, 0.92, 0.92);
}

interface SceneApi {
  rebuildGrid: (gridSize: number) => void;
  rebuildTower: (blocks: Map<string, BlockInfo>, gridSize: number) => void;
  resetCamera: (gridSize: number) => void;
}

export function MenaraWarna3DEngine({
  config,
  muted,
  onToggleMute,
  onComplete,
  onLoadProgress,
  onReady,
}: MenaraWarna3DEngineProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const targetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sceneApiRef = useRef<SceneApi | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const defaultDiff = config.defaultDifficulty ?? 'sd';
  const defaultRounds = config.defaultRounds ?? 5;

  // UI state
  const [screen, setScreen] = useState<ScreenView>('menu');
  const [openMenuPanel, setOpenMenuPanel] = useState<'solo' | 'student' | 'teacher' | null>('solo');
  const [soloDiff, setSoloDiff] = useState<MenaraWarnaDifficultyKey>(defaultDiff);
  const [teacherDiff, setTeacherDiff] = useState<MenaraWarnaDifficultyKey>(defaultDiff);
  const [teacherRounds, setTeacherRounds] = useState<number>(defaultRounds);

  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [studentNameInput, setStudentNameInput] = useState('');
  const [activeRoomCode, setActiveRoomCode] = useState('');
  const [teacherRoom, setTeacherRoom] = useState<MenaraRoomState | null>(null);
  const [waitRoomInfo, setWaitRoomInfo] = useState<{
    code: string;
    diff: MenaraWarnaDifficultyKey;
    rounds: number;
    studentName: string;
  } | null>(null);

  // Active gameplay UI state
  const [activeDiff, setActiveDiff] = useState<MenaraWarnaDifficultyKey>(defaultDiff);
  const [round, setRound] = useState(1);
  const [maxRounds, setMaxRounds] = useState(defaultRounds);
  const [score, setScore] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [accuracy, setAccuracy] = useState(0);
  const [selectedColorIdx, setSelectedColorIdx] = useState(0);
  const [selectedShape, setSelectedShape] = useState<BlockShape>('cube');
  const [isTransparent, setIsTransparent] = useState(false);
  const [eraserMode, setEraserMode] = useState(false);
  const [hintVisible, setHintVisible] = useState(true);
  const [targetViewRot, setTargetViewRot] = useState(0);

  const [modal, setModal] = useState<ModalState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Mutable gameplay refs for Three.js handlers & timers
  const mutedRef = useRef(muted);
  const modeRef = useRef<PlayMode>('menu');
  const screenRef = useRef<ScreenView>('menu');
  const activeDiffRef = useRef<MenaraWarnaDifficultyKey>(defaultDiff);
  const roundRef = useRef(1);
  const maxRoundsRef = useRef(defaultRounds);
  const scoreRef = useRef(0);
  const totalElapsedRef = useRef(0);
  const roundElapsedRef = useRef(0);
  const gridSizeRef = useRef(DIFFICULTIES[defaultDiff].grid);
  const maxHeightRef = useRef(DIFFICULTIES[defaultDiff].maxH);
  const selectedColorRef = useRef(0);
  const selectedShapeRef = useRef<BlockShape>('cube');
  const isTransparentRef = useRef(false);
  const eraserModeRef = useRef(false);
  const targetViewRotRef = useRef(0);
  const targetBlocksRef = useRef<Map<string, BlockInfo>>(new Map());
  const playerBlocksRef = useRef<Map<string, BlockInfo>>(new Map());
  const historyStackRef = useRef<HistoryEntry[]>([]);
  const studentIdRef = useRef(`mw_${Math.random().toString(36).slice(2, 9)}`);
  const activeRoomCodeRef = useRef('');
  const toastSeqRef = useRef(0);

  const onLoadProgressRef = useRef(onLoadProgress);
  const onReadyRef = useRef(onReady);
  onLoadProgressRef.current = onLoadProgress;
  onReadyRef.current = onReady;
  mutedRef.current = muted;
  screenRef.current = screen;

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    toastSeqRef.current += 1;
    const id = toastSeqRef.current;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 2600);
  }, []);

  const broadcastRoomUpdate = useCallback((code: string) => {
    try {
      channelRef.current?.postMessage({ type: 'room_update', code });
    } catch {
      // Abaikan jika BroadcastChannel tidak aktif
    }
  }, []);

  const syncStudentProgress = useCallback(
    (status: 'waiting' | 'playing' | 'done') => {
      if (modeRef.current !== 'student' || !activeRoomCodeRef.current) return;
      const room = readRoom(activeRoomCodeRef.current);
      if (!room) return;
      const prevStu = room.students[studentIdRef.current];
      if (!prevStu) return;
      room.students[studentIdRef.current] = {
        ...prevStu,
        score: scoreRef.current,
        round: roundRef.current,
        status,
        updatedAt: Date.now(),
      };
      writeRoom(room);
      broadcastRoomUpdate(room.code);
    },
    [broadcastRoomUpdate]
  );

  const calculateAccuracy = useCallback((): number => {
    const totalTarget = targetBlocksRef.current.size;
    if (totalTarget === 0) return 0;

    let matches = 0;
    targetBlocksRef.current.forEach((t, key) => {
      const p = playerBlocksRef.current.get(key);
      if (!p) return;
      if (
        p.colorIdx === t.colorIdx &&
        p.shape === t.shape &&
        Boolean(p.transparent) === Boolean(t.transparent)
      ) {
        matches += 1;
      }
    });

    const extra = Math.max(0, playerBlocksRef.current.size - totalTarget);
    const raw = ((matches - extra * 0.5) / totalTarget) * 100;
    return Math.max(0, Math.min(100, Math.round(raw)));
  }, []);

  const updateAccuracyDisplay = useCallback(() => {
    setAccuracy(calculateAccuracy());
  }, [calculateAccuracy]);

  const drawTargetPreview = useCallback((rotOverride?: number) => {
    const canvas = targetCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const g = gridSizeRef.current;
    const rot = rotOverride ?? targetViewRotRef.current;
    let tileW = g === 2 ? 22 : 16;
    let tileH = tileW * 0.5;
    let cubeH = tileW * 0.68;

    const rotCoord = (x: number, z: number) => {
      const max = g - 1;
      if (rot === 1) return { rx: z, rz: max - x };
      if (rot === 2) return { rx: max - x, rz: max - z };
      if (rot === 3) return { rx: max - z, rz: x };
      return { rx: x, rz: z };
    };

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const expand = (px: number, py: number) => {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    };

    const rawIso = (rx: number, y: number, rz: number) => ({
      px: (rx - rz) * tileW * 0.86,
      py: (rx + rz - (g - 1)) * tileH - y * cubeH,
    });

    for (let x = 0; x < g; x += 1) {
      for (let z = 0; z < g; z += 1) {
        const { rx, rz } = rotCoord(x, z);
        const p = rawIso(rx, 0, rz);
        expand(p.px - tileW * 0.86, p.py - tileH);
        expand(p.px + tileW * 0.86, p.py + tileH);
      }
    }

    const frontCoordPreview = rotCoord((g - 1) / 2, g - 0.35);
    const fpPreview = rawIso(frontCoordPreview.rx, 0, frontCoordPreview.rz);
    expand(fpPreview.px - 5, fpPreview.py + 14);
    expand(fpPreview.px + 5, fpPreview.py + 14);

    targetBlocksRef.current.forEach((info, key) => {
      const [x, y, z] = key.split(',').map(Number);
      const { rx, rz } = rotCoord(x, z);
      const p = rawIso(rx, y, rz);
      expand(p.px - tileW * 0.86, p.py - tileH - cubeH);
      expand(p.px + tileW * 0.86, p.py + tileH);
      if (info.shape === 'rect') {
        const end = rotCoord(x + 1, z);
        const p2 = rawIso(end.rx, y, end.rz);
        expand(p2.px - tileW * 0.86, p2.py - tileH - cubeH);
        expand(p2.px + tileW * 0.86, p2.py + tileH);
      }
    });

    const pad = 10;
    const rawW = Math.max(1, maxX - minX);
    const rawH = Math.max(1, maxY - minY);
    const fitScale = Math.min((canvas.width - pad * 2) / rawW, (canvas.height - pad * 2) / rawH, 1.15);

    tileW *= fitScale;
    tileH *= fitScale;
    cubeH *= fitScale;

    const originX = canvas.width / 2 - ((minX + maxX) / 2) * fitScale;
    const originY = canvas.height / 2 - ((minY + maxY) / 2) * fitScale;

    const iso = (rx: number, y: number, rz: number) => ({
      px: originX + (rx - rz) * tileW * 0.86,
      py: originY + (rx + rz - (g - 1)) * tileH - y * cubeH,
    });

    // Alas petak isometrik
    for (let x = 0; x < g; x += 1) {
      for (let z = 0; z < g; z += 1) {
        const { rx, rz } = rotCoord(x, z);
        const p = iso(rx, 0, rz);
        ctx.beginPath();
        ctx.moveTo(p.px, p.py - tileH);
        ctx.lineTo(p.px + tileW * 0.86, p.py);
        ctx.lineTo(p.px, p.py + tileH);
        ctx.lineTo(p.px - tileW * 0.86, p.py);
        ctx.closePath();
        ctx.fillStyle = (x + z) % 2 === 0 ? '#334155' : '#475569';
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,23,42,0.5)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Titik biru penanda sisi depan (selaras dengan bar cyan pada alas 3D)
    const frontCoord = rotCoord((g - 1) / 2, g - 0.35);
    const fp = iso(frontCoord.rx, 0, frontCoord.rz);
    ctx.beginPath();
    ctx.arc(fp.px, fp.py + 10, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#38bdf8';
    ctx.fill();

    const items: Array<{
      rx: number;
      y: number;
      rz: number;
      sortDepth: number;
      colorIdx: number;
      shape: BlockShape;
      transparent: boolean;
    }> = [];

    targetBlocksRef.current.forEach((info, key) => {
      const [x, y, z] = key.split(',').map(Number);
      const { rx, rz } = rotCoord(x, z);
      let sortDepth = rx + rz;
      if (info.shape === 'rect') {
        const end = rotCoord(x + 1, z);
        sortDepth = Math.min(rx + rz, end.rx + end.rz) + 0.05;
      }
      items.push({ rx, y, rz, sortDepth, ...info });
    });
    items.sort((a, b) => a.sortDepth - b.sortDepth || a.y - b.y);

    items.forEach(({ rx, y, colorIdx, shape, transparent, rz }) => {
      const p = iso(rx, y, rz);
      const c = (COLORS[colorIdx] || COLORS[0]).css;
      const w = tileW * 0.82;
      const h = tileH * 0.94;

      ctx.save();
      ctx.globalAlpha = transparent ? 0.48 : 1.0;
      ctx.strokeStyle = transparent ? '#e0f2fe' : '#0f172a';
      ctx.lineWidth = transparent ? 1.25 : 1.1;
      if (transparent) ctx.setLineDash([3, 2]);

      if (shape === 'tri') {
        const apexF = { x: p.px - w * 0.5, y: p.py + h * 0.5 - cubeH * 0.95 };
        const apexB = { x: p.px + w * 0.5, y: p.py - h * 0.5 - cubeH * 0.95 };
        const fl = { x: p.px - w, y: p.py };
        const fc = { x: p.px, y: p.py + h };
        const bc = { x: p.px + w, y: p.py };

        ctx.beginPath();
        ctx.moveTo(apexF.x, apexF.y);
        ctx.lineTo(apexB.x, apexB.y);
        ctx.lineTo(bc.x, bc.y);
        ctx.lineTo(fc.x, fc.y);
        ctx.closePath();
        ctx.fillStyle = c;
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(apexF.x, apexF.y);
        ctx.lineTo(fc.x, fc.y);
        ctx.lineTo(fl.x, fl.y);
        ctx.closePath();
        ctx.fillStyle = c;
        ctx.fill();
        ctx.stroke();
      } else if (shape === 'rect') {
        const dx = rectStepX(rot) * tileW * 0.86;
        const dy = rectStepY(rot) * tileH;
        const p2 = { px: p.px + dx, py: p.py + dy };
        const orderedPts = p.py <= p2.py ? [p, p2] : [p2, p];
        const minP = orderedPts[0];
        const maxP = orderedPts[1];

        orderedPts.forEach((pt) => {
          ctx.beginPath();
          ctx.moveTo(pt.px - w, pt.py - cubeH);
          ctx.lineTo(pt.px, pt.py + h - cubeH);
          ctx.lineTo(pt.px, pt.py + h);
          ctx.lineTo(pt.px - w, pt.py);
          ctx.closePath();
          ctx.fillStyle = c;
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(pt.px + w, pt.py - cubeH);
          ctx.lineTo(pt.px, pt.py + h - cubeH);
          ctx.lineTo(pt.px, pt.py + h);
          ctx.lineTo(pt.px + w, pt.py);
          ctx.closePath();
          ctx.fillStyle = c;
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(pt.px, pt.py - h - cubeH);
          ctx.lineTo(pt.px + w, pt.py - cubeH);
          ctx.lineTo(pt.px, pt.py + h - cubeH);
          ctx.lineTo(pt.px - w, pt.py - cubeH);
          ctx.closePath();
          ctx.fillStyle = c;
          ctx.fill();
          ctx.stroke();
        });

        ctx.beginPath();
        ctx.moveTo(minP.px, minP.py - cubeH);
        ctx.lineTo(maxP.px, maxP.py - cubeH);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(p.px - w, p.py - cubeH);
        ctx.lineTo(p.px, p.py + h - cubeH);
        ctx.lineTo(p.px, p.py + h);
        ctx.lineTo(p.px - w, p.py);
        ctx.closePath();
        ctx.fillStyle = c;
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(p.px + w, p.py - cubeH);
        ctx.lineTo(p.px, p.py + h - cubeH);
        ctx.lineTo(p.px, p.py + h);
        ctx.lineTo(p.px + w, p.py);
        ctx.closePath();
        ctx.fillStyle = c;
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(p.px, p.py - h - cubeH);
        ctx.lineTo(p.px + w, p.py - cubeH);
        ctx.lineTo(p.px, p.py + h - cubeH);
        ctx.lineTo(p.px - w, p.py - cubeH);
        ctx.closePath();
        ctx.fillStyle = c;
        ctx.fill();
        ctx.stroke();
      }

      ctx.setLineDash([]);

      if (transparent) {
        ctx.globalAlpha = 0.82;
        ctx.beginPath();
        ctx.moveTo(p.px - tileW * 0.34, p.py - cubeH * 0.85);
        ctx.lineTo(p.px + tileW * 0.14, p.py - tileH * 0.4 - cubeH * 0.85);
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      ctx.restore();
    });
  }, []);

  const generateTargetPattern = useCallback(
    (diffKey: MenaraWarnaDifficultyKey) => {
      const diff = DIFFICULTIES[diffKey];
      gridSizeRef.current = diff.grid;
      maxHeightRef.current = diff.maxH;
      targetBlocksRef.current.clear();
      playerBlocksRef.current.clear();
      historyStackRef.current = [];
      targetViewRotRef.current = 0;
      roundElapsedRef.current = 0;
      setTargetViewRot(0);
      setElapsedSeconds(0);

      if (selectedColorRef.current >= diff.colorCount) {
        selectedColorRef.current = 0;
        setSelectedColorIdx(0);
      }

      const heights = Array.from({ length: diff.grid }, () => Array<number>(diff.grid).fill(0));
      const targetCount =
        Math.floor(Math.random() * (diff.maxBlocks - diff.minBlocks + 1)) + diff.minBlocks;

      let placed = 0;
      let guard = 0;
      let transparentCount = 0;
      while (placed < targetCount && guard < 180) {
        guard += 1;
        const x = Math.floor(Math.random() * diff.grid);
        const z = Math.floor(Math.random() * diff.grid);
        const h = heights[x][z];
        if (h < diff.maxH) {
          const colorIdx = Math.floor(Math.random() * diff.colorCount);
          const forceTrans = placed === targetCount - 1 && transparentCount === 0;
          const transparent = forceTrans || Math.random() < 0.32;
          if (transparent) transparentCount += 1;

          let shape: BlockShape = 'cube';
          const canRect = x < diff.grid - 1 && heights[x + 1][z] === h;
          if (canRect && Math.random() > 0.62) {
            shape = 'rect';
          }

          targetBlocksRef.current.set(keyOf(x, h, z), { colorIdx, shape, transparent });
          heights[x][z] += 1;
          if (shape === 'rect') {
            heights[x + 1][z] += 1;
          }
          placed += 1;
        }
      }

      // Pastikan segitiga hanya diletakkan di puncak tumpukan dan bukan balok 2 petak
      const topKeys: string[] = [];
      targetBlocksRef.current.forEach((item, key) => {
        if (item.shape === 'rect') return;
        const [x, y, z] = key.split(',').map(Number);
        if (y === heights[x][z] - 1) {
          topKeys.push(key);
        }
      });
      if (topKeys.length > 0) {
        const triCount = diffKey === 'sd' ? 1 : Math.min(2, topKeys.length);
        const shuffled = [...topKeys].sort(() => Math.random() - 0.5);
        for (let i = 0; i < triCount; i += 1) {
          const tk = shuffled[i];
          const item = targetBlocksRef.current.get(tk);
          if (item) {
            targetBlocksRef.current.set(tk, { ...item, shape: 'tri' });
          }
        }
      }

      sceneApiRef.current?.rebuildGrid(diff.grid);
      sceneApiRef.current?.rebuildTower(playerBlocksRef.current, diff.grid);
      sceneApiRef.current?.resetCamera(diff.grid);
      updateAccuracyDisplay();
      window.requestAnimationFrame(() => drawTargetPreview(0));
    },
    [drawTargetPreview, updateAccuracyDisplay]
  );

  const getColumnTopY = useCallback((gx: number, gz: number): number => {
    let maxY = -1;
    playerBlocksRef.current.forEach((info, key) => {
      const [x, y, z] = key.split(',').map(Number);
      if (z === gz && (x === gx || (info.shape === 'rect' && x + 1 === gx)) && y > maxY) {
        maxY = y;
      }
    });
    return maxY;
  }, []);

  const addBlockAt = useCallback(
    (gx: number, gz: number) => {
      const shape = selectedShapeRef.current;
      let anchorX = gx;

      if (shape === 'rect') {
        if (anchorX >= gridSizeRef.current - 1) anchorX = gridSizeRef.current - 2;
        if (anchorX < 0) {
          pushToast('Grid terlalu kecil untuk persegi panjang!', 'warn');
          return;
        }
      }

      const nextY =
        shape === 'rect'
          ? Math.max(getColumnTopY(anchorX, gz), getColumnTopY(anchorX + 1, gz)) + 1
          : getColumnTopY(anchorX, gz) + 1;

      if (nextY >= maxHeightRef.current) {
        pushToast(`Maksimal tinggi ${maxHeightRef.current} bangun ruang!`, 'warn');
        return;
      }

      const k = keyOf(anchorX, nextY, gz);
      const info: BlockInfo = {
        colorIdx: selectedColorRef.current,
        shape,
        transparent: isTransparentRef.current,
      };
      playerBlocksRef.current.set(k, info);
      historyStackRef.current.push({ action: 'add', key: k, info });
      playMenaraSfx('place', mutedRef.current);
      sceneApiRef.current?.rebuildTower(playerBlocksRef.current, gridSizeRef.current);
      updateAccuracyDisplay();
    },
    [getColumnTopY, pushToast, updateAccuracyDisplay]
  );

  const removeBlockAt = useCallback(
    (gx: number, gy: number, gz: number) => {
      const k = keyOf(gx, gy, gz);
      const prev = playerBlocksRef.current.get(k);
      if (!prev) return;
      playerBlocksRef.current.delete(k);

      const shifted: Array<{ from: number; to: number }> = [];
      for (let y = gy + 1; y < maxHeightRef.current; y += 1) {
        const aboveKey = keyOf(gx, y, gz);
        const aboveBlock = playerBlocksRef.current.get(aboveKey);
        if (aboveBlock && aboveBlock.shape !== 'rect') {
          playerBlocksRef.current.delete(aboveKey);
          playerBlocksRef.current.set(keyOf(gx, y - 1, gz), aboveBlock);
          shifted.push({ from: y, to: y - 1 });
        }
      }

      historyStackRef.current.push({ action: 'remove', key: k, prev, gx, gy, gz, shifted });
      playMenaraSfx('remove', mutedRef.current);
      sceneApiRef.current?.rebuildTower(playerBlocksRef.current, gridSizeRef.current);
      updateAccuracyDisplay();
    },
    [updateAccuracyDisplay]
  );

  const undoLastBlock = useCallback(() => {
    if (historyStackRef.current.length === 0) {
      pushToast('Belum ada langkah untuk dibatalkan', 'info');
      return;
    }
    const last = historyStackRef.current.pop();
    if (!last) return;

    if (last.action === 'add') {
      playerBlocksRef.current.delete(last.key);
    } else if (last.action === 'remove' && last.prev) {
      const shifted = last.shifted ?? [];
      for (let i = shifted.length - 1; i >= 0; i -= 1) {
        const s = shifted[i];
        const fromK = keyOf(last.gx ?? 0, s.to, last.gz ?? 0);
        const toK = keyOf(last.gx ?? 0, s.from, last.gz ?? 0);
        const b = playerBlocksRef.current.get(fromK);
        if (b) {
          playerBlocksRef.current.delete(fromK);
          playerBlocksRef.current.set(toK, b);
        }
      }
      playerBlocksRef.current.set(last.key, last.prev);
    }

    playMenaraSfx('remove', mutedRef.current);
    sceneApiRef.current?.rebuildTower(playerBlocksRef.current, gridSizeRef.current);
    updateAccuracyDisplay();
  }, [pushToast, updateAccuracyDisplay]);

  const addBlockAtRef = useRef(addBlockAt);
  const removeBlockAtRef = useRef(removeBlockAt);
  addBlockAtRef.current = addBlockAt;
  removeBlockAtRef.current = removeBlockAt;

  // Mount Three.js scene once (ditunda 1 frame agar progress bar muncul instan)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let frameId = 0;
    let cleanupScene: (() => void) | null = null;

    onLoadProgressRef.current?.(28, 'Menyiapkan studio 3D Menara Warna...');

    const mountRafId = window.requestAnimationFrame(() => {
      if (disposed) return;

      try {
        const width = Math.max(container.clientWidth, 320);
        const height = Math.max(container.clientHeight, 320);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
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
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.touchAction = 'none';
        container.appendChild(renderer.domElement);

        onLoadProgressRef.current?.(56, 'Menyiapkan pencahayaan & alas grid 3D...');

        const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x334155, 0.88);
        scene.add(hemiLight);

        const dirLight = new THREE.DirectionalLight(0xffffff, 0.96);
        dirLight.position.set(6, 12, 8);
        dirLight.castShadow = !isSoftwareGl;
        dirLight.shadow.mapSize.set(512, 512);
        scene.add(dirLight);

        const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.36);
        fillLight.position.set(-7, 5, -6);
        scene.add(fillLight);

        const decorGroup = new THREE.Group();
        const baseGroup = new THREE.Group();
        const blocksGroup = new THREE.Group();
        scene.add(decorGroup);
        scene.add(baseGroup);
        scene.add(blocksGroup);

        // Partikel bangun ruang melayang di latar 3D
        const decorColors = [0x38bdf8, 0xa855f7, 0x34d399, 0xfbbf24, 0xf472b6];
        const sharedDecorBox = new THREE.BoxGeometry(1, 1, 1);
        const sharedDecorOct = new THREE.OctahedronGeometry(0.7);
        const decorMats = decorColors.map(
          (col) =>
            new THREE.MeshStandardMaterial({
              color: col,
              transparent: true,
              opacity: 0.22,
              roughness: 0.25,
              metalness: 0.2,
            })
        );
        for (let i = 0; i < 18; i += 1) {
          const size = 0.22 + Math.random() * 0.38;
          const dMesh = new THREE.Mesh(
            i % 2 === 0 ? sharedDecorBox : sharedDecorOct,
            decorMats[i % decorMats.length]
          );
          dMesh.scale.setScalar(size);
          const angle = (i / 18) * Math.PI * 2;
          const dist = 7.5 + Math.random() * 5.5;
          const baseY = -1.5 + Math.random() * 7.5;
          dMesh.position.set(Math.cos(angle) * dist, baseY, Math.sin(angle) * dist);
          dMesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
          dMesh.userData = {
            baseY,
            speed: 0.4 + Math.random() * 0.6,
            phase: Math.random() * Math.PI * 2,
          };
          decorGroup.add(dMesh);
        }

        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();
        let baseTiles: THREE.Mesh[] = [];
        let blockMeshes: THREE.Mesh[] = [];

        let orbitTheta = Math.PI * 0.25;
        let orbitPhi = Math.PI * 0.33;
        let orbitRadius = 8.0;
        let isDragging = false;
        let dragMoved = false;
        let dragStartX = 0;
        let dragStartY = 0;
        let lastDragX = 0;
        let lastDragY = 0;
        let lastPinchDist = 0;

        const getBaseOrbitRadius = (gridSize: number) => {
          const base = gridSize === 2 ? 7.6 : 9.0;
          const w = container.clientWidth || 1;
          const h = container.clientHeight || 1;
          const aspect = w / h;
          return aspect < 0.78 ? base * 1.28 : aspect < 1.0 ? base * 1.12 : base;
        };

        const updateCameraPosition = () => {
          const targetY = 1.1;
          const x = orbitRadius * Math.sin(orbitPhi) * Math.sin(orbitTheta);
          const y = orbitRadius * Math.cos(orbitPhi) + targetY;
          const z = orbitRadius * Math.sin(orbitPhi) * Math.cos(orbitTheta);
          camera.position.set(x, y, z);
          camera.lookAt(0, targetY, 0);
        };

        const rebuildGrid = (gridSize: number) => {
          while (baseGroup.children.length > 0) {
            const child = baseGroup.children[0];
            baseGroup.remove(child);
            disposeObjectTree(child);
          }
          baseTiles = [];

          const offset = (gridSize - 1) / 2;
          const plateGeo = new THREE.BoxGeometry(gridSize + 0.5, 0.18, gridSize + 0.5);
          const plateMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
          const plate = new THREE.Mesh(plateGeo, plateMat);
          plate.position.y = -0.09;
          plate.receiveShadow = true;
          baseGroup.add(plate);

          const frontGeo = new THREE.BoxGeometry(0.7, 0.08, 0.12);
          const frontMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
          const frontBar = new THREE.Mesh(frontGeo, frontMat);
          frontBar.position.set(0, 0.02, offset + 0.62);
          baseGroup.add(frontBar);

          const tileGeo = new THREE.BoxGeometry(0.94, 0.06, 0.94);
          const matEven = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
          const matOdd = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 });

          for (let x = 0; x < gridSize; x += 1) {
            for (let z = 0; z < gridSize; z += 1) {
              const checker = (x + z) % 2 === 0;
              const tile = new THREE.Mesh(tileGeo, checker ? matEven : matOdd);
              tile.position.set(x - offset, 0.03, z - offset);
              tile.receiveShadow = true;
              tile.userData = { type: 'tile', gx: x, gz: z };
              baseGroup.add(tile);
              baseTiles.push(tile);
            }
          }
        };

        const rebuildTower = (blocks: Map<string, BlockInfo>, gridSize: number) => {
          while (blocksGroup.children.length > 0) {
            const child = blocksGroup.children[0];
            blocksGroup.remove(child);
            disposeObjectTree(child);
          }
          blockMeshes = [];

          const offset = (gridSize - 1) / 2;
          blocks.forEach((info, key) => {
            const [gx, gy, gz] = key.split(',').map(Number);
            const c = COLORS[info.colorIdx] || COLORS[0];
            const geo = createBlockGeometry(info.shape);
            const mat = new THREE.MeshStandardMaterial({
              color: c.hex,
              roughness: info.transparent ? 0.12 : 0.35,
              metalness: info.transparent ? 0.15 : 0.08,
              transparent: Boolean(info.transparent),
              opacity: info.transparent ? 0.42 : 1.0,
              depthWrite: !info.transparent,
            });
            const mesh = new THREE.Mesh(geo, mat);
            const posX = info.shape === 'rect' ? gx - offset + 0.5 : gx - offset;
            mesh.position.set(posX, gy + 0.5, gz - offset);
            mesh.castShadow = !info.transparent && !isSoftwareGl;
            mesh.receiveShadow = true;
            mesh.userData = { type: 'block', gx, gy, gz };

            const edges = new THREE.EdgesGeometry(geo);
            const lineMat = new THREE.LineBasicMaterial({
              color: info.transparent ? 0xe0f2fe : 0x0f172a,
              transparent: true,
              opacity: info.transparent ? 0.85 : 0.28,
            });
            const line = new THREE.LineSegments(edges, lineMat);
            mesh.add(line);

            blocksGroup.add(mesh);
            blockMeshes.push(mesh);
          });
        };

        const resetCamera = (gridSize: number) => {
          orbitTheta = Math.PI * 0.25;
          orbitPhi = Math.PI * 0.33;
          orbitRadius = getBaseOrbitRadius(gridSize);
          updateCameraPosition();
        };

        sceneApiRef.current = { rebuildGrid, rebuildTower, resetCamera };

        // Bangun alas awal sehingga frame pertama sudah berisi studio 3D lengkap
        rebuildGrid(gridSizeRef.current);
        resetCamera(gridSizeRef.current);
        onLoadProgressRef.current?.(86, 'Merender bingkai pertama studio 3D...');

        const handlePointerTap = (clientX: number, clientY: number, forceErase: boolean) => {
          if (screenRef.current !== 'game') return;
          const rect = renderer.domElement.getBoundingClientRect();
          pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
          pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

          raycaster.setFromCamera(pointer, camera);
          const targets = [...blockMeshes, ...baseTiles];
          const hits = raycaster.intersectObjects(targets, false);
          if (hits.length === 0) return;

          const data = hits[0].object.userData as {
            type?: string;
            gx?: number;
            gy?: number;
            gz?: number;
          };

          if (forceErase || eraserModeRef.current) {
            if (data.type === 'block' && data.gx !== undefined && data.gy !== undefined && data.gz !== undefined) {
              removeBlockAtRef.current(data.gx, data.gy, data.gz);
            }
            return;
          }

          if ((data.type === 'tile' || data.type === 'block') && data.gx !== undefined && data.gz !== undefined) {
            addBlockAtRef.current(data.gx, data.gz);
          }
        };

        const dom = renderer.domElement;
        const onPointerDown = (e: PointerEvent) => {
          if (e.button === 2) return;
          isDragging = true;
          dragMoved = false;
          dragStartX = lastDragX = e.clientX;
          dragStartY = lastDragY = e.clientY;
        };
        const onPointerMove = (e: PointerEvent) => {
          if (!isDragging) return;
          const dx = e.clientX - lastDragX;
          const dy = e.clientY - lastDragY;
          if (Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY) > 6) {
            dragMoved = true;
          }
          lastDragX = e.clientX;
          lastDragY = e.clientY;
          orbitTheta -= dx * 0.008;
          orbitPhi = Math.max(0.28, Math.min(Math.PI * 0.48, orbitPhi - dy * 0.008));
          updateCameraPosition();
        };
        const onPointerUp = (e: PointerEvent) => {
          if (!isDragging) return;
          isDragging = false;
          if (!dragMoved) {
            handlePointerTap(e.clientX, e.clientY, false);
          }
        };
        const onContextMenu = (e: MouseEvent) => {
          e.preventDefault();
          handlePointerTap(e.clientX, e.clientY, true);
        };
        const onTouchStart = (e: TouchEvent) => {
          if (e.touches.length === 2) {
            isDragging = false;
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            lastPinchDist = Math.hypot(dx, dy);
          }
        };
        const onTouchMove = (e: TouchEvent) => {
          if (e.touches.length === 2) {
            e.preventDefault();
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            if (lastPinchDist > 0) {
              orbitRadius = Math.max(5.0, Math.min(16.0, orbitRadius - (dist - lastPinchDist) * 0.025));
              updateCameraPosition();
            }
            lastPinchDist = dist;
          }
        };
        const onTouchEnd = () => {
          lastPinchDist = 0;
        };
        const onWheel = (e: WheelEvent) => {
          e.preventDefault();
          orbitRadius = Math.max(5.0, Math.min(16.0, orbitRadius + e.deltaY * 0.005));
          updateCameraPosition();
        };

        dom.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        dom.addEventListener('contextmenu', onContextMenu);
        dom.addEventListener('touchstart', onTouchStart, { passive: true });
        dom.addEventListener('touchmove', onTouchMove, { passive: false });
        dom.addEventListener('touchend', onTouchEnd, { passive: true });
        dom.addEventListener('wheel', onWheel, { passive: false });

        const handleResize = () => {
          if (disposed) return;
          const w = Math.max(container.clientWidth, 320);
          const h = Math.max(container.clientHeight, 320);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          orbitRadius = Math.min(16.0, Math.max(getBaseOrbitRadius(gridSizeRef.current), orbitRadius));
          updateCameraPosition();
        };

        const resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(container);

        const afterDraw = (cb: () => void) => {
          const gl = renderer.getContext() as WebGL2RenderingContext;
          if (!gl || typeof gl.fenceSync !== 'function') {
            frameId = window.setTimeout(cb, 65);
            return;
          }
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
            if (status === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 65);
            }
          };
          frameId = window.setTimeout(poll, 5);
        };

        let firstFrameSent = false;
        const clock = new THREE.Clock();

        const tick = () => {
          if (disposed) return;
          const t = clock.getElapsedTime();
          decorGroup.children.forEach((obj) => {
            const d = obj.userData as { baseY?: number; speed?: number; phase?: number };
            obj.position.y =
              (d.baseY ?? 0) + Math.sin(t * (d.speed ?? 0.5) + (d.phase ?? 0)) * 0.35;
            obj.rotation.x += 0.003;
            obj.rotation.y += 0.004;
          });

          renderer.render(scene, camera);

          if (!firstFrameSent) {
            firstFrameSent = true;
            onLoadProgressRef.current?.(96, 'Menara Warna 3D siap!');
            onReadyRef.current?.();
          }

          if (isSoftwareGl) afterDraw(tick);
          else frameId = window.requestAnimationFrame(tick);
        };

        tick();

        cleanupScene = () => {
          window.cancelAnimationFrame(frameId);
          window.clearTimeout(frameId);
          resizeObserver.disconnect();
          dom.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);
          dom.removeEventListener('contextmenu', onContextMenu);
          dom.removeEventListener('touchstart', onTouchStart);
          dom.removeEventListener('touchmove', onTouchMove);
          dom.removeEventListener('touchend', onTouchEnd);
          dom.removeEventListener('wheel', onWheel);

          sceneApiRef.current = null;
          disposeObjectTree(scene);
          sharedDecorBox.dispose();
          sharedDecorOct.dispose();
          decorMats.forEach((m) => m.dispose());
          renderer.dispose();
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement);
          }
        };
      } catch {
        onReadyRef.current?.();
      }
    });

    return () => {
      disposed = true;
      window.cancelAnimationFrame(mountRafId);
      cleanupScene?.();
    };
  }, []);

  // Timer saat sedang bermain
  useEffect(() => {
    if (screen !== 'game') return;
    const id = window.setInterval(() => {
      roundElapsedRef.current += 1;
      totalElapsedRef.current += 1;
      setElapsedSeconds(roundElapsedRef.current);
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen]);

  // Shortcut Ctrl+Z / Cmd+Z
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screenRef.current !== 'game') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undoLastBlock();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoLastBlock]);

  const startGameSession = useCallback(
    (mode: PlayMode, diffKey: MenaraWarnaDifficultyKey, roundsTotal: number) => {
      modeRef.current = mode;
      activeDiffRef.current = diffKey;
      roundRef.current = 1;
      maxRoundsRef.current = roundsTotal;
      scoreRef.current = 0;
      totalElapsedRef.current = 0;
      roundElapsedRef.current = 0;
      eraserModeRef.current = false;

      setActiveDiff(diffKey);
      setRound(1);
      setMaxRounds(roundsTotal);
      setScore(0);
      setElapsedSeconds(0);
      setEraserMode(false);
      setHintVisible(true);
      setScreen('game');

      window.requestAnimationFrame(() => {
        generateTargetPattern(diffKey);
      });
    },
    [generateTargetPattern]
  );

  // BroadcastChannel & localStorage listener untuk Mode Guru / Murid
  useEffect(() => {
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(BC_CHANNEL_NAME);
      channelRef.current = bc;
      bc.onmessage = (ev) => {
        const msg = ev.data as { type?: string; code?: string } | null;
        if (!msg || !msg.code || msg.code !== activeRoomCodeRef.current) return;
        const latest = readRoom(msg.code);
        if (!latest) return;

        if (modeRef.current === 'teacher') {
          setTeacherRoom(latest);
        } else if (screenRef.current === 'wait' || modeRef.current === 'student') {
          if (latest.status === 'playing' && screenRef.current === 'wait') {
            startGameSession('student', latest.difficulty, latest.maxRounds);
            syncStudentProgress('playing');
          } else if (latest.status === 'finished' && screenRef.current === 'game') {
            setModal({
              icon: '🏁',
              title: 'Permainan Ditutup Guru',
              lines: [`Terima kasih telah bermain! Skor akhir kamu: ${scoreRef.current}.`],
              btnText: 'Simpan Skor & Selesai',
              secondaryBtnText: 'Kembali ke Menu',
              onPrimary: () => {
                setModal(null);
                onComplete({
                  score: scoreRef.current,
                  maxScore: maxRoundsRef.current * 200,
                  accuracy: calculateAccuracy(),
                  durationSpentSec: Math.max(1, totalElapsedRef.current),
                  summaryText: `Berhasil menyelesaikan tantangan Menara Warna 3D di kelas (${activeRoomCodeRef.current}) dengan skor ${scoreRef.current}.`,
                });
              },
              onSecondary: () => {
                setModal(null);
                modeRef.current = 'menu';
                setScreen('menu');
              },
            });
          }
        }
      };
    }

    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || !activeRoomCodeRef.current) return;
      if (ev.key !== `${ROOM_STORAGE_PREFIX}${activeRoomCodeRef.current}`) return;
      const latest = readRoom(activeRoomCodeRef.current);
      if (!latest) return;
      if (modeRef.current === 'teacher') {
        setTeacherRoom(latest);
      } else if (latest.status === 'playing' && screenRef.current === 'wait') {
        startGameSession('student', latest.difficulty, latest.maxRounds);
        syncStudentProgress('playing');
      }
    };

    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      bc?.close();
      channelRef.current = null;
    };
  }, [calculateAccuracy, onComplete, startGameSession, syncStudentProgress]);

  const handleCreateTeacherRoom = () => {
    playMenaraSfx('tap', muted);
    const code = generateRoomCode();
    const room: MenaraRoomState = {
      code,
      difficulty: teacherDiff,
      maxRounds: teacherRounds,
      status: 'waiting',
      students: {},
      createdAt: Date.now(),
    };
    writeRoom(room);
    activeRoomCodeRef.current = code;
    modeRef.current = 'teacher';
    setActiveRoomCode(code);
    setTeacherRoom(room);
    setScreen('teacher');
    pushToast(`Ruangan ${code} berhasil dibuat!`, 'success');
  };

  const handleJoinStudentRoom = () => {
    const code = roomCodeInput.trim().toUpperCase();
    const name = studentNameInput.trim();
    if (!code || !name) {
      pushToast('Masukkan kode ruangan dan nama panggilan!', 'warn');
      return;
    }
    const room = readRoom(code);
    if (!room) {
      pushToast('Kode ruangan tidak ditemukan! Buat ruangan di Mode Guru terlebih dahulu.', 'error');
      return;
    }

    playMenaraSfx('tap', muted);
    room.students[studentIdRef.current] = {
      id: studentIdRef.current,
      name,
      score: 0,
      round: 1,
      status: 'waiting',
      updatedAt: Date.now(),
    };
    writeRoom(room);
    broadcastRoomUpdate(code);

    activeRoomCodeRef.current = code;
    modeRef.current = 'student';
    setActiveRoomCode(code);
    setWaitRoomInfo({
      code,
      diff: room.difficulty,
      rounds: room.maxRounds,
      studentName: name,
    });
    setScreen('wait');
  };

  const handleCopyCode = () => {
    if (!activeRoomCode) return;
    navigator.clipboard?.writeText(activeRoomCode).catch(() => {});
    pushToast(`Kode ${activeRoomCode} disalin!`, 'success');
  };

  const handleTeacherStart = () => {
    if (!teacherRoom) return;
    playMenaraSfx('tap', muted);
    const updated: MenaraRoomState = { ...teacherRoom, status: 'playing' };
    writeRoom(updated);
    setTeacherRoom(updated);
    broadcastRoomUpdate(updated.code);
    pushToast('Permainan dimulai untuk semua murid!', 'success');
  };

  const handleTeacherFinish = () => {
    if (!teacherRoom) return;
    playMenaraSfx('tap', muted);
    const updated: MenaraRoomState = { ...teacherRoom, status: 'finished' };
    writeRoom(updated);
    setTeacherRoom(updated);
    broadcastRoomUpdate(updated.code);
    pushToast('Permainan selesai!', 'info');
  };

  const handleCheckTower = () => {
    const acc = calculateAccuracy();
    if (acc === 100) {
      playMenaraSfx('success', muted);
      const speedBonus = Math.max(0, 100 - roundElapsedRef.current);
      const roundScore = 100 + speedBonus;
      const newTotal = scoreRef.current + roundScore;
      scoreRef.current = newTotal;
      setScore(newTotal);
      syncStudentProgress('playing');

      if (roundRef.current >= maxRoundsRef.current) {
        syncStudentProgress('done');
        const finalScore = newTotal;
        const maxPossible = maxRoundsRef.current * 200;
        const spent = Math.max(1, totalElapsedRef.current);
        setModal({
          icon: '🎉',
          title: 'Permainan Selesai!',
          lines: [
            `Luar biasa! Kamu menyelesaikan semua ${maxRoundsRef.current} ronde.`,
          ],
          summaryHighlight: `Skor Akhir: ${finalScore} · Waktu: ${formatTime(spent)}`,
          btnText: 'Simpan Skor & Selesai',
          secondaryBtnText: 'Kembali ke Menu',
          onPrimary: () => {
            setModal(null);
            onComplete({
              score: finalScore,
              maxScore: maxPossible,
              accuracy: 100,
              durationSpentSec: spent,
              correctCount: maxRoundsRef.current,
              totalCount: maxRoundsRef.current,
              summaryText: `Menyelesaikan ${maxRoundsRef.current} ronde Menara Warna 3D (${DIFFICULTIES[activeDiffRef.current].label}) dengan skor ${finalScore}.`,
            });
          },
          onSecondary: () => {
            setModal(null);
            modeRef.current = 'menu';
            setScreen('menu');
          },
        });
      } else {
        const completedRound = roundRef.current;
        setModal({
          icon: '✨',
          title: 'Akurasi 100%!',
          lines: [`Hebat! Ronde ${completedRound} selesai.`],
          summaryHighlight: `Poin didapat: +${roundScore}`,
          btnText: 'Ronde Berikutnya →',
          onPrimary: () => {
            setModal(null);
            const nextRound = completedRound + 1;
            roundRef.current = nextRound;
            setRound(nextRound);
            generateTargetPattern(activeDiffRef.current);
            syncStudentProgress('playing');
          },
        });
      }
    } else {
      playMenaraSfx('check', muted);
      const issues: string[] = [];
      targetBlocksRef.current.forEach((t, key) => {
        const [x, y, z] = key.split(',').map(Number);
        const posLabel = `Tingkat ${y + 1} (${x + 1},${z + 1})`;
        const p = playerBlocksRef.current.get(key);
        if (!p) {
          issues.push(`• ${posLabel}: belum terpasang`);
          return;
        }
        const probs: string[] = [];
        if (p.colorIdx !== t.colorIdx) probs.push('warna');
        if (p.shape !== t.shape) {
          probs.push(`bentuk (seharusnya ${SHAPE_LABELS[t.shape]})`);
        }
        if (Boolean(p.transparent) !== Boolean(t.transparent)) {
          probs.push(t.transparent ? 'harus transparan' : 'harus solid');
        }
        if (probs.length > 0) issues.push(`• ${posLabel}: ${probs.join(', ')}`);
      });

      playerBlocksRef.current.forEach((_, key) => {
        if (!targetBlocksRef.current.has(key)) {
          const [x, y, z] = key.split(',').map(Number);
          issues.push(`• Tingkat ${y + 1} (${x + 1},${z + 1}): bangun ruang berlebih`);
        }
      });

      const visibleIssues = issues.slice(0, 6);
      if (issues.length > 6) {
        visibleIssues.push(`...dan ${issues.length - 6} lainnya.`);
      }

      setModal({
        icon: '🔍',
        title: `Akurasi ${acc}%`,
        lines: visibleIssues.length > 0 ? visibleIssues : ['Periksa kembali susunan bangun ruangmu.'],
        btnText: 'Perbaiki',
        onPrimary: () => setModal(null),
      });
    }
  };

  const activeColorCount = DIFFICULTIES[activeDiff].colorCount;
  const studentList = teacherRoom
    ? Object.values(teacherRoom.students).sort((a, b) => b.score - a.score)
    : [];
  const playingCount = studentList.filter((s) => s.status === 'playing').length;
  const doneCount = studentList.filter((s) => s.status === 'done').length;

  return (
    <div className="mw3d-studio-bg relative w-full h-[640px] sm:h-[700px] rounded-2xl overflow-hidden border border-slate-700/70 shadow-2xl text-slate-100 select-none">
      <div className="mw3d-dot-grid absolute inset-0 pointer-events-none" aria-hidden="true" />

      {/* Ilustrasi menara 3D latar belakang saat di Menu / Wait / Teacher */}
      {screen !== 'game' && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
          <svg
            className="mw3d-float-a absolute -left-8 bottom-4 sm:left-4 sm:bottom-8 w-52 sm:w-72 opacity-35"
            viewBox="0 0 260 280"
            fill="none"
          >
            <polygon points="130,262 232,208 130,154 28,208" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
            <polygon points="78,184 128,210 128,158 78,132" fill="#2563eb" stroke="#0f172a" strokeWidth="1.5" />
            <polygon points="128,210 178,184 178,132 128,158" fill="#3b82f6" stroke="#0f172a" strokeWidth="1.5" />
            <polygon points="128,158 178,132 128,106 78,132" fill="#60a5fa" stroke="#0f172a" strokeWidth="1.5" />
            <polygon points="36,158 130,206 130,174 36,126" fill="#ea580c" stroke="#0f172a" strokeWidth="1.5" />
            <polygon points="130,206 178,180 178,148 130,174" fill="#f97316" stroke="#0f172a" strokeWidth="1.5" />
            <polygon points="84,100 178,148 130,174 36,126" fill="#fb923c" stroke="#0f172a" strokeWidth="1.5" />
            <g opacity="0.6">
              <polygon points="128,156 178,130 178,78 128,104" fill="#06b6d4" stroke="#e0f2fe" strokeWidth="1.5" strokeDasharray="4 3" />
              <polygon points="78,130 128,156 128,104 78,78" fill="#0891b2" stroke="#e0f2fe" strokeWidth="1.5" strokeDasharray="4 3" />
              <polygon points="128,104 178,78 128,52 78,78" fill="#67e8f9" stroke="#e0f2fe" strokeWidth="1.5" strokeDasharray="4 3" />
            </g>
            <polygon points="103,72 153,98 128,36" fill="#9333ea" stroke="#0f172a" strokeWidth="1.5" />
            <polygon points="153,98 192,76 128,36" fill="#a855f7" stroke="#0f172a" strokeWidth="1.5" />
          </svg>

          <svg
            className="mw3d-float-b absolute -right-10 top-6 sm:right-6 sm:top-10 w-48 sm:w-64 opacity-30"
            viewBox="0 0 240 240"
            fill="none"
          >
            <polygon points="72,172 122,198 122,146 72,120" fill="#16a34a" stroke="#0f172a" strokeWidth="1.5" />
            <polygon points="122,198 172,172 172,120 122,146" fill="#22c55e" stroke="#0f172a" strokeWidth="1.5" />
            <polygon points="122,146 172,120 122,94 72,120" fill="#4ade80" stroke="#0f172a" strokeWidth="1.5" />
            <g opacity="0.9">
              <polygon points="132,124 172,104 172,62 132,82" fill="#eab308" stroke="#0f172a" strokeWidth="1.4" />
              <polygon points="92,104 132,124 132,82 92,62" fill="#ca8a04" stroke="#0f172a" strokeWidth="1.4" />
              <polygon points="132,82 172,62 132,42 92,62" fill="#fde047" stroke="#0f172a" strokeWidth="1.4" />
            </g>
            <g opacity="0.58">
              <polygon points="48,96 88,116 68,62" fill="#ec4899" stroke="#fce7f3" strokeWidth="1.4" strokeDasharray="4 3" />
              <polygon points="88,116 118,98 68,62" fill="#f472b6" stroke="#fce7f3" strokeWidth="1.4" strokeDasharray="4 3" />
            </g>
          </svg>
        </div>
      )}

      {/* Kanvas WebGL 3D persisten */}
      <div
        ref={mountRef}
        className={`absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing transition-opacity duration-200 ${
          screen === 'game' ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Toast Stack */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-1.5 pointer-events-none w-full max-w-sm px-4">
        {toasts.map((t) => {
          const toneClass =
            t.tone === 'success'
              ? 'bg-emerald-600/95 border-emerald-400 text-white'
              : t.tone === 'warn'
                ? 'bg-amber-600/95 border-amber-400 text-white'
                : t.tone === 'error'
                  ? 'bg-rose-600/95 border-rose-400 text-white'
                  : 'bg-slate-800/95 border-slate-600 text-slate-100';
          return (
            <div
              key={t.id}
              className={`px-4 py-2 rounded-2xl border shadow-xl text-xs font-semibold ${toneClass}`}
            >
              {t.message}
            </div>
          );
        })}
      </div>

      {/* ==================== 1. LAYAR MENU UTAMA ==================== */}
      {screen === 'menu' && (
        <div className="relative z-20 h-full flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-md mw3d-panel rounded-3xl p-6 sm:p-7 my-auto">
            <div className="text-center mb-5">
              <div className="inline-flex items-center justify-center w-13 h-13 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-600 text-2xl shadow-lg mb-2.5">
                🧊
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-sky-300 via-white to-fuchsia-300 bg-clip-text text-transparent">
                Menara Warna 3D
              </h1>
              <p className="text-slate-300 text-xs sm:text-sm mt-1.5">
                Puzzle susun bangun ruang 3D solid dan transparan untuk SD · SMP · SMA
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setOpenMenuPanel((prev) => (prev === 'solo' ? null : 'solo'))}
                className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-400 hover:to-indigo-500 text-white shadow-lg flex items-center justify-between cursor-pointer transition-transform active:translate-y-0.5"
              >
                <div className="flex items-center gap-3 text-left">
                  <span className="text-xl">🎮</span>
                  <div>
                    <div className="font-bold text-sm sm:text-base">Main Solo</div>
                    <div className="text-[11px] text-sky-100">Latihan mandiri &amp; pecahkan rekor</div>
                  </div>
                </div>
                <span className="text-lg opacity-80">→</span>
              </button>

              <button
                type="button"
                onClick={() => setOpenMenuPanel((prev) => (prev === 'student' ? null : 'student'))}
                className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white shadow-lg flex items-center justify-between cursor-pointer transition-transform active:translate-y-0.5"
              >
                <div className="flex items-center gap-3 text-left">
                  <span className="text-xl">🎒</span>
                  <div>
                    <div className="font-bold text-sm sm:text-base">Mode Murid</div>
                    <div className="text-[11px] text-emerald-100">Masuk kelas pakai kode ruangan</div>
                  </div>
                </div>
                <span className="text-lg opacity-80">→</span>
              </button>

              <button
                type="button"
                onClick={() => setOpenMenuPanel((prev) => (prev === 'teacher' ? null : 'teacher'))}
                className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white shadow-lg flex items-center justify-between cursor-pointer transition-transform active:translate-y-0.5"
              >
                <div className="flex items-center gap-3 text-left">
                  <span className="text-xl">👩‍🏫</span>
                  <div>
                    <div className="font-bold text-sm sm:text-base">Mode Guru</div>
                    <div className="text-[11px] text-amber-100">Buat kode &amp; tampilkan Live Leaderboard</div>
                  </div>
                </div>
                <span className="text-lg opacity-80">→</span>
              </button>
            </div>

            {openMenuPanel === 'solo' && (
              <div className="mt-4 pt-4 border-t border-slate-700/80 space-y-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Pilih Tingkat Kesulitan
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {(['sd', 'smp', 'sma'] as MenaraWarnaDifficultyKey[]).map((key) => {
                      const active = soloDiff === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setSoloDiff(key)}
                          className={`px-2.5 py-2 rounded-xl text-xs font-bold border-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-800/80 border-transparent text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {DIFFICULTIES[key].label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playMenaraSfx('tap', muted);
                    startGameSession('solo', soloDiff, defaultRounds);
                  }}
                  className="w-full py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white font-bold shadow-lg cursor-pointer"
                >
                  Mulai Bermain
                </button>
              </div>
            )}

            {openMenuPanel === 'student' && (
              <div className="mt-4 pt-4 border-t border-slate-700/80 space-y-2.5">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Kode Ruangan dari Guru
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                    placeholder="Contoh: MRW42"
                    className="w-full px-4 py-2.5 rounded-2xl bg-slate-900/90 border border-slate-600 focus:border-emerald-400 outline-none text-white font-bold tracking-widest uppercase text-center text-base"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Nama Panggilan
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={studentNameInput}
                    onChange={(e) => setStudentNameInput(e.target.value)}
                    placeholder="Masukkan namamu"
                    className="w-full px-4 py-2.5 rounded-2xl bg-slate-900/90 border border-slate-600 focus:border-emerald-400 outline-none text-white font-semibold text-sm"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleJoinStudentRoom}
                  className="w-full py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold shadow-lg cursor-pointer"
                >
                  Masuk ke Ruangan
                </button>
              </div>
            )}

            {openMenuPanel === 'teacher' && (
              <div className="mt-4 pt-4 border-t border-slate-700/80 space-y-2.5">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Tingkat Kesulitan Kelas
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {(['sd', 'smp', 'sma'] as MenaraWarnaDifficultyKey[]).map((key) => {
                      const active = teacherDiff === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setTeacherDiff(key)}
                          className={`px-2.5 py-2 rounded-xl text-xs font-bold border-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-amber-500/20 border-amber-400 text-white'
                              : 'bg-slate-800/80 border-transparent text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {DIFFICULTIES[key].label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    Jumlah Ronde
                  </label>
                  <select
                    value={teacherRounds}
                    onChange={(e) => setTeacherRounds(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-2xl bg-slate-900/90 border border-slate-600 text-white font-semibold outline-none text-sm"
                  >
                    <option value={3}>3 Ronde (Cepat ~3 menit)</option>
                    <option value={5}>5 Ronde (Ideal ~5 menit)</option>
                    <option value={8}>8 Ronde (Tantangan)</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleCreateTeacherRoom}
                  className="w-full py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold shadow-lg cursor-pointer"
                >
                  Buat Ruangan &amp; Kode
                </button>
              </div>
            )}

            <p className="mt-4 text-center text-[11px] text-slate-400">
              Mode Solo &amp; simulasi kelas antar tab browser siap digunakan
            </p>
          </div>
        </div>
      )}

      {/* ==================== 2. LAYAR TUNGGU MURID ==================== */}
      {screen === 'wait' && waitRoomInfo && (
        <div className="relative z-20 h-full flex items-center justify-center p-4">
          <div className="w-full max-w-md mw3d-panel rounded-3xl p-7 text-center">
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-2xl">
              ⏳
            </div>
            <h2 className="text-2xl font-bold text-white mb-1">Berhasil Bergabung!</h2>
            <p className="text-slate-300 text-sm mb-4">
              Halo <span className="font-bold text-emerald-300">{waitRoomInfo.studentName}</span>, tunggu guru memulai permainan...
            </p>
            <div className="bg-slate-900/80 rounded-2xl p-4 mb-5 border border-slate-700/80">
              <div className="text-xs text-slate-400 uppercase tracking-wider">Kode Ruangan</div>
              <div className="font-mono tabular-nums text-3xl font-extrabold tracking-widest text-white mt-1">
                {waitRoomInfo.code}
              </div>
              <div className="text-xs text-slate-400 mt-2">
                Tingkat:{' '}
                <span className="text-amber-300 font-bold uppercase">
                  {DIFFICULTIES[waitRoomInfo.diff].shortLabel}
                </span>{' '}
                · Total Ronde:{' '}
                <span className="text-sky-300 font-bold tabular-nums">{waitRoomInfo.rounds}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                modeRef.current = 'menu';
                activeRoomCodeRef.current = '';
                setScreen('menu');
              }}
              className="px-6 py-2.5 rounded-2xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold cursor-pointer"
            >
              Keluar Ruangan
            </button>
          </div>
        </div>
      )}

      {/* ==================== 3. LAYAR GURU (LIVE LEADERBOARD) ==================== */}
      {screen === 'teacher' && teacherRoom && (
        <div className="relative z-20 h-full flex flex-col p-4 sm:p-5 gap-3 overflow-hidden">
          <div className="mw3d-panel rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 font-extrabold px-3.5 py-1.5 rounded-xl shadow">
                <div className="text-[10px] uppercase tracking-wider opacity-80">Kode Ruangan</div>
                <div className="font-mono tabular-nums text-xl sm:text-2xl tracking-widest leading-none mt-0.5">
                  {teacherRoom.code}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-white cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Salin Kode
              </button>
              <div className="hidden sm:block text-xs text-slate-300">
                <div>
                  Tingkat:{' '}
                  <span className="font-bold text-amber-300 uppercase">
                    {DIFFICULTIES[teacherRoom.difficulty].shortLabel}
                  </span>
                </div>
                <div>
                  Status:{' '}
                  <span className="font-semibold text-sky-300">
                    {teacherRoom.status === 'waiting'
                      ? 'Menunggu Murid'
                      : teacherRoom.status === 'playing'
                        ? 'Sedang Berlangsung'
                        : 'Selesai'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {teacherRoom.status === 'waiting' && (
                <button
                  type="button"
                  onClick={handleTeacherStart}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs sm:text-sm font-bold shadow cursor-pointer"
                >
                  ▶ Mulai Game
                </button>
              )}
              {teacherRoom.status === 'playing' && (
                <button
                  type="button"
                  onClick={handleTeacherFinish}
                  className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs sm:text-sm font-bold shadow cursor-pointer"
                >
                  ■ Akhiri
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  modeRef.current = 'menu';
                  activeRoomCodeRef.current = '';
                  setScreen('menu');
                }}
                className="px-4 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                Keluar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="mw3d-panel rounded-2xl p-3 text-center">
              <div className="text-xs text-slate-400">Murid Bergabung</div>
              <div className="font-mono tabular-nums text-2xl font-extrabold text-white mt-0.5">
                {studentList.length}
              </div>
            </div>
            <div className="mw3d-panel rounded-2xl p-3 text-center">
              <div className="text-xs text-slate-400">Sedang Bermain</div>
              <div className="font-mono tabular-nums text-2xl font-extrabold text-sky-400 mt-0.5">
                {playingCount}
              </div>
            </div>
            <div className="mw3d-panel rounded-2xl p-3 text-center">
              <div className="text-xs text-slate-400">Selesai</div>
              <div className="font-mono tabular-nums text-2xl font-extrabold text-emerald-400 mt-0.5">
                {doneCount}
              </div>
            </div>
          </div>

          <div className="mw3d-panel rounded-2xl p-4 flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base sm:text-lg font-bold text-white">🏆 Live Leaderboard</h2>
              <span className="text-xs text-slate-400">Simulasi lokal antar tab browser</span>
            </div>
            <div className="overflow-y-auto flex-1 pr-1">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wider text-slate-400 border-b border-slate-700">
                    <th className="py-2 px-3 w-14">Rank</th>
                    <th className="py-2 px-3">Nama Murid</th>
                    <th className="py-2 px-3 text-center">Ronde</th>
                    <th className="py-2 px-3 text-center">Status</th>
                    <th className="py-2 px-3 text-right">Skor</th>
                  </tr>
                </thead>
                <tbody className="text-sm divide-y divide-slate-800/80">
                  {studentList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        Bagikan kode ruangan {teacherRoom.code} ke tab lain (Mode Murid) untuk bergabung!
                      </td>
                    </tr>
                  ) : (
                    studentList.map((s, idx) => {
                      const rankLabel =
                        idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                      const statusLabel =
                        s.status === 'done'
                          ? 'Selesai'
                          : s.status === 'playing'
                            ? 'Bermain'
                            : 'Siap';
                      const statusColor =
                        s.status === 'done'
                          ? 'text-emerald-300'
                          : s.status === 'playing'
                            ? 'text-sky-300'
                            : 'text-amber-300';
                      return (
                        <tr key={s.id} className="hover:bg-slate-800/40">
                          <td className="py-2.5 px-3 font-bold">{rankLabel}</td>
                          <td className="py-2.5 px-3 font-semibold text-white">{s.name}</td>
                          <td className="py-2.5 px-3 text-center font-mono tabular-nums text-slate-300">
                            {s.round}
                          </td>
                          <td className={`py-2.5 px-3 text-center text-xs font-semibold ${statusColor}`}>
                            {statusLabel}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-extrabold text-amber-300">
                            {s.score}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== 4. LAYAR GAME 3D ==================== */}
      {screen === 'game' && (
        <>
          {/* HUD Atas */}
          <div className="absolute top-2.5 left-2.5 right-2.5 sm:top-3 sm:left-3 sm:right-3 z-20 flex items-start justify-between gap-2 pointer-events-none">
            <div className="flex flex-col items-start gap-2 pointer-events-auto">
              <div className="mw3d-panel rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5 flex items-center gap-3 sm:gap-5">
                <div>
                  <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400">
                    Ronde
                  </div>
                  <div className="font-mono tabular-nums text-xs sm:text-base font-extrabold text-white">
                    {round}/{maxRounds}
                  </div>
                </div>
                <div className="w-px h-6 bg-slate-700" />
                <div>
                  <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400">
                    Skor
                  </div>
                  <div className="font-mono tabular-nums text-xs sm:text-base font-extrabold text-amber-300">
                    {score}
                  </div>
                </div>
                <div className="w-px h-6 bg-slate-700" />
                <div>
                  <div className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400">
                    Waktu
                  </div>
                  <div className="font-mono tabular-nums text-xs sm:text-base font-extrabold text-sky-300">
                    {formatTime(elapsedSeconds)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    modeRef.current = 'menu';
                    setScreen('menu');
                  }}
                  className="mw3d-panel px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  ← Menu
                </button>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="mw3d-panel inline-flex items-center justify-center w-8 h-8 rounded-xl text-slate-200 hover:bg-slate-800 cursor-pointer"
                  title={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                >
                  {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Kartu Target Pola 2D Isometrik */}
            <div className="mw3d-panel rounded-2xl p-2 sm:p-2.5 pointer-events-auto flex flex-col items-center">
              <div className="flex items-center justify-between w-full gap-1.5 mb-1">
                <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  Target
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      const next = (targetViewRot + 1) % 4;
                      targetViewRotRef.current = next;
                      setTargetViewRot(next);
                      drawTargetPreview(next);
                    }}
                    className="inline-flex items-center gap-0.5 text-[9px] sm:text-[10px] px-1.5 py-0.5 rounded bg-sky-600/90 hover:bg-sky-500 text-white font-semibold font-mono tabular-nums cursor-pointer"
                    title="Putar sudut pandang Target Pola"
                  >
                    <RotateCw className="w-2.5 h-2.5" />
                    {targetViewRot * 90}°
                  </button>
                  <button
                    type="button"
                    onClick={() => setHintVisible((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[9px] sm:text-[10px] px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-slate-200 font-semibold cursor-pointer"
                  >
                    {hintVisible ? <EyeOff className="w-2.5 h-2.5" /> : <Eye className="w-2.5 h-2.5" />}
                    {hintVisible ? 'Sembunyi' : 'Tampil'}
                  </button>
                </div>
              </div>

              {hintVisible && (
                <div className="bg-slate-900/95 rounded-xl p-1 border border-slate-700/80">
                  <canvas
                    ref={targetCanvasRef}
                    width={160}
                    height={168}
                    className="block rounded-lg w-[112px] h-[118px] sm:w-[144px] sm:h-[152px]"
                  />
                </div>
              )}

              <div className="text-[10px] text-slate-400 mt-1">
                Akurasi:{' '}
                <span
                  className={`font-mono tabular-nums font-bold ${
                    accuracy === 100
                      ? 'text-emerald-300'
                      : accuracy >= 60
                        ? 'text-amber-300'
                        : 'text-rose-300'
                  }`}
                >
                  {accuracy}%
                </span>
              </div>
            </div>
          </div>

          {/* Toolbar Kontrol Bawah */}
          <div className="absolute bottom-2.5 left-2.5 right-2.5 sm:bottom-3 sm:left-3 sm:right-3 z-20 flex flex-col items-center gap-1.5 pointer-events-none">
            <div className="bg-slate-950/85 text-slate-200 text-[10px] sm:text-[11px] px-3 py-1 rounded-full border border-slate-700/60 text-center">
              Geser untuk putar · Scroll/cubit untuk zoom · Ketuk petak untuk susun
            </div>

            <div className="mw3d-panel rounded-2xl p-2 sm:p-2.5 flex flex-col items-center gap-2 pointer-events-auto max-w-3xl w-full">
              {/* Baris 1: Pilihan Bangun Ruang & Transparan */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 w-full">
                {(['cube', 'rect', 'tri'] as BlockShape[]).map((shapeKey) => {
                  const active = selectedShape === shapeKey;
                  const icon = shapeKey === 'cube' ? '◼' : shapeKey === 'rect' ? '▬' : '▲';
                  return (
                    <button
                      key={shapeKey}
                      type="button"
                      onClick={() => {
                        selectedShapeRef.current = shapeKey;
                        eraserModeRef.current = false;
                        setSelectedShape(shapeKey);
                        setEraserMode(false);
                      }}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 border-2 cursor-pointer transition-colors ${
                        active
                          ? 'bg-sky-500/25 border-sky-400 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 border-transparent text-slate-200'
                      }`}
                    >
                      <span>{icon}</span>
                      <span>{SHAPE_LABELS[shapeKey]}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    const next = !isTransparent;
                    isTransparentRef.current = next;
                    setIsTransparent(next);
                  }}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 border-2 cursor-pointer transition-colors ${
                    isTransparent
                      ? 'bg-cyan-500/25 border-cyan-300 text-cyan-100'
                      : 'bg-slate-800 hover:bg-slate-700 border-transparent text-cyan-200'
                  }`}
                  title="Aktifkan bangun ruang transparan (kaca)"
                >
                  <Gem className="w-3.5 h-3.5" />
                  <span>Transparan</span>
                </button>
              </div>

              {/* Baris 2: Palet Warna & Alat Bantu */}
              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 w-full">
                <div className="flex items-center gap-1.5 flex-wrap justify-center">
                  {COLORS.slice(0, activeColorCount).map((c, idx) => {
                    const active = selectedColorIdx === idx && !eraserMode;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          selectedColorRef.current = idx;
                          eraserModeRef.current = false;
                          setSelectedColorIdx(idx);
                          setEraserMode(false);
                        }}
                        title={c.name}
                        aria-label={`Pilih warna ${c.name}`}
                        style={{ backgroundColor: c.css }}
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl border border-white/30 cursor-pointer transition-transform ${
                          active ? 'scale-110 -translate-y-0.5 ring-2 ring-white shadow-lg' : 'hover:scale-105'
                        }`}
                      />
                    );
                  })}
                </div>

                <div className="w-px h-7 bg-slate-700 hidden sm:block" />

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={undoLastBlock}
                    className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    title="Kurangi balok terakhir (Ctrl+Z)"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Undo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !eraserMode;
                      eraserModeRef.current = next;
                      setEraserMode(next);
                    }}
                    className={`px-2.5 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1 border-2 cursor-pointer ${
                      eraserMode
                        ? 'bg-rose-500/25 border-rose-400'
                        : 'bg-slate-800 hover:bg-slate-700 border-transparent'
                    }`}
                    title="Hapus balok yang diketuk"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => sceneApiRef.current?.resetCamera(gridSizeRef.current)}
                    className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold inline-flex items-center cursor-pointer"
                    title="Luruskan sudut pandang kamera"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playerBlocksRef.current.clear();
                      historyStackRef.current = [];
                      sceneApiRef.current?.rebuildTower(playerBlocksRef.current, gridSizeRef.current);
                      updateAccuracyDisplay();
                      pushToast('Menara dikosongkan', 'info');
                    }}
                    className="px-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    title="Kosongkan Menara"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Reset</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckTower}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs sm:text-sm font-extrabold shadow-lg inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>Cek</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ==================== MODAL INFO / HASIL ==================== */}
      {modal && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="mw3d-panel rounded-3xl p-6 w-full max-w-sm shadow-2xl text-center space-y-4">
            <div className="text-4xl">{modal.icon}</div>
            <h3 className="text-xl font-bold text-white">{modal.title}</h3>
            <div className="text-slate-200 text-xs sm:text-sm leading-relaxed space-y-1.5">
              {modal.lines.map((line) => (
                <p key={line} className={line.startsWith('•') ? 'text-left text-slate-300' : ''}>
                  {line}
                </p>
              ))}
              {modal.summaryHighlight && (
                <p className="font-bold text-emerald-300 pt-1">{modal.summaryHighlight}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2.5 justify-center pt-1">
              {modal.secondaryBtnText && modal.onSecondary && (
                <button
                  type="button"
                  onClick={modal.onSecondary}
                  className="px-4 py-2.5 rounded-2xl bg-slate-700 hover:bg-slate-600 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  {modal.secondaryBtnText}
                </button>
              )}
              <button
                type="button"
                onClick={modal.onPrimary ?? (() => setModal(null))}
                className="px-5 py-2.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white text-xs sm:text-sm font-bold shadow-lg cursor-pointer"
              >
                {modal.btnText}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

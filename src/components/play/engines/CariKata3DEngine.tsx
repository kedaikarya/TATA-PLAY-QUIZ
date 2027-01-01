import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  Check,
  Copy,
  Crosshair,
  Eye,
  GraduationCap,
  Home,
  Lightbulb,
  Maximize2,
  Minimize2,
  MousePointerClick,
  Palette,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CariKata3DConfig,
  CariKataCategoryKey,
  GameRunResult,
} from '../../../types/play';
import { playCariKataSfx } from '../../../utils/playSound';

interface CariKata3DEngineProps {
  config: CariKata3DConfig;
  muted: boolean;
  onToggleMute: () => void;
  onComplete: (result: GameRunResult) => void;
  onLoadProgress?: (percent: number, stageText?: string) => void;
  onReady?: () => void;
}

type ThemeKey = 'space' | 'neon' | 'wood' | 'pastel';
type ViewState = 'lobby' | 'student_wait' | 'teacher_dash' | 'hud';
type LobbyTab = 'solo' | 'teacher' | 'student';
type InputMode = 'auto' | 'rotate' | 'select';
type BlockVisualState = 'normal' | 'select' | 'preview' | 'found' | 'hint' | 'wrong';

interface GridCoord {
  x: number;
  y: number;
  z: number;
}

interface GeneratedPuzzle {
  grid: string[][][];
  placements: Record<string, GridCoord[]>;
  placedWords: string[];
}

interface RoomPlayer {
  name: string;
  score: number;
  foundCount: number;
  maxCombo: number;
  status: string;
}

interface RoomRecord {
  roomCode: string;
  status: 'waiting' | 'playing' | 'finished';
  gridSize: 3 | 4 | 5;
  duration: number;
  puzzle: GeneratedPuzzle;
  words: string[];
  players: Record<string, RoomPlayer>;
}

interface BlockUserData {
  x: number;
  y: number;
  z: number;
  letter: string;
  isFound: boolean;
}

interface ParticleEntry {
  mesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  vel: THREE.Vector3;
  life: number;
}

interface ThemePalette {
  bgHex: number;
  stars: boolean;
  grid: boolean;
  ambient: number;
  label: string;
  normal: { bg: string; border: string; text: string };
  select: { bg: string; border: string; text: string };
  preview: { bg: string; border: string; text: string };
  found: { bg: string; border: string; text: string };
  hint: { bg: string; border: string; text: string };
  wrong: { bg: string; border: string; text: string };
}

const THEMES: Record<ThemeKey, ThemePalette> = {
  space: {
    bgHex: 0x090d16,
    stars: true,
    grid: false,
    ambient: 0.78,
    label: 'Luar Angkasa',
    normal: { bg: '#1e293b', border: '#38bdf8', text: '#ffffff' },
    select: { bg: '#f59e0b', border: '#fef08a', text: '#0f172a' },
    preview: { bg: '#06b6d4', border: '#cffafe', text: '#0f172a' },
    found: { bg: '#10b981', border: '#a7f3d0', text: '#ffffff' },
    hint: { bg: '#a855f7', border: '#f3e8ff', text: '#ffffff' },
    wrong: { bg: '#ef4444', border: '#fecaca', text: '#ffffff' },
  },
  neon: {
    bgHex: 0x05020a,
    stars: true,
    grid: true,
    ambient: 0.85,
    label: 'Neon',
    normal: { bg: '#140826', border: '#22d3ee', text: '#f0f9ff' },
    select: { bg: '#facc15', border: '#fef08a', text: '#05020a' },
    preview: { bg: '#e879f9', border: '#fae8ff', text: '#05020a' },
    found: { bg: '#00f5a0', border: '#ccfbf1', text: '#05020a' },
    hint: { bg: '#c084fc', border: '#f3e8ff', text: '#05020a' },
    wrong: { bg: '#ff0055', border: '#fecdd3', text: '#ffffff' },
  },
  wood: {
    bgHex: 0xeadfd3,
    stars: false,
    grid: false,
    ambient: 0.9,
    label: 'Kayu Klasik',
    normal: { bg: '#f6e7d8', border: '#8b5a2b', text: '#3d2c2e' },
    select: { bg: '#f59e0b', border: '#fef3c7', text: '#3d2c2e' },
    preview: { bg: '#38bdf8', border: '#e0f2fe', text: '#0f172a' },
    found: { bg: '#16a34a', border: '#bbf7d0', text: '#ffffff' },
    hint: { bg: '#9333ea', border: '#f3e8ff', text: '#ffffff' },
    wrong: { bg: '#dc2626', border: '#fecaca', text: '#ffffff' },
  },
  pastel: {
    bgHex: 0xe6f4fb,
    stars: false,
    grid: false,
    ambient: 0.92,
    label: 'Pastel',
    normal: { bg: '#ffffff', border: '#94a3b8', text: '#1e293b' },
    select: { bg: '#fbbf24', border: '#fef3c7', text: '#1e293b' },
    preview: { bg: '#38bdf8', border: '#e0f2fe', text: '#0f172a' },
    found: { bg: '#10b981', border: '#a7f3d0', text: '#ffffff' },
    hint: { bg: '#c084fc', border: '#f3e8ff', text: '#ffffff' },
    wrong: { bg: '#fb7185', border: '#ffe4e6', text: '#ffffff' },
  },
};

const THEME_ORDER: ThemeKey[] = ['space', 'neon', 'wood', 'pastel'];
const BLOCK_SIZE = 0.85;
const BLOCK_SPACING = 1.15;
const ROOM_PREFIX = 'ck3d_v2_room_';
const CHANNEL_NAME = 'cari_kata_3d_v2';

const VALID_DIRS: Array<[number, number, number]> = [];
for (let dx = -1; dx <= 1; dx += 1) {
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dz = -1; dz <= 1; dz += 1) {
      const nonZero = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
      if (nonZero === 1 || nonZero === 2) {
        VALID_DIRS.push([dx, dy, dz]);
      }
    }
  }
}

// Reusable scratch vectors (zero GC in loop)
const _mouse = new THREE.Vector2();
const _tmpVec = new THREE.Vector3();

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

function generateGridData(size: 3 | 4 | 5, rawWords: string[]): GeneratedPuzzle {
  const cleanWords = [...new Set(
    rawWords
      .map((w) => w.toUpperCase().replace(/[^A-Z]/g, ''))
      .filter((w) => w.length >= 2 && w.length <= size)
  )].sort((a, b) => b.length - a.length);

  const allowedDirs =
    size <= 4
      ? ([
          [1, 0, 0],
          [0, -1, 0],
          [0, 0, 1],
        ] as Array<[number, number, number]>)
      : VALID_DIRS.filter((d) => d[0] >= 0 && d[2] >= 0);

  let bestResult: GeneratedPuzzle | null = null;
  const alpha = 'ABCDEFGHIJKLMNPRSTUVWY';

  for (let globalTry = 0; globalTry < 25; globalTry += 1) {
    const grid: string[][][] = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => Array.from({ length: size }, () => ''))
    );
    const placements: Record<string, GridCoord[]> = {};
    const placedWords: string[] = [];

    for (const word of cleanWords) {
      let placed = false;
      const shuffledDirs = [...allowedDirs].sort(() => Math.random() - 0.5);

      for (let attempt = 0; attempt < 400 && !placed; attempt += 1) {
        const dir = shuffledDirs[attempt % shuffledDirs.length];
        const sx = Math.floor(Math.random() * size);
        const sy = Math.floor(Math.random() * size);
        const sz = Math.floor(Math.random() * size);

        if (attempt < 250) {
          const onSurface =
            sx === 0 ||
            sx === size - 1 ||
            sy === 0 ||
            sy === size - 1 ||
            sz === 0 ||
            sz === size - 1;
          if (!onSurface) continue;
        }

        const ex = sx + dir[0] * (word.length - 1);
        const ey = sy + dir[1] * (word.length - 1);
        const ez = sz + dir[2] * (word.length - 1);
        if (ex < 0 || ex >= size || ey < 0 || ey >= size || ez < 0 || ez >= size) {
          continue;
        }

        let ok = true;
        const coords: GridCoord[] = [];
        for (let i = 0; i < word.length; i += 1) {
          const nx = sx + dir[0] * i;
          const ny = sy + dir[1] * i;
          const nz = sz + dir[2] * i;
          if (grid[nx][ny][nz] !== '' && grid[nx][ny][nz] !== word[i]) {
            ok = false;
            break;
          }
          coords.push({ x: nx, y: ny, z: nz });
        }

        if (ok) {
          coords.forEach((c, i) => {
            grid[c.x][c.y][c.z] = word[i];
          });
          placements[word] = coords;
          placedWords.push(word);
          placed = true;
        }
      }
    }

    for (let x = 0; x < size; x += 1) {
      for (let y = 0; y < size; y += 1) {
        for (let z = 0; z < size; z += 1) {
          if (grid[x][y][z] === '') {
            grid[x][y][z] = alpha[Math.floor(Math.random() * alpha.length)];
          }
        }
      }
    }

    const verifiedWords = placedWords.filter((w) => {
      const coords = placements[w];
      if (!coords || coords.length !== w.length) return false;
      return coords.map((c) => grid[c.x][c.y][c.z]).join('') === w;
    });

    const result: GeneratedPuzzle = { grid, placements, placedWords: verifiedWords };
    if (!bestResult || verifiedWords.length > bestResult.placedWords.length) {
      bestResult = result;
    }
    if (verifiedWords.length === cleanWords.length) {
      return result;
    }
  }

  return (
    bestResult ?? {
      grid: Array.from({ length: size }, () =>
        Array.from({ length: size }, () =>
          Array.from({ length: size }, () => alpha[Math.floor(Math.random() * alpha.length)])
        )
      ),
      placements: {},
      placedWords: [],
    }
  );
}

function createFaceCanvasTexture(
  letter: string,
  theme: ThemeKey,
  state: BlockVisualState,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const pal = THEMES[theme][state] ?? THEMES[theme].normal;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, 256, 256);

    if (theme === 'space' && state === 'normal') {
      const spaceGrad = ctx.createLinearGradient(0, 0, 256, 256);
      spaceGrad.addColorStop(0, '#1e3a5f');
      spaceGrad.addColorStop(0.5, '#0f172a');
      spaceGrad.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = spaceGrad;
      ctx.fillRect(0, 0, 256, 256);

      // Faint diagonal glass sheen
      const sheen = ctx.createLinearGradient(0, 0, 220, 160);
      sheen.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      sheen.addColorStop(0.45, 'rgba(56, 189, 248, 0.04)');
      sheen.addColorStop(1, 'rgba(168, 85, 247, 0.14)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, 256, 256);

      // Sci-fi corner bracket ticks
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
      ctx.lineWidth = 6;
      const b = 26;
      const len = 30;
      const corners: Array<[number, number, number, number]> = [
        [b, b, 1, 1],
        [256 - b, b, -1, 1],
        [b, 256 - b, 1, -1],
        [256 - b, 256 - b, -1, -1],
      ];
      corners.forEach(([cx, cy, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(cx + dx * len, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * len);
        ctx.stroke();
      });
    }

    if (theme === 'wood') {
      const seed = letter.charCodeAt(0) * 13;
      for (let y = 0; y < 256; y += 3) {
        const wave = Math.sin((y + seed) * 0.06) * 4;
        const alpha = state === 'normal' ? 0.04 + (((y * 7 + seed) % 10) * 0.012) : 0.08;
        ctx.strokeStyle =
          state === 'normal'
            ? `rgba(111, 69, 24, ${alpha.toFixed(3)})`
            : `rgba(255, 255, 255, ${(alpha * 0.7).toFixed(3)})`;
        ctx.lineWidth = 1.5 + ((y + seed) % 3);
        ctx.beginPath();
        ctx.moveTo(0, y + wave);
        for (let x = 32; x <= 256; x += 32) {
          const curve = Math.sin((x + seed) * 0.025 + y * 0.04) * 5;
          ctx.lineTo(x, y + curve);
        }
        ctx.stroke();
      }
      const grad = ctx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      grad.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(1, 'rgba(61, 44, 46, 0.18)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
    }

    ctx.lineWidth = 14;
    ctx.strokeStyle = pal.border;
    ctx.strokeRect(7, 7, 242, 242);

    if (theme === 'wood' && state === 'normal') {
      ctx.fillStyle = 'rgba(255, 248, 240, 0.6)';
      ctx.font = 'bold 148px ui-sans-serif, system-ui, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, 130, 139);
    }

    if (theme === 'space' && state === 'normal') {
      ctx.shadowColor = 'rgba(56, 189, 248, 0.85)';
      ctx.shadowBlur = 18;
    }

    ctx.fillStyle = pal.text;
    ctx.font = 'bold 148px ui-sans-serif, system-ui, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 128, 136);
    ctx.shadowBlur = 0;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

function readRoom(code: string): RoomRecord | null {
  try {
    const raw = localStorage.getItem(`${ROOM_PREFIX}${code}`);
    return raw ? (JSON.parse(raw) as RoomRecord) : null;
  } catch {
    return null;
  }
}

function writeRoom(room: RoomRecord): void {
  try {
    localStorage.setItem(`${ROOM_PREFIX}${room.roomCode}`, JSON.stringify(room));
  } catch {
    // Abaikan jika penyimpanan penuh
  }
}

export function CariKata3DEngine({
  config,
  muted,
  onToggleMute,
  onComplete,
  onLoadProgress,
  onReady,
}: CariKata3DEngineProps) {
  const [theme, setTheme] = useState<ThemeKey>('space');
  const [view, setView] = useState<ViewState>('lobby');
  const [lobbyTab, setLobbyTab] = useState<LobbyTab>('solo');
  const [inputMode, setInputMode] = useState<InputMode>('auto');
  const [isXRay, setIsXRay] = useState<boolean>(false);

  // Setup inputs
  const [soloCategory, setSoloCategory] = useState<CariKataCategoryKey>('umum');
  const [soloSize, setSoloSize] = useState<3 | 4 | 5>(4);
  const [teacherWordsText, setTeacherWordsText] = useState<string>('ATOM, BUMI, MARS, SEL, GAS, SUHU');
  const [teacherDuration, setTeacherDuration] = useState<number>(180);
  const [teacherSize, setTeacherSize] = useState<3 | 4 | 5>(4);
  const [studentRoomInput, setStudentRoomInput] = useState<string>('');
  const [studentNameInput, setStudentNameInput] = useState<string>('');

  // Room sync state
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [teacherRoom, setTeacherRoom] = useState<RoomRecord | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Gameplay HUD state
  const [targetWords, setTargetWords] = useState<string[]>([]);
  const [foundWords, setFoundWords] = useState<string[]>([]);
  const [score, setScore] = useState<number>(0);
  const [combo, setCombo] = useState<number>(1);
  const [maxCombo, setMaxCombo] = useState<number>(1);
  const [hintsLeft, setHintsLeft] = useState<number>(3);
  const [timeRemaining, setTimeRemaining] = useState<number>(180);
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const [selectionBar, setSelectionBar] = useState<{ label: string; word: string } | null>(null);
  const [shakeBar, setShakeBar] = useState<boolean>(false);
  const [gameOverOpen, setGameOverOpen] = useState<boolean>(false);
  const [gameOverWin, setGameOverWin] = useState<boolean>(false);
  const [savedToHistory, setSavedToHistory] = useState<boolean>(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'success' | 'warning' | 'error' } | null>(null);
  const [popup, setPopup] = useState<{ id: number; text: string; color: string } | null>(null);

  // Refs for stable Three.js lifecycle
  const containerRef = useRef<HTMLDivElement | null>(null);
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
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Abaikan jika browser iframe menolak fullscreen
    }
  }, []);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const mutedRef = useRef<boolean>(muted);
  const themeRef = useRef<ThemeKey>(theme);
  const xrayRef = useRef<boolean>(isXRay);
  const inputModeRef = useRef<InputMode>(inputMode);
  const gameActiveRef = useRef<boolean>(false);
  const gameModeRef = useRef<'solo' | 'teacher' | 'student'>('solo');
  const activeRoomCodeRef = useRef<string | null>(null);
  const studentNameRef = useRef<string>('');
  const studentIdRef = useRef<string>(`st_${Math.random().toString(36).slice(2, 9)}`);

  // Mutable gameplay refs read by pointer handlers inside Three.js effect
  const gridSizeRef = useRef<3 | 4 | 5>(4);
  const targetWordsRef = useRef<string[]>([]);
  const placementsRef = useRef<Record<string, GridCoord[]>>({});
  const foundSetRef = useRef<Set<string>>(new Set());
  const scoreRef = useRef<number>(0);
  const comboRef = useRef<number>(1);
  const maxComboRef = useRef<number>(1);
  const lastFindTimeRef = useRef<number>(0);
  const hintsLeftRef = useRef<number>(3);
  const elapsedRef = useRef<number>(0);
  const wrongCountRef = useRef<number>(0);

  // Three.js object refs
  const threeRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    raycaster: THREE.Raycaster;
    cubeGroup: THREE.Group;
    particlesGroup: THREE.Group;
    cloudGroup: THREE.Group;
    starField: THREE.Points;
    gridFloor: THREE.GridHelper;
    ambient: THREE.HemisphereLight;
    beamLine: THREE.Line;
    spaceGroup: THREE.Group;
    orbitalGroup: THREE.Group;
    maxAnisotropy: number;
    blockMeshes: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>[];
    sharedBoxGeom: THREE.BoxGeometry;
    selectedStartBlock: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]> | null;
    hoveredBlock: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]> | null;
    previewBlocks: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>[];
    hintBlocks: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>[];
    hintPulseUntil: number;
    wrongBlocks: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>[];
    wrongUntil: number;
    cameraTargetPos: THREE.Vector3 | null;
    particles: ParticleEntry[];
    particleGeom: THREE.SphereGeometry;
  } | null>(null);

  const timerIntervalRef = useRef<number | null>(null);
  const roomPollRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const popupTimerRef = useRef<number | null>(null);
  const hintClearTimerRef = useRef<number | null>(null);
  const wrongClearTimerRef = useRef<number | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const syncChannelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => { mutedRef.current = muted; }, [muted]);
  useEffect(() => { themeRef.current = theme; }, [theme]);
  useEffect(() => { xrayRef.current = isXRay; }, [isXRay]);
  useEffect(() => { inputModeRef.current = inputMode; }, [inputMode]);

  const showToast = useCallback(
    (text: string, tone: 'info' | 'success' | 'warning' | 'error' = 'info') => {
      setToast({ text, tone });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
    },
    []
  );

  const spawnPopup = useCallback((text: string, color = '#34d399') => {
    setPopup({ id: Date.now(), text, color });
    if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
    popupTimerRef.current = window.setTimeout(() => setPopup(null), 1250);
  }, []);

  const broadcastRoom = useCallback((code: string) => {
    try {
      syncChannelRef.current?.postMessage({ type: 'room_update', roomCode: code });
    } catch {
      // BroadcastChannel tidak tersedia
    }
  }, []);

  const stopTimer = useCallback(() => {
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  }, []);

  const disposeMeshMaterials = (mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>) => {
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
    }
  };

  const buildSixMaterials = useCallback((letter: string, state: BlockVisualState, opacity: number) => {
    const api = threeRef.current;
    const t = themeRef.current;
    const maxAniso = api?.maxAnisotropy ?? 1;
    const tex = createFaceCanvasTexture(letter, t, state, maxAniso);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: t === 'wood' ? 0.68 : 0.34,
      metalness: t === 'space' ? 0.18 : 0.06,
      transparent: opacity < 1.0,
      opacity,
    });
    return [mat, mat, mat, mat, mat, mat];
  }, []);

  const updateBlockVisual = useCallback(
    (mesh: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>) => {
      const api = threeRef.current;
      if (!api) return;
      const d = mesh.userData as BlockUserData;
      let state: BlockVisualState = 'normal';
      if (d.isFound) state = 'found';
      if (api.wrongBlocks.includes(mesh) && Date.now() < api.wrongUntil) state = 'wrong';
      else if (api.previewBlocks.includes(mesh)) state = 'preview';
      if (mesh === api.selectedStartBlock) state = 'select';
      if (api.hintBlocks.includes(mesh) && Date.now() < api.hintPulseUntil) state = 'hint';

      const opacity = xrayRef.current && state === 'normal' ? 0.16 : 1.0;
      disposeMeshMaterials(mesh);
      mesh.material = buildSixMaterials(d.letter, state, opacity);
    },
    [buildSixMaterials]
  );

  const refreshAllBlocks = useCallback(() => {
    const api = threeRef.current;
    if (!api) return;
    api.blockMeshes.forEach((m) => updateBlockVisual(m));
  }, [updateBlockVisual]);

  const applyThemeToScene = useCallback(() => {
    const api = threeRef.current;
    if (!api) return;
    const t = THEMES[themeRef.current];
    api.scene.background = new THREE.Color(t.bgHex);
    api.scene.fog = t.grid ? new THREE.FogExp2(t.bgHex, 0.032) : null;
    api.starField.visible = t.stars;
    api.gridFloor.visible = t.grid;
    api.cloudGroup.visible = themeRef.current === 'pastel';
    api.spaceGroup.visible = themeRef.current === 'space';
    api.orbitalGroup.visible = themeRef.current === 'space';
    api.ambient.intensity = t.ambient;
    refreshAllBlocks();
  }, [refreshAllBlocks]);

  const resetCamera = useCallback(() => {
    const api = threeRef.current;
    if (!api) return;
    const s = gridSizeRef.current;
    const d = s === 3 ? 6.4 : s === 4 ? 8.3 : 10.2;
    api.cameraTargetPos = new THREE.Vector3(d * 0.72, d * 0.62, d * 0.85);
  }, []);

  const clearSelection = useCallback(() => {
    const api = threeRef.current;
    if (!api) return;
    api.beamLine.visible = false;
    if (api.selectedStartBlock) {
      api.selectedStartBlock.scale.set(1, 1, 1);
      const prev = api.selectedStartBlock;
      api.selectedStartBlock = null;
      updateBlockVisual(prev);
    }
    if (api.previewBlocks.length > 0) {
      const old = [...api.previewBlocks];
      api.previewBlocks = [];
      old.forEach((b) => updateBlockVisual(b));
    }
    setSelectionBar(null);
  }, [updateBlockVisual]);

  const syncStudentState = useCallback(
    (status: string) => {
      const code = activeRoomCodeRef.current;
      if (!code || gameModeRef.current !== 'student') return;
      const room = readRoom(code);
      if (!room) return;
      room.players[studentIdRef.current] = {
        name: studentNameRef.current,
        score: scoreRef.current,
        foundCount: foundSetRef.current.size,
        maxCombo: maxComboRef.current,
        status,
      };
      writeRoom(room);
      broadcastRoom(code);
    },
    [broadcastRoom]
  );

  const finishGame = useCallback(
    (isWin: boolean) => {
      stopTimer();
      gameActiveRef.current = false;
      if (gameModeRef.current === 'student') {
        syncStudentState('Selesai');
      }
      setGameOverWin(isWin);
      setGameOverOpen(true);
      setSavedToHistory(false);
      if (isWin) {
        playCariKataSfx('success', mutedRef.current, 5);
      }
    },
    [stopTimer, syncStudentState]
  );

  const startTimer = useCallback(
    (sec: number) => {
      stopTimer();
      let left = sec;
      elapsedRef.current = 0;
      setTimeRemaining(left);
      setElapsedTime(0);
      timerIntervalRef.current = window.setInterval(() => {
        left -= 1;
        elapsedRef.current += 1;
        setTimeRemaining(Math.max(0, left));
        setElapsedTime(elapsedRef.current);
        if (left <= 0) {
          finishGame(false);
        }
      }, 1000);
    },
    [finishGame, stopTimer]
  );

  const buildPuzzle = useCallback(
    (size: 3 | 4 | 5, words: string[], prebuilt: GeneratedPuzzle | null = null) => {
      const api = threeRef.current;
      if (!api) return;

      api.blockMeshes.forEach((m) => {
        disposeMeshMaterials(m);
        api.cubeGroup.remove(m);
      });
      api.blockMeshes = [];
      api.selectedStartBlock = null;
      api.hoveredBlock = null;
      api.previewBlocks = [];
      api.hintBlocks = [];
      api.wrongBlocks = [];
      api.beamLine.visible = false;

      foundSetRef.current = new Set();
      setFoundWords([]);

      gridSizeRef.current = size;
      const data = prebuilt ?? generateGridData(size, words);
      placementsRef.current = data.placements;
      targetWordsRef.current = data.placedWords;
      setTargetWords(data.placedWords);

      const offset = ((size - 1) * BLOCK_SPACING) / 2;
      for (let x = 0; x < size; x += 1) {
        for (let y = 0; y < size; y += 1) {
          for (let z = 0; z < size; z += 1) {
            const letter = data.grid[x][y][z];
            const mesh = new THREE.Mesh(
              api.sharedBoxGeom,
              buildSixMaterials(letter, 'normal', 1.0)
            );
            mesh.position.set(
              x * BLOCK_SPACING - offset,
              y * BLOCK_SPACING - offset,
              z * BLOCK_SPACING - offset
            );
            mesh.userData = { x, y, z, letter, isFound: false } satisfies BlockUserData;
            api.cubeGroup.add(mesh);
            api.blockMeshes.push(mesh);
          }
        }
      }

      applyThemeToScene();
      resetCamera();
      setSelectionBar(null);
    },
    [applyThemeToScene, buildSixMaterials, resetCamera]
  );

  // Refs to latest callbacks for Three.js pointer listeners
  const callbacksRef = useRef({
    showToast,
    spawnPopup,
    clearSelection,
    updateBlockVisual,
    syncStudentState,
    finishGame,
  });
  useEffect(() => {
    callbacksRef.current = {
      showToast,
      spawnPopup,
      clearSelection,
      updateBlockVisual,
      syncStudentState,
      finishGame,
    };
  }, [clearSelection, finishGame, showToast, spawnPopup, syncStudentState, updateBlockVisual]);

  // Apply theme & xray changes immediately to scene
  useEffect(() => {
    applyThemeToScene();
  }, [theme, isXRay, applyThemeToScene]);

  // Update OrbitControls enabled state when inputMode changes
  useEffect(() => {
    if (threeRef.current) {
      threeRef.current.controls.enabled = inputMode !== 'select';
    }
  }, [inputMode]);

  const onLoadProgressRef = useRef(onLoadProgress);
  const onReadyRef = useRef(onReady);
  onLoadProgressRef.current = onLoadProgress;
  onReadyRef.current = onReady;

  // Initialize Three.js once on mount (deferred 1 frame so loading progress paints immediately)
  useEffect(() => {
    const mountEl = mountRef.current;
    if (!mountEl) return;

    let disposed = false;
    let frameId = 0;
    let cleanupScene: (() => void) | null = null;

    onLoadProgressRef.current?.(28, 'Menyiapkan ruang angkasa & renderer 3D...');

    const mountRafId = window.requestAnimationFrame(() => {
      if (disposed) return;

      try {
        const isSoftwareGl = (() => {
          try {
            const probe = document.createElement('canvas').getContext('webgl2');
            if (!probe) return true;
            const ext = probe.getExtension('WEBGL_debug_renderer_info');
            const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
            const gpu = String(probe.getParameter(param));
            probe.getExtension('WEBGL_lose_context')?.loseContext();
            return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
          } catch {
            return true;
          }
        })();

        const width = Math.max(300, mountEl.clientWidth);
        const height = Math.max(300, mountEl.clientHeight);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 150);
        camera.position.set(5.5, 4.8, 6.8);

        const renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          alpha: false,
          powerPreference: 'high-performance',
        });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
        renderer.setSize(width, height);
        mountEl.appendChild(renderer.domElement);

        onLoadProgressRef.current?.(52, 'Memuat pencahayaan & lingkungan rubik 3D...');

        // Studio environment reflection (works cleanly on GPU & software WebGL)
        const pmrem = new THREE.PMREMGenerator(renderer);
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environment = envTex;
        pmrem.dispose();

        const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 4.2;
    controls.maxDistance = 18;

    const ambient = new THREE.HemisphereLight(0xdbeafe, 0x334155, 0.8);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.0);
    keyLight.position.set(10, 14, 12);
    scene.add(keyLight);

    const cyanRim = new THREE.DirectionalLight(0x22d3ee, 0.65);
    cyanRim.position.set(-12, 4, -8);
    scene.add(cyanRim);

    const violetAccent = new THREE.PointLight(0xa855f7, 0.85, 35);
    violetAccent.position.set(6, -6, -8);
    scene.add(violetAccent);

    const cubeGroup = new THREE.Group();
    scene.add(cubeGroup);
    const particlesGroup = new THREE.Group();
    scene.add(particlesGroup);

    // Awan-awan lembut 3D untuk tema Pastel
    const cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
    });
    const puffGeom = new THREE.SphereGeometry(1, 12, 12);
    const cloudSpecs = [
      { x: -11, y: 4.5, z: -14, s: 1.25 },
      { x: 10, y: 5.5, z: -16, s: 1.4 },
      { x: -13, y: -3.5, z: -12, s: 1.0 },
      { x: 12, y: -2.5, z: -15, s: 1.15 },
      { x: 0, y: 6.5, z: -19, s: 1.55 },
      { x: -5, y: -5.2, z: -18, s: 1.2 },
    ];
    cloudSpecs.forEach((cp, idx) => {
      const cloud = new THREE.Group();
      const puffs = [
        { x: 0, y: 0, z: 0, r: 1.15 },
        { x: -1.0, y: -0.2, z: 0.1, r: 0.85 },
        { x: 1.0, y: -0.15, z: -0.1, r: 0.9 },
        { x: 0.45, y: 0.45, z: 0.15, r: 0.75 },
      ];
      puffs.forEach((p) => {
        const m = new THREE.Mesh(puffGeom, cloudMat);
        m.position.set(p.x, p.y, p.z);
        m.scale.setScalar(p.r);
        cloud.add(m);
      });
      cloud.position.set(cp.x, cp.y, cp.z);
      cloud.scale.setScalar(cp.s);
      cloud.userData = { speed: 0.008 + (idx % 3) * 0.003 };
      cloudGroup.add(cloud);
    });
    cloudGroup.visible = false;
    scene.add(cloudGroup);

    // Selection preview beam
    const beamGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const beamMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.95,
    });
    const beamLine = new THREE.Line(beamGeom, beamMat);
    beamLine.visible = false;
    scene.add(beamLine);

    // Neon floor grid
    const gridFloor = new THREE.GridHelper(32, 32, 0xd946ef, 0x22d3ee);
    gridFloor.position.y = -4.2;
    if (Array.isArray(gridFloor.material)) {
      gridFloor.material.forEach((mat) => {
        mat.opacity = 0.25;
        mat.transparent = true;
      });
    } else {
      gridFloor.material.opacity = 0.25;
      gridFloor.material.transparent = true;
    }
    gridFloor.visible = false;
    scene.add(gridFloor);

    // Starfield with varied cosmic star colors (white, cyan, lavender, gold)
    const sGeom = new THREE.BufferGeometry();
    const starCount = 1100;
    const sPos = new Float32Array(starCount * 3);
    const sColors = new Float32Array(starCount * 3);
    const paletteColors = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#bae6fd'),
      new THREE.Color('#ddd6fe'),
      new THREE.Color('#fef08a'),
      new THREE.Color('#7dd3fc'),
    ];
    for (let i = 0; i < starCount; i += 1) {
      const r = 20 + Math.random() * 34;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      sPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      sPos[i * 3 + 1] = r * Math.cos(phi);
      sPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const col = paletteColors[i % paletteColors.length];
      sColors[i * 3] = col.r;
      sColors[i * 3 + 1] = col.g;
      sColors[i * 3 + 2] = col.b;
    }
    sGeom.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sGeom.setAttribute('color', new THREE.BufferAttribute(sColors, 3));
    const sMat = new THREE.PointsMaterial({
      size: 0.22,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const starField = new THREE.Points(sGeom, sMat);
    scene.add(starField);

    // ==================== OUTER SPACE ENVIRONMENT ====================
    const spaceGroup = new THREE.Group();
    const disposableTextures: THREE.Texture[] = [];
    const disposableGeoms: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];

    // 1. Deep-Space Nebula Sky Dome (procedural 2D canvas)
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 1024;
    skyCanvas.height = 512;
    const sCtx = skyCanvas.getContext('2d');
    if (sCtx) {
      const bgGrad = sCtx.createLinearGradient(0, 0, 1024, 512);
      bgGrad.addColorStop(0, '#040614');
      bgGrad.addColorStop(0.35, '#0b1433');
      bgGrad.addColorStop(0.7, '#120d2e');
      bgGrad.addColorStop(1, '#040614');
      sCtx.fillStyle = bgGrad;
      sCtx.fillRect(0, 0, 1024, 512);

      // Nebula dust clouds
      const nebulae: Array<[number, number, number, string]> = [
        [240, 160, 220, 'rgba(34, 211, 238, 0.22)'],
        [760, 280, 250, 'rgba(168, 85, 247, 0.24)'],
        [520, 220, 260, 'rgba(59, 130, 246, 0.18)'],
        [830, 140, 180, 'rgba(236, 72, 153, 0.15)'],
        [180, 360, 190, 'rgba(99, 102, 241, 0.20)'],
      ];
      nebulae.forEach(([nx, ny, nr, color]) => {
        const g = sCtx.createRadialGradient(nx, ny, 10, nx, ny, nr);
        g.addColorStop(0, color);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        sCtx.fillStyle = g;
        sCtx.beginPath();
        sCtx.arc(nx, ny, nr, 0, Math.PI * 2);
        sCtx.fill();
      });

      // Soft tilted Milky Way band
      sCtx.save();
      sCtx.translate(512, 256);
      sCtx.rotate(-0.38);
      const bandGrad = sCtx.createLinearGradient(0, -85, 0, 85);
      bandGrad.addColorStop(0, 'rgba(147, 197, 253, 0)');
      bandGrad.addColorStop(0.5, 'rgba(186, 230, 253, 0.11)');
      bandGrad.addColorStop(1, 'rgba(147, 197, 253, 0)');
      sCtx.fillStyle = bandGrad;
      sCtx.fillRect(-700, -85, 1400, 170);
      sCtx.restore();

      // Distant micro-stars
      for (let i = 0; i < 420; i += 1) {
        const sx = (i * 197 + (i % 13) * 29) % 1024;
        const sy = (i * 113 + (i % 7) * 43) % 512;
        const sr = (i % 11 === 0) ? 1.8 : 0.9;
        sCtx.fillStyle =
          i % 5 === 0
            ? 'rgba(186, 230, 253, 0.9)'
            : i % 7 === 0
              ? 'rgba(253, 230, 138, 0.85)'
              : 'rgba(255, 255, 255, 0.72)';
        sCtx.beginPath();
        sCtx.arc(sx, sy, sr, 0, Math.PI * 2);
        sCtx.fill();
      }
    }
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyGeom = new THREE.SphereGeometry(58, 32, 24);
    const skyMat = new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyGeom, skyMat);
    spaceGroup.add(skyDome);
    disposableTextures.push(skyTex);
    disposableGeoms.push(skyGeom);
    disposableMats.push(skyMat);

    // 2. Ringed Gas Planet (upper-left cosmic landmark)
    const gasCanvas = document.createElement('canvas');
    gasCanvas.width = 512;
    gasCanvas.height = 256;
    const gCtx = gasCanvas.getContext('2d');
    if (gCtx) {
      const bands = [
        '#1e3a8a', '#312e81', '#4f46e5', '#0284c7', '#38bdf8',
        '#1d4ed8', '#6366f1', '#0ea5e9', '#1e1b4b', '#3b82f6',
      ];
      for (let y = 0; y < 256; y += 16) {
        gCtx.fillStyle = bands[(y / 16) % bands.length];
        gCtx.fillRect(0, y, 512, 16);
        gCtx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        gCtx.fillRect(0, y + 3, 512, 4);
      }
    }
    const gasTex = new THREE.CanvasTexture(gasCanvas);
    gasTex.colorSpace = THREE.SRGBColorSpace;
    const planetGroup = new THREE.Group();
    const planetGeom = new THREE.SphereGeometry(3.1, 32, 24);
    const planetMat = new THREE.MeshStandardMaterial({
      map: gasTex,
      roughness: 0.65,
      metalness: 0.08,
    });
    const planetMesh = new THREE.Mesh(planetGeom, planetMat);
    planetGroup.add(planetMesh);

    const haloGeom = new THREE.SphereGeometry(3.38, 24, 20);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      side: THREE.BackSide,
      depthWrite: false,
    });
    planetGroup.add(new THREE.Mesh(haloGeom, haloMat));

    const pRingGeom = new THREE.RingGeometry(4.0, 6.2, 64);
    const pRingMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const pRing = new THREE.Mesh(pRingGeom, pRingMat);
    pRing.rotation.x = Math.PI * 0.42;
    pRing.rotation.y = 0.25;
    planetGroup.add(pRing);

    const pRingInnerGeom = new THREE.RingGeometry(3.55, 3.85, 64);
    const pRingInnerMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    const pRingInner = new THREE.Mesh(pRingInnerGeom, pRingInnerMat);
    pRingInner.rotation.copy(pRing.rotation);
    planetGroup.add(pRingInner);

    planetGroup.position.set(-14, 7.5, -24);
    planetGroup.rotation.z = 0.22;
    spaceGroup.add(planetGroup);
    disposableTextures.push(gasTex);
    disposableGeoms.push(planetGeom, haloGeom, pRingGeom, pRingInnerGeom);
    disposableMats.push(planetMat, haloMat, pRingMat, pRingInnerMat);

    // 3. Smaller Cratered Moon (lower-right deep background)
    const moonCanvas = document.createElement('canvas');
    moonCanvas.width = 256;
    moonCanvas.height = 128;
    const mCtx = moonCanvas.getContext('2d');
    if (mCtx) {
      mCtx.fillStyle = '#94a3b8';
      mCtx.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 24; i += 1) {
        const cx = (i * 53 + 17) % 256;
        const cy = (i * 31 + 21) % 128;
        const cr = 4 + (i % 5) * 3;
        mCtx.fillStyle = 'rgba(51, 65, 85, 0.48)';
        mCtx.beginPath();
        mCtx.arc(cx, cy, cr, 0, Math.PI * 2);
        mCtx.fill();
        mCtx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
        mCtx.lineWidth = 1.5;
        mCtx.stroke();
      }
    }
    const moonTex = new THREE.CanvasTexture(moonCanvas);
    moonTex.colorSpace = THREE.SRGBColorSpace;
    const moonGeom = new THREE.SphereGeometry(1.75, 24, 18);
    const moonMat = new THREE.MeshStandardMaterial({
      map: moonTex,
      roughness: 0.92,
      metalness: 0.04,
    });
    const moonMesh = new THREE.Mesh(moonGeom, moonMat);
    moonMesh.position.set(13.5, -5.8, -21);
    spaceGroup.add(moonMesh);
    disposableTextures.push(moonTex);
    disposableGeoms.push(moonGeom);
    disposableMats.push(moonMat);

    // 4. Distant Low-Poly Asteroid Ring (InstancedMesh)
    const asteroidCount = 30;
    const astGeom = new THREE.DodecahedronGeometry(0.28, 0);
    const astMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.12,
    });
    const asteroidBelt = new THREE.InstancedMesh(astGeom, astMat, asteroidCount);
    const dummy = new THREE.Object3D();
    const astColor = new THREE.Color();
    for (let i = 0; i < asteroidCount; i += 1) {
      const ang = (i / asteroidCount) * Math.PI * 2;
      const rad = 11.5 + (i % 5) * 1.4;
      dummy.position.set(
        Math.cos(ang) * rad,
        (Math.sin(i * 2.1) * 2.8),
        Math.sin(ang) * rad - 4
      );
      dummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      const sc = 0.65 + (i % 4) * 0.35;
      dummy.scale.set(sc, sc * 0.82, sc * 1.15);
      dummy.updateMatrix();
      asteroidBelt.setMatrixAt(i, dummy.matrix);
      astColor.setHSL(0.58 + (i % 3) * 0.05, 0.18, 0.42 + (i % 4) * 0.09);
      asteroidBelt.setColorAt(i, astColor);
    }
    asteroidBelt.instanceMatrix.needsUpdate = true;
    if (asteroidBelt.instanceColor) asteroidBelt.instanceColor.needsUpdate = true;
    asteroidBelt.computeBoundingSphere();
    spaceGroup.add(asteroidBelt);
    disposableGeoms.push(astGeom);
    disposableMats.push(astMat);

    scene.add(spaceGroup);

    // 5. Orbital Holographic Rings & Satellites framing the Rubik Cube
    const orbitalGroup = new THREE.Group();
    const ringAGeom = new THREE.TorusGeometry(4.55, 0.032, 12, 96);
    const ringAMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const ringA = new THREE.Mesh(ringAGeom, ringAMat);
    ringA.rotation.x = Math.PI * 0.43;
    ringA.rotation.y = 0.28;
    orbitalGroup.add(ringA);

    const ringBGeom = new THREE.TorusGeometry(5.15, 0.025, 12, 96);
    const ringBMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const ringB = new THREE.Mesh(ringBGeom, ringBMat);
    ringB.rotation.x = Math.PI * 0.58;
    ringB.rotation.y = -0.45;
    orbitalGroup.add(ringB);

    // Glowing satellite spheres riding on the orbital rings
    const satGeom = new THREE.SphereGeometry(0.14, 14, 14);
    const satCyanMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    const satVioletMat = new THREE.MeshBasicMaterial({ color: 0xd8b4fe });
    const satA = new THREE.Mesh(satGeom, satCyanMat);
    satA.position.set(4.55, 0, 0);
    ringA.add(satA);
    const satB = new THREE.Mesh(satGeom, satVioletMat);
    satB.position.set(-5.15, 0, 0);
    ringB.add(satB);
    scene.add(orbitalGroup);
    disposableGeoms.push(ringAGeom, ringBGeom, satGeom);
    disposableMats.push(ringAMat, ringBMat, satCyanMat, satVioletMat);

    const sharedBoxGeom = new THREE.BoxGeometry(BLOCK_SIZE, BLOCK_SIZE, BLOCK_SIZE);
    const particleGeom = new THREE.SphereGeometry(0.08, 6, 6);
    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

    const api = {
      scene,
      camera,
      renderer,
      controls,
      raycaster: new THREE.Raycaster(),
      cubeGroup,
      particlesGroup,
      cloudGroup,
      starField,
      gridFloor,
      ambient,
      beamLine,
      spaceGroup,
      orbitalGroup,
      maxAnisotropy,
      blockMeshes: [] as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>[],
      sharedBoxGeom,
      selectedStartBlock: null as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]> | null,
      hoveredBlock: null as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]> | null,
      previewBlocks: [] as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>[],
      hintBlocks: [] as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>[],
      hintPulseUntil: 0,
      wrongBlocks: [] as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>[],
      wrongUntil: 0,
      cameraTargetPos: null as THREE.Vector3 | null,
      particles: [] as ParticleEntry[],
      particleGeom,
    };
    threeRef.current = api;

    // Cancel camera tween if user manually starts orbiting
    const handleControlStart = () => {
      api.cameraTargetPos = null;
    };
    controls.addEventListener('start', handleControlStart);

    const getLineBlocks = (start: BlockUserData, end: BlockUserData) => {
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const dz = end.z - start.z;
      const steps = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
      if (steps === 0) return null;
      if (dx !== 0 && Math.abs(dx) !== steps) return null;
      if (dy !== 0 && Math.abs(dy) !== steps) return null;
      if (dz !== 0 && Math.abs(dz) !== steps) return null;

      const sx = dx / steps;
      const sy = dy / steps;
      const sz = dz / steps;
      const line: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>[] = [];
      for (let i = 0; i <= steps; i += 1) {
        const nx = start.x + sx * i;
        const ny = start.y + sy * i;
        const nz = start.z + sz * i;
        const found = api.blockMeshes.find((b) => {
          const ud = b.userData as BlockUserData;
          return ud.x === nx && ud.y === ny && ud.z === nz;
        });
        if (found) line.push(found);
      }
      return line;
    };

    const spawnParticles = (pos: THREE.Vector3) => {
      const colors = [0x10b981, 0x34d399, 0xfbbf24, 0x38bdf8];
      for (let i = 0; i < 8; i += 1) {
        const mat = new THREE.MeshBasicMaterial({
          color: colors[i % colors.length],
          transparent: true,
        });
        const p = new THREE.Mesh(api.particleGeom, mat);
        p.position.copy(pos);
        api.particlesGroup.add(p);
        api.particles.push({
          mesh: p,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 0.18,
            (Math.random() - 0.5) * 0.18,
            (Math.random() - 0.5) * 0.18
          ),
          life: 1.0,
        });
      }
    };

    const updateMouseFromCanvas = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    let downPos = { x: 0, y: 0 };
    let isDown = false;
    let lastHoverAt = 0;

    const handlePointerDown = (e: PointerEvent) => {
      isDown = true;
      downPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!gameActiveRef.current) return;
      if (inputModeRef.current === 'rotate') {
        renderer.domElement.style.cursor = 'grab';
        return;
      }
      const now = Date.now();
      if (now - lastHoverAt < 35) return;
      lastHoverAt = now;

      updateMouseFromCanvas(e);
      api.raycaster.setFromCamera(_mouse, camera);
      const hits = api.raycaster.intersectObjects(api.blockMeshes, false);

      if (api.hoveredBlock && api.hoveredBlock !== api.selectedStartBlock) {
        api.hoveredBlock.scale.set(1, 1, 1);
      }
      if (api.previewBlocks.length > 0) {
        const old = [...api.previewBlocks];
        api.previewBlocks = [];
        old.forEach((b) => callbacksRef.current.updateBlockVisual(b));
      }

      if (hits.length > 0) {
        const hitMesh = hits[0].object as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>;
        api.hoveredBlock = hitMesh;
        if (hitMesh !== api.selectedStartBlock) hitMesh.scale.set(1.06, 1.06, 1.06);
        renderer.domElement.style.cursor = 'pointer';

        if (api.selectedStartBlock && hitMesh !== api.selectedStartBlock) {
          const line = getLineBlocks(
            api.selectedStartBlock.userData as BlockUserData,
            hitMesh.userData as BlockUserData
          );
          if (line) {
            api.previewBlocks = line.filter((b) => b !== api.selectedStartBlock);
            api.previewBlocks.forEach((b) => callbacksRef.current.updateBlockVisual(b));
            api.beamLine.geometry.setFromPoints([api.selectedStartBlock.position, hitMesh.position]);
            api.beamLine.visible = true;
            const formed = line.map((b) => (b.userData as BlockUserData).letter).join('');
            setSelectionBar({ label: 'Pratinjau:', word: formed });
          } else {
            api.beamLine.visible = false;
            const startLetter = (api.selectedStartBlock.userData as BlockUserData).letter;
            setSelectionBar({
              label: 'Huruf Awal:',
              word: `${startLetter} — Klik huruf terakhir!`,
            });
          }
        }
      } else {
        api.beamLine.visible = false;
        api.hoveredBlock = null;
        renderer.domElement.style.cursor = 'grab';
        if (api.selectedStartBlock) {
          const startLetter = (api.selectedStartBlock.userData as BlockUserData).letter;
          setSelectionBar({
            label: 'Huruf Awal:',
            word: `${startLetter} — Klik huruf terakhir!`,
          });
        }
      }
    };

    const flashWrong = (
      blocks: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>[],
      msg: string
    ) => {
      playCariKataSfx('wrong', mutedRef.current);
      wrongCountRef.current += 1;
      comboRef.current = 1;
      setCombo(1);
      api.wrongBlocks = blocks;
      api.wrongUntil = Date.now() + 500;
      blocks.forEach((b) => callbacksRef.current.updateBlockVisual(b));

      setShakeBar(true);
      window.setTimeout(() => setShakeBar(false), 300);
      callbacksRef.current.showToast(msg, 'error');
      callbacksRef.current.clearSelection();

      if (wrongClearTimerRef.current) window.clearTimeout(wrongClearTimerRef.current);
      wrongClearTimerRef.current = window.setTimeout(() => {
        api.wrongBlocks = [];
        blocks.forEach((b) => callbacksRef.current.updateBlockVisual(b));
      }, 520);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!isDown) return;
      isDown = false;
      if (!gameActiveRef.current) return;

      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (inputModeRef.current === 'rotate') return;
      if (inputModeRef.current !== 'select' && dist >= 8) return;

      updateMouseFromCanvas(e);
      api.raycaster.setFromCamera(_mouse, camera);
      const hits = api.raycaster.intersectObjects(api.blockMeshes, false);
      if (hits.length === 0) return;

      const clicked = hits[0].object as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>;
      const clickedData = clicked.userData as BlockUserData;
      playCariKataSfx('click', mutedRef.current);

      if (!api.selectedStartBlock) {
        api.selectedStartBlock = clicked;
        clicked.scale.set(1.1, 1.1, 1.1);
        callbacksRef.current.updateBlockVisual(clicked);
        setSelectionBar({
          label: 'Huruf Awal:',
          word: `${clickedData.letter} — Klik huruf terakhir!`,
        });
      } else if (api.selectedStartBlock === clicked) {
        callbacksRef.current.clearSelection();
      } else {
        const line = getLineBlocks(api.selectedStartBlock.userData as BlockUserData, clickedData);
        if (!line) {
          flashWrong([api.selectedStartBlock, clicked], 'Harus satu garis lurus!');
          return;
        }
        const word = line.map((b) => (b.userData as BlockUserData).letter).join('');
        const rev = word.split('').reverse().join('');
        const match = targetWordsRef.current.find(
          (w) => !foundSetRef.current.has(w) && (w === word || w === rev)
        );
        if (match) {
          callbacksRef.current.clearSelection();
          foundSetRef.current.add(match);
          setFoundWords(Array.from(foundSetRef.current));

          line.forEach((b) => {
            (b.userData as BlockUserData).isFound = true;
            callbacksRef.current.updateBlockVisual(b);
            spawnParticles(b.position);
          });

          const now = Date.now();
          if (lastFindTimeRef.current > 0 && now - lastFindTimeRef.current <= 18000) {
            comboRef.current += 1;
          } else {
            comboRef.current = 1;
          }
          lastFindTimeRef.current = now;
          if (comboRef.current > maxComboRef.current) {
            maxComboRef.current = comboRef.current;
          }

          const pts = match.length * 100 * comboRef.current;
          scoreRef.current += pts;
          setScore(scoreRef.current);
          setCombo(comboRef.current);
          setMaxCombo(maxComboRef.current);

          playCariKataSfx('success', mutedRef.current, comboRef.current);
          callbacksRef.current.spawnPopup(
            `+${pts}${comboRef.current > 1 ? ` (Combo x${comboRef.current}!)` : ''}`,
            comboRef.current > 1 ? '#fbbf24' : '#34d399'
          );
          callbacksRef.current.showToast(`Hebat! "${match}" ditemukan!`, 'success');

          if (gameModeRef.current === 'student') {
            callbacksRef.current.syncStudentState('Bermain');
          }
          if (foundSetRef.current.size === targetWordsRef.current.length) {
            if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
            finishTimerRef.current = window.setTimeout(() => {
              callbacksRef.current.finishGame(true);
            }, 450);
          }
        } else {
          flashWrong(line, `"${word}" bukan kata target!`);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Build initial decorative 3x3x3 cube behind lobby
    buildPuzzle(3, ['API', 'AIR', 'JAM']);
    applyThemeToScene();

    onLoadProgressRef.current?.(82, 'Menyusun kubus huruf & bintang antariksa...');
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    onLoadProgressRef.current?.(93, 'Merender bingkai pertama...');

    const resizeObserver = new ResizeObserver(() => {
      if (!mountEl) return;
      const w = Math.max(200, mountEl.clientWidth);
      const h = Math.max(200, mountEl.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(mountEl);

    let firstFrameSent = false;
    const clock = new THREE.Clock();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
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
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(0.05, clock.getDelta());

      if (!gameActiveRef.current) {
        cubeGroup.rotation.y += delta * 0.25;
      } else {
        cubeGroup.rotation.y = THREE.MathUtils.damp(cubeGroup.rotation.y, 0, 5, delta);
      }

      if (api.cameraTargetPos) {
        _tmpVec.copy(api.cameraTargetPos);
        camera.position.lerp(_tmpVec, 1 - Math.exp(-5 * delta));
        if (camera.position.distanceTo(_tmpVec) < 0.08) {
          api.cameraTargetPos = null;
        }
      }

      for (let i = api.particles.length - 1; i >= 0; i -= 1) {
        const entry = api.particles[i];
        entry.mesh.position.addScaledVector(entry.vel, delta * 60);
        entry.life -= delta * 1.5;
        entry.mesh.material.opacity = Math.max(0, entry.life);
        entry.mesh.scale.setScalar(Math.max(0.01, entry.life));
        if (entry.life <= 0) {
          particlesGroup.remove(entry.mesh);
          entry.mesh.material.dispose();
          api.particles.splice(i, 1);
        }
      }

      if (starField.visible) {
        starField.rotation.y += delta * 0.025;
      }
      if (spaceGroup.visible) {
        planetGroup.rotation.y += delta * 0.06;
        moonMesh.rotation.y += delta * 0.045;
        asteroidBelt.rotation.y += delta * 0.018;
      }
      if (orbitalGroup.visible) {
        ringA.rotation.z += delta * 0.28;
        ringB.rotation.z -= delta * 0.21;
      }
      if (cloudGroup.visible) {
        cloudGroup.children.forEach((cloud) => {
          cloud.position.x += ((cloud.userData as { speed: number }).speed ?? 0.01) * delta * 60;
          if (cloud.position.x > 18) cloud.position.x = -18;
        });
      }

      controls.update();
      renderer.render(scene, camera);

      if (!firstFrameSent) {
        firstFrameSent = true;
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
      controls.removeEventListener('start', handleControlStart);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      api.blockMeshes.forEach((m) => disposeMeshMaterials(m));
      api.particles.forEach((p) => p.mesh.material.dispose());
      sharedBoxGeom.dispose();
      particleGeom.dispose();
      puffGeom.dispose();
      cloudMat.dispose();
      beamGeom.dispose();
      beamMat.dispose();
      sGeom.dispose();
      sMat.dispose();
      disposableTextures.forEach((tex) => tex.dispose());
      disposableGeoms.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
      threeRef.current = null;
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
  }, [applyThemeToScene, buildPuzzle]);

  // Setup BroadcastChannel & cleanup timers on unmount
  useEffect(() => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(CHANNEL_NAME);
        syncChannelRef.current = ch;
        ch.onmessage = (event: MessageEvent<{ roomCode?: string }>) => {
          const code = activeRoomCodeRef.current;
          if (!event.data || !code || event.data.roomCode !== code) return;
          const latest = readRoom(code);
          if (!latest) return;
          if (gameModeRef.current === 'teacher') {
            setTeacherRoom(latest);
          } else if (gameModeRef.current === 'student') {
            if (latest.status === 'playing' && !gameActiveRef.current) {
              startStudentSession(latest);
            } else if (latest.status === 'finished' && gameActiveRef.current) {
              finishGame(false);
            }
          }
        };
      }
    } catch {
      syncChannelRef.current = null;
    }

    return () => {
      stopTimer();
      if (roomPollRef.current) window.clearInterval(roomPollRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (popupTimerRef.current) window.clearTimeout(popupTimerRef.current);
      if (hintClearTimerRef.current) window.clearTimeout(hintClearTimerRef.current);
      if (wrongClearTimerRef.current) window.clearTimeout(wrongClearTimerRef.current);
      if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
      try {
        syncChannelRef.current?.close();
      } catch {
        // noop
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetRunMetrics = () => {
    scoreRef.current = 0;
    comboRef.current = 1;
    maxComboRef.current = 1;
    lastFindTimeRef.current = 0;
    hintsLeftRef.current = 3;
    wrongCountRef.current = 0;
    setScore(0);
    setCombo(1);
    setMaxCombo(1);
    setHintsLeft(3);
    setGameOverOpen(false);
    setSavedToHistory(false);
  };

  const startSoloGame = () => {
    gameModeRef.current = 'solo';
    activeRoomCodeRef.current = null;
    setActiveRoomCode(null);

    const bank = config.wordBanks[soloCategory]?.[soloSize] ?? config.wordBanks.umum[soloSize];
    const pickCount = soloSize === 3 ? 4 : soloSize === 4 ? 6 : 7;
    const chosen = [...bank].sort(() => Math.random() - 0.5).slice(0, pickCount);

    resetRunMetrics();
    buildPuzzle(soloSize, chosen);
    gameActiveRef.current = true;
    setView('hud');
    startTimer(soloSize === 3 ? 120 : soloSize === 4 ? 180 : 240);
    showToast('Klik huruf pertama lalu huruf terakhir!', 'info');
  };

  const startStudentSession = (room: RoomRecord) => {
    resetRunMetrics();
    buildPuzzle(room.gridSize, room.words, room.puzzle);
    gameActiveRef.current = true;
    setView('hud');
    startTimer(room.duration || 180);
    syncStudentState('Bermain');
  };

  const handleCreateTeacherRoom = () => {
    const words = teacherWordsText
      .split(/[\n,;]+/)
      .map((w) => w.trim().toUpperCase())
      .filter((w) => w.length >= 2);
    if (words.length < 2) {
      showToast('Masukkan minimal 2 kata valid!', 'warning');
      return;
    }

    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const code = Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    const puzzle = generateGridData(teacherSize, words);
    const room: RoomRecord = {
      roomCode: code,
      status: 'waiting',
      gridSize: teacherSize,
      duration: teacherDuration,
      puzzle,
      words: puzzle.placedWords,
      players: {},
    };
    writeRoom(room);
    broadcastRoom(code);

    gameModeRef.current = 'teacher';
    activeRoomCodeRef.current = code;
    setActiveRoomCode(code);
    setTeacherRoom(room);
    setView('teacher_dash');

    if (roomPollRef.current) window.clearInterval(roomPollRef.current);
    roomPollRef.current = window.setInterval(() => {
      const latest = readRoom(code);
      if (latest) setTeacherRoom(latest);
    }, 1000);
  };

  const handleTeacherStart = () => {
    const code = activeRoomCodeRef.current;
    if (!code) return;
    const room = readRoom(code);
    if (!room) return;
    room.status = 'playing';
    writeRoom(room);
    broadcastRoom(code);
    setTeacherRoom({ ...room });
    showToast('Permainan dimulai untuk semua murid!', 'success');
  };

  const handleTeacherEnd = () => {
    const code = activeRoomCodeRef.current;
    if (!code) return;
    const room = readRoom(code);
    if (!room) return;
    room.status = 'finished';
    writeRoom(room);
    broadcastRoom(code);
    setTeacherRoom({ ...room });
  };

  const handleCopyCode = async () => {
    if (!teacherRoom) return;
    try {
      await navigator.clipboard.writeText(teacherRoom.roomCode);
      setCopiedCode(true);
      showToast(`Kode ${teacherRoom.roomCode} disalin!`, 'success');
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      showToast(`Salin manual: ${teacherRoom.roomCode}`, 'info');
    }
  };

  const handleJoinStudent = () => {
    const code = studentRoomInput.trim().toUpperCase();
    const name = studentNameInput.trim();
    if (code.length < 4 || !name) {
      showToast('Isi Kode Ruangan dan Nama Murid!', 'warning');
      return;
    }
    const room = readRoom(code);
    if (!room) {
      showToast('Ruangan tidak ditemukan di browser ini!', 'error');
      return;
    }

    gameModeRef.current = 'student';
    activeRoomCodeRef.current = code;
    studentNameRef.current = name;
    setActiveRoomCode(code);

    room.players[studentIdRef.current] = {
      name,
      score: 0,
      foundCount: 0,
      maxCombo: 1,
      status: 'Siap',
    };
    writeRoom(room);
    broadcastRoom(code);
    setView('student_wait');

    if (roomPollRef.current) window.clearInterval(roomPollRef.current);
    roomPollRef.current = window.setInterval(() => {
      const latest = readRoom(code);
      if (!latest) return;
      if (latest.status === 'playing' && !gameActiveRef.current) {
        startStudentSession(latest);
      } else if (latest.status === 'finished' && gameActiveRef.current) {
        finishGame(false);
      }
    }, 800);
  };

  const leaveToLobby = () => {
    stopTimer();
    gameActiveRef.current = false;
    clearSelection();
    if (threeRef.current) threeRef.current.controls.enabled = true;
    if (roomPollRef.current) {
      window.clearInterval(roomPollRef.current);
      roomPollRef.current = null;
    }
    activeRoomCodeRef.current = null;
    setActiveRoomCode(null);
    setConfirmExitOpen(false);
    setGameOverOpen(false);
    setView('lobby');
  };

  const handleUseHint = () => {
    const api = threeRef.current;
    if (!api || !gameActiveRef.current || hintsLeftRef.current <= 0) {
      showToast('Bantuan sudah habis!', 'warning');
      return;
    }
    const unfound = targetWordsRef.current.find((w) => !foundSetRef.current.has(w));
    if (!unfound) return;
    const coords = placementsRef.current[unfound];
    if (!coords) return;

    hintsLeftRef.current -= 1;
    setHintsLeft(hintsLeftRef.current);

    const blocks = coords
      .map((c) =>
        api.blockMeshes.find((m) => {
          const d = m.userData as BlockUserData;
          return d.x === c.x && d.y === c.y && d.z === c.z;
        })
      )
      .filter((b): b is THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]> => Boolean(b));

    if (blocks.length > 0) {
      api.hintBlocks = blocks;
      api.hintPulseUntil = Date.now() + 4500;
      blocks.forEach((b) => updateBlockVisual(b));
      api.cameraTargetPos = blocks[0].position
        .clone()
        .normalize()
        .multiplyScalar(Math.max(6.8, gridSizeRef.current * 2.0));
      playCariKataSfx('hint', mutedRef.current);
      showToast(`Kata "${unfound}" disorot ungu!`, 'info');
      if (hintClearTimerRef.current) window.clearTimeout(hintClearTimerRef.current);
      hintClearTimerRef.current = window.setTimeout(() => {
        const old = [...api.hintBlocks];
        api.hintBlocks = [];
        old.forEach((b) => updateBlockVisual(b));
      }, 4600);
    }
  };

  const cycleInputMode = () => {
    const order: InputMode[] = ['auto', 'rotate', 'select'];
    const labels: Record<InputMode, string> = {
      auto: 'Otomatis',
      rotate: 'Putar',
      select: 'Pilih Huruf',
    };
    const next = order[(order.indexOf(inputMode) + 1) % order.length];
    setInputMode(next);
    showToast(`Mode: ${labels[next]}`, 'info');
  };

  const cycleTheme = () => {
    const next = THEME_ORDER[(THEME_ORDER.indexOf(theme) + 1) % THEME_ORDER.length];
    setTheme(next);
    showToast(`Tema: ${THEMES[next].label}`, 'info');
  };

  const handleSaveResult = () => {
    if (savedToHistory) return;
    const total = Math.max(1, targetWords.length);
    const maxScore = targetWords.reduce((sum, w) => sum + w.length * 100, 0) * 2 || 1000;
    const accuracy = Math.round((foundWords.length / Math.max(1, foundWords.length + wrongCountRef.current)) * 100);
    setSavedToHistory(true);
    playCariKataSfx('success', mutedRef.current, 4);
    onComplete({
      score,
      maxScore,
      accuracy: Math.min(100, Math.max(0, accuracy)),
      durationSpentSec: elapsedTime,
      correctCount: foundWords.length,
      totalCount: total,
      summaryText: `Berhasil menemukan ${foundWords.length} dari ${total} kata pada kubus ${gridSizeRef.current}×${gridSizeRef.current}×${gridSizeRef.current} dengan combo maksimal x${maxCombo}.`,
    });
  };

  const sortedPlayers = useMemo(() => {
    if (!teacherRoom) return [];
    return Object.values(teacherRoom.players).sort((a, b) => (b.score || 0) - (a.score || 0));
  }, [teacherRoom]);

  const inputModeLabel =
    inputMode === 'auto' ? 'Otomatis' : inputMode === 'rotate' ? 'Putar' : 'Pilih Huruf';

  return (
    <div
      ref={containerRef}
      className={`ck3d-root ck3d-theme-${theme} w-full border border-[#D9E2F2] dark:border-[#263663] shadow-xl select-none ${
        isFullscreen
          ? '!fixed !inset-0 !z-50 !w-screen !h-screen !max-h-none !rounded-none'
          : 'h-[620px] sm:h-[680px]'
      }`}
    >
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full z-[1] touch-none" />

      {/* Toast non-blocking */}
      {toast && (
        <div
          className={`absolute top-4 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold shadow-lg ${
            toast.tone === 'success'
              ? 'bg-emerald-600 text-white border-emerald-300'
              : toast.tone === 'warning'
                ? 'bg-amber-500 text-slate-950 border-amber-200'
                : toast.tone === 'error'
                  ? 'bg-rose-600 text-white border-rose-300'
                  : 'bg-slate-900 text-white border-cyan-400/60'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Floating Score Popup */}
      {popup && (
        <div
          key={popup.id}
          className="ck3d-score-popup text-2xl sm:text-3xl left-1/2 top-[42%]"
          style={{ color: popup.color }}
        >
          {popup.text}
        </div>
      )}

      {/* Tombol Fullscreen di Background Cari Kata 3D */}
      {view !== 'hud' && (
        <button
          type="button"
          title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
          onClick={handleToggleFullscreen}
          className="absolute top-4 right-4 z-40 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-white border border-white/20 shadow-lg text-xs font-bold transition cursor-pointer pointer-events-auto"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          <span className="hidden sm:inline">{isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}</span>
        </button>
      )}

      {/* ----------------- VIEW 1: LOBBY ----------------- */}
      {view === 'lobby' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="ck3d-panel w-full max-w-2xl p-5 sm:p-7 space-y-5 my-auto">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="text-center sm:text-left">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-400/35 mb-1.5">
                  <Sparkles className="w-3 h-3" />
                  Word Game · Kubus 3D Interaktif
                </span>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                  Cari Kata <span className="text-cyan-400">3D</span>
                </h2>
              </div>

              {/* Switcher 4 Tema */}
              <div className="flex flex-wrap items-center justify-center gap-1 p-1 rounded-xl bg-black/20 border border-white/15">
                {THEME_ORDER.map((tKey) => (
                  <button
                    key={tKey}
                    type="button"
                    onClick={() => setTheme(tKey)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                      theme === tKey ? 'bg-cyan-500 text-white shadow' : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    {THEMES[tKey].label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tab Mode */}
            <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-black/15 border border-white/10">
              {[
                { key: 'solo' as const, label: 'Mode Solo', icon: User },
                { key: 'teacher' as const, label: 'Mode Guru', icon: GraduationCap },
                { key: 'student' as const, label: 'Mode Murid', icon: Users },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = lobbyTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setLobbyTab(tab.key)}
                    className={`py-2 px-2 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      active ? 'bg-cyan-500 text-white shadow' : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab Solo */}
            {lobbyTab === 'solo' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                      Kategori Kata
                    </span>
                    <select
                      value={soloCategory}
                      onChange={(e) => setSoloCategory(e.target.value as CariKataCategoryKey)}
                      className="w-full p-2.5 rounded-xl bg-black/15 border border-white/20 text-sm font-bold outline-none focus:border-cyan-400"
                    >
                      <option value="umum" className="text-slate-900">Umum (Sehari-hari)</option>
                      <option value="sains" className="text-slate-900">Sains &amp; Alam</option>
                      <option value="hewan" className="text-slate-900">Hewan</option>
                      <option value="sekolah" className="text-slate-900">Sekolah</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                      Tingkat Kesulitan
                    </span>
                    <select
                      value={soloSize}
                      onChange={(e) => setSoloSize(Number(e.target.value) as 3 | 4 | 5)}
                      className="w-full p-2.5 rounded-xl bg-black/15 border border-white/20 text-sm font-bold outline-none focus:border-cyan-400"
                    >
                      <option value={3} className="text-slate-900">Mudah (Kubus 3×3×3)</option>
                      <option value={4} className="text-slate-900">Sedang (Kubus 4×4×4)</option>
                      <option value={5} className="text-slate-900">Sulit (Kubus 5×5×5)</option>
                    </select>
                  </label>
                </div>

                <div className="p-3 rounded-xl bg-cyan-500/12 border border-cyan-400/25 text-xs leading-relaxed">
                  <strong>Cara Bermain:</strong> Klik <strong>Huruf Pertama</strong> (emas), arahkan ke <strong>Huruf Terakhir</strong> (sorot biru), lalu klik untuk mengunci kata. Geser layar untuk memutar kubus 360°.
                </div>

                <button
                  type="button"
                  onClick={startSoloGame}
                  className="ck3d-btn-primary w-full py-3.5 text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Mulai Main Solo</span>
                </button>
              </div>
            )}

            {/* Tab Guru */}
            {lobbyTab === 'teacher' && (
              <div className="space-y-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                      Daftar Kata Kustom (Pisah Koma)
                    </span>
                    <button
                      type="button"
                      onClick={() => setTeacherWordsText('ATOM, BUMI, MARS, SEL, GAS, SUHU')}
                      className="text-xs font-bold text-cyan-400 hover:underline cursor-pointer"
                    >
                      Isi Contoh
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    value={teacherWordsText}
                    onChange={(e) => setTeacherWordsText(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-black/15 border border-white/20 text-sm font-bold uppercase outline-none focus:border-cyan-400"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                      Durasi Waktu
                    </span>
                    <select
                      value={teacherDuration}
                      onChange={(e) => setTeacherDuration(Number(e.target.value))}
                      className="w-full p-2.5 rounded-xl bg-black/15 border border-white/20 text-sm font-bold outline-none"
                    >
                      <option value={120} className="text-slate-900">2 Menit</option>
                      <option value={180} className="text-slate-900">3 Menit</option>
                      <option value={300} className="text-slate-900">5 Menit</option>
                    </select>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                      Ukuran Kubus
                    </span>
                    <select
                      value={teacherSize}
                      onChange={(e) => setTeacherSize(Number(e.target.value) as 3 | 4 | 5)}
                      className="w-full p-2.5 rounded-xl bg-black/15 border border-white/20 text-sm font-bold outline-none"
                    >
                      <option value={3} className="text-slate-900">Mudah (3×3×3)</option>
                      <option value={4} className="text-slate-900">Sedang (4×4×4)</option>
                      <option value={5} className="text-slate-900">Sulit (5×5×5)</option>
                    </select>
                  </label>
                </div>
                <p className="text-[11px] opacity-75 text-center">
                  Simulasi lokal antar tab browser (BroadcastChannel + localStorage).
                </p>
                <button
                  type="button"
                  onClick={handleCreateTeacherRoom}
                  className="ck3d-btn-primary w-full py-3.5 text-sm sm:text-base cursor-pointer"
                >
                  Buat Ruangan &amp; Live Leaderboard
                </button>
              </div>
            )}

            {/* Tab Murid */}
            {lobbyTab === 'student' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                      Kode Ruangan
                    </span>
                    <input
                      type="text"
                      maxLength={6}
                      value={studentRoomInput}
                      onChange={(e) => setStudentRoomInput(e.target.value.toUpperCase())}
                      placeholder="KATA42"
                      className="w-full p-2.5 rounded-xl bg-black/15 border border-white/20 text-base font-mono font-extrabold uppercase tracking-widest text-center outline-none focus:border-cyan-400"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">
                      Nama Murid
                    </span>
                    <input
                      type="text"
                      maxLength={24}
                      value={studentNameInput}
                      onChange={(e) => setStudentNameInput(e.target.value)}
                      placeholder="Contoh: Budi (05)"
                      className="w-full p-2.5 rounded-xl bg-black/15 border border-white/20 text-sm font-bold outline-none focus:border-cyan-400"
                    />
                  </label>
                </div>
                <p className="text-[11px] opacity-75 text-center">
                  Masukkan kode ruangan dari tab Mode Guru (simulasi lokal antar tab browser).
                </p>
                <button
                  type="button"
                  onClick={handleJoinStudent}
                  className="ck3d-btn-primary w-full py-3.5 text-sm sm:text-base cursor-pointer"
                >
                  Gabung &amp; Main
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- VIEW 2: STUDENT WAIT ---------------- */}
      {view === 'student_wait' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-4">
          <div className="ck3d-panel w-full max-w-md p-7 text-center space-y-4">
            <Users className="w-12 h-12 mx-auto text-cyan-400" />
            <div>
              <h3 className="text-xl font-extrabold">Menunggu Guru Memulai...</h3>
              <p className="text-xs opacity-75 mt-1">Kamu sudah terhubung ke ruangan:</p>
            </div>
            <div className="py-2 px-5 rounded-xl bg-black/20 border border-white/15 inline-block">
              <span className="text-2xl font-mono font-extrabold tracking-widest text-cyan-400">
                {activeRoomCode}
              </span>
            </div>
            <p className="text-sm font-semibold">Nama: {studentNameRef.current}</p>
            <button
              type="button"
              onClick={leaveToLobby}
              className="ck3d-btn-soft w-full py-2.5 text-sm cursor-pointer"
            >
              Batal &amp; Kembali
            </button>
          </div>
        </div>
      )}

      {/* -------------- VIEW 3: TEACHER DASHBOARD -------------- */}
      {view === 'teacher_dash' && teacherRoom && (
        <div className="absolute inset-0 z-20 p-4 sm:p-6 overflow-y-auto">
          <div className="max-w-4xl mx-auto space-y-4">
            <div className="ck3d-panel p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider opacity-70">
                    Kode Ruangan
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-2xl sm:text-3xl font-mono font-extrabold tracking-widest text-cyan-400">
                      {teacherRoom.roomCode}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="ck3d-btn-soft px-2.5 py-1 text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCode ? 'Disalin' : 'Salin'}</span>
                    </button>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold border ${
                    teacherRoom.status === 'playing'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                      : teacherRoom.status === 'finished'
                        ? 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                        : 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                  }`}
                >
                  {teacherRoom.status === 'playing'
                    ? 'Sedang Berlangsung'
                    : teacherRoom.status === 'finished'
                      ? 'Selesai'
                      : 'Menunggu Murid'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {teacherRoom.status === 'waiting' && (
                  <button
                    type="button"
                    onClick={handleTeacherStart}
                    className="ck3d-btn-primary px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Mulai Game</span>
                  </button>
                )}
                {teacherRoom.status === 'playing' && (
                  <button
                    type="button"
                    onClick={handleTeacherEnd}
                    className="px-4 py-2 text-xs sm:text-sm rounded-xl font-bold bg-rose-500 hover:bg-rose-600 text-white cursor-pointer"
                  >
                    Akhiri Game
                  </button>
                )}
                <button
                  type="button"
                  onClick={leaveToLobby}
                  className="ck3d-btn-soft px-3.5 py-2 text-xs sm:text-sm cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="ck3d-panel p-3.5">
                <p className="text-[11px] font-bold uppercase opacity-70">Jumlah Murid</p>
                <p className="text-2xl font-extrabold mt-0.5">{sortedPlayers.length}</p>
              </div>
              <div className="ck3d-panel p-3.5">
                <p className="text-[11px] font-bold uppercase opacity-70">Durasi</p>
                <p className="text-2xl font-mono font-extrabold mt-0.5">
                  {formatClock(teacherRoom.duration)}
                </p>
              </div>
              <div className="ck3d-panel p-3.5">
                <p className="text-[11px] font-bold uppercase opacity-70 mb-1">
                  Kata Target ({teacherRoom.words.length})
                </p>
                <div className="flex flex-wrap gap-1 max-h-12 overflow-y-auto">
                  {teacherRoom.words.map((w) => (
                    <span
                      key={w}
                      className="px-2 py-0.5 rounded bg-black/20 border border-white/10 text-[11px] font-bold"
                    >
                      {w}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="ck3d-panel p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-extrabold flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  Live Leaderboard
                </h3>
                <span className="text-[11px] font-bold opacity-75">Simulasi Lokal Antar Tab</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-white/15 text-[11px] uppercase tracking-wider opacity-70">
                      <th className="py-2.5 px-2.5">#</th>
                      <th className="py-2.5 px-2.5">Nama Murid</th>
                      <th className="py-2.5 px-2.5 text-center">Kata</th>
                      <th className="py-2.5 px-2.5 text-center">Combo</th>
                      <th className="py-2.5 px-2.5 text-right">Skor</th>
                      <th className="py-2.5 px-2.5 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {sortedPlayers.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-7 text-center opacity-65 text-xs">
                          Belum ada murid bergabung. Buka tab lain dan masukkan kode di Mode Murid.
                        </td>
                      </tr>
                    ) : (
                      sortedPlayers.map((p, i) => (
                        <tr key={`${p.name}-${i}`}>
                          <td className="py-2.5 px-2.5 font-mono font-bold">{i + 1}</td>
                          <td className="py-2.5 px-2.5 font-semibold">{p.name}</td>
                          <td className="py-2.5 px-2.5 text-center font-mono">
                            {p.foundCount}/{teacherRoom.words.length}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-bold text-amber-400">
                            x{p.maxCombo || 1}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-extrabold text-cyan-400">
                            {p.score || 0}
                          </td>
                          <td className="py-2.5 px-2.5 text-center">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/20 text-cyan-300">
                              {p.status}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ------------------- VIEW 4: ACTIVE HUD ------------------- */}
      {view === 'hud' && (
        <div className="absolute inset-0 z-10 pointer-events-none">
          {/* Top Bar */}
          <div className="absolute top-3 left-3 right-3 flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                onClick={() => setConfirmExitOpen(true)}
                className="ck3d-panel px-2.5 py-1.5 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
              <div className="ck3d-panel px-3 py-1.5 font-mono font-extrabold text-xs sm:text-sm">
                {formatClock(timeRemaining)}
              </div>
              <div className="ck3d-panel px-3 py-1.5 font-extrabold text-xs sm:text-sm text-cyan-400">
                Skor {score}
              </div>
              <div className="ck3d-panel px-2.5 py-1.5 font-extrabold text-xs text-amber-400">
                x{combo}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pointer-events-auto">
              <button
                type="button"
                onClick={cycleInputMode}
                className="ck3d-panel px-2.5 py-1.5 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                title="Ganti mode interaksi"
              >
                <MousePointerClick className="w-3.5 h-3.5 text-cyan-400" />
                <span>{inputModeLabel}</span>
              </button>
              <button
                type="button"
                onClick={handleUseHint}
                className={`ck3d-panel px-2.5 py-1.5 text-xs font-bold inline-flex items-center gap-1 cursor-pointer text-purple-400 ${
                  hintsLeft === 0 ? 'opacity-50' : ''
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>({hintsLeft})</span>
              </button>
              <button
                type="button"
                onClick={() => setIsXRay((v) => !v)}
                className={`ck3d-panel px-2.5 py-1.5 text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                  isXRay ? 'ck3d-toggle-active' : ''
                }`}
                title="Mode X-Ray"
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">X-Ray</span>
              </button>
              <button
                type="button"
                onClick={resetCamera}
                className="ck3d-panel p-1.5 cursor-pointer"
                title="Reset Kamera"
                aria-label="Reset Kamera"
              >
                <Crosshair className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={cycleTheme}
                className="ck3d-panel p-1.5 cursor-pointer"
                title="Ganti Tema"
                aria-label="Ganti Tema"
              >
                <Palette className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="ck3d-panel p-1.5 cursor-pointer"
                title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
                aria-label={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                className="ck3d-panel p-1.5 cursor-pointer"
                title={muted ? 'Nyalakan suara' : 'Bisukan suara'}
                aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
              >
                {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
              </button>
            </div>
          </div>

          {/* Selection Preview Bar */}
          {selectionBar && (
            <div
              className={`absolute top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-auto w-[92%] max-w-md ${
                shakeBar ? 'ck3d-shake-bar' : ''
              }`}
            >
              <div className="ck3d-panel px-3.5 py-2 flex items-center justify-between gap-2 border-amber-400/70">
                <div className="text-xs font-bold truncate">
                  <span>{selectionBar.label}</span>{' '}
                  <span className="text-amber-400 tracking-wider font-extrabold">
                    {selectionBar.word}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  <span>Batal</span>
                </button>
              </div>
            </div>
          )}

          {/* Bottom Word List */}
          <div className="absolute bottom-3 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-auto sm:max-w-3xl pointer-events-auto">
            <div className="ck3d-panel px-3.5 py-2.5">
              <div className="flex items-center justify-between gap-4 mb-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                  Daftar Kata ({foundWords.length}/{targetWords.length} ditemukan)
                </span>
                {activeRoomCode && (
                  <span className="text-[11px] font-mono font-bold text-cyan-400">
                    Ruang: {activeRoomCode}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                {targetWords.map((w) => {
                  const done = foundWords.includes(w);
                  return (
                    <span
                      key={w}
                      className={`px-2.5 py-0.5 rounded-lg text-xs font-bold border ${
                        done
                          ? 'line-through opacity-50 bg-emerald-500/25 border-emerald-400/50 text-emerald-300'
                          : 'bg-black/15 border-white/15'
                      }`}
                    >
                      {w}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- MODAL: CONFIRM EXIT ---------------- */}
      {confirmExitOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="ck3d-panel w-full max-w-sm p-6 text-center space-y-4">
            <h3 className="text-lg font-extrabold">Keluar dari Permainan?</h3>
            <p className="text-xs sm:text-sm opacity-80">Progres permainan saat ini akan berhenti.</p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmExitOpen(false)}
                className="ck3d-btn-soft flex-1 py-2.5 text-sm cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={leaveToLobby}
                className="flex-1 py-2.5 text-sm rounded-xl font-bold bg-rose-500 hover:bg-rose-600 text-white cursor-pointer"
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- MODAL: GAME OVER ---------------- */}
      {gameOverOpen && (
        <div className="absolute inset-0 z-40 flex items-center justify-center p-4 bg-black/65">
          <div className="ck3d-panel w-full max-w-md p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center mx-auto">
              <Trophy className="w-8 h-8 text-amber-400" />
            </div>
            <div>
              <h3 className="text-2xl font-extrabold">
                {gameOverWin ? 'Luar Biasa!' : 'Waktu Habis!'}
              </h3>
              <p className="text-xs opacity-75 mt-1">
                {gameOverWin
                  ? 'Semua kata pada kubus 3D berhasil ditemukan!'
                  : 'Ringkasan permainanmu:'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-left">
              <div className="p-2.5 rounded-xl bg-black/20 border border-white/10">
                <p className="text-[11px] opacity-70">Skor Akhir</p>
                <p className="text-xl font-extrabold text-cyan-400">{score}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-black/20 border border-white/10">
                <p className="text-[11px] opacity-70">Kata Ditemukan</p>
                <p className="text-xl font-extrabold">
                  {foundWords.length}/{targetWords.length}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-black/20 border border-white/10">
                <p className="text-[11px] opacity-70">Combo Maksimal</p>
                <p className="text-lg font-extrabold text-amber-400">x{maxCombo}</p>
              </div>
              <div className="p-2.5 rounded-xl bg-black/20 border border-white/10">
                <p className="text-[11px] opacity-70">Waktu</p>
                <p className="text-lg font-mono font-extrabold">{formatClock(elapsedTime)}</p>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={handleSaveResult}
                disabled={savedToHistory}
                className="ck3d-btn-primary w-full py-2.5 text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-65"
              >
                <Check className="w-4 h-4" />
                <span>
                  {savedToHistory
                    ? 'Tersimpan ke Riwayat TATA PLAY'
                    : 'Simpan ke Riwayat TATA PLAY'}
                </span>
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={leaveToLobby}
                  className="ck3d-btn-soft py-2.5 text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>Beranda</span>
                </button>
                {gameModeRef.current === 'solo' && (
                  <button
                    type="button"
                    onClick={startSoloGame}
                    className="ck3d-btn-soft py-2.5 text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Main Lagi</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

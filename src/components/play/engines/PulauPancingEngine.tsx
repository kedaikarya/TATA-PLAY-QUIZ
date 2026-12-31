import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  Check,
  Copy,
  Fish,
  GraduationCap,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Sun,
  Sunset,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import {
  GameRunResult,
  PulauPancingConfig,
  PulauPancingFish,
  PulauPancingQuizItem,
} from '../../../types/play';
import {
  playPancingSplash,
  playPancingTone,
  setPancingWavesActive,
} from '../../../utils/playSound';

interface PulauPancingEngineProps {
  config: PulauPancingConfig;
  muted: boolean;
  onToggleMute: () => void;
  onComplete: (result: GameRunResult) => void;
  onLoadProgress?: (percent: number, stageText?: string) => void;
  onReady?: () => void;
}

type GameMode = 'menu' | 'setup' | 'solo' | 'student' | 'teacher';
type SetupTarget = 'solo' | 'student';
type FishState = 'idle' | 'waiting' | 'strike' | 'reel';
type TimeMood = 'morning' | 'sunset' | 'night';
type JacketModel = 'croc' | 'fish' | 'fruit' | 'bear';

interface LocalPlayerRecord {
  id: string;
  name: string;
  jacket: JacketModel;
  color: string;
  score: number;
  catches: number;
  updatedAt: number;
}

interface ToastItem {
  id: number;
  msg: string;
  tone: 'emerald' | 'amber' | 'sky';
}

interface ActiveQuiz {
  caught: PulauPancingFish;
  question: string;
  options: string[];
  correctText: string;
}

const JACKET_COLORS = [
  '#22c55e',
  '#38bdf8',
  '#f43f5e',
  '#fbbf24',
  '#a855f7',
  '#fb923c',
  '#14b8a6',
  '#ec4899',
];

const JACKET_OPTIONS: Array<{ key: JacketModel; emoji: string; label: string }> = [
  { key: 'croc', emoji: '🐊', label: 'Buaya' },
  { key: 'fish', emoji: '🐠', label: 'Ikan' },
  { key: 'fruit', emoji: '🍓', label: 'Stroberi' },
  { key: 'bear', emoji: '🐻', label: 'Beruang' },
];

const BC_CHANNEL_NAME = 'pulau-pancing-ceria';
const ROOM_KEY_PREFIX = 'pp_room_';
const QUIZ_KEY_PREFIX = 'pp_quiz_';

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'IKN';
  for (let i = 0; i < 3; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function readRoomPlayers(roomCode: string): LocalPlayerRecord[] {
  if (!roomCode) return [];
  try {
    const raw = window.localStorage.getItem(`${ROOM_KEY_PREFIX}${roomCode}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as LocalPlayerRecord[]) : [];
  } catch {
    return [];
  }
}

function writeRoomPlayer(roomCode: string, record: LocalPlayerRecord): LocalPlayerRecord[] {
  if (!roomCode) return [];
  const existing = readRoomPlayers(roomCode);
  const idx = existing.findIndex((p) => p.id === record.id);
  const next = [...existing];
  if (idx >= 0) {
    next[idx] = record;
  } else {
    next.push(record);
  }
  try {
    window.localStorage.setItem(`${ROOM_KEY_PREFIX}${roomCode}`, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

function readRoomQuizzes(roomCode: string): PulauPancingQuizItem[] {
  if (!roomCode) return [];
  try {
    const raw = window.localStorage.getItem(`${QUIZ_KEY_PREFIX}${roomCode}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as PulauPancingQuizItem[]) : [];
  } catch {
    return [];
  }
}

function writeRoomQuiz(roomCode: string, item: PulauPancingQuizItem): PulauPancingQuizItem[] {
  if (!roomCode) return [];
  const existing = readRoomQuizzes(roomCode);
  if (existing.some((q) => q.q === item.q)) return existing;
  const next = [...existing, item];
  try {
    window.localStorage.setItem(`${QUIZ_KEY_PREFIX}${roomCode}`, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
      if (obj.geometry) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m) return;
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        m.dispose();
      });
    } else if (obj instanceof THREE.Sprite) {
      if (obj.material.map) obj.material.map.dispose();
      obj.material.dispose();
    }
  });
}

function createNoiseTexture(
  baseColor: string,
  speckColors: string[],
  maxAniso: number,
  size = 128,
  count = 650,
  repeat = 2
): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < count; i += 1) {
      ctx.fillStyle = speckColors[i % speckColors.length];
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 0.8 + Math.random() * 1.8;
      ctx.globalAlpha = 0.14 + Math.random() * 0.22;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAniso;
  return tex;
}

function createSkyDomeTexture(mood: TimeMood): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    if (mood === 'morning') {
      grad.addColorStop(0.0, '#1976d2');
      grad.addColorStop(0.34, '#38bdf8');
      grad.addColorStop(0.52, '#7dd3fc');
      grad.addColorStop(0.60, '#bae6fd');
      grad.addColorStop(0.68, '#22b8cf');
      grad.addColorStop(1.0, '#045275');
    } else if (mood === 'sunset') {
      grad.addColorStop(0.0, '#312e81');
      grad.addColorStop(0.28, '#9333ea');
      grad.addColorStop(0.46, '#f43f5e');
      grad.addColorStop(0.56, '#fb923c');
      grad.addColorStop(0.66, '#d97706');
      grad.addColorStop(1.0, '#1e3a5f');
    } else {
      grad.addColorStop(0.0, '#020617');
      grad.addColorStop(0.38, '#0b1630');
      grad.addColorStop(0.54, '#172554');
      grad.addColorStop(0.64, '#0c4a6e');
      grad.addColorStop(1.0, '#020617');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle warm glow on the horizon for sunset only (keep morning sky clean & comfortable)
    if (mood === 'sunset') {
      const sunGrad = ctx.createRadialGradient(170, 116, 5, 170, 116, 65);
      sunGrad.addColorStop(0, 'rgba(255, 220, 175, 0.52)');
      sunGrad.addColorStop(0.45, 'rgba(251, 146, 60, 0.22)');
      sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(0, 0, 256, 256);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPalmBarkTexture(maxAniso: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#a86b3a';
    ctx.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 256; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? '#965c2f' : '#b87a46';
      ctx.fillRect(0, y, 128, 13);
      ctx.fillStyle = 'rgba(66, 36, 14, 0.42)';
      ctx.fillRect(0, y + 13, 128, 3);
      ctx.fillStyle = 'rgba(255, 224, 178, 0.16)';
      ctx.fillRect(0, y, 128, 2);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.5);
  tex.anisotropy = maxAniso;
  return tex;
}

function createCausticsTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);
    ctx.lineCap = 'round';
    for (let i = 0; i < 34; i += 1) {
      const cx = Math.random() * 256;
      const cy = Math.random() * 256;
      const rx = 18 + Math.random() * 34;
      const ry = 12 + Math.random() * 26;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(210, 250, 255, 0.8)' : 'rgba(125, 232, 245, 0.55)';
      ctx.lineWidth = 3 + Math.random() * 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.5, 3.5);
  return tex;
}

function createFishStripeTexture(bodyHex: string, stripeHex: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 64;
  const ctx = cv.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, bodyHex);
    grad.addColorStop(1, '#fff8e1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 64);

    // Bold playful tropical vertical stripes
    ctx.fillStyle = stripeHex;
    ctx.fillRect(28, 0, 12, 64);
    ctx.fillRect(62, 0, 14, 64);
    ctx.fillRect(94, 0, 9, 64);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNemoTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const ctx = cv.getContext('2d');
  if (ctx) {
    // Vibrant clownfish orange base with slightly lighter belly
    const grad = ctx.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, '#ff5e00');
    grad.addColorStop(0.7, '#ff7714');
    grad.addColorStop(1, '#ffb36b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 64);

    // Symmetrical white bands with crisp black borders on both flanks (u=0.5 is nose, u=0/1 is tail)
    const drawBand = (cx: number, w: number) => {
      ctx.fillStyle = '#111827';
      ctx.fillRect(cx - w / 2 - 3, 0, w + 6, 64);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - w / 2, 0, w, 64);
    };
    // Tail bands
    drawBand(36, 10);
    drawBand(220, 10);
    // Middle bands
    drawBand(68, 14);
    drawBand(188, 14);
    // Head bands behind eyes
    drawBand(100, 12);
    drawBand(156, 12);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNameTagSprite(text: string): THREE.Sprite {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    drawRoundedRectPath(ctx, 16, 10, 224, 44, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 3;
    drawRoundedRectPath(ctx, 16, 10, 224, 44, 22);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 14), 128, 33);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.05, 0.5, 1);
  return sprite;
}

function createDollCharacter(
  jacket: JacketModel,
  colorHex: string,
  name: string
): THREE.Group {
  const char = new THREE.Group();
  const baseColor = new THREE.Color(colorHex);
  const brightAccent = jacket === 'croc'
    ? '#f7e967'
    : jacket === 'fish'
      ? '#fde047'
      : jacket === 'fruit'
        ? '#86efac'
        : '#fef3c7';
  const darkShade = baseColor.clone().multiplyScalar(0.76);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.62,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: brightAccent,
    roughness: 0.58,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: darkShade,
    roughness: 0.45,
    metalness: 0.05,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: '#fefce8',
    roughness: 0.72,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#ffdfc8', roughness: 0.56 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#5c3317', roughness: 0.68 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.25 });
  const eyeIrisMat = new THREE.MeshStandardMaterial({
    color: '#2b1810',
    roughness: 0.08,
    metalness: 0.12,
  });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#0f0704' });

  // Chubby boots with light soles
  [-0.23, 0.23].forEach((fx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.24, 12), jacketMat);
    leg.position.set(fx, 0.25, 0.02);
    leg.castShadow = true;
    char.add(leg);

    const shoe = new THREE.Mesh(new THREE.SphereGeometry(0.175, 14, 10), shoeMat);
    shoe.scale.set(1.0, 0.68, 1.32);
    shoe.position.set(fx, 0.13, 0.12);
    shoe.castShadow = true;
    char.add(shoe);

    const sole = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.055, 14), soleMat);
    sole.scale.set(0.95, 1, 1.24);
    sole.position.set(fx, 0.032, 0.12);
    char.add(sole);
  });

  // Plump rounded onesie torso
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.57, 24, 18), jacketMat);
  body.scale.set(1.02, 1.08, 0.92);
  body.position.y = 0.72;
  body.castShadow = true;
  char.add(body);

  // Soft cream-yellow belly patch + ribbed horizontal stripes (matches cover!)
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.37, 18, 14), trimMat);
  belly.scale.set(0.98, 0.98, 0.44);
  belly.position.set(0, 0.68, 0.39);
  char.add(belly);

  // Tiny cute collar / neck cuff
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.085, 10, 22), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 1.15, 0.04);
  char.add(collar);

  // Chubby arms with cuffs & tiny skin hands
  const armConfigs: Array<{ x: number; rz: number; rx: number }> = [
    { x: -0.56, rz: 0.48, rx: -0.35 },
    { x: 0.54, rz: -0.35, rx: -0.68 },
  ];
  armConfigs.forEach((cfg) => {
    const arm = new THREE.Group();
    arm.position.set(cfg.x, 0.9, 0.08);
    arm.rotation.z = cfg.rz;
    arm.rotation.x = cfg.rx;

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.155, 0.44, 12), jacketMat);
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    arm.add(sleeve);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.036, 8, 14), trimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.33;
    arm.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), skinMat);
    hand.position.y = -0.4;
    arm.add(hand);

    char.add(arm);
  });

  // Oversized chibi plush hoodie head
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.68, 28, 22), jacketMat);
  hood.scale.set(1.06, 0.98, 1.0);
  hood.position.set(0, 1.66, -0.02);
  hood.castShadow = true;
  char.add(hood);

  // Soft plush trim ring around face opening
  const hoodRim = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.075, 12, 28), trimMat);
  hoodRim.position.set(0, 1.62, 0.43);
  char.add(hoodRim);

  // Adorable rounded chibi face inside hood
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.51, 24, 18), skinMat);
  face.scale.set(1.04, 0.92, 0.72);
  face.position.set(0, 1.6, 0.3);
  char.add(face);

  // Warm brown hair fringe / bangs peeking under the hoodie!
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.525, 20, 14), hairMat);
  hairCap.scale.set(1.02, 0.6, 0.66);
  hairCap.position.set(0, 1.85, 0.25);
  char.add(hairCap);
  [-0.27, -0.1, 0.08, 0.25].forEach((bx, idx) => {
    const bang = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.26, 8), hairMat);
    bang.position.set(bx, 1.83 - (idx === 1 ? 0.02 : 0), 0.56);
    bang.rotation.z = Math.PI + (bx * 0.4);
    bang.rotation.x = 0.25;
    char.add(bang);
  });

  // Big glossy Pixar-style chibi eyes with double catchlights
  [-0.185, 0.185].forEach((ex) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(ex, 1.59, 0.61);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.112, 14, 12), whiteMat);
    sclera.scale.set(0.95, 1.08, 0.42);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), eyeIrisMat);
    iris.scale.set(0.96, 1.08, 0.45);
    iris.position.set(0, -0.005, 0.02);
    eyeGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), pupilMat);
    pupil.scale.set(1, 1.08, 0.4);
    pupil.position.set(0, -0.01, 0.052);
    eyeGroup.add(pupil);

    // Big primary sparkle + tiny lower sparkle
    const spark1 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), whiteMat);
    spark1.position.set(0.032, 0.042, 0.068);
    eyeGroup.add(spark1);

    const spark2 = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), whiteMat);
    spark2.position.set(-0.026, -0.032, 0.066);
    eyeGroup.add(spark2);

    char.add(eyeGroup);

    // Soft cute eyebrow
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.028, 0.03), hairMat);
    brow.position.set(ex, 1.735, 0.625);
    brow.rotation.z = ex < 0 ? 0.14 : -0.14;
    char.add(brow);
  });

  // Rosy oval blush cheeks
  const cheekMat = new THREE.MeshBasicMaterial({
    color: '#fb7185',
    transparent: true,
    opacity: 0.62,
  });
  [-0.31, 0.31].forEach((cx) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 8), cheekMat);
    cheek.scale.set(1.25, 0.68, 0.35);
    cheek.position.set(cx, 1.465, 0.56);
    char.add(cheek);
  });

  // Tiny cute nose & happy smiling mouth
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), skinMat);
  nose.position.set(0, 1.525, 0.66);
  char.add(nose);

  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.068, 0.016, 8, 16, Math.PI),
    new THREE.MeshBasicMaterial({ color: '#9f4a3c' })
  );
  smile.position.set(0, 1.465, 0.642);
  smile.rotation.z = Math.PI;
  char.add(smile);

  // Jacket-specific plush 3D details
  if (jacket === 'croc') {
    const toothMat = new THREE.MeshStandardMaterial({ color: '#fefce8', roughness: 0.45 });
    // Cute rounded crocodile teeth zig-zag along top edge of hoodie rim
    for (let i = -3; i <= 3; i += 1) {
      const ang = i * 0.24;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 6), toothMat);
      tooth.position.set(Math.sin(ang) * 0.49, 1.62 + Math.cos(ang) * 0.46, 0.47);
      tooth.rotation.z = Math.PI - ang;
      char.add(tooth);
    }

    // Raised adorable crocodile eyes perched on top of the hood!
    [-0.25, 0.25].forEach((cx) => {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.185, 16, 12), jacketMat);
      dome.position.set(cx, 2.27, 0.12);
      dome.castShadow = true;
      char.add(dome);

      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), whiteMat);
      sclera.position.set(cx, 2.29, 0.24);
      char.add(sclera);

      const pup = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), pupilMat);
      pup.position.set(cx, 2.29, 0.325);
      char.add(pup);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), whiteMat);
      glint.position.set(cx + 0.028, 2.318, 0.37);
      char.add(glint);
    });

    // Cute tiny nostrils near top rim
    [-0.1, 0.1].forEach((nx) => {
      const nos = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), shoeMat);
      nos.position.set(nx, 2.13, 0.42);
      char.add(nos);
    });

    // Yellow-green dorsal spikes down head & back
    const spikeMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.48 });
    [
      [0, 2.2, -0.35, -0.8],
      [0, 1.85, -0.62, -1.25],
      [0, 1.4, -0.66, -1.5],
      [0, 1.0, -0.58, -1.7],
      [0, 0.65, -0.54, -1.8],
    ].forEach(([x, y, z, rx]) => {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.27, 7), spikeMat);
      sp.position.set(x, y, z);
      sp.rotation.x = rx;
      char.add(sp);
    });

    // Curved plush crocodile tail with yellow spikes
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.46, -0.4),
      new THREE.Vector3(0, 0.34, -0.78),
      new THREE.Vector3(0.06, 0.38, -1.12),
    ]);
    const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 12, 0.17, 10, false), jacketMat);
    tailMesh.castShadow = true;
    char.add(tailMesh);
    const tailSpike = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.18, 6), spikeMat);
    tailSpike.position.set(0.02, 0.52, -0.86);
    tailSpike.rotation.x = -0.3;
    char.add(tailSpike);
  } else if (jacket === 'fish') {
    const finMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 });
    const topFin = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.44, 6), finMat);
    topFin.scale.set(0.32, 1, 1.35);
    topFin.position.set(0, 2.34, -0.05);
    char.add(topFin);
    [-0.68, 0.68].forEach((fx, idx) => {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 7), finMat);
      fin.position.set(fx, 1.62, 0);
      fin.rotation.z = idx === 0 ? Math.PI / 2 : -Math.PI / 2;
      char.add(fin);
    });
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.45, 7), finMat);
    tail.scale.set(0.32, 1, 1);
    tail.position.set(0, 0.52, -0.66);
    tail.rotation.x = -Math.PI / 2;
    char.add(tail);
  } else if (jacket === 'fruit') {
    const leafMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.52 });
    const seedMat = new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.4 });
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.42, 6), leafMat);
      leaf.position.set(Math.cos(a) * 0.24, 2.28, Math.sin(a) * 0.24);
      leaf.rotation.z = Math.cos(a) * 1.15;
      leaf.rotation.x = Math.sin(a) * 1.15;
      char.add(leaf);
    }
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.28, 8), leafMat);
    stem.position.set(0, 2.45, 0);
    stem.rotation.z = 0.2;
    char.add(stem);
    for (let s = 0; s < 10; s += 1) {
      const a = (s / 10) * Math.PI * 2;
      const seed = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), seedMat);
      seed.position.set(Math.sin(a) * 0.62, 1.75 + (s % 2) * 0.18, Math.cos(a) * 0.58);
      if (seed.position.z < 0.25) char.add(seed);
    }
  } else if (jacket === 'bear') {
    [-0.45, 0.45].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), jacketMat);
      ear.position.set(ex, 2.2, -0.02);
      ear.castShadow = true;
      char.add(ear);
      const inner = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), trimMat);
      inner.position.set(ex, 2.2, 0.14);
      char.add(inner);
    });
    const puffTail = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), trimMat);
    puffTail.position.set(0, 0.52, -0.58);
    char.add(puffTail);
  }

  // Curved bamboo fishing rod with cork handle & golden metal reel
  const rodPivot = new THREE.Group();
  rodPivot.position.set(0.56, 0.72, 0.34);
  rodPivot.rotation.x = 0.85;

  const corkMat = new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.85 });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.55, 10), corkMat);
  grip.position.y = 0.1;
  rodPivot.add(grip);

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    metalness: 0.82,
    roughness: 0.24,
  });
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.09, 14), goldMat);
  reel.rotation.z = Math.PI / 2;
  reel.position.set(0.06, 0.24, 0.08);
  rodPivot.add(reel);

  const rodCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.34, 0),
    new THREE.Vector3(0, 1.15, 0.04),
    new THREE.Vector3(0, 1.95, 0.18),
    new THREE.Vector3(0, 2.55, 0.44),
  ]);
  const rodMat = new THREE.MeshStandardMaterial({ color: '#8f5a2c', roughness: 0.52, metalness: 0.1 });
  const rodMesh = new THREE.Mesh(new THREE.TubeGeometry(rodCurve, 16, 0.028, 8, false), rodMat);
  rodMesh.castShadow = true;
  rodPivot.add(rodMesh);

  const rodTip = new THREE.Object3D();
  rodTip.position.set(0, 2.55, 0.44);
  rodPivot.add(rodTip);

  char.add(rodPivot);
  char.userData.rodPivot = rodPivot;
  char.userData.rodTip = rodTip;

  // Floating name tag sprite
  const tag = createNameTagSprite(name || 'Kamu');
  tag.position.set(0, 2.88, 0);
  char.add(tag);

  return char;
}

interface MarineAssetCache {
  fishBodyGeo: THREE.SphereGeometry;
  fishDorsalGeo: THREE.ConeGeometry;
  fishTailGeo: THREE.ConeGeometry;
  fishPecGeo: THREE.ConeGeometry;
  eyeScleraGeo: THREE.SphereGeometry;
  eyePupilGeo: THREE.SphereGeometry;
  eyeGlintGeo: THREE.SphereGeometry;
  scleraMat: THREE.MeshBasicMaterial;
  pupilMat: THREE.MeshBasicMaterial;
  fishMats: Map<string, { body: THREE.MeshStandardMaterial; fin: THREE.MeshStandardMaterial }>;
  nemoBodyMat: THREE.MeshStandardMaterial;
  nemoFinMat: THREE.MeshStandardMaterial;
  nemoTipMat: THREE.MeshStandardMaterial;
  nemoBandGeo: THREE.BoxGeometry;
  octoHeadGeo: THREE.SphereGeometry;
  octoSpotGeo: THREE.SphereGeometry;
  octoScleraGeo: THREE.SphereGeometry;
  octoPupilGeo: THREE.SphereGeometry;
  octoCheekGeo: THREE.SphereGeometry;
  octoTentacleGeo: THREE.TubeGeometry;
  octoCupGeo: THREE.SphereGeometry;
  octoSpotMat: THREE.MeshStandardMaterial;
  octoBlushMat: THREE.MeshBasicMaterial;
}

function createMarineAssetCache(): MarineAssetCache {
  const tCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.28, -0.18, 0),
    new THREE.Vector3(0.54, -0.22, 0),
    new THREE.Vector3(0.76, -0.06, 0),
  ]);
  const octoTentacleGeo = new THREE.TubeGeometry(tCurve, 10, 0.062, 6, false);
  const tPos = octoTentacleGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i += 1) {
    const px = tPos.getX(i);
    const ratio = THREE.MathUtils.clamp(px / 0.76, 0, 1);
    const pt = tCurve.getPoint(ratio);
    const taper = 1.1 - ratio * 0.65;
    tPos.setY(i, pt.y + (tPos.getY(i) - pt.y) * taper);
    tPos.setZ(i, pt.z + (tPos.getZ(i) - pt.z) * taper);
  }
  octoTentacleGeo.computeVertexNormals();

  return {
    fishBodyGeo: new THREE.SphereGeometry(0.32, 14, 10),
    fishDorsalGeo: new THREE.ConeGeometry(0.18, 0.34, 5),
    fishTailGeo: new THREE.ConeGeometry(0.27, 0.4, 5),
    fishPecGeo: new THREE.ConeGeometry(0.11, 0.22, 4),
    eyeScleraGeo: new THREE.SphereGeometry(0.068, 8, 6),
    eyePupilGeo: new THREE.SphereGeometry(0.038, 6, 5),
    eyeGlintGeo: new THREE.SphereGeometry(0.024, 6, 5),
    scleraMat: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    pupilMat: new THREE.MeshBasicMaterial({ color: '#0f172a' }),
    fishMats: new Map(),
    nemoBodyMat: new THREE.MeshStandardMaterial({
      map: createNemoTexture(),
      roughness: 0.28,
      metalness: 0.12,
    }),
    nemoFinMat: new THREE.MeshStandardMaterial({
      color: '#ff6b14',
      roughness: 0.36,
      side: THREE.DoubleSide,
    }),
    nemoTipMat: new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.45,
    }),
    nemoBandGeo: new THREE.BoxGeometry(0.05, 0.36, 0.08),
    octoHeadGeo: new THREE.SphereGeometry(0.42, 16, 12),
    octoSpotGeo: new THREE.SphereGeometry(0.06, 8, 6),
    octoScleraGeo: new THREE.SphereGeometry(0.11, 10, 8),
    octoPupilGeo: new THREE.SphereGeometry(0.064, 8, 6),
    octoCheekGeo: new THREE.SphereGeometry(0.055, 6, 5),
    octoTentacleGeo,
    octoCupGeo: new THREE.SphereGeometry(0.03, 5, 4),
    octoSpotMat: new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.5 }),
    octoBlushMat: new THREE.MeshBasicMaterial({ color: '#fda4af' }),
  };
}

function create3DFish(
  cache: MarineAssetCache,
  colorHex: string,
  stripeHex = '#ffffff',
  scale = 1
): THREE.Group {
  const g = new THREE.Group();
  const key = `${colorHex}_${stripeHex}`;
  let mats = cache.fishMats.get(key);
  if (!mats) {
    mats = {
      body: new THREE.MeshStandardMaterial({
        map: createFishStripeTexture(colorHex, stripeHex),
        roughness: 0.28,
        metalness: 0.16,
      }),
      fin: new THREE.MeshStandardMaterial({
        color: stripeHex === '#ffffff' ? '#fef08a' : stripeHex,
        roughness: 0.38,
        side: THREE.DoubleSide,
      }),
    };
    cache.fishMats.set(key, mats);
  }

  // Plump rounded tropical fish body
  const body = new THREE.Mesh(cache.fishBodyGeo, mats.body);
  body.scale.set(1.42, 0.95, 0.54);
  g.add(body);

  // Cute dorsal fin on top
  const dorsal = new THREE.Mesh(cache.fishDorsalGeo, mats.fin);
  dorsal.scale.set(1.3, 1, 0.22);
  dorsal.position.set(-0.04, 0.32, 0);
  dorsal.rotation.z = 0.45;
  g.add(dorsal);

  // Fanned tail fin
  const tail = new THREE.Mesh(cache.fishTailGeo, mats.fin);
  tail.scale.set(1, 1, 0.22);
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -0.54;
  g.add(tail);

  // Side pectoral fins
  [-0.17, 0.17].forEach((fz, idx) => {
    const fin = new THREE.Mesh(cache.fishPecGeo, mats.fin);
    fin.scale.set(0.35, 1, 1);
    fin.position.set(0.06, -0.05, fz);
    fin.rotation.x = idx === 0 ? -0.9 : 0.9;
    fin.rotation.z = 0.4;
    g.add(fin);
  });

  // Big cute cartoon eyes
  [-0.135, 0.135].forEach((ez) => {
    const sclera = new THREE.Mesh(cache.eyeScleraGeo, cache.scleraMat);
    sclera.position.set(0.29, 0.08, ez);
    g.add(sclera);
    const pupil = new THREE.Mesh(cache.eyePupilGeo, cache.pupilMat);
    pupil.position.set(0.33, 0.08, ez * 1.15);
    g.add(pupil);
  });

  g.userData.tail = tail;
  g.scale.setScalar(scale);
  return g;
}

function createNemoFish(cache: MarineAssetCache, scale = 1): THREE.Group {
  const g = new THREE.Group();

  const body = new THREE.Mesh(cache.fishBodyGeo, cache.nemoBodyMat);
  body.scale.set(1.3, 0.9, 0.52);
  g.add(body);

  // Dorsal fin
  const dorsal = new THREE.Mesh(cache.fishDorsalGeo, cache.nemoFinMat);
  dorsal.scale.set(1.2, 0.88, 0.2);
  dorsal.position.set(-0.04, 0.3, 0);
  dorsal.rotation.z = 0.4;
  g.add(dorsal);

  // Rounded Nemo tail fin with black tip band
  const tail = new THREE.Mesh(cache.fishTailGeo, cache.nemoFinMat);
  tail.scale.set(0.88, 0.9, 0.2);
  tail.rotation.z = Math.PI / 2;
  tail.position.x = -0.49;
  const tailBand = new THREE.Mesh(cache.nemoBandGeo, cache.nemoTipMat);
  tailBand.position.x = -0.14;
  tail.add(tailBand);
  g.add(tail);

  // Side pectoral fins
  [-0.17, 0.17].forEach((fz, idx) => {
    const fin = new THREE.Mesh(cache.fishPecGeo, cache.nemoFinMat);
    fin.scale.set(0.35, 0.9, 0.9);
    fin.position.set(0.06, -0.04, fz);
    fin.rotation.x = idx === 0 ? -0.9 : 0.9;
    fin.rotation.z = 0.35;
    g.add(fin);
  });

  // Big glossy cartoon eyes
  [-0.13, 0.13].forEach((ez) => {
    const sclera = new THREE.Mesh(cache.eyeScleraGeo, cache.scleraMat);
    sclera.position.set(0.27, 0.07, ez);
    g.add(sclera);
    const pupil = new THREE.Mesh(cache.eyePupilGeo, cache.pupilMat);
    pupil.position.set(0.31, 0.07, ez * 1.15);
    g.add(pupil);
  });

  g.userData.tail = tail;
  g.scale.setScalar(scale);
  return g;
}

function create3DOctopus(cache: MarineAssetCache, colorHex: string, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.42,
    metalness: 0.08,
  });

  // Bulbous cute chibi octopus head/mantle (+X forward for eyes)
  const head = new THREE.Mesh(cache.octoHeadGeo, bodyMat);
  head.scale.set(0.95, 1.18, 0.95);
  head.position.y = 0.24;
  g.add(head);

  // Cute freckles/spots on top of mantle
  [
    [-0.12, 0.62, 0.16, 1.05],
    [0.06, 0.68, -0.14, 0.9],
    [-0.22, 0.48, -0.16, 0.82],
  ].forEach(([sx, sy, sz, ss]) => {
    const spot = new THREE.Mesh(cache.octoSpotGeo, cache.octoSpotMat);
    spot.scale.setScalar(ss);
    spot.position.set(sx, sy, sz);
    g.add(spot);
  });

  // Big glossy cartoon eyes facing forward (+X)
  [-0.16, 0.16].forEach((ez) => {
    const sclera = new THREE.Mesh(cache.octoScleraGeo, cache.scleraMat);
    sclera.position.set(0.34, 0.24, ez);
    g.add(sclera);
    const pupil = new THREE.Mesh(cache.octoPupilGeo, cache.pupilMat);
    pupil.position.set(0.42, 0.24, ez * 1.02);
    g.add(pupil);
    const glint = new THREE.Mesh(cache.eyeGlintGeo, cache.scleraMat);
    glint.position.set(0.46, 0.275, ez * 1.02 + 0.02);
    g.add(glint);

    const cheek = new THREE.Mesh(cache.octoCheekGeo, cache.octoBlushMat);
    cheek.scale.set(0.4, 0.7, 1.1);
    cheek.position.set(0.36, 0.1, ez * 1.38);
    g.add(cheek);
  });

  // 8 curving radial tentacles that wave independently
  const tentacles: THREE.Group[] = [];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(a) * 0.22, -0.06, Math.sin(a) * 0.22);
    pivot.rotation.y = -a;
    const leg = new THREE.Mesh(cache.octoTentacleGeo, bodyMat);
    pivot.add(leg);

    // Cute suction-cup beads along the underside
    [0.28, 0.54].forEach((lx, sIdx) => {
      const cup = new THREE.Mesh(cache.octoCupGeo, cache.octoSpotMat);
      cup.scale.setScalar(1 - sIdx * 0.18);
      cup.position.set(lx, -0.2 + sIdx * 0.04, 0);
      pivot.add(cup);
    });

    g.add(pivot);
    tentacles.push(pivot);
  }

  g.userData.head = head;
  g.userData.tentacles = tentacles;
  g.scale.setScalar(scale);
  return g;
}

interface SceneController {
  rebuildLocal: (jacket: JacketModel, color: string, name: string) => void;
  syncRemotePlayers: (players: LocalPlayerRecord[], localId: string, hideLocal: boolean) => void;
  setMood: (mood: TimeMood) => void;
  setCameraPreset: (preset: 'menu' | 'setup' | 'play' | 'teacher') => void;
  setUnderwater: (enabled: boolean) => void;
  setAutoRotate: (enabled: boolean) => void;
  setGameMode: (mode: GameMode) => void;
  setFishingVisual: (state: FishState, castX?: number, castZ?: number) => void;
  spawnSplash: (x?: number, z?: number, strength?: number) => void;
}

export function PulauPancingEngine({
  config,
  muted,
  onToggleMute,
  onComplete,
  onLoadProgress,
  onReady,
}: PulauPancingEngineProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneApiRef = useRef<SceneController | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const toastSeqRef = useRef(0);
  const playerIdRef = useRef(`p_${Math.random().toString(36).slice(2, 9)}`);

  // Mutable gameplay refs read directly by the 3D render loop
  const fishStateRef = useRef<FishState>('idle');
  const fishTimerRef = useRef(0);
  const reelCursorPosRef = useRef(0);
  const reelCursorDirRef = useRef(1);
  const reelTargetStartRef = useRef(35);
  const reelTargetWidthRef = useRef(28);
  const reelCursorElRef = useRef<HTMLDivElement | null>(null);
  const bobberPosRef = useRef<{ x: number; z: number }>({ x: 9.4, z: 0 });
  const quizBankRef = useRef<PulauPancingQuizItem[]>([...config.quizzes]);
  const mutedRef = useRef(muted);
  const ambientOnRef = useRef(false);
  const gameModeRef = useRef<GameMode>('menu');
  const roomCodeRef = useRef('');
  const scoreRef = useRef(0);
  const catchesRef = useRef(0);
  const quizTimeoutRef = useRef<number | null>(null);

  // React UI state
  const [gameMode, setGameMode] = useState<GameMode>('menu');
  const [setupTarget, setSetupTarget] = useState<SetupTarget>('solo');
  const [playerName, setPlayerName] = useState('Budi');
  const [jacket, setJacket] = useState<JacketModel>('croc');
  const [jacketColor, setJacketColor] = useState('#22c55e');
  const [roomInput, setRoomInput] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [score, setScore] = useState(0);
  const [catches, setCatches] = useState(0);
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizTotal, setQuizTotal] = useState(0);
  const [lastCatch, setLastCatch] = useState<PulauPancingFish | null>(null);

  const [fishState, setFishState] = useState<FishState>('idle');
  const [fishMessage, setFishMessage] = useState('Siap melempar kail!');
  const [reelTarget, setReelTarget] = useState({ start: 35, width: 28 });

  const [mood, setMood] = useState<TimeMood>('morning');
  const [ambientOn, setAmbientOn] = useState(false);
  const [isUnderwater, setIsUnderwater] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);

  // Teacher dashboard state
  const [teacherSeconds, setTeacherSeconds] = useState(180);
  const [teacherRunning, setTeacherRunning] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LocalPlayerRecord[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);

  // Modals & toasts
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuiz | null>(null);
  const [showAddQuiz, setShowAddQuiz] = useState(false);
  const [customQ, setCustomQ] = useState('');
  const [customA, setCustomA] = useState('');
  const [customB, setCustomB] = useState('');
  const [customC, setCustomC] = useState('');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [sceneReady, setSceneReady] = useState(false);

  // Mirror refs
  mutedRef.current = muted;
  ambientOnRef.current = ambientOn;
  gameModeRef.current = gameMode;
  roomCodeRef.current = roomCode;
  scoreRef.current = score;
  catchesRef.current = catches;

  const showToast = useCallback((msg: string, tone: ToastItem['tone'] = 'sky') => {
    toastSeqRef.current += 1;
    const id = toastSeqRef.current;
    setToasts((prev) => [...prev.slice(-2), { id, msg, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 2800);
  }, []);

  const syncLeaderboardFromStorage = useCallback((code: string, mode: GameMode) => {
    if (!code) {
      setLeaderboard([]);
      sceneApiRef.current?.syncRemotePlayers([], playerIdRef.current, false);
      return;
    }
    const list = readRoomPlayers(code);
    setLeaderboard(list);
    sceneApiRef.current?.syncRemotePlayers(list, playerIdRef.current, mode === 'student');
  }, []);

  const syncLocalPlayerToRoom = useCallback(
    (code: string, name: string, j: JacketModel, col: string, sc: number, ct: number) => {
      if (!code) return;
      const rec: LocalPlayerRecord = {
        id: playerIdRef.current,
        name: name.trim() || 'Pemain',
        jacket: j,
        color: col,
        score: sc,
        catches: ct,
        updatedAt: Date.now(),
      };
      const updated = writeRoomPlayer(code, rec);
      setLeaderboard(updated);
      try {
        channelRef.current?.postMessage({ type: 'room_update', roomCode: code });
      } catch {
        // noop
      }
    },
    []
  );

  const resetFishingState = useCallback((msg = 'Siap melempar kail!') => {
    fishStateRef.current = 'idle';
    fishTimerRef.current = 0;
    setFishState('idle');
    setFishMessage(msg);
    sceneApiRef.current?.setFishingVisual('idle');
  }, []);

  const openQuizForCatch = useCallback(
    (caught: PulauPancingFish) => {
      const bank = quizBankRef.current.length > 0 ? quizBankRef.current : config.quizzes;
      if (bank.length === 0) return;
      const qObj = bank[Math.floor(Math.random() * bank.length)];
      const correctText = qObj.options[qObj.answer] ?? qObj.options[0];
      const shuffled = [...qObj.options].sort(() => Math.random() - 0.5);
      setActiveQuiz({
        caught,
        question: qObj.q,
        options: shuffled,
        correctText,
      });
    },
    [config.quizzes]
  );

  const completeCatch = useCallback(() => {
    sceneApiRef.current?.spawnSplash(bobberPosRef.current.x, bobberPosRef.current.z, 1.3);
    playPancingTone(mutedRef.current, 880, 0.14);

    const fishes = config.fishes;
    const totalW = fishes.reduce((s, f) => s + f.weight, 0);
    let r = Math.random() * totalW;
    let caught = fishes[0];
    for (const f of fishes) {
      r -= f.weight;
      if (r <= 0) {
        caught = f;
        break;
      }
    }

    const nextScore = scoreRef.current + caught.pts;
    const nextCatches = caught.isZonk ? catchesRef.current : catchesRef.current + 1;
    scoreRef.current = nextScore;
    catchesRef.current = nextCatches;

    setLastCatch(caught);
    setScore(nextScore);
    if (!caught.isZonk) {
      setCatches(nextCatches);
    }
    if (gameModeRef.current === 'student' && roomCodeRef.current) {
      syncLocalPlayerToRoom(
        roomCodeRef.current,
        playerName,
        jacket,
        jacketColor,
        nextScore,
        nextCatches
      );
    }

    resetFishingState(
      caught.isZonk
        ? 'Dapat sepatu bot bekas! 😆'
        : `Yeay! Dapat ${caught.name} (+${caught.pts})`
    );
    showToast(
      `${caught.emoji} ${caught.name} (+${caught.pts} poin)`,
      caught.isZonk ? 'amber' : 'emerald'
    );

    if (!caught.isZonk) {
      if (quizTimeoutRef.current !== null) window.clearTimeout(quizTimeoutRef.current);
      quizTimeoutRef.current = window.setTimeout(() => {
        openQuizForCatch(caught);
      }, 550);
    }
  }, [config.fishes, jacket, jacketColor, openQuizForCatch, playerName, resetFishingState, showToast, syncLocalPlayerToRoom]);

  const handleFishAction = useCallback(() => {
    const curState = fishStateRef.current;
    if (curState === 'idle') {
      const castX = 7.35 + (Math.random() - 0.5) * 1.1;
      const castZ = 0.25 + (Math.random() - 0.5) * 1.4;
      bobberPosRef.current = { x: castX, z: castZ };
      fishStateRef.current = 'waiting';
      fishTimerRef.current = 1.6 + Math.random() * 2.2;
      setFishState('waiting');
      setFishMessage('Pelampung mengapung... tunggu strike!');
      sceneApiRef.current?.setFishingVisual('waiting', castX, castZ);
      sceneApiRef.current?.spawnSplash(castX, castZ, 1.05);
    } else if (curState === 'strike') {
      const start = 24 + Math.random() * 40;
      const width = 28;
      reelCursorPosRef.current = 0;
      reelCursorDirRef.current = 1;
      reelTargetStartRef.current = start;
      reelTargetWidthRef.current = width;
      setReelTarget({ start, width });
      fishStateRef.current = 'reel';
      setFishState('reel');
      setFishMessage('Tepatkan di zona hijau!');
      playPancingTone(mutedRef.current, 620, 0.1);
    } else if (curState === 'reel') {
      const hit =
        reelCursorPosRef.current >= reelTargetStartRef.current &&
        reelCursorPosRef.current <= reelTargetStartRef.current + reelTargetWidthRef.current;
      if (hit) {
        completeCatch();
      } else {
        playPancingTone(mutedRef.current, 220, 0.22);
        resetFishingState('Meleset! Ikan lepas dari kail.');
      }
    }
  }, [completeCatch, resetFishingState]);

  // Ref callbacks used inside Three.js animation loop so canvas never remounts
  const onStrikeRef = useRef<() => void>(() => {});
  const onEscapeRef = useRef<() => void>(() => {});
  onStrikeRef.current = () => {
    setFishState('strike');
    setFishMessage('IKAN MENGGIGIT KAIL!');
    playPancingTone(mutedRef.current, 760, 0.16);
  };
  onEscapeRef.current = () => {
    resetFishingState('Ikan kabur! Coba lempar lagi.');
  };

  // Sync ocean ambient audio with mute toggle
  useEffect(() => {
    setPancingWavesActive(ambientOn && !muted);
  }, [ambientOn, muted]);

  // Stop ambient waves & pending quiz timeout on unmount
  useEffect(() => {
    return () => {
      setPancingWavesActive(false);
      if (quizTimeoutRef.current !== null) {
        window.clearTimeout(quizTimeoutRef.current);
      }
    };
  }, []);

  // BroadcastChannel + localStorage cross-tab listener
  useEffect(() => {
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(BC_CHANNEL_NAME);
      channelRef.current = bc;
      bc.onmessage = (ev) => {
        const data = ev.data as { type?: string; roomCode?: string } | null;
        if (!data || !data.roomCode || data.roomCode !== roomCodeRef.current) return;
        if (data.type === 'room_update') {
          syncLeaderboardFromStorage(data.roomCode, gameModeRef.current);
        } else if (data.type === 'quiz_update') {
          const extras = readRoomQuizzes(data.roomCode);
          extras.forEach((item) => {
            if (!quizBankRef.current.some((q) => q.q === item.q)) {
              quizBankRef.current.push(item);
            }
          });
        }
      };
    }

    const onStorage = (ev: StorageEvent) => {
      if (!ev.key || !roomCodeRef.current) return;
      if (ev.key === `${ROOM_KEY_PREFIX}${roomCodeRef.current}`) {
        syncLeaderboardFromStorage(roomCodeRef.current, gameModeRef.current);
      } else if (ev.key === `${QUIZ_KEY_PREFIX}${roomCodeRef.current}`) {
        const extras = readRoomQuizzes(roomCodeRef.current);
        extras.forEach((item) => {
          if (!quizBankRef.current.some((q) => q.q === item.q)) {
            quizBankRef.current.push(item);
          }
        });
      }
    };

    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      bc?.close();
      channelRef.current = null;
    };
  }, [syncLeaderboardFromStorage]);

  // Teacher countdown timer
  useEffect(() => {
    if (!teacherRunning) return;
    const id = window.setInterval(() => {
      setTeacherSeconds((prev) => {
        if (prev <= 1) {
          setTeacherRunning(false);
          showToast('Waktu ronde habis! 🏆', 'amber');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [teacherRunning, showToast]);

  // Spacebar triggers fishing action when active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (activeQuiz || showAddQuiz) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (gameModeRef.current === 'solo' || gameModeRef.current === 'student') {
        if (fishStateRef.current !== 'waiting') {
          e.preventDefault();
          handleFishAction();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeQuiz, showAddQuiz, handleFishAction]);

  const onLoadProgressRef = useRef(onLoadProgress);
  const onReadyRef = useRef(onReady);
  onLoadProgressRef.current = onLoadProgress;
  onReadyRef.current = onReady;

  // Main Three.js Scene mount (deferred 1 animation frame so UI opens instantly)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let frameId = 0;
    let cleanupScene: (() => void) | null = null;

    onLoadProgressRef.current?.(24, 'Menyiapkan renderer laut & pulau 3D...');

    const mountRafId = window.requestAnimationFrame(() => {
      if (disposed) return;

      try {

      const width = Math.max(container.clientWidth, 320);
      const height = Math.max(container.clientHeight, 320);

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2('#8fd8f5', 0.0052);

      const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 180);
      camera.position.set(14, 10, 14);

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
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.96;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';
      container.appendChild(renderer.domElement);

      const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
      const textures: {
        sand: THREE.CanvasTexture;
        grass: THREE.CanvasTexture;
        bark: THREE.CanvasTexture;
        rock: THREE.CanvasTexture;
        caustics: THREE.CanvasTexture;
        skyMorning: THREE.CanvasTexture;
        skySunset?: THREE.CanvasTexture;
        skyNight?: THREE.CanvasTexture;
      } = {
        sand: createNoiseTexture('#f8e0aa', ['#f4ca81', '#fff3d4', '#e8b66c'], maxAniso, 128, 650, 3),
        grass: createNoiseTexture('#4be060', ['#2ecc54', '#22b84a', '#95ff8c'], maxAniso, 128, 700, 3),
        bark: createPalmBarkTexture(maxAniso),
        rock: createNoiseTexture('#cbd5e1', ['#94a3b8', '#e2e8f0', '#64748b'], maxAniso, 96, 360, 1),
        caustics: createCausticsTexture(),
        skyMorning: createSkyDomeTexture('morning'),
      };

      onLoadProgressRef.current?.(48, 'Membuat tekstur pasir, rumput & air jernih...');
      const marineCache = createMarineAssetCache();

      // Gradient sky dome matching Pagi / Sore / Malam
      const skyMat = new THREE.MeshBasicMaterial({
        map: textures.skyMorning,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      });
      const skyDome = new THREE.Mesh(new THREE.SphereGeometry(115, 24, 16), skyMat);
      scene.add(skyDome);

      // Fast, balanced tropical lighting without heavy PMREM convolution
      const ambientLight = new THREE.AmbientLight('#e0f7ff', 0.38);
      scene.add(ambientLight);

      const hemiLight = new THREE.HemisphereLight('#d8f3ff', '#16a34a', 0.62);
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight('#fff2cc', 1.24);
      sunLight.position.set(22, 14, 18);
      sunLight.castShadow = !isSoftwareGl;
      sunLight.shadow.mapSize.set(512, 512);
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.camera.near = 4;
      sunLight.shadow.camera.far = 70;
      const sc = 18;
      sunLight.shadow.camera.left = -sc;
      sunLight.shadow.camera.right = sc;
      sunLight.shadow.camera.top = sc;
      sunLight.shadow.camera.bottom = -sc;
      scene.add(sunLight);

      const rimLight = new THREE.DirectionalLight('#7dd3fc', 0.42);
      rimLight.position.set(-16, 10, -14);
      scene.add(rimLight);

    const underLight = new THREE.PointLight('#22d3ee', 1.05, 38);
    underLight.position.set(2, -3.2, 2);
    scene.add(underLight);

    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 22, 18),
      new THREE.MeshBasicMaterial({ color: '#fde68a', fog: false })
    );
    sunDisc.position.set(44, 30, -46);
    scene.add(sunDisc);

    // Distant misty horizon mountains for depth
    const mountainGroup = new THREE.Group();
    const mountainMat = new THREE.MeshBasicMaterial({
      color: '#7dd3fc',
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * Math.PI * 2;
      const w = 12 + (i % 3) * 5;
      const h = 4.5 + (i % 4) * 2.2;
      const ridge = new THREE.Mesh(new THREE.ConeGeometry(w, h, 7), mountainMat);
      ridge.position.set(Math.cos(a) * 62, h * 0.38 - 1.2, Math.sin(a) * 62);
      ridge.scale.set(1.6, 0.72, 0.75);
      ridge.lookAt(0, 0, 0);
      mountainGroup.add(ridge);
    }
    scene.add(mountainGroup);

    // Starfield for Sunset/Night
    const starGeo = new THREE.BufferGeometry();
    const starCount = 460;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 72 + Math.random() * 26;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 8;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: '#f8fafc',
      size: 0.5,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const lanternLights: THREE.PointLight[] = [];
    const lanternBulbs: THREE.Mesh[] = [];
    const seaweedList: THREE.Mesh[] = [];
    const swimFishList: THREE.Group[] = [];
    const schoolFishGroups: THREE.Group[] = [];
    const octopusList: THREE.Group[] = [];
    const splashParticles: THREE.Mesh[] = [];
    const rippleRings: THREE.Mesh[] = [];
    const palmCrowns: THREE.Group[] = [];
    const remoteCharacterGroups = new Map<string, THREE.Group>();

    // Shared palm tree geometries & materials across all 9 palms
    const palmTrunkMat = new THREE.MeshStandardMaterial({ map: textures.bark, roughness: 0.88 });
    const palmLeafMat = new THREE.MeshStandardMaterial({
      color: '#34d957',
      roughness: 0.46,
      side: THREE.DoubleSide,
    });
    const palmLeafAltMat = new THREE.MeshStandardMaterial({
      color: '#67e855',
      roughness: 0.48,
      side: THREE.DoubleSide,
    });
    const palmNutMat = new THREE.MeshStandardMaterial({ color: '#784824', roughness: 0.62 });
    const palmNutGeo = new THREE.SphereGeometry(0.18, 10, 8);
    const palmTrunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.21, 1.35, 0.08),
      new THREE.Vector3(0.51, 2.7, -0.04),
      new THREE.Vector3(0.75, 3.85, 0.06),
    ]);
    const palmTrunkGeo = new THREE.TubeGeometry(palmTrunkCurve, 12, 0.22, 8, false);
    const palmTPos = palmTrunkGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < palmTPos.count; i += 1) {
      const py = palmTPos.getY(i);
      const hRatio = THREE.MathUtils.clamp(py / 3.85, 0, 1);
      const pt = palmTrunkCurve.getPoint(hRatio);
      const taper = 1.18 - hRatio * 0.45;
      palmTPos.setX(i, pt.x + (palmTPos.getX(i) - pt.x) * taper);
      palmTPos.setZ(i, pt.z + (palmTPos.getZ(i) - pt.z) * taper);
    }
    palmTrunkGeo.computeVertexNormals();
    const palmTopPt = palmTrunkCurve.getPoint(1);

    const palmFrondGeo = new THREE.PlaneGeometry(0.68, 2.55, 2, 8);
    const frondPos = palmFrondGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < frondPos.count; i += 1) {
      const lx = frondPos.getX(i);
      const ly = frondPos.getY(i) + 1.275;
      const u = ly / 2.55;
      const widthFactor = Math.sin(u * Math.PI) * (1 - u * 0.18) + 0.08;
      const archY = Math.sin(u * Math.PI * 0.85) * 0.58 - u * u * 1.15;
      frondPos.setXYZ(i, lx * widthFactor, archY, ly);
    }
    palmFrondGeo.computeVertexNormals();

    // Helper: graceful curved coconut palm with arched ribbon fronds!
    const buildPalmTree = (
      parent: THREE.Object3D,
      x: number,
      y: number,
      z: number,
      scale = 1,
      lean = 0.25,
      rotY = 0
    ) => {
      const palm = new THREE.Group();
      const trunkMesh = new THREE.Mesh(palmTrunkGeo, palmTrunkMat);
      trunkMesh.scale.x = 0.7 + lean * 0.9;
      trunkMesh.castShadow = true;
      trunkMesh.receiveShadow = true;
      palm.add(trunkMesh);

      const crown = new THREE.Group();
      crown.position.set(palmTopPt.x * (0.7 + lean * 0.9), palmTopPt.y, palmTopPt.z);

      const frondCount = 8;
      for (let i = 0; i < frondCount; i += 1) {
        const holder = new THREE.Group();
        holder.rotation.y = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.15;
        holder.rotation.x = i % 2 === 0 ? -0.18 : 0.06;
        const frond = new THREE.Mesh(palmFrondGeo, i % 2 === 0 ? palmLeafMat : palmLeafAltMat);
        frond.castShadow = true;
        holder.add(frond);
        crown.add(holder);
      }

      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2 + 0.3;
        const nut = new THREE.Mesh(palmNutGeo, palmNutMat);
        nut.position.set(Math.cos(a) * 0.22, -0.12, Math.sin(a) * 0.22);
        crown.add(nut);
      }

      palm.add(crown);
      palmCrowns.push(crown);
      palm.position.set(x, y, z);
      palm.rotation.y = rotY;
      palm.scale.setScalar(scale);
      parent.add(palm);
    };

    // Shared bush & flower assets
    const bushFoliageMat = new THREE.MeshStandardMaterial({ color: '#29cf54', roughness: 0.72 });
    const bushFoliageLightMat = new THREE.MeshStandardMaterial({ color: '#65e858', roughness: 0.68 });
    const bushPuffGeo = new THREE.SphereGeometry(0.32, 10, 8);
    const bushPetalGeo = new THREE.SphereGeometry(0.085, 7, 5);
    const bushDotGeo = new THREE.SphereGeometry(0.035, 6, 5);
    const bushDotMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    const bushPetalMats = new Map<string, THREE.MeshStandardMaterial>();

    // Helper: lush bush with colorful hibiscus flowers
    const addBushWithFlowers = (
      parent: THREE.Object3D,
      x: number,
      y: number,
      z: number,
      scale = 1,
      flowerHex = '#ff6b9d'
    ) => {
      const bush = new THREE.Group();
      [
        [0, 0.28, 0, 1.3],
        [-0.28, 0.2, 0.12, 0.88],
        [0.26, 0.22, -0.12, 0.94],
        [0.12, 0.24, 0.22, 0.78],
      ].forEach(([bx, by, bz, bs], idx) => {
        const puff = new THREE.Mesh(
          bushPuffGeo,
          idx % 2 === 0 ? bushFoliageMat : bushFoliageLightMat
        );
        puff.position.set(bx, by, bz);
        puff.scale.set(bs, bs * 0.85, bs);
        puff.castShadow = true;
        bush.add(puff);
      });
      let petalMat = bushPetalMats.get(flowerHex);
      if (!petalMat) {
        petalMat = new THREE.MeshStandardMaterial({ color: flowerHex, roughness: 0.42 });
        bushPetalMats.set(flowerHex, petalMat);
      }
      [
        [0.15, 0.56, 0.18],
        [-0.22, 0.43, 0.2],
        [0.05, 0.48, -0.25],
      ].forEach(([fx, fy, fz]) => {
        const flower = new THREE.Mesh(bushPetalGeo, petalMat);
        flower.position.set(fx, fy, fz);
        flower.scale.set(1.2, 0.65, 1.2);
        bush.add(flower);
        const dot = new THREE.Mesh(bushDotGeo, bushDotMat);
        dot.position.set(fx, fy + 0.04, fz);
        bush.add(dot);
      });
      bush.position.set(x, y, z);
      bush.scale.setScalar(scale);
      parent.add(bush);
    };

    // Shared starfish geometry & materials
    const starfishArmGeo = new THREE.ConeGeometry(0.11, 0.42, 5);
    starfishArmGeo.rotateX(Math.PI / 2);
    starfishArmGeo.translate(0, 0, 0.18);
    const starfishMats = new Map<string, THREE.MeshStandardMaterial>();

    // Helper: cute 5-arm starfish
    const createStarfish = (colorHex: string, scale = 1) => {
      const group = new THREE.Group();
      let mat = starfishMats.get(colorHex);
      if (!mat) {
        mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.62 });
        starfishMats.set(colorHex, mat);
      }
      for (let i = 0; i < 5; i += 1) {
        const arm = new THREE.Mesh(starfishArmGeo, mat);
        arm.rotation.y = (i / 5) * Math.PI * 2;
        arm.scale.y = 0.45;
        group.add(arm);
      }
      group.scale.setScalar(scale);
      return group;
    };

    // Main Organic Sculpted Tropical Island
    const island = new THREE.Group();
    const sandProfile = [
      new THREE.Vector2(0.0, 0.55),
      new THREE.Vector2(3.5, 0.50),
      new THREE.Vector2(4.65, 0.38),
      new THREE.Vector2(5.15, 0.24),
      new THREE.Vector2(5.75, 0.06),
      new THREE.Vector2(6.95, -0.45),
      new THREE.Vector2(8.4, -1.65),
      new THREE.Vector2(9.9, -3.7),
      new THREE.Vector2(10.8, -5.2),
    ];
    const sandGeo = new THREE.LatheGeometry(sandProfile, 48);
    const sandMesh = new THREE.Mesh(
      sandGeo,
      new THREE.MeshStandardMaterial({ map: textures.sand, roughness: 0.9, metalness: 0.02 })
    );
    sandMesh.receiveShadow = true;
    sandMesh.castShadow = true;
    island.add(sandMesh);

    // Lush rolling green hillocks (matches the warm hilly meadow on the cover!)
    const grassMat = new THREE.MeshStandardMaterial({
      map: textures.grass,
      roughness: 0.82,
      metalness: 0.02,
    });
    const hillBase = new THREE.Mesh(new THREE.SphereGeometry(4.55, 32, 20), grassMat);
    hillBase.scale.set(1.02, 0.25, 0.94);
    hillBase.position.set(-0.35, 0.25, -0.1);
    hillBase.receiveShadow = true;
    hillBase.castShadow = true;
    island.add(hillBase);

    const hillLeft = new THREE.Mesh(new THREE.SphereGeometry(2.6, 26, 18), grassMat);
    hillLeft.scale.set(1.12, 0.56, 0.95);
    hillLeft.position.set(-1.65, 0.72, -0.85);
    hillLeft.receiveShadow = true;
    hillLeft.castShadow = true;
    island.add(hillLeft);

    const hillBack = new THREE.Mesh(new THREE.SphereGeometry(2.15, 24, 16), grassMat);
    hillBack.scale.set(1.25, 0.44, 0.9);
    hillBack.position.set(1.15, 0.65, -1.9);
    hillBack.receiveShadow = true;
    hillBack.castShadow = true;
    island.add(hillBack);

    // Arched palms framing the island just like the cover illustration
    buildPalmTree(island, -2.55, 1.38, -0.95, 1.18, 0.36, 0.35);
    buildPalmTree(island, -2.9, 0.68, 1.65, 0.98, 0.34, -0.65);
    buildPalmTree(island, 0.95, 1.12, -2.35, 1.12, 0.32, 2.1);
    buildPalmTree(island, 2.35, 0.65, -1.35, 0.88, 0.38, 1.15);

    // Flowering tropical bushes & beach grass tufts
    addBushWithFlowers(island, -1.1, 1.65, -0.5, 1.05, '#ff6b9d');
    addBushWithFlowers(island, -2.2, 0.85, 0.65, 0.95, '#fbbf24');
    addBushWithFlowers(island, 0.45, 0.92, -1.75, 1.0, '#fb7185');
    addBushWithFlowers(island, 2.1, 0.62, -0.4, 0.85, '#facc15');
    addBushWithFlowers(island, 1.45, 0.58, 1.95, 0.82, '#f472b6');

    const rockMat = new THREE.MeshStandardMaterial({ map: textures.rock, roughness: 0.84 });
    const rockSpecs: Array<[number, number, number, number]> = [
      [2.8, 0.42, 2.25, 0.58],
      [3.35, 0.32, 1.7, 0.36],
      [-3.95, 0.32, -0.3, 0.52],
      [-1.35, 0.38, 3.85, 0.46],
      [0.45, 0.4, -3.9, 0.54],
      [3.7, 0.32, -1.9, 0.42],
    ];
    rockSpecs.forEach(([x, y, z, r]) => {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 2), rockMat);
      rock.position.set(x, y, z);
      rock.scale.set(1.25, 0.68, 1.0);
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      rock.castShadow = true;
      rock.receiveShadow = true;
      island.add(rock);
    });

    // Cute starfish resting on the sandy shore
    const sfBeach1 = createStarfish('#ff6b6b', 0.85);
    sfBeach1.position.set(3.4, 0.48, 0.85);
    sfBeach1.rotation.set(0.08, 0.5, -0.1);
    island.add(sfBeach1);

    const sfBeach2 = createStarfish('#facc15', 0.68);
    sfBeach2.position.set(2.35, 0.52, 2.6);
    sfBeach2.rotation.set(0.1, -0.8, 0.05);
    island.add(sfBeach2);

    // Neighboring tropical islets in the background (matching cover archipelago!)
    const buildSmallIslet = (ix: number, iz: number, radius: number, palmCount: number) => {
      const islet = new THREE.Group();
      const sGeo = new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0.35),
          new THREE.Vector2(radius * 0.65, 0.3),
          new THREE.Vector2(radius, 0.04),
          new THREE.Vector2(radius * 1.45, -1.2),
          new THREE.Vector2(radius * 1.8, -3.2),
        ],
        24
      );
      const sMesh = new THREE.Mesh(
        sGeo,
        new THREE.MeshStandardMaterial({ map: textures.sand, roughness: 0.9 })
      );
      islet.add(sMesh);

      const gCap = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.72, 18, 12), grassMat);
      gCap.scale.set(1.0, 0.42, 0.92);
      gCap.position.y = 0.25;
      islet.add(gCap);

      for (let p = 0; p < palmCount; p += 1) {
        const a = (p / Math.max(1, palmCount)) * Math.PI * 2 + 0.4;
        buildPalmTree(
          islet,
          Math.cos(a) * radius * 0.25,
          0.52,
          Math.sin(a) * radius * 0.22,
          0.72 + p * 0.14,
          0.35,
          a
        );
      }

      const isletHalo = new THREE.Mesh(
        new THREE.RingGeometry(radius * 0.95, radius * 1.45, 28),
        new THREE.MeshBasicMaterial({
          color: '#7ef3ff',
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      isletHalo.rotation.x = -Math.PI / 2;
      isletHalo.position.y = 0.025;
      islet.add(isletHalo);

      islet.position.set(ix, 0, iz);
      worldGroup.add(islet);
    };

    buildSmallIslet(-18.5, -17.0, 3.6, 2);
    buildSmallIslet(14.5, -21.0, 4.1, 3);

    // Cute distant white sailboat gliding on the horizon!
    const sailboat = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.25, 1.85, 8),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 })
    );
    hull.rotation.z = Math.PI / 2;
    hull.scale.set(0.55, 1, 0.85);
    hull.position.y = 0.12;
    sailboat.add(hull);
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.04, 1.9, 6),
      new THREE.MeshStandardMaterial({ color: '#8f5a2c', roughness: 0.7 })
    );
    mast.position.set(0, 1.05, 0);
    sailboat.add(mast);
    const sailGeo = new THREE.ConeGeometry(0.7, 1.65, 3);
    sailGeo.scale(1, 1, 0.08);
    const sail = new THREE.Mesh(
      sailGeo,
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, side: THREE.DoubleSide })
    );
    sail.position.set(0.32, 1.15, 0);
    sail.rotation.z = -0.15;
    sailboat.add(sail);
    sailboat.position.set(22, 0.05, -28);
    worldGroup.add(sailboat);

    // Warm beach lanterns planted directly on the sandy island shore (1 shared PointLight for fast shader eval)
    const postMat = new THREE.MeshStandardMaterial({
      color: '#8f5a2c',
      roughness: 0.85,
      metalness: 0.04,
    });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#fef08a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.45 });
    const lanternPoleGeo = new THREE.CylinderGeometry(0.055, 0.072, 1.55, 7);
    const lanternBulbGeo = new THREE.SphereGeometry(0.16, 10, 8);
    const lanternCapGeo = new THREE.ConeGeometry(0.26, 0.17, 7);

    const createShoreLantern = (x: number, y: number, z: number) => {
      const pole = new THREE.Mesh(lanternPoleGeo, postMat);
      pole.position.set(x, y + 0.74, z);
      pole.castShadow = true;
      island.add(pole);

      const bulb = new THREE.Mesh(lanternBulbGeo, bulbMat);
      bulb.position.set(x, y + 1.55, z);
      island.add(bulb);
      lanternBulbs.push(bulb);

      const cap = new THREE.Mesh(lanternCapGeo, capMat);
      cap.position.set(x, y + 1.72, z);
      island.add(cap);
    };

    createShoreLantern(4.05, 0.4, -1.35);
    createShoreLantern(4.05, 0.4, 1.55);

    const shoreWarmLight = new THREE.PointLight('#fbbf24', 0.0, 11.5);
    shoreWarmLight.position.set(4.1, 2.0, 0.1);
    island.add(shoreWarmLight);
    lanternLights.push(shoreWarmLight);

    worldGroup.add(island);

    // Crystal-clear tropical turquoise ocean (fast MeshStandardMaterial instead of heavy MeshPhysicalMaterial)
    const waterGeo = new THREE.CircleGeometry(72, 48, 0, Math.PI * 2);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: '#1adbf2',
      transparent: true,
      opacity: 0.38,
      roughness: 0.08,
      metalness: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const waterSurface = new THREE.Mesh(waterGeo, waterMat);
    waterSurface.position.y = 0.0;
    waterSurface.renderOrder = 2;
    worldGroup.add(waterSurface);

    // Bright aquamarine shallow-water halo hugging the island sandbar
    const shallowRingGeo = new THREE.RingGeometry(5.3, 10.6, 56);
    shallowRingGeo.rotateX(-Math.PI / 2);
    const shallowHalo = new THREE.Mesh(
      shallowRingGeo,
      new THREE.MeshBasicMaterial({
        color: '#67f3ff',
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      })
    );
    shallowHalo.position.y = 0.012;
    worldGroup.add(shallowHalo);

    // Double shoreline foam rings
    const foamGeo = new THREE.RingGeometry(5.55, 6.08, 56);
    foamGeo.rotateX(-Math.PI / 2);
    const foam = new THREE.Mesh(
      foamGeo,
      new THREE.MeshBasicMaterial({
        color: '#f0faff',
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      })
    );
    foam.position.y = 0.032;
    worldGroup.add(foam);

    const foamOuter = new THREE.Mesh(
      new THREE.RingGeometry(6.45, 6.72, 56),
      new THREE.MeshBasicMaterial({
        color: '#e0f7ff',
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    foamOuter.rotation.x = -Math.PI / 2;
    foamOuter.position.y = 0.025;
    worldGroup.add(foamOuter);

    // Vibrant Underwater Ecosystem (coral garden, brain corals, starfish, kelp, striped fish!)
    const seabedGroup = new THREE.Group();
    const bedGeo = new THREE.CircleGeometry(22, 56);
    bedGeo.rotateX(-Math.PI / 2);
    const seabed = new THREE.Mesh(
      bedGeo,
      new THREE.MeshStandardMaterial({
        map: textures.sand,
        color: '#1ed2e8',
        roughness: 0.88,
      })
    );
    seabed.position.y = -5.2;
    seabed.receiveShadow = true;
    seabedGroup.add(seabed);

    const causticsMesh = new THREE.Mesh(
      new THREE.CircleGeometry(18.5, 48),
      new THREE.MeshBasicMaterial({
        map: textures.caustics,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    causticsMesh.rotation.x = -Math.PI / 2;
    causticsMesh.position.y = -5.12;
    seabedGroup.add(causticsMesh);

    const coralColors = ['#ff5588', '#ff85b3', '#ffd43b', '#a855f7', '#2dd4bf', '#ff7e33'];
    const coralMats = coralColors.map((col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.68 }));
    const coralDomeGeo = new THREE.DodecahedronGeometry(0.68, 1);
    const coralBranchGeo = new THREE.CylinderGeometry(0.08, 0.2, 1.0, 6);
    const coralTipGeo = new THREE.SphereGeometry(0.11, 7, 5);

    for (let i = 0; i < 24; i += 1) {
      const angle = (i / 24) * Math.PI * 2 + Math.random() * 0.2;
      const r = 7.4 + Math.random() * 6.8;
      const coral = new THREE.Group();
      const mat = coralMats[i % coralMats.length];

      if (i % 3 === 0) {
        const s = 0.85 + Math.random() * 0.45;
        const dome = new THREE.Mesh(coralDomeGeo, mat);
        dome.scale.set(1.15 * s, 0.72 * s, 1.05 * s);
        dome.position.y = 0.28 * s;
        coral.add(dome);
      } else {
        const branches = 4 + (i % 3);
        for (let b = 0; b < branches; b += 1) {
          const h = 0.85 + Math.random() * 1.1;
          const cone = new THREE.Mesh(coralBranchGeo, mat);
          cone.scale.y = h;
          cone.position.set((Math.random() - 0.5) * 0.6, h / 2, (Math.random() - 0.5) * 0.6);
          cone.rotation.z = (Math.random() - 0.5) * 0.55;
          cone.rotation.x = (Math.random() - 0.5) * 0.4;
          coral.add(cone);

          const tip = new THREE.Mesh(coralTipGeo, mat);
          tip.position.set(cone.position.x * 1.2, h * 0.92, cone.position.z * 1.2);
          coral.add(tip);
        }
      }

      coral.position.set(Math.cos(angle) * r, -5.2, Math.sin(angle) * r);
      seabedGroup.add(coral);
    }

    // Colorful starfish scattered on the seabed
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + 0.35;
      const r = 8.4 + Math.random() * 4.2;
      const sf = createStarfish(i % 2 === 0 ? '#ff6b6b' : '#fbbf24', 0.95 + Math.random() * 0.35);
      sf.position.set(Math.cos(a) * r, -5.08, Math.sin(a) * r);
      sf.rotation.y = Math.random() * Math.PI * 2;
      seabedGroup.add(sf);
    }

    // Swaying curved seaweed / kelp ribbons (shared geometries)
    const weedMat = new THREE.MeshStandardMaterial({
      color: '#19e696',
      roughness: 0.5,
      side: THREE.DoubleSide,
    });
    const weedGeos = [2.1, 2.7, 3.4].map((h) => {
      const g = new THREE.PlaneGeometry(0.28, h, 1, 4);
      g.translate(0, h / 2, 0);
      return g;
    });
    for (let i = 0; i < 20; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const r = 7.4 + Math.random() * 6.4;
      const weed = new THREE.Mesh(weedGeos[i % weedGeos.length], weedMat);
      weed.position.set(Math.cos(angle) * r, -5.2, Math.sin(angle) * r);
      weed.rotation.y = Math.random() * Math.PI;
      weed.userData = { phase: Math.random() * Math.PI * 2 };
      seabedGroup.add(weed);
      seaweedList.push(weed);
    }

    // Rising translucent bubbles (shared geometry)
    const bubbleGroup = new THREE.Group();
    const bubbleMat = new THREE.MeshBasicMaterial({
      color: '#e6f9ff',
      transparent: true,
      opacity: 0.62,
    });
    const bubbleGeo = new THREE.SphereGeometry(0.09, 7, 5);
    for (let i = 0; i < 28; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const r = 6.9 + Math.random() * 6.2;
      const bub = new THREE.Mesh(bubbleGeo, bubbleMat);
      bub.scale.setScalar(0.65 + Math.random() * 0.9);
      bub.position.set(Math.cos(a) * r, -5.0 + Math.random() * 4.6, Math.sin(a) * r);
      bub.userData = { speed: 0.45 + Math.random() * 0.58 };
      bubbleGroup.add(bub);
    }
    seabedGroup.add(bubbleGroup);

    // Adorable striped tropical fish, Nemo clownfish, small reef fish, and octopuses!
    const fishPalette: Array<[string, string]> = [
      ['#ff7a18', '#ffffff'],
      ['#ffe119', '#0f172a'],
      ['#00b4ff', '#fef08a'],
      ['#ff4d7d', '#fff0f6'],
      ['#c04dff', '#fde047'],
      ['#1ef0c3', '#ffffff'],
    ];
    for (let i = 0; i < 16; i += 1) {
      const [col, stripe] = fishPalette[i % fishPalette.length];
      const fish = create3DFish(marineCache, col, stripe, 0.85 + Math.random() * 0.6);
      fish.userData = {
        ...fish.userData,
        radius: 6.9 + Math.random() * 5.8,
        depth: -1.1 - Math.random() * 3.1,
        angle: Math.random() * Math.PI * 2,
        speed: 0.22 + Math.random() * 0.28,
        dir: i % 2 === 0 ? 1 : -1,
        phase: Math.random() * Math.PI * 2,
      };
      seabedGroup.add(fish);
      swimFishList.push(fish);
    }

    // Extra small colorful reef fish darting near the shoreline & coral garden
    for (let i = 0; i < 14; i += 1) {
      const [col, stripe] = fishPalette[(i + 2) % fishPalette.length];
      const smallFish = create3DFish(marineCache, col, stripe, 0.42 + Math.random() * 0.24);
      smallFish.userData = {
        ...smallFish.userData,
        radius: 6.3 + Math.random() * 5.2,
        depth: -0.75 - Math.random() * 2.5,
        angle: Math.random() * Math.PI * 2,
        speed: 0.34 + Math.random() * 0.32,
        dir: i % 2 === 0 ? 1 : -1,
        phase: Math.random() * Math.PI * 2,
      };
      seabedGroup.add(smallFish);
      swimFishList.push(smallFish);
    }

    // Iconic Nemo clownfish swimming playfully around the reef & sea anemones
    for (let i = 0; i < 6; i += 1) {
      const nemo = createNemoFish(marineCache, 0.68 + (i % 3) * 0.14);
      nemo.userData = {
        ...nemo.userData,
        radius: 6.8 + (i % 3) * 1.4,
        depth: -1.05 - (i % 3) * 0.72,
        angle: (i / 6) * Math.PI * 2,
        speed: 0.26 + (i % 2) * 0.08,
        dir: i % 2 === 0 ? 1 : -1,
        phase: i * 1.1,
      };
      seabedGroup.add(nemo);
      swimFishList.push(nemo);
    }

    // Playful animated 3D octopuses (gurita) with waving tentacles!
    const octopusPalette = ['#f43f5e', '#a855f7', '#fb923c', '#ec4899'];
    octopusPalette.forEach((col, oIdx) => {
      const octo = create3DOctopus(marineCache, col, 0.92 + (oIdx % 2) * 0.22);
      octo.userData = {
        ...octo.userData,
        radius: 7.4 + oIdx * 1.45,
        depth: -2.05 - (oIdx % 2) * 1.25,
        angle: oIdx * ((Math.PI * 2) / octopusPalette.length) + 0.4,
        speed: 0.13 + (oIdx % 2) * 0.04,
        dir: oIdx % 2 === 0 ? 1 : -1,
        phase: oIdx * 1.7,
      };
      seabedGroup.add(octo);
      octopusList.push(octo);
    });

    // Schools of tiny tropical minnows (shared geometry)
    const schoolBodyGeo = new THREE.SphereGeometry(0.13, 8, 6);
    const schoolTailGeo = new THREE.ConeGeometry(0.1, 0.17, 4);
    const schoolTailMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.4,
      transparent: true,
      opacity: 0.88,
    });
    const schoolColors = ['#00d9ff', '#ffdf2b', '#ff5789', '#4ade80', '#c084fc'];
    schoolColors.forEach((col, sIdx) => {
      const school = new THREE.Group();
      const fishMat = new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.32,
        metalness: 0.2,
      });
      for (let i = 0; i < 10; i += 1) {
        const f = new THREE.Group();
        const body = new THREE.Mesh(schoolBodyGeo, fishMat);
        body.scale.set(1.45, 0.88, 0.52);
        f.add(body);
        const tail = new THREE.Mesh(schoolTailGeo, schoolTailMat);
        tail.rotation.z = Math.PI / 2;
        tail.position.x = -0.21;
        f.add(tail);
        f.position.set(
          (Math.random() - 0.5) * 1.5,
          (Math.random() - 0.5) * 0.75,
          (Math.random() - 0.5) * 1.5
        );
        f.userData = { tail, phase: Math.random() * Math.PI * 2 };
        school.add(f);
      }
      school.userData = {
        radius: 7.4 + sIdx * 1.35,
        depth: -1.25 - sIdx * 0.65,
        speed: 0.28 + sIdx * 0.045,
        dir: sIdx % 2 === 0 ? 1 : -1,
        angle: sIdx * ((Math.PI * 2) / schoolColors.length),
      };
      seabedGroup.add(school);
      schoolFishGroups.push(school);
    });
    worldGroup.add(seabedGroup);

    // Layered fluffy Pixar clouds floating around the archipelago (shared puff geometry)
    const cloudGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.92,
      emissive: '#e0f2fe',
      emissiveIntensity: 0.12,
    });
    const cloudPuffGeo = new THREE.SphereGeometry(1.5, 11, 9);
    for (let i = 0; i < 8; i += 1) {
      const cloud = new THREE.Group();
      const puffs = 4 + (i % 2);
      for (let j = 0; j < puffs; j += 1) {
        const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
        const s = j === 1 || j === 2 ? 1.4 : 1.05;
        puff.scale.set(s, s * 0.72, s);
        puff.position.set(
          j * 1.35 - 2.0,
          (j === 1 || j === 2 ? 0.45 : 0) + (Math.random() - 0.5) * 0.25,
          (Math.random() - 0.5) * 0.7
        );
        cloud.add(puff);
      }
      const a = (i / 8) * Math.PI * 2 + 0.2;
      cloud.position.set(Math.cos(a) * 34, 15 + (i % 3) * 2.8, Math.sin(a) * 34);
      cloud.lookAt(0, 14, 0);
      cloudGroup.add(cloud);
    }
    scene.add(cloudGroup);

    // Glossy red-and-white bobber with antenna stem
    const bobberMesh = new THREE.Group();
    const bobberTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.18, metalness: 0.08 })
    );
    bobberMesh.add(bobberTop);
    const bobberBot = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.24 })
    );
    bobberMesh.add(bobberBot);
    const bobberPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.28, 6),
      new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.3 })
    );
    bobberPin.position.y = 0.24;
    bobberMesh.add(bobberPin);
    bobberMesh.position.set(7.45, 0.06, 0.25);
    bobberMesh.visible = true; // Visible on menu hero view!
    worldGroup.add(bobberMesh);

    // Smooth 12-segment catenary fishing line
    const linePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 12; i += 1) {
      linePts.push(new THREE.Vector3(6.4, 1.8, 0.25));
    }
    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const fishingLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.88 })
    );
    fishingLine.visible = true;
    worldGroup.add(fishingLine);
    onLoadProgressRef.current?.(78, 'Menempatkan ikan tropis, gurita & karakter...');

    // Shared splash geometry
    const dropGeo = new THREE.SphereGeometry(0.085, 8, 6);

    const spawnWaterSplash = (x = 7.45, z = 0.25, strength = 1.0) => {
      if (ambientOnRef.current) {
        playPancingSplash(mutedRef.current, strength);
      }
      const dropCount = Math.floor(14 * strength);
      for (let i = 0; i < dropCount; i += 1) {
        const dropMat = new THREE.MeshBasicMaterial({
          color: '#e0f2fe',
          transparent: true,
          opacity: 0.9,
        });
        const drop = new THREE.Mesh(dropGeo, dropMat);
        drop.position.set(x, 0.08, z);
        const angle = Math.random() * Math.PI * 2;
        const speed = (1.2 + Math.random() * 2.1) * strength;
        drop.userData = {
          vx: Math.cos(angle) * speed,
          vy: (3.2 + Math.random() * 2.6) * strength,
          vz: Math.sin(angle) * speed,
          life: 1.0,
        };
        worldGroup.add(drop);
        splashParticles.push(drop);
      }

      const ringGeo = new THREE.RingGeometry(0.18, 0.34, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#f0f9ff',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(x, 0.05, z);
      ring.userData = { scale: 1.0, life: 1.0 };
      worldGroup.add(ring);
      rippleRings.push(ring);
    };

    // Local character standing firmly on the island beach facing the turquoise ocean
    let localCharacterGroup: THREE.Group | null = null;
    const rebuildLocal = (j: JacketModel, col: string, nm: string) => {
      if (localCharacterGroup) {
        worldGroup.remove(localCharacterGroup);
        disposeObjectTree(localCharacterGroup);
      }
      localCharacterGroup = createDollCharacter(j, col, nm);
      localCharacterGroup.position.set(4.55, 0.38, 0.25);
      localCharacterGroup.rotation.y = Math.PI / 2;
      worldGroup.add(localCharacterGroup);
    };
    rebuildLocal('croc', '#22c55e', 'Budi');

    // Camera orbit state — framed on the island shore character, palm hills, and coral sea
    let camYaw = 1.02;
    let camPitch = 0.28;
    let camDist = 13.8;
    let targetCamYaw = 1.02;
    let targetCamPitch = 0.28;
    let targetCamDist = 13.8;
    const camLookAt = new THREE.Vector3(2.4, 0.85, 0.15);
    const targetLookAt = new THREE.Vector3(2.4, 0.85, 0.15);
    const rodTipWorld = new THREE.Vector3();
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    let activeMode: GameMode = 'menu';
    let autoRotateEnabled = true;

    const applyMood = (nextMood: TimeMood) => {
      if (nextMood === 'morning') {
        scene.background = null;
        skyMat.map = textures.skyMorning;
        skyMat.needsUpdate = true;
        mountainMat.color.set('#7dd3fc');
        mountainMat.opacity = 0.38;
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.set('#8fd8f5');
          scene.fog.density = 0.0052;
        }
        sunLight.color.set('#fff2cc');
        sunLight.intensity = 1.18;
        sunLight.position.set(22, 14, 18);
        hemiLight.color.set('#d8f3ff');
        hemiLight.groundColor.set('#16a34a');
        hemiLight.intensity = 0.58;
        rimLight.color.set('#7dd3fc');
        rimLight.intensity = 0.38;
        underLight.intensity = 1.05;
        sunDisc.visible = true;
        (sunDisc.material as THREE.MeshBasicMaterial).color.set('#fde68a');
        sunDisc.position.set(44, 30, -46);
        starMat.opacity = 0.0;
        lanternLights.forEach((l) => {
          l.intensity = 0.0;
        });
        lanternBulbs.forEach((b) => {
          (b.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.15;
        });
      } else if (nextMood === 'sunset') {
        scene.background = null;
        if (!textures.skySunset) {
          textures.skySunset = createSkyDomeTexture('sunset');
        }
        skyMat.map = textures.skySunset;
        skyMat.needsUpdate = true;
        mountainMat.color.set('#fb923c');
        mountainMat.opacity = 0.42;
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.set('#fb923c');
          scene.fog.density = 0.011;
        }
        sunLight.color.set('#ff9e5e');
        sunLight.intensity = 1.05;
        sunLight.position.set(28, 7, -18);
        hemiLight.color.set('#fed7aa');
        hemiLight.groundColor.set('#1e3a8a');
        hemiLight.intensity = 0.48;
        rimLight.color.set('#f472b6');
        rimLight.intensity = 0.35;
        underLight.intensity = 0.95;
        sunDisc.visible = true;
        (sunDisc.material as THREE.MeshBasicMaterial).color.set('#fb923c');
        sunDisc.position.set(46, 12, -32);
        starMat.opacity = 0.2;
        lanternLights.forEach((l) => {
          l.intensity = 1.8;
        });
        lanternBulbs.forEach((b) => {
          (b.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.4;
        });
      } else {
        scene.background = null;
        if (!textures.skyNight) {
          textures.skyNight = createSkyDomeTexture('night');
        }
        skyMat.map = textures.skyNight;
        skyMat.needsUpdate = true;
        mountainMat.color.set('#1e293b');
        mountainMat.opacity = 0.55;
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.set('#0b1630');
          scene.fog.density = 0.013;
        }
        sunLight.color.set('#93c5fd');
        sunLight.intensity = 0.35;
        sunLight.position.set(-14, 22, -16);
        hemiLight.color.set('#1e3a8a');
        hemiLight.groundColor.set('#020617');
        hemiLight.intensity = 0.38;
        rimLight.color.set('#38bdf8');
        rimLight.intensity = 0.32;
        underLight.intensity = 1.25;
        sunDisc.visible = true;
        (sunDisc.material as THREE.MeshBasicMaterial).color.set('#e2e8f0');
        sunDisc.position.set(-34, 34, -36);
        starMat.opacity = 0.95;
        lanternLights.forEach((l) => {
          l.intensity = 2.6;
        });
        lanternBulbs.forEach((b) => {
          (b.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.4;
        });
      }
    };

    const syncRemotePlayers = (
      players: LocalPlayerRecord[],
      localId: string,
      hideLocal: boolean
    ) => {
      const keepIds = new Set(players.map((p) => p.id));
      for (const [id, mesh] of remoteCharacterGroups.entries()) {
        if (!keepIds.has(id) || (hideLocal && id === localId)) {
          worldGroup.remove(mesh);
          disposeObjectTree(mesh);
          remoteCharacterGroups.delete(id);
        }
      }
      players.forEach((p, idx) => {
        if (hideLocal && p.id === localId) return;
        let mesh = remoteCharacterGroups.get(p.id);
        if (!mesh) {
          mesh = createDollCharacter(p.jacket || 'croc', p.color || '#38bdf8', p.name || 'Murid');
          worldGroup.add(mesh);
          remoteCharacterGroups.set(p.id, mesh);
        }
        const a = 0.65 + (idx / Math.max(1, players.length)) * (Math.PI * 1.65);
        mesh.position.set(Math.cos(a) * 4.55, 0.38, Math.sin(a) * 4.55);
        mesh.lookAt(Math.cos(a) * 10, 0.38, Math.sin(a) * 10);
      });
    };

    const setCameraPreset = (preset: 'menu' | 'setup' | 'play' | 'teacher') => {
      if (preset === 'menu') {
        targetLookAt.set(2.4, 0.85, 0.15);
        targetCamDist = 13.8;
        targetCamPitch = 0.28;
        targetCamYaw = 1.02;
      } else if (preset === 'setup') {
        targetLookAt.set(4.55, 1.42, 0.25);
        targetCamDist = 5.4;
        targetCamPitch = 0.16;
        targetCamYaw = Math.PI / 2 + 0.12;
      } else if (preset === 'play') {
        targetLookAt.set(2.8, 0.7, 0.2);
        targetCamDist = 13.0;
        targetCamPitch = 0.34;
        targetCamYaw = 0.85;
      } else {
        targetLookAt.set(0, 0.2, 0);
        targetCamDist = 18.0;
        targetCamPitch = 0.44;
      }
    };

    const setFishingVisual = (state: FishState, castX?: number, castZ?: number) => {
      if (state === 'idle') {
        const showShowcase = activeMode === 'menu';
        bobberMesh.visible = showShowcase;
        fishingLine.visible = showShowcase;
        if (showShowcase) {
          bobberMesh.position.set(7.45, 0.06, 0.25);
        }
        const rodPivot = localCharacterGroup?.userData.rodPivot as THREE.Group | undefined;
        if (rodPivot) rodPivot.rotation.x = showShowcase ? 0.85 : 0.78;
      } else if (state === 'waiting') {
        bobberMesh.position.set(castX ?? 7.45, 0.06, castZ ?? 0.25);
        bobberMesh.visible = true;
        fishingLine.visible = true;
        const rodPivot = localCharacterGroup?.userData.rodPivot as THREE.Group | undefined;
        if (rodPivot) rodPivot.rotation.x = 1.06;
      }
    };

    sceneApiRef.current = {
      rebuildLocal,
      syncRemotePlayers,
      setMood: applyMood,
      setCameraPreset,
      setUnderwater: (enabled: boolean) => {
        if (enabled) {
          targetCamPitch = -0.14;
          targetCamDist = 16.0;
          targetLookAt.set(2.0, -1.8, 0);
        } else {
          targetCamPitch = activeMode === 'menu' ? 0.28 : 0.34;
          targetCamDist = activeMode === 'menu' ? 13.8 : 13.0;
          targetLookAt.set(2.6, 0.8, 0.15);
        }
      },
      setAutoRotate: (enabled: boolean) => {
        autoRotateEnabled = enabled;
      },
      setGameMode: (mode: GameMode) => {
        activeMode = mode;
        if (mode === 'menu' && fishStateRef.current === 'idle') {
          bobberMesh.visible = true;
          fishingLine.visible = true;
          bobberMesh.position.set(7.45, 0.06, 0.25);
          const rodPivot = localCharacterGroup?.userData.rodPivot as THREE.Group | undefined;
          if (rodPivot) rodPivot.rotation.x = 0.85;
        }
      },
      setFishingVisual,
      spawnSplash: spawnWaterSplash,
    };

      // Pointer orbit scoped to renderer domElement
      const dom = renderer.domElement;
      const onPointerDown = (e: PointerEvent) => {
        isDragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!isDragging) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        targetCamYaw -= dx * 0.007;
        targetCamPitch = Math.max(-0.22, Math.min(1.18, targetCamPitch + dy * 0.006));
      };
      const onPointerUp = () => {
        isDragging = false;
      };
      const onWheel = (e: WheelEvent) => {
        targetCamDist = Math.max(7.5, Math.min(28, targetCamDist + e.deltaY * 0.01));
      };

      dom.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      dom.addEventListener('wheel', onWheel, { passive: true });

      const resizeObserver = new ResizeObserver(() => {
        const nextW = Math.max(container.clientWidth, 320);
        const nextH = Math.max(container.clientHeight, 320);
        camera.aspect = nextW / nextH;
        camera.updateProjectionMatrix();
        renderer.setSize(nextW, nextH);
      });
      resizeObserver.observe(container);

      // Animation loop with software WebGL pacing
      const clock = new THREE.Clock();
      let firstFrameRendered = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      worldGroup.position.y = Math.sin(t * 0.85) * 0.06;
      waterSurface.position.y = Math.sin(t * 1.4) * 0.035;
      cloudGroup.rotation.y += dt * 0.022;

      // Tropical breeze swaying coconut palm crowns
      palmCrowns.forEach((crown, idx) => {
        crown.rotation.z = Math.sin(t * 1.15 + idx * 1.3) * 0.04;
        crown.rotation.x = Math.cos(t * 0.9 + idx * 0.8) * 0.025;
      });

      // Distant white sailboat drifting smoothly on the horizon
      sailboat.position.x = 18 + Math.sin(t * 0.06) * 8;
      sailboat.position.y = 0.05 + Math.sin(t * 1.8) * 0.04;
      sailboat.rotation.z = Math.sin(t * 1.5) * 0.04;

      textures.caustics.offset.x = (t * 0.035) % 1;
      textures.caustics.offset.y = (t * 0.025) % 1;

      swimFishList.forEach((fish) => {
        const d = fish.userData as {
          radius: number;
          depth: number;
          angle: number;
          speed: number;
          dir: number;
          phase: number;
          tail?: THREE.Mesh;
        };
        d.angle += d.speed * d.dir * dt;
        const nextAngle = d.angle + 0.05 * d.dir;
        const x = Math.cos(d.angle) * d.radius;
        const z = Math.sin(d.angle) * d.radius;
        const nx = Math.cos(nextAngle) * d.radius;
        const nz = Math.sin(nextAngle) * d.radius;
        const yOff = d.depth + Math.sin(t * 1.6 + d.phase) * 0.2;
        fish.position.set(x, yOff, z);
        // Orient local +X nose strictly forward along velocity vector
        fish.rotation.y = Math.atan2(-(nz - z), nx - x);
        fish.rotation.z = Math.cos(t * 1.6 + d.phase) * 0.09;
        if (d.tail) {
          d.tail.rotation.y = Math.sin(t * 10 + d.phase) * 0.42;
        }
      });

      schoolFishGroups.forEach((school) => {
        const d = school.userData as {
          radius: number;
          depth: number;
          angle: number;
          speed: number;
          dir: number;
        };
        const dir = d.dir || 1;
        d.angle += d.speed * dir * dt;
        const nextAngle = d.angle + 0.08 * dir;
        const x = Math.cos(d.angle) * d.radius;
        const z = Math.sin(d.angle) * d.radius;
        const nx = Math.cos(nextAngle) * d.radius;
        const nz = Math.sin(nextAngle) * d.radius;
        const yOff = d.depth + Math.sin(t * 1.4 + d.radius) * 0.22;
        school.position.set(x, yOff, z);
        school.rotation.y = Math.atan2(-(nz - z), nx - x);
        school.children.forEach((f) => {
          const fd = f.userData as { tail: THREE.Mesh; phase: number };
          fd.tail.rotation.y = Math.sin(t * 12 + fd.phase) * 0.45;
        });
      });

      octopusList.forEach((octo) => {
        const d = octo.userData as {
          radius: number;
          depth: number;
          angle: number;
          speed: number;
          dir: number;
          phase: number;
          head?: THREE.Mesh;
          tentacles?: THREE.Group[];
        };
        d.angle += d.speed * d.dir * dt;
        const nextAngle = d.angle + 0.05 * d.dir;
        const x = Math.cos(d.angle) * d.radius;
        const z = Math.sin(d.angle) * d.radius;
        const nx = Math.cos(nextAngle) * d.radius;
        const nz = Math.sin(nextAngle) * d.radius;
        const yOff = d.depth + Math.sin(t * 1.9 + d.phase) * 0.32;
        octo.position.set(x, yOff, z);
        octo.rotation.y = Math.atan2(-(nz - z), nx - x);
        if (d.head) {
          const pulse = 1 + Math.sin(t * 3.4 + d.phase) * 0.07;
          d.head.scale.set(0.95 * pulse, 1.18 / Math.sqrt(pulse), 0.95 * pulse);
        }
        if (d.tentacles) {
          d.tentacles.forEach((tent, idx) => {
            tent.rotation.z = Math.sin(t * 3.8 + d.phase + idx * 0.75) * 0.26;
          });
        }
      });

      seaweedList.forEach((w) => {
        const wd = w.userData as { phase: number };
        w.rotation.z = Math.sin(t * 1.6 + wd.phase) * 0.14;
      });

      bubbleGroup.children.forEach((b) => {
        const bd = b.userData as { speed: number };
        b.position.y += bd.speed * dt;
        if (b.position.y > -0.15) b.position.y = -5.1;
      });

      // Splash droplets
      for (let i = splashParticles.length - 1; i >= 0; i -= 1) {
        const p = splashParticles[i];
        const pd = p.userData as { vx: number; vy: number; vz: number; life: number };
        pd.vy -= 9.8 * dt;
        p.position.x += pd.vx * dt;
        p.position.y += pd.vy * dt;
        p.position.z += pd.vz * dt;
        pd.life -= dt * 1.35;
        (p.material as THREE.MeshBasicMaterial).opacity = Math.max(0, pd.life);
        if (pd.life <= 0 || p.position.y < -0.15) {
          worldGroup.remove(p);
          (p.material as THREE.Material).dispose();
          splashParticles.splice(i, 1);
        }
      }

      // Ripple rings
      for (let i = rippleRings.length - 1; i >= 0; i -= 1) {
        const r = rippleRings[i];
        const rd = r.userData as { scale: number; life: number };
        rd.scale += dt * 3.6;
        rd.life -= dt * 1.1;
        r.scale.setScalar(rd.scale);
        (r.material as THREE.MeshBasicMaterial).opacity = Math.max(0, rd.life * 0.85);
        if (rd.life <= 0) {
          worldGroup.remove(r);
          r.geometry.dispose();
          (r.material as THREE.Material).dispose();
          rippleRings.splice(i, 1);
        }
      }

      // Fishing 3-phase simulation
      const fs = fishStateRef.current;
      if (fs === 'waiting') {
        bobberMesh.position.y = Math.sin(t * 2.5) * 0.06;
        fishTimerRef.current -= dt;
        if (fishTimerRef.current <= 0) {
          fishStateRef.current = 'strike';
          fishTimerRef.current = 3.2;
          spawnWaterSplash(bobberMesh.position.x, bobberMesh.position.z, 1.0);
          onStrikeRef.current();
        }
      } else if (fs === 'strike') {
        bobberMesh.position.y = -0.18 + Math.sin(t * 26) * 0.14;
        fishTimerRef.current -= dt;
        if (fishTimerRef.current <= 0) {
          onEscapeRef.current();
        }
      } else if (fs === 'reel') {
        let pos = reelCursorPosRef.current + reelCursorDirRef.current * dt * 95;
        if (pos >= 98) {
          pos = 98;
          reelCursorDirRef.current = -1;
        }
        if (pos <= 0) {
          pos = 0;
          reelCursorDirRef.current = 1;
        }
        reelCursorPosRef.current = pos;
        if (reelCursorElRef.current) {
          reelCursorElRef.current.style.left = `${pos}%`;
        }
      }

      // Gentle bobber float during menu showcase
      if (fs === 'idle' && activeMode === 'menu' && bobberMesh.visible) {
        bobberMesh.position.y = 0.05 + Math.sin(t * 2.4) * 0.055;
      }

      if (fishingLine.visible) {
        const rodTipObj = localCharacterGroup?.userData.rodTip as THREE.Object3D | undefined;
        let sx = 6.45;
        let sy = 1.85;
        let sz = 0.55;
        if (rodTipObj) {
          rodTipObj.getWorldPosition(rodTipWorld);
          worldGroup.worldToLocal(rodTipWorld);
          sx = rodTipWorld.x;
          sy = rodTipWorld.y;
          sz = rodTipWorld.z;
        }
        const ex = bobberMesh.position.x;
        const ey = bobberMesh.position.y;
        const ez = bobberMesh.position.z;
        const sag = fs === 'strike' || fs === 'reel' ? 0.06 : 0.42;

        const posAttr = fishingLine.geometry.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const segs = 12;
        for (let i = 0; i <= segs; i += 1) {
          const u = i / segs;
          const idx = i * 3;
          arr[idx] = sx + (ex - sx) * u;
          arr[idx + 1] = sy + (ey - sy) * u - Math.sin(u * Math.PI) * sag;
          arr[idx + 2] = sz + (ez - sz) * u;
        }
        posAttr.needsUpdate = true;
      }

      // Gentle auto-orbit on menu (slow so the doll stays nicely framed) & teacher projector
      if (!isDragging && activeMode === 'teacher' && autoRotateEnabled) {
        targetCamYaw += dt * 0.2;
      } else if (!isDragging && activeMode === 'menu') {
        targetCamYaw = 1.02 + Math.sin(t * 0.28) * 0.22;
      }

      const dampFactor = 1 - Math.exp(-6 * dt);
      camYaw += (targetCamYaw - camYaw) * dampFactor;
      camPitch += (targetCamPitch - camPitch) * dampFactor;
      camDist += (targetCamDist - camDist) * dampFactor;
      camLookAt.lerp(targetLookAt, dampFactor);

      camera.position.set(
        camLookAt.x + Math.cos(camPitch) * Math.sin(camYaw) * camDist,
        camLookAt.y + Math.sin(camPitch) * camDist,
        camLookAt.z + Math.cos(camPitch) * Math.cos(camYaw) * camDist
      );
      camera.lookAt(camLookAt);

      renderer.render(scene, camera);

      if (!firstFrameRendered) {
        firstFrameRendered = true;
        setSceneReady(true);
        onLoadProgressRef.current?.(96, 'Menampilkan Pulau Pancing 3D...');
        onReadyRef.current?.();
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    onLoadProgressRef.current?.(90, 'Merender bingkai pertama...');
    tick();

    cleanupScene = () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);

      sceneApiRef.current = null;
      disposeObjectTree(scene);
      dropGeo.dispose();
      Object.values(textures).forEach((tex) => tex?.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
      } catch {
        setSceneReady(true);
        onReadyRef.current?.();
      }
    });

    return () => {
      disposed = true;
      window.cancelAnimationFrame(mountRafId);
      cleanupScene?.();
    };
  }, []);

  // Screen & scene helpers
  const navigateToMode = (nextMode: GameMode) => {
    setGameMode(nextMode);
    sceneApiRef.current?.setGameMode(nextMode);
    if (nextMode === 'menu') {
      sceneApiRef.current?.setCameraPreset('menu');
    } else if (nextMode === 'setup') {
      sceneApiRef.current?.setCameraPreset('setup');
    } else if (nextMode === 'solo' || nextMode === 'student') {
      sceneApiRef.current?.setCameraPreset('play');
    } else if (nextMode === 'teacher') {
      sceneApiRef.current?.setCameraPreset('teacher');
    }
  };

  const handleOpenSetup = (target: SetupTarget) => {
    setSetupTarget(target);
    navigateToMode('setup');
  };

  const handleOpenTeacher = () => {
    const code = generateRoomCode();
    setRoomCode(code);
    roomCodeRef.current = code;
    setTeacherSeconds(180);
    setTeacherRunning(false);
    navigateToMode('teacher');
    syncLeaderboardFromStorage(code, 'teacher');
    const extras = readRoomQuizzes(code);
    extras.forEach((item) => {
      if (!quizBankRef.current.some((q) => q.q === item.q)) {
        quizBankRef.current.push(item);
      }
    });
    showToast(`Ruang kelas ${code} siap! (Simulasi lokal antar tab)`, 'amber');
  };

  const handleStartPlay = () => {
    const cleanName = playerName.trim() || 'Pemain';
    setPlayerName(cleanName);
    setScore(0);
    setCatches(0);
    setQuizCorrect(0);
    setQuizTotal(0);
    setLastCatch(null);
    startedAtRef.current = Date.now();
    sceneApiRef.current?.rebuildLocal(jacket, jacketColor, cleanName);

    if (setupTarget === 'student') {
      const code = roomInput.trim().toUpperCase();
      if (!code) {
        showToast('Masukkan kode ruang dari guru terlebih dahulu!', 'amber');
        return;
      }
      setRoomCode(code);
      roomCodeRef.current = code;
      const extras = readRoomQuizzes(code);
      extras.forEach((item) => {
        if (!quizBankRef.current.some((q) => q.q === item.q)) {
          quizBankRef.current.push(item);
        }
      });
      navigateToMode('student');
      syncLocalPlayerToRoom(code, cleanName, jacket, jacketColor, 0, 0);
      showToast(`Bergabung ke ruang ${code}!`, 'emerald');
    } else {
      setRoomCode('');
      roomCodeRef.current = '';
      navigateToMode('solo');
    }
    resetFishingState();
  };

  const handleAnswerQuiz = (optText: string) => {
    if (!activeQuiz) return;
    const isCorrect = optText === activeQuiz.correctText;
    setActiveQuiz(null);
    setQuizTotal((prev) => prev + 1);
    if (isCorrect) {
      const nextScore = scoreRef.current + 20;
      scoreRef.current = nextScore;
      setQuizCorrect((prev) => prev + 1);
      setScore(nextScore);
      if (gameModeRef.current === 'student' && roomCodeRef.current) {
        syncLocalPlayerToRoom(
          roomCodeRef.current,
          playerName,
          jacket,
          jacketColor,
          nextScore,
          catchesRef.current
        );
      }
      playPancingTone(mutedRef.current, 1046, 0.22);
      showToast('Benar! Bonus +20 poin 🎉', 'emerald');
    } else {
      playPancingTone(mutedRef.current, 260, 0.2);
      showToast(`Kurang tepat. Jawaban: ${activeQuiz.correctText}`, 'amber');
    }
  };

  const handleSaveCustomQuiz = () => {
    const q = customQ.trim();
    const a = customA.trim();
    const b = customB.trim();
    const c = customC.trim();
    if (!q || !a || !b || !c) {
      showToast('Lengkapi pertanyaan dan 3 pilihan jawaban!', 'amber');
      return;
    }
    const item: PulauPancingQuizItem = { q, options: [a, b, c], answer: 0 };
    if (!quizBankRef.current.some((x) => x.q === item.q)) {
      quizBankRef.current.push(item);
    }
    if (roomCode) {
      writeRoomQuiz(roomCode, item);
      try {
        channelRef.current?.postMessage({ type: 'quiz_update', roomCode });
      } catch {
        // noop
      }
    }
    setShowAddQuiz(false);
    setCustomQ('');
    setCustomA('');
    setCustomB('');
    setCustomC('');
    showToast('Soal kuis berhasil ditambahkan! ✅', 'emerald');
  };

  const handleCopyCode = () => {
    if (!roomCode) return;
    navigator.clipboard
      ?.writeText(roomCode)
      .then(() => {
        setCopiedCode(true);
        showToast(`Kode ${roomCode} disalin!`, 'emerald');
        window.setTimeout(() => setCopiedCode(false), 1800);
      })
      .catch(() => {
        showToast(`Kode ruang: ${roomCode}`, 'sky');
      });
  };

  const handleChangeMood = (nextMood: TimeMood) => {
    setMood(nextMood);
    sceneApiRef.current?.setMood(nextMood);
  };

  const handleToggleUnderwater = () => {
    setIsUnderwater((prev) => {
      const next = !prev;
      sceneApiRef.current?.setUnderwater(next);
      return next;
    });
  };

  const handleToggleAutoRotate = () => {
    setAutoRotate((prev) => {
      const next = !prev;
      sceneApiRef.current?.setAutoRotate(next);
      return next;
    });
  };

  const handleSaveToHistory = () => {
    setPancingWavesActive(false);
    setAmbientOn(false);
    const spent = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    const accuracy = quizTotal > 0 ? Math.round((quizCorrect / quizTotal) * 100) : catches > 0 ? 100 : 0;
    const maxScore = Math.max(100, score);
    onComplete({
      score,
      maxScore,
      accuracy,
      durationSpentSec: spent,
      correctCount: quizCorrect,
      totalCount: quizTotal,
      summaryText: `${playerName} berhasil menangkap ${catches} ikan dan menjawab benar ${quizCorrect}/${quizTotal} kuis bonus di Pulau Pancing Ceria 3D.`,
    });
  };

  const formatTimer = (secs: number) => {
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const sortedLeaderboard = [...leaderboard].sort((a, b) => b.score - a.score);

  return (
    <div className="pp-root relative w-full h-[620px] sm:h-[680px] rounded-3xl overflow-hidden border border-sky-300/40 shadow-xl select-none">
      {/* Isolated 3D WebGL Canvas Mount */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Fallback loading veil when engine is rendered standalone without PlayGameRunner */}
      {!sceneReady && !onReady && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-gradient-to-b from-sky-400 via-cyan-400 to-teal-500 text-white">
          <div className="pp-panel-light rounded-3xl px-6 py-5 flex flex-col items-center gap-2.5 text-center shadow-2xl">
            <div className="w-10 h-10 rounded-full border-4 border-sky-200 border-t-sky-600 animate-spin" />
            <p className="text-base font-extrabold text-slate-800">Menyiapkan Pulau Pancing 3D...</p>
            <p className="text-xs font-medium text-slate-500">Memuat laut jernih, ikan tropis, dan pulau</p>
          </div>
        </div>
      )}

      {/* Toast Stack */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 pointer-events-none flex flex-col items-center gap-2">
        {toasts.map((t) => {
          const bg =
            t.tone === 'emerald'
              ? 'bg-emerald-600/95'
              : t.tone === 'amber'
                ? 'bg-amber-500/95'
                : 'bg-slate-800/95';
          return (
            <div
              key={t.id}
              className={`${bg} text-white px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold shadow-xl pp-pop whitespace-nowrap`}
            >
              {t.msg}
            </div>
          );
        })}
      </div>

      {/* Screen 1: Main Menu — unobstructed hero view like the cover */}
      {gameMode === 'menu' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-between pt-4 pb-16 sm:pb-18 px-4 pointer-events-none">
          {/* Top Floating Title Crest */}
          <div className="text-center pp-pop">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/90 text-sky-700 text-[11px] font-extrabold shadow-md border border-sky-200 mb-1.5">
              <span>🏝️ 3D Kelas Interaktif</span>
              <span>•</span>
              <span>Laut Transparan</span>
            </div>
            <h2
              className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-none"
              style={{
                textShadow:
                  '0 3px 0 #0284c7, 0 5px 0 #0369a1, 0 8px 18px rgba(15, 23, 42, 0.35)',
              }}
            >
              Pulau Pancing{' '}
              <span
                className="text-amber-300"
                style={{
                  textShadow:
                    '0 3px 0 #d97706, 0 5px 0 #b45309, 0 8px 18px rgba(15, 23, 42, 0.35)',
                }}
              >
                Ceria
              </span>
            </h2>
          </div>

          {/* Bottom Sleek Action Dock */}
          <div className="flex flex-col items-center gap-2 pointer-events-auto pp-pop w-full max-w-xl">
            <div className="pp-panel-light rounded-3xl p-2 sm:p-2.5 flex flex-wrap sm:flex-nowrap items-center justify-center gap-2 shadow-xl w-full">
              <button
                type="button"
                onClick={() => handleOpenSetup('solo')}
                className="pp-btn-3d flex-1 min-w-[140px] py-2.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-sm sm:text-base font-extrabold shadow-md border-b-4 border-emerald-700 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Fish className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                Main Solo
              </button>
              <button
                type="button"
                onClick={() => handleOpenSetup('student')}
                className="pp-btn-3d flex-1 min-w-[140px] py-2.5 px-4 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 text-white text-sm sm:text-base font-extrabold shadow-md border-b-4 border-blue-800 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Users className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                Mode Murid
              </button>
              <button
                type="button"
                onClick={handleOpenTeacher}
                className="pp-btn-3d flex-1 min-w-[140px] py-2.5 px-4 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-900 text-sm sm:text-base font-extrabold shadow-md border-b-4 border-orange-600 flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                Mode Guru
              </button>
            </div>
            <p className="text-[11px] font-semibold text-white px-3 py-0.5 rounded-full bg-slate-900/45 shadow-sm">
              Geser layar untuk memutar kamera • Sinkronisasi kelas lokal antar tab
            </p>
          </div>
        </div>
      )}

      {/* Screen 2: Setup & Live 3D Character Preview */}
      {gameMode === 'setup' && (
        <div className="absolute inset-0 z-30 flex items-end sm:items-center justify-end p-4 pointer-events-none">
          <div className="pp-panel-light rounded-3xl p-5 w-full max-w-xs pointer-events-auto pp-pop max-h-[92%] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-extrabold text-slate-800">
                {setupTarget === 'student' ? 'Gabung Ruang' : 'Dandani Bonekamu'}
              </h3>
              <button
                type="button"
                onClick={() => navigateToMode('menu')}
                className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Kembali
              </button>
            </div>

            <label className="block text-xs font-bold text-slate-600 mb-1">Nama Panggilan</label>
            <input
              type="text"
              maxLength={16}
              value={playerName}
              onChange={(e) => {
                const next = e.target.value;
                setPlayerName(next);
                sceneApiRef.current?.rebuildLocal(jacket, jacketColor, next.trim() || 'Pemain');
              }}
              placeholder="Contoh: Budi"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 font-semibold text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 mb-3"
            />

            {setupTarget === 'student' && (
              <div className="mb-3">
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Kode Ruang dari Guru
                </label>
                <input
                  type="text"
                  maxLength={8}
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                  placeholder="Contoh: IKN42A"
                  className="w-full px-3 py-2 rounded-xl border border-sky-300 bg-sky-50 text-sky-900 font-bold tracking-widest uppercase text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                />
              </div>
            )}

            <label className="block text-xs font-bold text-slate-600 mb-1.5">Model Jaket Boneka</label>
            <div className="grid grid-cols-2 gap-2 mb-3">
              {JACKET_OPTIONS.map((opt) => {
                const active = jacket === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setJacket(opt.key);
                      sceneApiRef.current?.rebuildLocal(
                        opt.key,
                        jacketColor,
                        playerName.trim() || 'Pemain'
                      );
                    }}
                    className={`p-2 rounded-xl border-2 text-left transition cursor-pointer ${
                      active
                        ? 'border-sky-500 bg-sky-50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-lg leading-none mb-0.5">{opt.emoji}</div>
                    <div className="text-xs font-bold text-slate-800">{opt.label}</div>
                  </button>
                );
              })}
            </div>

            <label className="block text-xs font-bold text-slate-600 mb-1.5">Warna Jaket</label>
            <div className="flex flex-wrap gap-2 mb-4">
              {JACKET_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    setJacketColor(hex);
                    sceneApiRef.current?.rebuildLocal(jacket, hex, playerName.trim() || 'Pemain');
                  }}
                  className={`w-7 h-7 rounded-full border-2 border-white shadow transition hover:scale-110 cursor-pointer ${
                    jacketColor === hex ? 'ring-2 ring-slate-900 scale-110' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                  aria-label={`Pilih warna ${hex}`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={handleStartPlay}
              className="pp-btn-3d w-full py-2.5 rounded-2xl bg-gradient-to-r from-sky-500 to-emerald-500 text-white text-base font-bold shadow-lg border-b-4 border-emerald-700 cursor-pointer"
            >
              Mulai Memancing! 🎣
            </button>
          </div>
        </div>
      )}

      {/* Screen 3: HUD Solo / Student */}
      {(gameMode === 'solo' || gameMode === 'student') && (
        <div className="absolute inset-0 z-20 pointer-events-none">
          <div className="flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4">
            <div className="pp-panel-dark rounded-2xl px-3.5 py-2 text-white flex items-center gap-3 pointer-events-auto">
              <div className="flex items-center gap-1.5">
                <User className="w-4 h-4 text-sky-300" />
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-sky-200 font-semibold leading-none">
                    Pemain
                  </div>
                  <div className="text-sm sm:text-base font-bold leading-tight">{playerName}</div>
                </div>
              </div>
              <div className="w-px h-7 bg-white/20" />
              <div>
                <div className="text-[10px] uppercase tracking-wider text-amber-200 font-semibold leading-none">
                  Skor
                </div>
                <div className="text-sm sm:text-base font-extrabold text-amber-300 leading-tight font-mono tabular-nums">
                  {score}
                </div>
              </div>
              <div className="w-px h-7 bg-white/20 hidden sm:block" />
              <div className="hidden sm:block">
                <div className="text-[10px] uppercase tracking-wider text-emerald-200 font-semibold leading-none">
                  Tangkapan
                </div>
                <div className="text-sm sm:text-base font-extrabold text-emerald-300 leading-tight font-mono tabular-nums">
                  {catches}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
              {gameMode === 'student' && roomCode && (
                <span className="pp-panel-dark rounded-2xl px-3 py-2 text-xs font-bold text-sky-200">
                  Ruang: <span className="text-white tracking-wider">{roomCode}</span>
                </span>
              )}
              <button
                type="button"
                onClick={handleToggleUnderwater}
                className="pp-btn-3d pp-panel-dark rounded-2xl px-3 py-2 text-xs font-bold text-white cursor-pointer"
              >
                {isUnderwater ? '🐟 Bawah Laut' : '🌊 Normal'}
              </button>
              <button
                type="button"
                onClick={handleSaveToHistory}
                className="pp-btn-3d rounded-2xl px-3 py-2 text-xs font-bold bg-emerald-500 hover:bg-emerald-400 text-white inline-flex items-center gap-1 shadow cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan Skor
              </button>
              <button
                type="button"
                onClick={() => {
                  resetFishingState();
                  navigateToMode('menu');
                }}
                className="pp-btn-3d pp-panel-dark rounded-2xl px-3 py-2 text-xs font-bold text-rose-200 hover:text-white cursor-pointer"
              >
                Keluar
              </button>
            </div>
          </div>

          {/* Bottom-center Fishing Controls */}
          <div className="absolute bottom-14 sm:bottom-5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 w-full max-w-xs px-4 pointer-events-auto">
            <div className="pp-panel-dark rounded-full px-4 py-1 text-xs font-bold text-white tracking-wide text-center">
              {fishMessage}
            </div>

            {fishState === 'reel' && (
              <div className="w-full pp-panel-dark rounded-2xl p-2.5">
                <div className="text-[11px] font-bold text-center text-amber-300 mb-1.5">
                  Tekan saat penanda di zona hijau!
                </div>
                <div className="relative h-6 w-full rounded-full bg-slate-800/95 overflow-hidden border border-white/25">
                  <div
                    className="absolute top-0 bottom-0 bg-gradient-to-r from-emerald-400 to-lime-400 rounded-full opacity-95"
                    style={{ left: `${reelTarget.start}%`, width: `${reelTarget.width}%` }}
                  />
                  <div
                    ref={reelCursorElRef}
                    className="absolute top-0 bottom-0 w-2 bg-white rounded-full shadow-[0_0_8px_#fff]"
                    style={{ left: '0%' }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={fishState === 'waiting'}
              onClick={handleFishAction}
              className={`pp-btn-3d w-full py-3 px-6 rounded-2xl text-white text-base font-extrabold shadow-xl border-b-4 cursor-pointer disabled:cursor-not-allowed ${
                fishState === 'idle'
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 border-emerald-700'
                  : fishState === 'waiting'
                    ? 'bg-slate-600/95 text-slate-200 border-slate-800'
                    : fishState === 'strike'
                      ? 'pp-strike bg-gradient-to-r from-amber-400 to-rose-500 border-rose-700'
                      : 'bg-gradient-to-r from-sky-500 to-emerald-500 border-emerald-700'
              }`}
            >
              {fishState === 'idle'
                ? '🎣 Lempar Kail'
                : fishState === 'waiting'
                  ? '⏳ Menunggu Ikan...'
                  : fishState === 'strike'
                    ? '⚡ STRIKE! TEKAN!'
                    : '🎯 TARIK SEKARANG!'}
            </button>
          </div>

          {/* Last catch card */}
          {lastCatch && (
            <div className="hidden sm:block absolute right-4 bottom-5 pp-panel-dark rounded-2xl p-3 text-white w-48 pointer-events-auto pp-pop">
              <div className="text-[10px] uppercase tracking-wider text-sky-200 font-semibold mb-1">
                Tangkapan Terakhir
              </div>
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">{lastCatch.emoji}</span>
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight truncate">{lastCatch.name}</div>
                  <div className="text-[11px] text-amber-300 font-bold">
                    {lastCatch.isZonk ? 'Zonk! 0 poin' : `+${lastCatch.pts} poin`}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Screen 4: Teacher Projector HUD */}
      {gameMode === 'teacher' && (
        <div className="absolute inset-0 z-20 pointer-events-none">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
            <div className="pp-panel-dark rounded-2xl px-4 py-2 text-white flex flex-wrap items-center gap-3 pointer-events-auto">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-amber-200 font-semibold leading-none">
                  Kode Ruang (Lokal)
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-xl font-extrabold tracking-widest text-amber-300 font-mono">
                    {roomCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedCode ? 'Tersalin' : 'Salin'}
                  </button>
                </div>
              </div>
              <div className="w-px h-8 bg-white/20" />
              <div>
                <div className="text-[10px] uppercase tracking-wider text-sky-200 font-semibold leading-none">
                  Waktu Ronde
                </div>
                <div className="text-xl font-extrabold text-white font-mono tabular-nums mt-0.5">
                  {formatTimer(teacherSeconds)}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTeacherRunning((prev) => !prev)}
                  className="pp-btn-3d inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-bold text-white cursor-pointer"
                >
                  {teacherRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {teacherRunning ? 'Jeda' : 'Mulai'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTeacherRunning(false);
                    setTeacherSeconds(180);
                  }}
                  className="pp-btn-3d inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={handleToggleAutoRotate}
                className="pp-btn-3d pp-panel-dark rounded-2xl px-3 py-2 text-xs font-bold text-amber-300 cursor-pointer"
              >
                Auto-Rotate: {autoRotate ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={handleToggleUnderwater}
                className="pp-btn-3d pp-panel-dark rounded-2xl px-3 py-2 text-xs font-bold text-white cursor-pointer"
              >
                {isUnderwater ? '🐟 Bawah Laut' : '🌊 Normal'}
              </button>
              <button
                type="button"
                onClick={() => setShowAddQuiz(true)}
                className="pp-btn-3d pp-panel-dark rounded-2xl px-3 py-2 text-xs font-bold text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Kuis
              </button>
              <button
                type="button"
                onClick={() => {
                  setTeacherRunning(false);
                  navigateToMode('menu');
                }}
                className="pp-btn-3d pp-panel-dark rounded-2xl px-3 py-2 text-xs font-bold text-rose-200 cursor-pointer"
              >
                Keluar
              </button>
            </div>
          </div>

          {/* Live Leaderboard */}
          <div className="absolute right-3 sm:right-4 top-24 pp-panel-dark rounded-3xl p-4 w-64 sm:w-72 max-h-[60%] flex flex-col pointer-events-auto">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-300" />
                Papan Peringkat
              </h3>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-500/30 text-sky-200">
                {sortedLeaderboard.length} murid
              </span>
            </div>
            <div className="flex flex-col gap-2 overflow-y-auto pr-1">
              {sortedLeaderboard.length === 0 ? (
                <div className="text-xs text-slate-300 text-center py-5 leading-relaxed">
                  Menunggu murid bergabung di tab browser lain dengan kode{' '}
                  <strong className="text-amber-300">{roomCode}</strong>...
                </div>
              ) : (
                sortedLeaderboard.map((p, idx) => {
                  const medal =
                    idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `${idx + 1}.`;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/10 border border-white/10 text-white"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-bold text-sm w-6 text-center">{medal}</span>
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="text-xs font-semibold truncate">{p.name}</span>
                      </div>
                      <span className="text-sm font-extrabold text-amber-300 font-mono tabular-nums shrink-0">
                        {p.score}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Environment Toolbar (bottom-left) */}
      <div className="absolute bottom-3 left-3 z-30 flex flex-wrap items-center gap-1 pp-panel-dark p-1.5 rounded-2xl pointer-events-auto">
        <button
          type="button"
          onClick={() => handleChangeMood('morning')}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
            mood === 'morning'
              ? 'bg-amber-400 text-slate-900'
              : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
        >
          <Sun className="w-3.5 h-3.5" />
          Pagi
        </button>
        <button
          type="button"
          onClick={() => handleChangeMood('sunset')}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
            mood === 'sunset'
              ? 'bg-amber-400 text-slate-900'
              : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
        >
          <Sunset className="w-3.5 h-3.5" />
          Sore
        </button>
        <button
          type="button"
          onClick={() => handleChangeMood('night')}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
            mood === 'night'
              ? 'bg-amber-400 text-slate-900'
              : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
        >
          <Moon className="w-3.5 h-3.5" />
          Malam
        </button>
        <span className="w-px h-4 bg-white/20 mx-0.5" />
        <button
          type="button"
          onClick={() => setAmbientOn((prev) => !prev)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-sky-500/85 hover:bg-sky-400 text-white transition cursor-pointer"
        >
          <Waves className="w-3.5 h-3.5" />
          Ombak: {ambientOn ? 'ON' : 'OFF'}
        </button>
        <button
          type="button"
          onClick={() => sceneApiRef.current?.spawnSplash(9.4, (Math.random() - 0.5) * 1.4, 1.1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-cyan-500/85 hover:bg-cyan-400 text-white transition cursor-pointer"
        >
          💦 Cipratan
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          className="inline-flex items-center justify-center p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
          aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Modal: Bonus Quiz */}
      {activeQuiz && (
        <div className="absolute inset-0 z-40 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="pp-panel-light rounded-3xl p-6 w-full max-w-md pp-pop">
            <div className="flex items-center justify-between mb-2">
              <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                🧠 Kuis Bonus +20 Poin
              </span>
              <span className="text-xs font-bold text-sky-700">
                {activeQuiz.caught.emoji} {activeQuiz.caught.name}
              </span>
            </div>
            <h3 className="text-lg font-extrabold text-slate-800 mb-4 leading-snug">
              {activeQuiz.question}
            </h3>
            <div className="grid grid-cols-1 gap-2.5">
              {activeQuiz.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => handleAnswerQuiz(opt)}
                  className="pp-btn-3d w-full py-3 px-4 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-slate-800 font-semibold text-sm text-left transition cursor-pointer"
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add Custom Quiz (Teacher) */}
      {showAddQuiz && (
        <div className="absolute inset-0 z-40 bg-slate-950/65 flex items-center justify-center p-4">
          <div className="pp-panel-light rounded-3xl p-6 w-full max-w-md pp-pop">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-extrabold text-slate-800">Tambah Soal Kuis Kustom</h3>
              <button
                type="button"
                onClick={() => setShowAddQuiz(false)}
                className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                aria-label="Tutup modal kuis"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2.5">
              <input
                type="text"
                value={customQ}
                onChange={(e) => setCustomQ(e.target.value)}
                placeholder="Tulis pertanyaan..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <input
                type="text"
                value={customA}
                onChange={(e) => setCustomA(e.target.value)}
                placeholder="Pilihan A (Jawaban Benar)"
                className="w-full px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <input
                type="text"
                value={customB}
                onChange={(e) => setCustomB(e.target.value)}
                placeholder="Pilihan B"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <input
                type="text"
                value={customC}
                onChange={(e) => setCustomC(e.target.value)}
                placeholder="Pilihan C"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="button"
                onClick={handleSaveCustomQuiz}
                className="pp-btn-3d w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm mt-2 cursor-pointer"
              >
                Simpan ke Bank Kuis
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

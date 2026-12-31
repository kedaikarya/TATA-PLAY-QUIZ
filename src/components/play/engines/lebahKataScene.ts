import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface LebahTile {
  id: number;
  letter: string;
  style: 'emerald' | 'gold';
  mesh: THREE.Mesh;
  faceMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshBasicMaterial;
  underGlowSprite: THREE.Sprite;
  homePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  slotIndex: number;
  locked: boolean;
}

export interface LebahSlot {
  index: number;
  mesh: THREE.Mesh;
  glowMat: THREE.MeshBasicMaterial;
  underGlowSprite: THREE.Sprite;
  homePos: THREE.Vector3;
  tile: LebahTile | null;
}

interface ConfettiParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
}

interface SparkleState {
  baseX: number;
  baseY: number;
  baseZ: number;
  speed: number;
  phase: number;
  amp: number;
}

interface BeeTrailParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

export interface LebahSceneCallbacks {
  canInteract: () => boolean;
  onPlace: () => void;
  onRemove: () => void;
  onWordFilled: (guess: string) => void;
  onFirstFrame?: () => void;
}

const CONFETTI_COLORS = [0xffd85c, 0xfff0a6, 0x1ecb8b, 0x35e6ff, 0xffffff];
const SPARKLE_COUNT = 68;
const BEE_TRAIL_COUNT = 28;

// Reusable math helpers outside render loop (zero per-frame GC allocation)
const _pointer = new THREE.Vector2();
const _intersectWorld = new THREE.Vector3();
const _intersectLocal = new THREE.Vector3();
const _dragOffsetLocal = new THREE.Vector3();
const _planeNormal = new THREE.Vector3();
const _planePoint = new THREE.Vector3();
const _boardWorldQuat = new THREE.Quaternion();
const _dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function createRoundedRectRingGeometry(
  outerW: number,
  outerH: number,
  outerR: number,
  innerW: number,
  innerH: number,
  innerR: number,
  depth: number
): THREE.ExtrudeGeometry {
  const shape = createRoundedRectShape(outerW, outerH, outerR);
  shape.holes.push(createRoundedRectShape(innerW, innerH, innerR));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.015,
    bevelThickness: 0.015,
  });
  geo.center();
  return geo;
}

function createHexGeometry(radius = 0.56, depth = 0.28): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.042,
    bevelThickness: 0.04,
  });
  geo.center();

  // Normalisasi UV ke rentang 0-1 agar huruf & efek gloss tepat di tengah ubin
  geo.computeBoundingBox();
  const bbox = geo.boundingBox;
  if (bbox) {
    const sizeX = bbox.max.x - bbox.min.x || 1;
    const sizeY = bbox.max.y - bbox.min.y || 1;
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      uv.setXY(i, (x - bbox.min.x) / sizeX, (y - bbox.min.y) / sizeY);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

function createHexOutlineGeometry(innerR = 0.54, outerR = 0.6): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const x = Math.cos(angle) * outerR;
    const y = Math.sin(angle) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const hole = new THREE.Path();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const x = Math.cos(angle) * innerR;
    const y = Math.sin(angle) * innerR;
    if (i === 0) hole.moveTo(x, y);
    else hole.lineTo(x, y);
  }
  hole.closePath();
  shape.holes.push(hole);

  return new THREE.ShapeGeometry(shape);
}

function createRadialGlowTexture(
  innerHex: string,
  midHex: string,
  size = 256
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const r = size / 2;
    const grad = ctx.createRadialGradient(r, r, r * 0.04, r, r, r);
    grad.addColorStop(0, innerHex);
    grad.addColorStop(0.38, midHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBrushedBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Deep brushed obsidian-navy-teal gradient mirroring the thumbnail tablet
    const base = ctx.createLinearGradient(0, 0, 1024, 640);
    base.addColorStop(0, '#091f22');
    base.addColorStop(0.45, '#09161b');
    base.addColorStop(1, '#0c1816');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 1024, 640);

    // Fine horizontal brushed metal grain (clean, even — tanpa sorotan senter)
    for (let y = 0; y < 640; y += 2) {
      const alpha = 0.015 + Math.random() * 0.025;
      ctx.fillStyle =
        y % 4 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.4})`;
      ctx.fillRect(0, y, 1024, 1);
    }

    // Subtle recessed honeycomb etch pattern
    ctx.strokeStyle = 'rgba(255, 220, 125, 0.035)';
    ctx.lineWidth = 1.25;
    const hexR = 38;
    const dx = hexR * 1.732;
    const dy = hexR * 1.5;
    for (let row = -1; row < 14; row++) {
      for (let col = -1; col < 18; col++) {
        const cx = col * dx + (row % 2 === 0 ? 0 : dx / 2);
        const cy = row * dy;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i - Math.PI / 6;
          const px = cx + Math.cos(a) * hexR;
          const py = cy + Math.sin(a) * hexR;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }

    // Soft vignette toward edges
    const vig = ctx.createRadialGradient(512, 320, 180, 512, 320, 620);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2,8,10,0.52)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 1024, 640);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function drawHexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 6;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function createTileTexture(
  letter: string,
  variant: 'emerald' | 'gold' | 'hint' | 'slot',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512;
  const half = size / 2;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Rich high-contrast base gradient (kuning digeser ke emas matang)
    const grad = ctx.createLinearGradient(0, 0, size, size);
    if (variant === 'gold') {
      grad.addColorStop(0, '#f2b938');
      grad.addColorStop(0.32, '#d48f16');
      grad.addColorStop(0.74, '#9d6106');
      grad.addColorStop(1, '#693c02');
    } else if (variant === 'hint') {
      grad.addColorStop(0, '#ffd154');
      grad.addColorStop(0.34, '#df9512');
      grad.addColorStop(0.76, '#a86504');
      grad.addColorStop(1, '#703e01');
    } else if (variant === 'slot') {
      grad.addColorStop(0, '#081715');
      grad.addColorStop(0.5, '#040d0c');
      grad.addColorStop(1, '#020606');
    } else {
      // Deep royal emerald for crisp contrast against rich gold
      grad.addColorStop(0, '#1da86a');
      grad.addColorStop(0.28, '#0d6841');
      grad.addColorStop(0.74, '#074228');
      grad.addColorStop(1, '#032315');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Very subtle satin sheen across top edge (tanpa sorotan putih keras)
    if (variant !== 'slot') {
      const gloss = ctx.createLinearGradient(0, 0, 0, size * 0.42);
      gloss.addColorStop(0, 'rgba(255,232,168,0.14)');
      gloss.addColorStop(0.6, 'rgba(255,220,120,0.03)');
      gloss.addColorStop(1, 'rgba(255,220,120,0)');
      ctx.fillStyle = gloss;
      ctx.fillRect(0, 0, size, size * 0.42);
    }

    // Double hexagonal metallic bevel rim with stronger contrast
    if (variant === 'slot') {
      drawHexPath(ctx, half, half, 224);
      ctx.strokeStyle = 'rgba(224, 166, 48, 0.85)';
      ctx.lineWidth = 11;
      ctx.stroke();

      drawHexPath(ctx, half, half, 200);
      ctx.strokeStyle = 'rgba(130, 86, 12, 0.35)';
      ctx.lineWidth = 4;
      ctx.stroke();
    } else if (variant === 'gold' || variant === 'hint') {
      drawHexPath(ctx, half, half, 226);
      ctx.strokeStyle = 'rgba(255, 212, 92, 0.92)';
      ctx.lineWidth = 16;
      ctx.stroke();

      drawHexPath(ctx, half, half, 201);
      ctx.strokeStyle = 'rgba(92, 50, 2, 0.72)';
      ctx.lineWidth = 9;
      ctx.stroke();
    } else {
      drawHexPath(ctx, half, half, 226);
      ctx.strokeStyle = 'rgba(232, 174, 52, 0.95)';
      ctx.lineWidth = 16;
      ctx.stroke();

      drawHexPath(ctx, half, half, 199);
      ctx.strokeStyle = 'rgba(4, 34, 22, 0.65)';
      ctx.lineWidth = 8;
      ctx.stroke();
    }

    // Embossed 3D letter with bold emerald–gold contrast
    if (letter) {
      ctx.font = '800 242px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const yCenter = half + 10;

      // Drop shadow for 3D lifted depth
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.58)';
      ctx.shadowColor = 'rgba(0,0,0,0.68)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 9;
      ctx.fillText(letter, half, yCenter);
      ctx.restore();

      const lGrad = ctx.createLinearGradient(0, half - 110, 0, half + 110);
      if (variant === 'emerald') {
        lGrad.addColorStop(0, '#f7c952');
        lGrad.addColorStop(0.5, '#d99214');
        lGrad.addColorStop(1, '#9c6105');
      } else if (variant === 'gold') {
        lGrad.addColorStop(0, '#0f7548');
        lGrad.addColorStop(0.52, '#064026');
        lGrad.addColorStop(1, '#022113');
      } else {
        lGrad.addColorStop(0, '#1c0e01');
        lGrad.addColorStop(1, '#0a0400');
      }
      ctx.fillStyle = lGrad;
      ctx.fillText(letter, half, yCenter);

      // Crisp warm-gold rim outline for high legibility
      ctx.lineWidth = 5;
      ctx.strokeStyle =
        variant === 'emerald'
          ? 'rgba(255,224,128,0.55)'
          : variant === 'gold'
            ? 'rgba(255,218,120,0.48)'
            : 'rgba(255,212,96,0.6)';
      ctx.strokeText(letter, half, yCenter);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createWingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(80, 128, 12, 128, 128, 140);
    grad.addColorStop(0, 'rgba(255,255,255,0.92)');
    grad.addColorStop(0.55, 'rgba(232,248,255,0.62)');
    grad.addColorStop(1, 'rgba(255,242,196,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(20, 128);
    ctx.quadraticCurveTo(120, 100, 228, 124);
    ctx.moveTo(80, 118);
    ctx.quadraticCurveTo(135, 75, 198, 86);
    ctx.moveTo(92, 130);
    ctx.quadraticCurveTo(140, 165, 200, 164);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWingGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.14, 0.28, 0.42, 0.34, 0.48, 0.14);
  shape.bezierCurveTo(0.52, -0.02, 0.28, -0.14, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 18);
  geo.computeBoundingBox();
  const bbox = geo.boundingBox;
  if (bbox) {
    const sx = bbox.max.x - bbox.min.x || 1;
    const sy = bbox.max.y - bbox.min.y || 1;
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) - bbox.min.x) / sx, (pos.getY(i) - bbox.min.y) / sy);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function shuffleList<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class LebahKataSceneController {
  private container: HTMLElement;
  private callbacks: LebahSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;

  private boardGroup: THREE.Group;
  private boardBack: THREE.Mesh;
  private bezelMesh: THREE.Mesh;
  private neonRimMesh: THREE.Mesh;
  private leftCyanEdgeMesh: THREE.Mesh;

  private beeGroup: THREE.Group;
  private wingL: THREE.Mesh;
  private wingR: THREE.Mesh;
  private wingSmallL: THREE.Mesh;
  private wingSmallR: THREE.Mesh;
  private beeHaloSprite: THREE.Sprite;

  private tileGeo: THREE.ExtrudeGeometry;
  private slotGeo: THREE.ExtrudeGeometry;
  private slotGlowGeo: THREE.ShapeGeometry;
  private tileGlowGeo: THREE.ShapeGeometry;
  private confettiGeo: THREE.BoxGeometry;
  private wingGeo: THREE.ShapeGeometry;

  private boardTex: THREE.CanvasTexture;
  private goldGlowTex: THREE.CanvasTexture;
  private cyanGlowTex: THREE.CanvasTexture;
  private sparkleTex: THREE.CanvasTexture;
  private wingTex: THREE.CanvasTexture;
  private tileSideMat: THREE.MeshStandardMaterial;
  private slotSideMat: THREE.MeshStandardMaterial;
  private maxAnisotropy: number;

  private sparklesPoints: THREE.Points;
  private sparkleStates: SparkleState[] = [];
  private beeTrailPoints: THREE.Points;
  private beeTrailStates: BeeTrailParticle[] = [];

  private slotObjects: LebahSlot[] = [];
  private tileObjects: LebahTile[] = [];
  private confettiParticles: ConfettiParticle[] = [];
  private draggingTile: LebahTile | null = null;
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = { x: 0, y: 0 };
  private pointerParallax = { x: 0, y: 0 };
  private boardRotTarget = { x: -0.14, y: 0 };
  private shakeTimer = 0;

  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private firstFrameReported = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: LebahSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x041415, 0.022);

    // Environment reflection prosedural (RoomEnvironment) untuk kilau bevel emas seperti thumbnail
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmremGenerator.dispose();

    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    this.camera.position.set(0, -0.5, 11.4);
    this.camera.lookAt(0, 0, 0);

    // Pencahayaan studio lembut merata — tanpa titik sorotan / spotlight
    this.scene.add(new THREE.HemisphereLight(0xc2dcd8, 0x0b1a1c, 0.78));

    const keyLight = new THREE.DirectionalLight(0xffebc2, 0.62);
    keyLight.position.set(4, 7, 12);
    this.scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xaad6dc, 0.34);
    fillLight.position.set(-7, -2, 10);
    this.scene.add(fillLight);

    // Tekstur prosedural papan, partikel, dan sayap
    this.boardTex = createBrushedBoardTexture(this.maxAnisotropy);
    this.goldGlowTex = createRadialGlowTexture(
      'rgba(255, 224, 115, 0.85)',
      'rgba(245, 174, 38, 0.28)',
      256
    );
    this.cyanGlowTex = createRadialGlowTexture(
      'rgba(78, 240, 255, 0.4)',
      'rgba(32, 180, 198, 0.1)',
      256
    );
    this.sparkleTex = createRadialGlowTexture(
      'rgba(255, 248, 200, 1)',
      'rgba(255, 204, 72, 0.42)',
      64
    );
    this.wingTex = createWingTexture();

    // Grup papan utama dengan kemiringan 3D halus seperti thumbnail
    this.boardGroup = new THREE.Group();
    this.boardGroup.visible = false;
    this.boardGroup.rotation.x = -0.14;
    this.scene.add(this.boardGroup);

    const boardBackGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(9.4, 5.5, 0.58), {
      depth: 0.34,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.05,
      bevelThickness: 0.05,
    });
    boardBackGeo.center();
    // Normalized UV untuk tekstur brushed metal
    boardBackGeo.computeBoundingBox();
    const bb = boardBackGeo.boundingBox;
    if (bb) {
      const sx = bb.max.x - bb.min.x || 1;
      const sy = bb.max.y - bb.min.y || 1;
      const pos = boardBackGeo.attributes.position;
      const uv = boardBackGeo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) - bb.min.x) / sx, (pos.getY(i) - bb.min.y) / sy);
      }
      uv.needsUpdate = true;
    }

    const boardFaceMat = new THREE.MeshStandardMaterial({
      map: this.boardTex,
      roughness: 0.88,
      metalness: 0.05,
      envMapIntensity: 0,
    });
    const boardSideMat = new THREE.MeshStandardMaterial({
      color: 0x0b2e33,
      roughness: 0.55,
      metalness: 0.35,
      envMapIntensity: 0.15,
    });
    this.boardBack = new THREE.Mesh(boardBackGeo, [boardFaceMat, boardSideMat]);
    this.boardBack.position.set(0, 0, -0.46);
    this.boardGroup.add(this.boardBack);

    // Bezel logam emas satin halus (tanpa pantulan silau)
    const bezelGeo = createRoundedRectRingGeometry(9.72, 5.82, 0.68, 9.38, 5.48, 0.56, 0.38);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xd19826,
      roughness: 0.4,
      metalness: 0.72,
      envMapIntensity: 0.22,
    });
    this.bezelMesh = new THREE.Mesh(bezelGeo, frameMat);
    this.bezelMesh.position.set(0, 0, -0.44);
    this.boardGroup.add(this.bezelMesh);

    // Garis tepi emas tipis halus di bibir depan papan
    const neonRimGeo = createRoundedRectRingGeometry(9.58, 5.68, 0.62, 9.48, 5.58, 0.58, 0.04);
    const neonRimMat = new THREE.MeshBasicMaterial({
      color: 0xe0ab3a,
      transparent: true,
      opacity: 0.62,
    });
    this.neonRimMesh = new THREE.Mesh(neonRimGeo, neonRimMat);
    this.neonRimMesh.position.set(0, 0, -0.23);
    this.boardGroup.add(this.neonRimMesh);

    // Left cyan strip disabled (menghindari sorotan cahaya di tepi papan)
    const leftCyanGeo = new THREE.BoxGeometry(0.06, 4.4, 0.24);
    const leftCyanMat = new THREE.MeshBasicMaterial({
      color: 0x44d8e8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.leftCyanEdgeMesh = new THREE.Mesh(leftCyanGeo, leftCyanMat);
    this.leftCyanEdgeMesh.visible = false;
    this.boardGroup.add(this.leftCyanEdgeMesh);

    // Geometri & material ubin heksagon tebal mengilap
    this.tileGeo = createHexGeometry(0.56, 0.28);
    this.slotGeo = createHexGeometry(0.58, 0.09);
    this.slotGlowGeo = createHexOutlineGeometry(0.55, 0.62);
    this.tileGlowGeo = createHexOutlineGeometry(0.55, 0.61);
    this.confettiGeo = new THREE.BoxGeometry(0.14, 0.14, 0.03);
    this.wingGeo = createWingGeometry();

    this.tileSideMat = new THREE.MeshStandardMaterial({
      color: 0xc98c1c,
      roughness: 0.36,
      metalness: 0.76,
      envMapIntensity: 0.24,
    });
    this.slotSideMat = new THREE.MeshStandardMaterial({
      color: 0x8f5e0c,
      roughness: 0.5,
      metalness: 0.62,
      envMapIntensity: 0.18,
    });

    // ------------------ MASKOT LEBAH CHIBI 3D (Mirip Thumbnail!) ------------------
    this.beeGroup = new THREE.Group();
    const beeYellowMat = new THREE.MeshStandardMaterial({
      color: 0xf2bd1f,
      roughness: 0.28,
      metalness: 0.08,
      emissive: 0x4a3000,
      emissiveIntensity: 0.14,
    });
    const beeStripeMat = new THREE.MeshStandardMaterial({
      color: 0x26160a,
      roughness: 0.42,
      metalness: 0.1,
    });
    const eyeDarkMat = new THREE.MeshStandardMaterial({
      color: 0x160d06,
      roughness: 0.08,
      metalness: 0.2,
    });
    const eyeHighlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const blushMat = new THREE.MeshBasicMaterial({
      color: 0xff7f6b,
      transparent: true,
      opacity: 0.58,
    });
    const beeWingMat = new THREE.MeshStandardMaterial({
      map: this.wingTex,
      color: 0xffffff,
      emissive: 0xfff5cc,
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 0.68,
      roughness: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Bee halo disabled (bersih tanpa lingkaran cahaya di belakang lebah)
    this.beeHaloSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.goldGlowTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    this.beeHaloSprite.visible = false;
    this.beeGroup.add(this.beeHaloSprite);

    // Tubuh chibi bulat montok
    const bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.38, 28, 24), beeYellowMat);
    bodyMesh.scale.set(1.18, 0.96, 0.98);
    this.beeGroup.add(bodyMesh);

    // Belang cokelat tua empuk melingkari badan belakang
    const stripe1 = new THREE.Mesh(new THREE.TorusGeometry(0.345, 0.056, 12, 32), beeStripeMat);
    stripe1.rotation.y = Math.PI / 2;
    stripe1.position.x = 0.04;
    stripe1.scale.set(0.95, 0.94, 1);
    const stripe2 = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.05, 12, 32), beeStripeMat);
    stripe2.rotation.y = Math.PI / 2;
    stripe2.position.x = 0.22;
    stripe2.scale.set(0.94, 0.92, 1);
    this.beeGroup.add(stripe1, stripe2);

    // Ekor mungil (stinger lucu tumpul)
    const tailMesh = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.14, 10), beeStripeMat);
    tailMesh.rotation.z = -Math.PI / 2;
    tailMesh.position.set(0.46, -0.02, 0);
    this.beeGroup.add(tailMesh);

    // Wajah menghadap ke depan-kiri (arah papan)
    const eyeGeo = new THREE.SphereGeometry(0.068, 16, 16);
    const eyeL = new THREE.Mesh(eyeGeo, eyeDarkMat);
    eyeL.position.set(-0.34, 0.05, 0.145);
    const eyeR = eyeL.clone();
    eyeR.position.z = -0.145;
    this.beeGroup.add(eyeL, eyeR);

    // Kilau mata ganda (kawaii sparkle)
    const glintBigGeo = new THREE.SphereGeometry(0.024, 10, 10);
    const glintSmGeo = new THREE.SphereGeometry(0.012, 8, 8);
    const gL1 = new THREE.Mesh(glintBigGeo, eyeHighlightMat);
    gL1.position.set(-0.395, 0.075, 0.16);
    const gL2 = new THREE.Mesh(glintSmGeo, eyeHighlightMat);
    gL2.position.set(-0.392, 0.032, 0.125);
    const gR1 = gL1.clone();
    gR1.position.z = -0.16;
    const gR2 = gL2.clone();
    gR2.position.z = -0.125;
    this.beeGroup.add(gL1, gL2, gR1, gR2);

    // Pipi merona imut
    const blushGeo = new THREE.SphereGeometry(0.05, 12, 10);
    const blushL = new THREE.Mesh(blushGeo, blushMat);
    blushL.scale.set(0.6, 0.65, 1);
    blushL.position.set(-0.34, -0.045, 0.22);
    const blushR = blushL.clone();
    blushR.position.z = -0.22;
    this.beeGroup.add(blushL, blushR);

    // Senyum manis melengkung
    const smileGeo = new THREE.TorusGeometry(0.062, 0.014, 8, 16, Math.PI * 0.85);
    const smileMesh = new THREE.Mesh(smileGeo, beeStripeMat);
    smileMesh.position.set(-0.425, -0.04, 0);
    smileMesh.rotation.y = -Math.PI / 2;
    smileMesh.rotation.z = Math.PI * 1.07;
    this.beeGroup.add(smileMesh);

    // Antena melengkung dengan bola kuning mengilap di ujung
    const antCurveL = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.24, 0.29, 0.1),
      new THREE.Vector3(-0.34, 0.46, 0.16),
      new THREE.Vector3(-0.44, 0.44, 0.2)
    );
    const antCurveR = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.24, 0.29, -0.1),
      new THREE.Vector3(-0.34, 0.46, -0.16),
      new THREE.Vector3(-0.44, 0.44, -0.2)
    );
    const antGeoL = new THREE.TubeGeometry(antCurveL, 12, 0.017, 8, false);
    const antGeoR = new THREE.TubeGeometry(antCurveR, 12, 0.017, 8, false);
    const bulbGeo = new THREE.SphereGeometry(0.042, 12, 12);
    const bulbL = new THREE.Mesh(bulbGeo, beeYellowMat);
    bulbL.position.set(-0.44, 0.44, 0.2);
    const bulbR = bulbL.clone();
    bulbR.position.z = -0.2;
    this.beeGroup.add(
      new THREE.Mesh(antGeoL, beeStripeMat),
      new THREE.Mesh(antGeoR, beeStripeMat),
      bulbL,
      bulbR
    );

    // Kaki mungil terlipat
    const footGeo = new THREE.SphereGeometry(0.048, 10, 10);
    const footL = new THREE.Mesh(footGeo, beeStripeMat);
    footL.position.set(-0.14, -0.34, 0.12);
    footL.scale.set(1.2, 0.7, 0.8);
    const footR = footL.clone();
    footR.position.z = -0.12;
    const footBL = footL.clone();
    footBL.position.set(0.08, -0.33, 0.14);
    const footBR = footBL.clone();
    footBR.position.z = -0.14;
    this.beeGroup.add(footL, footR, footBL, footBR);

    // Sepasang sayap utama teardrop bening + sepasang sayap kecil belakang
    this.wingL = new THREE.Mesh(this.wingGeo, beeWingMat);
    this.wingL.position.set(-0.02, 0.27, 0.12);
    this.wingL.rotation.set(-0.35, -0.35, 0.48);
    this.wingL.scale.set(1.25, 1.25, 1);

    this.wingR = new THREE.Mesh(this.wingGeo, beeWingMat);
    this.wingR.position.set(-0.02, 0.27, -0.12);
    this.wingR.rotation.set(0.35, 0.35, 0.48);
    this.wingR.scale.set(1.25, 1.25, 1);

    this.wingSmallL = new THREE.Mesh(this.wingGeo, beeWingMat);
    this.wingSmallL.position.set(0.08, 0.22, 0.15);
    this.wingSmallL.rotation.set(-0.25, -0.5, 0.1);
    this.wingSmallL.scale.set(0.76, 0.76, 1);

    this.wingSmallR = new THREE.Mesh(this.wingGeo, beeWingMat);
    this.wingSmallR.position.set(0.08, 0.22, -0.15);
    this.wingSmallR.rotation.set(0.25, 0.5, 0.1);
    this.wingSmallR.scale.set(0.76, 0.76, 1);

    this.beeGroup.add(this.wingL, this.wingR, this.wingSmallL, this.wingSmallR);

    this.beeGroup.position.set(4.55, 2.25, 1.15);
    this.beeGroup.rotation.y = 0.22;
    this.scene.add(this.beeGroup);

    // ------------------ DEBU EMAS MENGAMBANG (GOLDEN SPARKLES) ------------------
    const sparklePositions = new Float32Array(SPARKLE_COUNT * 3);
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const bx = (Math.random() - 0.5) * 14.5;
      const by = (Math.random() - 0.5) * 8.2;
      const bz = -1.8 + Math.random() * 4.0;
      sparklePositions[i * 3] = bx;
      sparklePositions[i * 3 + 1] = by;
      sparklePositions[i * 3 + 2] = bz;
      this.sparkleStates.push({
        baseX: bx,
        baseY: by,
        baseZ: bz,
        speed: 0.45 + Math.random() * 0.9,
        phase: Math.random() * Math.PI * 2,
        amp: 0.14 + Math.random() * 0.28,
      });
    }
    const sparkleGeo = new THREE.BufferGeometry();
    sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sparklePositions, 3));
    const sparkleMat = new THREE.PointsMaterial({
      map: this.sparkleTex,
      color: 0xf7d26a,
      size: 0.22,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparklesPoints = new THREE.Points(sparkleGeo, sparkleMat);
    this.scene.add(this.sparklesPoints);

    // Jejak kilau emas mengalir di belakang lebah
    const trailPositions = new Float32Array(BEE_TRAIL_COUNT * 3);
    for (let i = 0; i < BEE_TRAIL_COUNT; i++) {
      const life = Math.random();
      this.beeTrailStates.push({
        x: 4.9 + (Math.random() - 0.5) * 0.5,
        y: 2.1 + (Math.random() - 0.5) * 0.5,
        z: 1.0,
        vx: 0.18 + Math.random() * 0.25,
        vy: -0.25 - Math.random() * 0.35,
        life,
        maxLife: 0.9 + Math.random() * 0.7,
      });
      trailPositions[i * 3] = this.beeTrailStates[i].x;
      trailPositions[i * 3 + 1] = this.beeTrailStates[i].y;
      trailPositions[i * 3 + 2] = this.beeTrailStates[i].z;
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.PointsMaterial({
      map: this.sparkleTex,
      color: 0xf7d87c,
      size: 0.18,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.beeTrailPoints = new THREE.Points(trailGeo, trailMat);
    this.scene.add(this.beeTrailPoints);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    canvas.addEventListener('mousedown', this.onPointerDown);
    window.addEventListener('mousemove', this.onPointerMove);
    window.addEventListener('mouseup', this.onPointerUp);
    canvas.addEventListener('touchstart', this.onPointerDown, { passive: true });
    window.addEventListener('touchmove', this.onPointerMove, { passive: true });
    window.addEventListener('touchend', this.onPointerUp);
    window.addEventListener('resize', this.handleResize);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }

    this.handleResize();
    this.tick();
  }

  public setBoardVisible(visible: boolean): void {
    this.boardGroup.visible = visible;
  }

  public clearBoardObjects(): void {
    this.slotObjects.forEach((s) => {
      this.boardGroup.remove(s.mesh);
      const mats = Array.isArray(s.mesh.material) ? s.mesh.material : [s.mesh.material];
      mats.forEach((m) => {
        if (m !== this.slotSideMat && m !== this.tileSideMat) {
          if (m instanceof THREE.MeshStandardMaterial && m.map) m.map.dispose();
          m.dispose();
        }
      });
      s.glowMat.dispose();
      s.underGlowSprite.material.dispose();
    });

    this.tileObjects.forEach((t) => {
      this.boardGroup.remove(t.mesh);
      if (t.faceMat.map) t.faceMat.map.dispose();
      t.faceMat.dispose();
      t.glowMat.dispose();
      t.underGlowSprite.material.dispose();
    });

    this.slotObjects = [];
    this.tileObjects = [];
    this.draggingTile = null;
  }

  private getSpacingForLength(len: number): number {
    if (len <= 5) return 1.4;
    if (len <= 7) return 1.25;
    return 1.09;
  }

  private getRowPositions(len: number, yPos: number): THREE.Vector3[] {
    const spacing = this.getSpacingForLength(len);
    const startX = -((len - 1) * spacing) / 2;
    const positions: THREE.Vector3[] = [];
    for (let i = 0; i < len; i++) {
      positions.push(new THREE.Vector3(startX + i * spacing, yPos, 0));
    }
    return positions;
  }

  public setupRoundTiles(word: string, forcedScrambled?: string[] | null): void {
    this.clearBoardObjects();
    const letters = word.split('');
    let scrambled = forcedScrambled ? [...forcedScrambled] : shuffleList(letters);
    if (!forcedScrambled && scrambled.join('') === word && letters.length > 1) {
      scrambled = shuffleList(letters);
    }

    const scale = letters.length <= 6 ? 1.0 : letters.length <= 8 ? 0.88 : 0.78;
    const slotPosList = this.getRowPositions(letters.length, 1.32);
    const trayPosList = this.getRowPositions(letters.length, -1.25);

    const neededWidth = Math.max(
      8.5,
      letters.length * this.getSpacingForLength(letters.length) + 1.9
    );
    const scaleX = neededWidth / 9.4;
    this.boardBack.scale.x = scaleX;
    this.bezelMesh.scale.x = scaleX;
    this.neonRimMesh.scale.x = scaleX;
    this.leftCyanEdgeMesh.position.x = -4.87 * scaleX;

    // Baris slot kosong di atas
    slotPosList.forEach((pos, idx) => {
      const faceTex = createTileTexture('', 'slot', this.maxAnisotropy);
      const faceMat = new THREE.MeshStandardMaterial({
        map: faceTex,
        roughness: 0.45,
        metalness: 0.35,
      });
      const mesh = new THREE.Mesh(this.slotGeo, [faceMat, this.slotSideMat]);
      mesh.position.set(pos.x, pos.y, -0.18);
      mesh.scale.setScalar(scale);

      const glowMat = new THREE.MeshBasicMaterial({
        color: 0xf5cb62,
        transparent: true,
        opacity: 0.32,
        side: THREE.DoubleSide,
      });
      const glowRing = new THREE.Mesh(this.slotGlowGeo, glowMat);
      glowRing.position.z = 0.095;
      mesh.add(glowRing);

      const underGlowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.goldGlowTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      underGlowSprite.visible = false;
      mesh.add(underGlowSprite);

      this.boardGroup.add(mesh);
      this.slotObjects.push({
        index: idx,
        mesh,
        glowMat,
        underGlowSprite,
        homePos: pos.clone(),
        tile: null,
      });
    });

    // Baris ubin huruf acak di bawah — selang-seling Emerald & Emas Matang
    scrambled.forEach((char, idx) => {
      const style: 'emerald' | 'gold' = idx % 2 === 0 ? 'emerald' : 'gold';
      const faceTex = createTileTexture(char, style, this.maxAnisotropy);
      const faceMat = new THREE.MeshStandardMaterial({
        map: faceTex,
        roughness: style === 'gold' ? 0.56 : 0.62,
        metalness: style === 'gold' ? 0.22 : 0.1,
        envMapIntensity: 0.12,
      });
      const mesh = new THREE.Mesh(this.tileGeo, [faceMat, this.tileSideMat]);
      mesh.position.set(trayPosList[idx].x, trayPosList[idx].y, 0.12);
      mesh.scale.setScalar(scale);

      const glowMat = new THREE.MeshBasicMaterial({
        color: 0xe6a82e,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
      });
      const glowRing = new THREE.Mesh(this.tileGlowGeo, glowMat);
      glowRing.position.z = 0.185;
      mesh.add(glowRing);

      const underGlowSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.goldGlowTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      underGlowSprite.visible = false;
      mesh.add(underGlowSprite);

      this.boardGroup.add(mesh);
      const tile: LebahTile = {
        id: idx,
        letter: char,
        style,
        mesh,
        faceMat,
        glowMat,
        underGlowSprite,
        homePos: trayPosList[idx].clone(),
        targetPos: trayPosList[idx].clone(),
        slotIndex: -1,
        locked: false,
      };
      mesh.userData = { tile };
      this.tileObjects.push(tile);
    });
  }

  public placeTileInSlot(tile: LebahTile, slotIdx: number): void {
    const slot = this.slotObjects[slotIdx];
    if (!slot || tile.locked) return;

    if (tile.slotIndex !== -1) {
      this.slotObjects[tile.slotIndex].tile = null;
    }
    if (slot.tile && slot.tile !== tile) {
      const old = slot.tile;
      if (old.locked) return;
      old.slotIndex = -1;
      old.targetPos.set(old.homePos.x, old.homePos.y, 0.12);
    }

    slot.tile = tile;
    tile.slotIndex = slotIdx;
    tile.targetPos.set(slot.homePos.x, slot.homePos.y, 0.16);
    this.callbacks.onPlace();

    if (this.slotObjects.every((s) => s.tile !== null)) {
      const guess = this.slotObjects.map((s) => s.tile?.letter ?? '').join('');
      this.callbacks.onWordFilled(guess);
    }
  }

  public returnTileToTray(tile: LebahTile): void {
    if (tile.locked) return;
    if (tile.slotIndex !== -1) {
      this.slotObjects[tile.slotIndex].tile = null;
      tile.slotIndex = -1;
    }
    tile.targetPos.set(tile.homePos.x, tile.homePos.y, 0.12);
    this.callbacks.onRemove();
  }

  public useHint(targetWord: string): string | null {
    for (let i = 0; i < targetWord.length; i++) {
      const slot = this.slotObjects[i];
      const needed = targetWord[i];
      if (slot && slot.tile && slot.tile.letter === needed && slot.tile.locked) continue;

      const candidate = this.tileObjects.find(
        (t) => !t.locked && t.letter === needed && t.slotIndex !== i
      );
      if (candidate && slot) {
        if (slot.tile && !slot.tile.locked) {
          this.returnTileToTray(slot.tile);
        }
        this.placeTileInSlot(candidate, i);
        candidate.locked = true;
        if (candidate.faceMat.map) candidate.faceMat.map.dispose();
        candidate.faceMat.map = createTileTexture(
          candidate.letter,
          'hint',
          this.maxAnisotropy
        );
        candidate.faceMat.emissive.setHex(0x4a2f02);
        candidate.faceMat.emissiveIntensity = 0.18;
        candidate.faceMat.needsUpdate = true;
        return needed;
      }
    }
    return null;
  }

  public shuffleTrayTiles(): void {
    const trayTiles = this.tileObjects.filter((t) => t.slotIndex === -1);
    if (trayTiles.length <= 1) return;
    const positions = shuffleList(trayTiles.map((t) => t.homePos.clone()));
    trayTiles.forEach((t, idx) => {
      t.homePos.copy(positions[idx]);
      t.targetPos.set(t.homePos.x, t.homePos.y, 0.12);
    });
  }

  public clearAnswer(): void {
    this.tileObjects.forEach((t) => {
      if (!t.locked && t.slotIndex !== -1) {
        this.slotObjects[t.slotIndex].tile = null;
        t.slotIndex = -1;
        t.targetPos.set(t.homePos.x, t.homePos.y, 0.12);
      }
    });
  }

  public handleKeyInput(key: string): void {
    const upper = key.toUpperCase();
    if (upper === 'BACKSPACE') {
      for (let i = this.slotObjects.length - 1; i >= 0; i--) {
        const tile = this.slotObjects[i].tile;
        if (tile && !tile.locked) {
          this.returnTileToTray(tile);
          break;
        }
      }
    } else if (/^[A-Z]$/.test(upper)) {
      const emptySlot = this.slotObjects.find((s) => !s.tile);
      if (!emptySlot) return;
      const candidate = this.tileObjects.find(
        (t) => !t.locked && t.slotIndex === -1 && t.letter === upper
      );
      if (candidate) this.placeTileInSlot(candidate, emptySlot.index);
    }
  }

  public triggerShake(): void {
    this.shakeTimer = 0.42;
  }

  public spawnConfetti(): void {
    for (let i = 0; i < 54; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        roughness: 0.22,
        metalness: 0.65,
        emissive: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        emissiveIntensity: 0.22,
      });
      const mesh = new THREE.Mesh(this.confettiGeo, mat);
      mesh.position.set(
        (Math.random() - 0.5) * 2.8,
        0.9 + Math.random() * 0.7,
        0.9
      );
      this.scene.add(mesh);
      this.confettiParticles.push({
        mesh,
        vx: (Math.random() - 0.5) * 0.26,
        vy: 0.13 + Math.random() * 0.19,
        vz: (Math.random() - 0.5) * 0.14,
        rx: (Math.random() - 0.5) * 0.28,
        ry: (Math.random() - 0.5) * 0.28,
        life: 1.0,
      });
    }
  }

  private syncDragPlaneToBoard(): void {
    this.boardGroup.getWorldQuaternion(_boardWorldQuat);
    _planeNormal.set(0, 0, 1).applyQuaternion(_boardWorldQuat).normalize();
    _planePoint.set(0, 0, 0.35).applyMatrix4(this.boardGroup.matrixWorld);
    _dragPlane.setFromNormalAndCoplanarPoint(_planeNormal, _planePoint);
  }

  private updatePointer(e: MouseEvent | TouchEvent): { x: number; y: number } {
    const rect = this.renderer.domElement.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;
    if ('touches' in e && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else if ('changedTouches' in e && e.changedTouches.length > 0) {
      clientX = e.changedTouches[0].clientX;
      clientY = e.changedTouches[0].clientY;
    } else if ('clientX' in e) {
      clientX = e.clientX;
      clientY = e.clientY;
    }
    _pointer.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _pointer.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.pointerParallax.x = _pointer.x;
    this.pointerParallax.y = _pointer.y;
    return { x: clientX, y: clientY };
  }

  private onPointerDown = (e: MouseEvent | TouchEvent): void => {
    if (!this.callbacks.canInteract()) return;
    const p = this.updatePointer(e);
    this.pointerDownPos = p;
    this.boardGroup.updateMatrixWorld();
    this.raycaster.setFromCamera(_pointer, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.tileObjects.map((t) => t.mesh),
      false
    );
    if (hits.length > 0) {
      const tile = hits[0].object.userData.tile as LebahTile | undefined;
      if (tile && !tile.locked) {
        this.draggingTile = tile;
        this.syncDragPlaneToBoard();
        if (this.raycaster.ray.intersectPlane(_dragPlane, _intersectWorld)) {
          _intersectLocal.copy(_intersectWorld);
          this.boardGroup.worldToLocal(_intersectLocal);
          _dragOffsetLocal.copy(tile.mesh.position).sub(_intersectLocal);
        } else {
          _dragOffsetLocal.set(0, 0, 0);
        }
        tile.mesh.position.z = 0.62;
      }
    }
  };

  private onPointerMove = (e: MouseEvent | TouchEvent): void => {
    this.updatePointer(e);
    if (!this.draggingTile) return;
    this.syncDragPlaneToBoard();
    this.raycaster.setFromCamera(_pointer, this.camera);
    if (this.raycaster.ray.intersectPlane(_dragPlane, _intersectWorld)) {
      _intersectLocal.copy(_intersectWorld);
      this.boardGroup.worldToLocal(_intersectLocal);
      this.draggingTile.mesh.position.x = _intersectLocal.x + _dragOffsetLocal.x;
      this.draggingTile.mesh.position.y = _intersectLocal.y + _dragOffsetLocal.y;
      this.draggingTile.mesh.position.z = 0.62;
    }
  };

  private onPointerUp = (e: MouseEvent | TouchEvent): void => {
    if (!this.draggingTile) return;
    const tile = this.draggingTile;
    this.draggingTile = null;

    let clientX = 0;
    let clientY = 0;
    if ('changedTouches' in e && e.changedTouches.length > 0) {
      clientX = e.changedTouches[0].clientX;
      clientY = e.changedTouches[0].clientY;
    } else if ('clientX' in e) {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const distMoved = Math.hypot(
      clientX - this.pointerDownPos.x,
      clientY - this.pointerDownPos.y
    );

    if (distMoved < 10) {
      if (tile.slotIndex !== -1) {
        this.returnTileToTray(tile);
      } else {
        const emptySlot = this.slotObjects.find((s) => !s.tile);
        if (emptySlot) this.placeTileInSlot(tile, emptySlot.index);
      }
      return;
    }

    let bestSlot: LebahSlot | null = null;
    let bestDist = 0.98;
    this.slotObjects.forEach((s) => {
      const d = Math.hypot(
        tile.mesh.position.x - s.homePos.x,
        tile.mesh.position.y - s.homePos.y
      );
      if (d < bestDist) {
        bestDist = d;
        bestSlot = s;
      }
    });

    if (bestSlot) this.placeTileInSlot(tile, (bestSlot as LebahSlot).index);
    else this.returnTileToTray(tile);
  };

  public handleResize = (): void => {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);

    if (this.camera.aspect < 0.72) this.camera.position.z = 18.6;
    else if (this.camera.aspect < 1.0) this.camera.position.z = 15.2;
    else if (this.camera.aspect < 1.35) this.camera.position.z = 13.0;
    else this.camera.position.z = 11.4;
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;
    const dampAlpha = 1 - Math.exp(-14 * dt);
    const rotDamp = 1 - Math.exp(-4.5 * dt);

    // Kemiringan 3D papan halus dengan parallax pointer (rata sebentar saat drag agar makin mantap)
    if (this.draggingTile) {
      this.boardRotTarget.x = -0.1;
      this.boardRotTarget.y = 0;
    } else {
      this.boardRotTarget.x = -0.15 + this.pointerParallax.y * 0.045;
      this.boardRotTarget.y = this.pointerParallax.x * 0.065;
    }
    this.boardGroup.rotation.x += (this.boardRotTarget.x - this.boardGroup.rotation.x) * rotDamp;
    this.boardGroup.rotation.y += (this.boardRotTarget.y - this.boardGroup.rotation.y) * rotDamp;

    this.tileObjects.forEach((t, i) => {
      if (this.draggingTile !== t) {
        t.mesh.position.lerp(t.targetPos, dampAlpha);
        t.mesh.position.y += Math.sin(elapsed * 2.2 + i * 0.7) * 0.0024;
        t.mesh.rotation.x = Math.sin(elapsed * 1.45 + i * 0.65) * 0.055;
        t.mesh.rotation.y = Math.cos(elapsed * 1.25 + i * 0.85) * 0.065;
      } else {
        t.mesh.rotation.x *= 0.85;
        t.mesh.rotation.y *= 0.85;
      }
      t.glowMat.opacity = t.locked ? 0.56 : 0.18;
      if (!t.locked) {
        t.faceMat.emissiveIntensity = 0.08;
      }
    });

    this.slotObjects.forEach((s) => {
      s.glowMat.opacity = s.tile ? 0.44 : 0.2;
    });

    if (this.shakeTimer > 0) {
      this.shakeTimer -= dt;
      const mag =
        Math.sin(this.shakeTimer * 55) * 0.16 * Math.max(0, this.shakeTimer / 0.42);
      this.boardGroup.position.x = mag;
    } else {
      this.boardGroup.position.x = 0;
    }

    // Animasi lebah chibi mengambang & mengepak cepat
    const beeBaseX = 4.45 + Math.sin(elapsed * 0.85) * 0.45;
    const beeBaseY = 2.18 + Math.cos(elapsed * 1.35) * 0.26;
    this.beeGroup.position.x = beeBaseX;
    this.beeGroup.position.y = beeBaseY;
    this.beeGroup.rotation.z = Math.sin(elapsed * 1.35) * 0.08;
    this.beeGroup.rotation.y = 0.22 + Math.cos(elapsed * 0.85) * 0.1;

    const flap = Math.sin(elapsed * 36) * 0.46;
    this.wingL.rotation.x = -0.35 + flap;
    this.wingR.rotation.x = 0.35 - flap;
    this.wingSmallL.rotation.x = -0.25 + flap * 0.85;
    this.wingSmallR.rotation.x = 0.25 - flap * 0.85;

    const beeHaloMat = this.beeHaloSprite.material as THREE.SpriteMaterial;
    beeHaloMat.opacity = 0;

    // Update floating golden sparkles
    const spPos = this.sparklesPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const st = this.sparkleStates[i];
      spPos.setXYZ(
        i,
        st.baseX + Math.sin(elapsed * st.speed + st.phase) * st.amp,
        st.baseY + Math.cos(elapsed * st.speed * 0.8 + st.phase) * (st.amp * 1.2),
        st.baseZ
      );
    }
    spPos.needsUpdate = true;

    // Update swirling bee golden trail
    const trPos = this.beeTrailPoints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < BEE_TRAIL_COUNT; i++) {
      const tr = this.beeTrailStates[i];
      tr.life += dt;
      if (tr.life >= tr.maxLife) {
        tr.life = 0;
        tr.x = beeBaseX + 0.38 + (Math.random() - 0.5) * 0.24;
        tr.y = beeBaseY - 0.12 + (Math.random() - 0.5) * 0.22;
        tr.z = 1.0 + (Math.random() - 0.5) * 0.2;
        tr.vx = 0.22 + Math.random() * 0.3;
        tr.vy = -0.26 - Math.random() * 0.38;
      } else {
        tr.x += tr.vx * dt + Math.sin(elapsed * 4 + i) * 0.008;
        tr.y += tr.vy * dt;
      }
      trPos.setXYZ(i, tr.x, tr.y, tr.z);
    }
    trPos.needsUpdate = true;

    // Konfeti jawaban benar
    for (let i = this.confettiParticles.length - 1; i >= 0; i--) {
      const p = this.confettiParticles[i];
      p.mesh.position.x += p.vx;
      p.mesh.position.y += p.vy;
      p.mesh.position.z += p.vz;
      p.vy -= 0.008;
      p.mesh.rotation.x += p.rx;
      p.mesh.rotation.y += p.ry;
      p.life -= dt * 0.75;
      p.mesh.scale.setScalar(Math.max(0.01, p.life));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.confettiParticles.splice(i, 1);
      }
    }

    this.renderer.render(this.scene, this.camera);
    if (!this.firstFrameReported) {
      this.firstFrameReported = true;
      this.callbacks.onFirstFrame?.();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.onPointerDown);
    window.removeEventListener('mousemove', this.onPointerMove);
    window.removeEventListener('mouseup', this.onPointerUp);
    canvas.removeEventListener('touchstart', this.onPointerDown);
    window.removeEventListener('touchmove', this.onPointerMove);
    window.removeEventListener('touchend', this.onPointerUp);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver?.disconnect();

    this.clearBoardObjects();
    this.confettiParticles.forEach((p) => {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    });
    this.confettiParticles = [];

    this.tileGeo.dispose();
    this.slotGeo.dispose();
    this.slotGlowGeo.dispose();
    this.tileGlowGeo.dispose();
    this.confettiGeo.dispose();
    this.wingGeo.dispose();

    this.tileSideMat.dispose();
    this.slotSideMat.dispose();

    this.boardBack.geometry.dispose();
    const bbMats = Array.isArray(this.boardBack.material)
      ? this.boardBack.material
      : [this.boardBack.material];
    bbMats.forEach((m) => m.dispose());

    this.bezelMesh.geometry.dispose();
    (this.bezelMesh.material as THREE.Material).dispose();
    this.neonRimMesh.geometry.dispose();
    (this.neonRimMesh.material as THREE.Material).dispose();
    this.leftCyanEdgeMesh.geometry.dispose();
    (this.leftCyanEdgeMesh.material as THREE.Material).dispose();

    this.sparklesPoints.geometry.dispose();
    (this.sparklesPoints.material as THREE.Material).dispose();
    this.beeTrailPoints.geometry.dispose();
    (this.beeTrailPoints.material as THREE.Material).dispose();
    this.beeHaloSprite.material.dispose();

    this.boardTex.dispose();
    this.goldGlowTex.dispose();
    this.cyanGlowTex.dispose();
    this.sparkleTex.dispose();
    this.wingTex.dispose();
    this.envRT.dispose();

    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}

import * as THREE from 'three';

export type DinoColorKey = 'green' | 'blue' | 'red' | 'purple' | 'orange';
export type DinoCostumeKey = 'classic' | 'crown' | 'school' | 'explorer' | 'wizard';
export type DinoCameraMode = 'side' | 'behind' | 'cinematic';
export type DinoGameMode = 'SOLO' | 'TEACHER' | 'STUDENT';
export type DinoTrackStyle = 'bricks' | 'desert' | 'grass' | 'asphalt';
export type DinoBgTheme = 'mountain' | 'desert' | 'housing';
export type DinoTimePhase = 'pagi' | 'siang' | 'sore' | 'malam';

export interface DinoPalette {
  main: number;
  belly: number;
  label: string;
  swatchClass: string;
}

export const DINO_PALETTES: Record<DinoColorKey, DinoPalette> = {
  green: { main: 0x268a46, belly: 0x8cc63f, label: 'Hijau', swatchClass: 'bg-green-600' },
  blue: { main: 0x2563eb, belly: 0x60a5fa, label: 'Biru', swatchClass: 'bg-blue-600' },
  red: { main: 0xdc2626, belly: 0xfca5a5, label: 'Merah', swatchClass: 'bg-red-600' },
  purple: { main: 0x7c3aed, belly: 0xc4b5fd, label: 'Ungu', swatchClass: 'bg-purple-600' },
  orange: { main: 0xea580c, belly: 0xfdba74, label: 'Oranye', swatchClass: 'bg-orange-500' },
};

export const DINO_COSTUME_OPTIONS: Array<{ value: DinoCostumeKey; label: string }> = [
  { value: 'classic', label: 'Dino Klasik' },
  { value: 'crown', label: 'Dino Raja (Mahkota)' },
  { value: 'school', label: 'Seragam Sekolah' },
  { value: 'explorer', label: 'Petualang (Helm)' },
  { value: 'wizard', label: 'Penyihir (Topi)' },
];

export const TRACK_LABELS: Record<DinoTrackStyle, string> = {
  bricks: 'Bricks',
  desert: 'Gurun',
  grass: 'Rumput',
  asphalt: 'Aspal',
};

export const BG_LABELS: Record<DinoBgTheme, string> = {
  mountain: 'Pegunungan',
  desert: 'Gurun Pasir',
  housing: 'Perumahan',
};

export const TIME_PHASE_LABELS: Record<DinoTimePhase, string> = {
  pagi: 'Pagi',
  siang: 'Siang',
  sore: 'Sore',
  malam: 'Malam',
};

export interface DinoLeaderboardEntry {
  name: string;
  score: number;
  colorKey: DinoColorKey;
}

export interface DinoSceneCallbacks {
  onScoreUpdate: (score: number) => void;
  onTimePhaseChange: (phase: DinoTimePhase) => void;
  onThemeChange: (track: DinoTrackStyle, bg: DinoBgTheme) => void;
  onLeaderboardUpdate: (entries: DinoLeaderboardEntry[]) => void;
  onQuizTrigger: () => void;
  onJump: () => void;
  onGameOver: (finalScore: number, quizzesCorrect: number, quizzesAttempted: number, durationSec: number) => void;
  onFirstFrame?: () => void;
}

interface ObstacleEntry {
  group: THREE.Group;
  type: 'cactus' | 'bird';
  width: number;
  height: number;
  bottom: number;
  wingL?: THREE.Mesh;
  wingR?: THREE.Mesh;
  flapPhase: number;
}

interface DebrisParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
}

interface AiDinoEntry {
  name: string;
  colorKey: DinoColorKey;
  mesh: THREE.Group;
  zOffset: number;
  y: number;
  vy: number;
  runPhase: number;
  score: number;
}

interface DinoRigRefs {
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  tailGroup: THREE.Group;
}

type SimState = 'MENU' | 'PLAYING' | 'QUIZ' | 'DESTROYED' | 'GAMEOVER';

const COLORS = {
  cactus: 0x16a34a,
  bird: 0xe11d48,
  yellow: 0xfacc15,
  white: 0xf8fafc,
  dark: 0x0f172a,
};

const COSTUME_LIST: DinoCostumeKey[] = ['classic', 'crown', 'school', 'explorer', 'wizard'];
const TRACK_STYLES: DinoTrackStyle[] = ['bricks', 'desert', 'grass', 'asphalt'];
const BG_THEMES: DinoBgTheme[] = ['mountain', 'desert', 'housing'];
const COLOR_KEYS: DinoColorKey[] = ['green', 'blue', 'red', 'purple', 'orange'];
const AI_NAMES = ['Budi', 'Siti', 'Andi', 'Rina', 'Dito'];

const CAMERA_PRESETS: Record<DinoCameraMode, { pos: THREE.Vector3; look: THREE.Vector3 }> = {
  side: { pos: new THREE.Vector3(0, 4.2, 16.5), look: new THREE.Vector3(0, 2.0, 0) },
  behind: { pos: new THREE.Vector3(-12.5, 5.2, 0.0), look: new THREE.Vector3(4.0, 2.0, 0) },
  cinematic: { pos: new THREE.Vector3(-9.5, 6.2, 14.5), look: new THREE.Vector3(2.2, 1.8, 0) },
};

const GRAVITY = -42;
const JUMP_FORCE = 16.5;

// Reusable math objects to avoid per-frame GC allocation
const _targetSkyColor = new THREE.Color();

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

function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}

export class DinoBricksSceneController {
  private container: HTMLElement;
  private callbacks: DinoSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private resizeObserver: ResizeObserver | null = null;
  private dirLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private sunMesh!: THREE.Mesh;
  private moonMesh!: THREE.Mesh;
  private starGroup!: THREE.Group;

  private dinoGroup!: THREE.Group;
  private dinoRig!: DinoRigRefs;

  private groundTiles: THREE.Group[] = [];
  private bgGroups: Record<DinoBgTheme, THREE.Group[]> = {
    mountain: [],
    desert: [],
    housing: [],
  };
  private clouds: THREE.Group[] = [];
  private obstacles: ObstacleEntry[] = [];
  private debrisParticles: DebrisParticle[] = [];
  private aiDinos: AiDinoEntry[] = [];

  private simState: SimState = 'MENU';
  private gameMode: DinoGameMode = 'SOLO';
  private cameraMode: DinoCameraMode = 'cinematic';
  private currentColor: DinoColorKey = 'green';
  private currentCostume: DinoCostumeKey = 'classic';
  private currentTrack: DinoTrackStyle = 'bricks';
  private currentBg: DinoBgTheme = 'mountain';
  private currentTimePhase: DinoTimePhase = 'siang';

  private score = 0;
  private lastReportedScore = -1;
  private speed = 13.5;
  private spawnTimer = 1.4;
  private themeScoreMark = 0;
  private timeOfDay = 0.28;
  private gameOverDelay = 0;
  private activeObstacle: ObstacleEntry | null = null;
  private leaderboardTimer = 0;
  private runElapsedSec = 0;
  private quizzesCorrect = 0;
  private quizzesAttempted = 0;

  // Physics
  private dinoY = 0.05;
  private velocityY = 0;
  private isGrounded = true;
  private isDucking = false;
  private runCycle = 0;

  private frameId: number | null = null;
  private isRafHandle = false;
  private lastTimestamp = 0;
  private disposed = false;
  private firstFrameReported = false;

  constructor(container: HTMLElement, callbacks: DinoSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7dd3fc);
    this.scene.fog = new THREE.Fog(0x7dd3fc, 22, 65);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    this.camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 150);
    this.camera.position.copy(CAMERA_PRESETS.cinematic.pos);
    this.camera.lookAt(CAMERA_PRESETS.cinematic.look);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 0.9);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffffff, 1.15);
    this.dirLight.position.set(14, 24, 16);
    if (!this.isSoftwareGl) {
      this.dirLight.castShadow = true;
      this.dirLight.shadow.mapSize.width = 1024;
      this.dirLight.shadow.mapSize.height = 1024;
      this.dirLight.shadow.camera.near = 2;
      this.dirLight.shadow.camera.far = 70;
      const d = 18;
      this.dirLight.shadow.camera.left = -d;
      this.dirLight.shadow.camera.right = d;
      this.dirLight.shadow.camera.top = d;
      this.dirLight.shadow.camera.bottom = -d;
    }
    this.scene.add(this.dirLight);

    this.buildGround();
    this.buildBackgrounds();
    this.buildSkyAndClouds();
    this.buildPlayerDino();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(container);
    }
    window.addEventListener('resize', this.handleResize);

    this.lastTimestamp = performance.now();
    this.scheduleNextTick();
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = Math.max(this.container.clientWidth, 320);
    const height = Math.max(this.container.clientHeight, 240);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private makeBrick(
    w: number,
    h: number,
    d: number,
    color: number,
    roughness = 0.35,
    isMainColor = false,
    isBellyColor = false
  ): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.06 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !this.isSoftwareGl;
    mesh.receiveShadow = !this.isSoftwareGl;
    mesh.userData.isMainColor = isMainColor;
    mesh.userData.isBellyColor = isBellyColor;
    return mesh;
  }

  private makeStud(color: number, isMainColor = false): THREE.Mesh {
    const geo = new THREE.CylinderGeometry(0.16, 0.16, 0.14, 10);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.05 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.isMainColor = isMainColor;
    return mesh;
  }

  private buildDinoModel(colorKey: DinoColorKey): { group: THREE.Group; rig: DinoRigRefs } {
    const pal = DINO_PALETTES[colorKey];
    const root = new THREE.Group();

    // Badan Utama
    const body = this.makeBrick(2.1, 1.9, 1.7, pal.main, 0.35, true);
    body.position.set(0, 2.0, 0);
    root.add(body);

    // Perut warna terang
    const belly = this.makeBrick(0.45, 1.5, 1.35, pal.belly, 0.4, false, true);
    belly.position.set(0.95, 1.85, 0);
    root.add(belly);

    // Duri kuning di punggung
    [
      [-0.8, 3.05],
      [-0.25, 3.05],
      [0.3, 3.05],
    ].forEach(([x, y]) => {
      const spine = this.makeBrick(0.32, 0.38, 0.38, COLORS.yellow, 0.3);
      spine.position.set(x, y, 0);
      root.add(spine);
    });

    // Grup Kepala
    const head = new THREE.Group();
    head.position.set(0.85, 3.35, 0);
    const cranium = this.makeBrick(1.9, 1.4, 1.6, pal.main, 0.35, true);
    cranium.position.set(0.25, 0.5, 0);
    head.add(cranium);

    const snout = this.makeBrick(1.2, 0.72, 1.48, pal.main, 0.35, true);
    snout.position.set(1.45, 0.38, 0);
    head.add(snout);

    // Gigi atas
    [-0.45, 0, 0.45].forEach((z) => {
      const tooth = this.makeBrick(0.22, 0.22, 0.22, COLORS.white, 0.2);
      tooth.position.set(1.72, -0.04, z);
      head.add(tooth);
    });

    // Stud di atas kepala
    [-0.3, 0.3].forEach((z) => {
      const st = this.makeStud(pal.main, true);
      st.position.set(0.25, 1.26, z);
      head.add(st);
    });

    // Duri kuning di kepala
    const hSpine = this.makeBrick(0.34, 0.42, 0.36, COLORS.yellow, 0.3);
    hSpine.position.set(-0.55, 1.22, 0);
    head.add(hSpine);

    // Mata Kiri & Kanan
    [-0.82, 0.82].forEach((z) => {
      const eyeWhite = new THREE.Mesh(
        new THREE.CylinderGeometry(0.27, 0.27, 0.12, 12),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 })
      );
      eyeWhite.rotation.x = Math.PI / 2;
      eyeWhite.position.set(0.55, 0.72, z);
      head.add(eyeWhite);

      const pupil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.14, 0.14, 12),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 })
      );
      pupil.rotation.x = Math.PI / 2;
      pupil.position.set(0.62, 0.72, z > 0 ? z + 0.02 : z - 0.02);
      head.add(pupil);
    });

    // Rahang bawah
    const jaw = new THREE.Group();
    jaw.position.set(0.65, -0.05, 0);
    const jawBlock = this.makeBrick(1.35, 0.36, 1.38, pal.belly, 0.35, false, true);
    jawBlock.position.set(0.55, -0.18, 0);
    jaw.add(jawBlock);
    head.add(jaw);
    root.add(head);

    // Lengan kecil
    const makeArm = (zSign: number) => {
      const g = new THREE.Group();
      g.position.set(0.85, 2.0, zSign * 1.02);
      const arm = this.makeBrick(0.85, 0.38, 0.38, pal.main, 0.35, true);
      arm.position.set(0.32, -0.12, 0);
      g.add(arm);
      return g;
    };
    const armL = makeArm(1);
    const armR = makeArm(-1);
    root.add(armL, armR);

    // Kaki besar
    const makeLeg = (zSign: number) => {
      const g = new THREE.Group();
      g.position.set(-0.15, 1.1, zSign * 0.96);
      const thigh = this.makeBrick(0.95, 0.95, 0.56, pal.main, 0.35, true);
      thigh.position.set(0, -0.32, 0);
      const foot = this.makeBrick(1.25, 0.42, 0.72, pal.main, 0.35, true);
      foot.position.set(0.28, -0.92, 0);
      const claw = this.makeBrick(0.32, 0.25, 0.62, pal.belly, 0.35, false, true);
      claw.position.set(0.88, -0.98, 0);
      g.add(thigh, foot, claw);
      return g;
    };
    const legL = makeLeg(1);
    const legR = makeLeg(-1);
    root.add(legL, legR);

    // Ekor
    const tail = new THREE.Group();
    tail.position.set(-1.1, 1.65, 0);
    const t1 = this.makeBrick(1.35, 0.75, 0.95, pal.main, 0.35, true);
    t1.position.set(-0.62, 0, 0);
    const t2 = this.makeBrick(0.95, 0.48, 0.62, pal.main, 0.35, true);
    t2.position.set(-1.55, 0.12, 0);
    const ts = this.makeBrick(0.3, 0.32, 0.32, COLORS.yellow, 0.3);
    ts.position.set(-0.8, 0.5, 0);
    tail.add(t1, t2, ts);
    root.add(tail);

    const rig: DinoRigRefs = {
      headGroup: head,
      jawGroup: jaw,
      armL,
      armR,
      legL,
      legR,
      tailGroup: tail,
    };
    return { group: root, rig };
  }

  private buildPlayerDino(): void {
    const built = this.buildDinoModel(this.currentColor);
    this.dinoGroup = built.group;
    this.dinoRig = built.rig;
    this.dinoGroup.position.set(-4.0, 0.05, 0);
    this.dinoGroup.scale.set(0.68, 0.68, 0.68);
    this.scene.add(this.dinoGroup);
    this.applyCostumeToDino(this.dinoGroup, this.dinoRig.headGroup, this.currentCostume);
  }

  private applyCostumeToDino(
    targetDino: THREE.Group,
    headRef: THREE.Group,
    costume: DinoCostumeKey
  ): void {
    const oldAcc: THREE.Object3D[] = [];
    targetDino.traverse((obj) => {
      if (obj.userData?.isCostumeAccessory) oldAcc.push(obj);
    });
    oldAcc.forEach((obj) => {
      obj.parent?.remove(obj);
      disposeObject3D(obj);
    });

    if (costume === 'crown') {
      const crown = new THREE.Group();
      crown.userData.isCostumeAccessory = true;
      const band = this.makeBrick(1.4, 0.35, 1.35, 0xfbbf24, 0.2);
      band.position.set(0.25, 1.3, 0);
      crown.add(band);
      [-0.45, 0, 0.45].forEach((z) => {
        const tip = this.makeBrick(0.28, 0.42, 0.28, 0xf59e0b, 0.2);
        tip.position.set(0.25, 1.62, z);
        crown.add(tip);
      });
      const gem = this.makeBrick(0.22, 0.22, 0.2, 0xef4444, 0.15);
      gem.position.set(0.95, 1.32, 0);
      crown.add(gem);
      headRef.add(crown);
    } else if (costume === 'school') {
      const accBody = new THREE.Group();
      accBody.userData.isCostumeAccessory = true;
      const collar = this.makeBrick(0.55, 0.26, 1.4, 0xffffff, 0.5);
      collar.position.set(0.96, 2.75, 0);
      const tie = this.makeBrick(0.18, 0.85, 0.28, 0xdc2626, 0.4);
      tie.position.set(1.22, 2.3, 0);
      const bag = this.makeBrick(0.75, 1.15, 1.1, 0x2563eb, 0.6);
      bag.position.set(-1.15, 2.25, 0);
      accBody.add(collar, tie, bag);
      targetDino.add(accBody);

      const cap = new THREE.Group();
      cap.userData.isCostumeAccessory = true;
      const capBase = this.makeBrick(1.75, 0.38, 1.55, 0xdc2626, 0.5);
      capBase.position.set(0.25, 1.28, 0);
      const visor = this.makeBrick(0.9, 0.16, 1.4, 0xb91c1c, 0.5);
      visor.position.set(1.15, 1.14, 0);
      cap.add(capBase, visor);
      headRef.add(cap);
    } else if (costume === 'explorer') {
      const exp = new THREE.Group();
      exp.userData.isCostumeAccessory = true;
      const brim = this.makeBrick(2.1, 0.18, 2.1, 0xa16207, 0.7);
      brim.position.set(0.28, 1.22, 0);
      const dome = this.makeBrick(1.35, 0.58, 1.35, 0xca8a04, 0.65);
      dome.position.set(0.28, 1.55, 0);
      const goggles = this.makeBrick(0.32, 0.32, 1.75, 0x1e293b, 0.2);
      goggles.position.set(0.68, 0.68, 0);
      exp.add(brim, dome, goggles);
      headRef.add(exp);
    } else if (costume === 'wizard') {
      const wiz = new THREE.Group();
      wiz.userData.isCostumeAccessory = true;
      const brim = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 1.4, 0.14, 14),
        new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.6 })
      );
      brim.position.set(0.25, 1.24, 0);
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.85, 1.75, 12),
        new THREE.MeshStandardMaterial({ color: 0x6d28d9, roughness: 0.5 })
      );
      cone.position.set(0.25, 2.12, 0);
      const starBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.86, 0.9, 0.2, 12),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25 })
      );
      starBand.position.set(0.25, 1.38, 0);
      wiz.add(brim, cone, starBand);
      headRef.add(wiz);
    }
  }

  private buildGround(): void {
    this.groundTiles.forEach((tile) => {
      this.scene.remove(tile);
      disposeObject3D(tile);
    });
    this.groundTiles = [];

    for (let i = -2; i <= 4; i++) {
      const tile = this.createGroundTile(this.currentTrack);
      tile.position.set(i * 14, -0.5, 0);
      this.scene.add(tile);
      this.groundTiles.push(tile);
    }
  }

  private createGroundTile(style: DinoTrackStyle): THREE.Group {
    const g = new THREE.Group();
    const width = 14;
    const depth = 16;

    if (style === 'asphalt') {
      const road = new THREE.Mesh(
        new THREE.BoxGeometry(width, 1, depth),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 })
      );
      road.receiveShadow = !this.isSoftwareGl;
      g.add(road);

      for (let x = -5; x <= 5; x += 4.5) {
        const dash = new THREE.Mesh(
          new THREE.BoxGeometry(2.2, 0.05, 0.25),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })
        );
        dash.position.set(x, 0.51, 0);
        g.add(dash);
      }

      [-5.5, 5.5].forEach((z) => {
        const edge = new THREE.Mesh(
          new THREE.BoxGeometry(width, 0.06, 0.22),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 })
        );
        edge.position.set(0, 0.51, z);
        g.add(edge);
        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(width, 0.25, 2.2),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 })
        );
        curb.position.set(0, 0.55, z > 0 ? z + 1.3 : z - 1.3);
        g.add(curb);
      });
    } else {
      const baseColor =
        style === 'desert' ? 0xd9b382 : style === 'grass' ? 0x4ade80 : 0x22c55e;
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(width, 1, depth),
        new THREE.MeshStandardMaterial({
          color: baseColor,
          roughness: style === 'bricks' ? 0.35 : 0.88,
        })
      );
      slab.receiveShadow = !this.isSoftwareGl;
      g.add(slab);

      if (style === 'bricks') {
        const studGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.1, 8);
        const studMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.35 });
        for (let x = -6; x <= 6; x += 2) {
          for (let z = -6; z <= 6; z += 2) {
            const s = new THREE.Mesh(studGeo, studMat);
            s.position.set(x, 0.53, z);
            g.add(s);
          }
        }
      } else {
        for (let i = 0; i < 4; i++) {
          const zPos = (Math.random() < 0.5 ? -1 : 1) * (4.8 + Math.random() * 2.2);
          const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.32 + Math.random() * 0.22, 0),
            new THREE.MeshStandardMaterial({
              color: style === 'desert' ? 0xb58958 : 0x15803d,
              roughness: 0.9,
            })
          );
          rock.position.set((Math.random() - 0.5) * 12, 0.55, zPos);
          g.add(rock);
        }
      }
    }

    return g;
  }

  private makeBgBrick(
    w: number,
    h: number,
    d: number,
    color: number,
    roughness = 0.42
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.05 })
    );
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return mesh;
  }

  private makeBgStud(color: number, radius = 0.2, height = 0.14): THREE.Mesh {
    return new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, 8),
      new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.05 })
    );
  }

  private buildBrickMountain(variant: number): THREE.Group {
    const m = new THREE.Group();
    const layerCount = 7 + (variant % 3); // 7..9 tingkat brick
    const layerH = 1.05;
    const baseW = 7.4 + (variant % 4) * 1.15;
    const baseD = 5.4 + (variant % 3) * 0.9;

    const rockPalette =
      variant % 2 === 0
        ? [0x334155, 0x475569, 0x64748b]
        : [0x3f4f63, 0x52657c, 0x6b7f96];
    const mossPalette = [0x15803d, 0x16a34a, 0x22c55e];
    const snowPalette = [0xf8fafc, 0xe2e8f0];
    const snowStartLayer = Math.max(4, layerCount - 3);

    let prevW = baseW;
    let prevD = baseD;

    for (let layer = 0; layer < layerCount; layer++) {
      const t = layer / (layerCount - 1);
      const shrink = 1 - t * 0.78;
      const w = Math.max(1.5, baseW * shrink);
      const d = Math.max(1.3, baseD * shrink);
      const y = layer * layerH + layerH / 2 - 0.8;
      const isSnow = layer >= snowStartLayer;
      const isBase = layer === 0;

      // Bagi tiap tingkat menjadi 2–3 brick kecil bersebelahan agar terlihat susunan balok
      const segs = layer < 3 ? 3 : layer < layerCount - 2 ? 2 : 1;
      const segW = w / segs;
      for (let s = 0; s < segs; s++) {
        const brickColor = isSnow
          ? snowPalette[(layer + s) % snowPalette.length]
          : isBase && s !== 1
            ? mossPalette[(variant + s) % mossPalette.length]
            : rockPalette[(layer + s + variant) % rockPalette.length];

        const piece = this.makeBgBrick(
          segW - 0.05,
          layerH - 0.04,
          d - (s % 2) * 0.14,
          brickColor,
          isSnow ? 0.36 : 0.48
        );
        const offsetX = (s - (segs - 1) / 2) * segW;
        piece.position.set(offsetX, y, (s % 2) * 0.06);
        m.add(piece);
      }

      // Aksen brick kecil menempel di sisi tingkat tengah agar siluet tidak kaku
      if (layer > 0 && layer < layerCount - 2) {
        const sideSign = (layer + variant) % 2 === 0 ? 1 : -1;
        const nubColor = isSnow
          ? snowPalette[0]
          : rockPalette[(layer + 1) % rockPalette.length];
        const nub = this.makeBgBrick(1.05, layerH - 0.06, d * 0.48, nubColor, 0.44);
        nub.position.set(sideSign * (w / 2 + 0.34), y, (layer % 2 === 0 ? 0.32 : -0.25));
        m.add(nub);

        const nubStud = this.makeBgStud(nubColor, 0.19, 0.14);
        nubStud.position.set(nub.position.x, y + layerH / 2 + 0.05, nub.position.z);
        m.add(nubStud);
      }

      // Stud kecil di bahu tangga tingkat sebelumnya
      if (layer > 0 && prevW - w > 0.7) {
        const studColor = isSnow
          ? snowPalette[1]
          : rockPalette[(layer + variant) % rockPalette.length];
        [-1, 1].forEach((side) => {
          const sx = side * (w / 2 + (prevW - w) / 4);
          const stud = this.makeBgStud(studColor, 0.18, 0.13);
          stud.position.set(sx, y - layerH / 2 + 0.05, prevD * 0.18);
          m.add(stud);
        });
      }

      prevW = w;
      prevD = d;
    }

    // Stud puncak salju
    const topY = layerCount * layerH - 0.8;
    const peakStudL = this.makeBgStud(snowPalette[0], 0.22, 0.16);
    peakStudL.position.set(-0.34, topY + 0.06, 0);
    const peakStudR = this.makeBgStud(snowPalette[0], 0.22, 0.16);
    peakStudR.position.set(0.34, topY + 0.06, 0);
    m.add(peakStudL, peakStudR);

    return m;
  }

  private buildBrickHouse(variant: number): THREE.Group {
    const hGroup = new THREE.Group();

    const wallPairs: Array<[number, number]> = [
      [0xfef08a, 0xfde047], // Kuning
      [0xbfdbfe, 0x93c5fd], // Biru
      [0xfecaca, 0xfca5a5], // Merah muda
      [0xfed7aa, 0xfdba74], // Oranye muda
      [0xe9d5ff, 0xd8b4fe], // Ungu pastel
    ];
    const roofPairs: Array<[number, number]> = [
      [0xdc2626, 0xb91c1c], // Merah bata
      [0x0284c7, 0x0369a1], // Biru genteng
      [0xea580c, 0xc2410c], // Terakota
      [0x7c3aed, 0x6d28d9], // Ungu tua
    ];

    const [wallA, wallB] = wallPairs[variant % wallPairs.length];
    const [roofA, roofB] = roofPairs[variant % roofPairs.length];

    const houseW = 3.2 + (variant % 3) * 0.45;
    const houseD = 2.75;
    const courses = 4 + (variant % 2); // 4..5 lapis brick dinding
    const courseH = 0.62;
    const wallTopY = courses * courseH;

    // Baseplate hijau kecil di bawah rumah
    const baseplate = this.makeBgBrick(houseW + 1.0, 0.22, houseD + 0.9, 0x22c55e, 0.38);
    baseplate.position.set(0, 0.04, 0);
    hGroup.add(baseplate);

    // Dinding dari susunan brick kecil (baris selang-seling agar sambungan brick jelas)
    for (let row = 0; row < courses; row++) {
      const y = 0.15 + row * courseH + courseH / 2;
      const isOffsetRow = row % 2 === 1;
      const bricksPerRow = isOffsetRow ? 4 : 3;
      const brickW = houseW / bricksPerRow;

      for (let col = 0; col < bricksPerRow; col++) {
        const brickColor = (row + col) % 2 === 0 ? wallA : wallB;
        const b = this.makeBgBrick(
          brickW - 0.04,
          courseH - 0.04,
          houseD - ((col + row) % 2) * 0.03,
          brickColor,
          0.38
        );
        const offsetX = (col - (bricksPerRow - 1) / 2) * brickW;
        b.position.set(offsetX, y, 0);
        hGroup.add(b);
      }
    }

    // Pintu brick & gagang emas
    const door = this.makeBgBrick(0.76, 1.18, 0.14, 0x78350f, 0.48);
    door.position.set(-houseW * 0.22, 0.15 + 0.59, houseD / 2 + 0.05);
    const doorKnob = this.makeBgStud(0xfacc15, 0.07, 0.08);
    doorKnob.rotation.x = Math.PI / 2;
    doorKnob.position.set(-houseW * 0.22 + 0.22, 0.15 + 0.56, houseD / 2 + 0.14);
    hGroup.add(door, doorKnob);

    // Jendela brick (bingkai putih + kaca biru muda)
    const winX = houseW * 0.22;
    const winY = 0.15 + courseH * 1.9;
    const winFrame = this.makeBgBrick(0.92, 0.88, 0.12, 0xffffff, 0.35);
    winFrame.position.set(winX, winY, houseD / 2 + 0.04);
    const winGlass = this.makeBgBrick(0.68, 0.64, 0.14, 0x38bdf8, 0.2);
    winGlass.position.set(winX, winY, houseD / 2 + 0.06);
    const winCrossV = this.makeBgBrick(0.08, 0.68, 0.16, 0xffffff, 0.35);
    winCrossV.position.set(winX, winY, houseD / 2 + 0.07);
    const winCrossH = this.makeBgBrick(0.72, 0.08, 0.16, 0xffffff, 0.35);
    winCrossH.position.set(winX, winY, houseD / 2 + 0.07);
    hGroup.add(winFrame, winGlass, winCrossV, winCrossH);

    // Jendela kecil atas (jika rumah 2 lantai)
    if (courses >= 5) {
      const topWinFrame = this.makeBgBrick(0.76, 0.56, 0.12, 0xffffff, 0.35);
      topWinFrame.position.set(-houseW * 0.22, 0.15 + courseH * 3.8, houseD / 2 + 0.04);
      const topWinGlass = this.makeBgBrick(0.56, 0.38, 0.14, 0x38bdf8, 0.2);
      topWinGlass.position.set(-houseW * 0.22, 0.15 + courseH * 3.8, houseD / 2 + 0.06);
      hGroup.add(topWinFrame, topWinGlass);
    }

    // Atap brick bertingkat (stepped LEGO gable roof)
    const roofTiers = 5;
    const roofStepH = 0.4;
    const roofStartY = 0.15 + wallTopY;
    for (let t = 0; t < roofTiers; t++) {
      const w = houseW + 0.56 - t * 0.72;
      const d = houseD + 0.46 - t * 0.36;
      const y = roofStartY + t * roofStepH + roofStepH / 2;
      const segs = Math.max(1, 3 - Math.floor(t / 2));
      const segW = w / segs;

      for (let s = 0; s < segs; s++) {
        const brick = this.makeBgBrick(
          segW - 0.04,
          roofStepH - 0.03,
          d,
          (t + s) % 2 === 0 ? roofA : roofB,
          0.35
        );
        brick.position.set((s - (segs - 1) / 2) * segW, y, 0);
        hGroup.add(brick);
      }

      // Stud kecil di tepi anak tangga atap
      if (t < roofTiers - 1) {
        [-1, 1].forEach((side) => {
          const st = this.makeBgStud(roofA, 0.13, 0.1);
          st.position.set(side * (w / 2 - 0.22), y + roofStepH / 2 + 0.04, d * 0.25);
          hGroup.add(st);
        });
      }
    }

    // Stud puncak atap
    const ridgeY = roofStartY + roofTiers * roofStepH;
    [-0.36, 0.36].forEach((x) => {
      const ridgeStud = this.makeBgStud(roofA, 0.14, 0.12);
      ridgeStud.position.set(x, ridgeY + 0.05, 0);
      hGroup.add(ridgeStud);
    });

    // Cerobong asap brick kecil
    const chim = this.makeBgBrick(0.55, 0.95, 0.55, 0x94a3b8, 0.45);
    chim.position.set(houseW * 0.28, roofStartY + 1.15, -0.35);
    const chimCap = this.makeBgBrick(0.68, 0.18, 0.68, 0x64748b, 0.42);
    chimCap.position.set(houseW * 0.28, roofStartY + 1.66, -0.35);
    hGroup.add(chim, chimCap);

    // Semak brick kecil di samping rumah
    const bushSide = variant % 2 === 0 ? 1 : -1;
    const bush = this.makeBgBrick(0.62, 0.46, 0.62, 0x16a34a, 0.4);
    bush.position.set(bushSide * (houseW / 2 + 0.28), 0.38, houseD * 0.28);
    const bushStud = this.makeBgStud(0xfacc15, 0.12, 0.1);
    bushStud.position.set(bush.position.x, 0.66, bush.position.z);
    hGroup.add(bush, bushStud);

    return hGroup;
  }

  private buildBackgrounds(): void {
    // Pegunungan Brick Bertingkat
    for (let i = 0; i < 10; i++) {
      const m = this.buildBrickMountain(i);
      m.position.set(-30 + i * 11, 0, -20 - Math.random() * 14);
      this.scene.add(m);
      this.bgGroups.mountain.push(m);
    }

    // Gurun Pasir (Piramida & Bukit Pasir)
    for (let i = 0; i < 8; i++) {
      const d = new THREE.Group();
      const h = 5 + Math.random() * 6;
      const pyr = new THREE.Mesh(
        new THREE.ConeGeometry(4 + Math.random() * 3, h, 4),
        new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.92 })
      );
      pyr.rotation.y = Math.PI / 4;
      pyr.position.y = h / 2 - 1;
      d.add(pyr);
      d.position.set(-28 + i * 12, 0, -22 - Math.random() * 10);
      d.visible = false;
      this.scene.add(d);
      this.bgGroups.desert.push(d);
    }

    // Perumahan Brick Warna-Warni
    for (let i = 0; i < 12; i++) {
      const hGroup = this.buildBrickHouse(i);
      hGroup.position.set(-28 + i * 8, 0, -14 - Math.random() * 8);
      hGroup.visible = false;
      this.scene.add(hGroup);
      this.bgGroups.housing.push(hGroup);
    }
  }

  private buildSkyAndClouds(): void {
    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    this.scene.add(this.sunMesh);

    this.moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.5, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
    );
    this.scene.add(this.moonMesh);

    this.starGroup = new THREE.Group();
    const starGeo = new THREE.SphereGeometry(0.14, 6, 6);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 45; i++) {
      const s = new THREE.Mesh(starGeo, starMat);
      s.position.set(
        (Math.random() - 0.5) * 90,
        12 + Math.random() * 24,
        -30 - Math.random() * 15
      );
      this.starGroup.add(s);
    }
    this.scene.add(this.starGroup);

    for (let i = 0; i < 6; i++) {
      const cg = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
      for (let j = 0; j < 3; j++) {
        const puff = new THREE.Mesh(
          new THREE.BoxGeometry(1.8 + Math.random(), 0.9, 1.2),
          mat
        );
        puff.position.set(j * 1.1, j === 1 ? 0.35 : 0, 0);
        cg.add(puff);
      }
      cg.position.set(-25 + i * 14, 9 + Math.random() * 5, -14 - Math.random() * 8);
      this.scene.add(cg);
      this.clouds.push(cg);
    }
  }

  private randomizeEnvironment(): void {
    this.currentTrack = TRACK_STYLES[Math.floor(Math.random() * TRACK_STYLES.length)];
    this.currentBg = BG_THEMES[Math.floor(Math.random() * BG_THEMES.length)];
    this.buildGround();
    BG_THEMES.forEach((key) => {
      this.bgGroups[key].forEach((obj) => {
        obj.visible = key === this.currentBg;
      });
    });
    this.callbacks.onThemeChange(this.currentTrack, this.currentBg);
  }

  private updateTimeOfDay(dt: number): void {
    this.timeOfDay = (this.timeOfDay + dt * 0.014) % 1;
    const angle = this.timeOfDay * Math.PI * 2;
    const sunY = Math.sin(angle) * 24;
    const sunX = Math.cos(angle) * 32;

    this.sunMesh.position.set(sunX, sunY, -28);
    this.moonMesh.position.set(-sunX, -sunY, -28);

    let skyHex = 0x7dd3fc;
    let phase: DinoTimePhase = 'siang';
    if (this.timeOfDay < 0.15) {
      skyHex = 0xfed7aa;
      phase = 'pagi';
      this.dirLight.intensity = 0.85;
    } else if (this.timeOfDay < 0.45) {
      skyHex = 0x7dd3fc;
      phase = 'siang';
      this.dirLight.intensity = 1.15;
    } else if (this.timeOfDay < 0.62) {
      skyHex = 0xfb923c;
      phase = 'sore';
      this.dirLight.intensity = 0.78;
    } else {
      skyHex = 0x0f172a;
      phase = 'malam';
      this.dirLight.intensity = 0.35;
    }

    _targetSkyColor.setHex(skyHex);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(_targetSkyColor, 0.04);
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.copy(this.scene.background);
      }
    }
    this.starGroup.visible = this.timeOfDay >= 0.6;

    if (phase !== this.currentTimePhase) {
      this.currentTimePhase = phase;
      this.callbacks.onTimePhaseChange(phase);
    }
  }

  private createCactusObstacle(xPos: number, zPos: number): ObstacleEntry {
    const g = new THREE.Group();
    const stem = this.makeBrick(0.7, 1.85, 0.7, COLORS.cactus, 0.65);
    stem.position.y = 0.92;
    const armL = this.makeBrick(0.45, 0.85, 0.5, COLORS.cactus, 0.65);
    armL.position.set(0, 1.15, 0.55);
    const armR = this.makeBrick(0.45, 0.75, 0.5, COLORS.cactus, 0.65);
    armR.position.set(0, 0.95, -0.55);
    g.add(stem, armL, armR);
    g.position.set(xPos, 0, zPos);
    this.scene.add(g);
    return {
      group: g,
      type: 'cactus',
      width: 0.9,
      height: 1.85,
      bottom: 0,
      flapPhase: 0,
    };
  }

  private createBirdObstacle(xPos: number, zPos: number): ObstacleEntry {
    const g = new THREE.Group();
    const body = this.makeBrick(1.3, 0.55, 0.7, COLORS.bird);
    const beak = this.makeBrick(0.45, 0.25, 0.35, COLORS.yellow);
    beak.position.set(-0.8, 0, 0);
    const wingL = this.makeBrick(0.65, 0.16, 1.2, 0xfb7185);
    wingL.position.set(0, 0.15, 0.8);
    const wingR = this.makeBrick(0.65, 0.16, 1.2, 0xfb7185);
    wingR.position.set(0, 0.15, -0.8);
    g.add(body, beak, wingL, wingR);
    const flyY = Math.random() < 0.5 ? 2.1 : 3.2;
    g.position.set(xPos, flyY, zPos);
    this.scene.add(g);
    return {
      group: g,
      type: 'bird',
      width: 1.2,
      height: 0.7,
      bottom: flyY - 0.35,
      wingL,
      wingR,
      flapPhase: Math.random() * 6,
    };
  }

  private clearObstacles(): void {
    this.obstacles.forEach((obs) => {
      this.scene.remove(obs.group);
      disposeObject3D(obs.group);
    });
    this.obstacles = [];
    this.activeObstacle = null;
  }

  private clearDebris(): void {
    this.debrisParticles.forEach((p) => {
      this.scene.remove(p.mesh);
      disposeObject3D(p.mesh);
    });
    this.debrisParticles = [];
  }

  private clearAiDinos(): void {
    this.aiDinos.forEach((ai) => {
      this.scene.remove(ai.mesh);
      disposeObject3D(ai.mesh);
    });
    this.aiDinos = [];
  }

  private spawnTeacherPlayers(count: number): void {
    this.clearAiDinos();
    const startZ = -((count - 1) * 2.2) / 2;
    for (let i = 0; i < count; i++) {
      const cKey = COLOR_KEYS[i % COLOR_KEYS.length];
      const built = this.buildDinoModel(cKey);
      this.applyCostumeToDino(
        built.group,
        built.rig.headGroup,
        COSTUME_LIST[i % COSTUME_LIST.length]
      );
      const zPos = startZ + i * 2.2;
      built.group.position.set(-4.0, 0.05, zPos);
      built.group.scale.set(0.62, 0.62, 0.62);
      built.group.userData.rig = built.rig;
      this.scene.add(built.group);
      this.aiDinos.push({
        name: AI_NAMES[i] || `Pemain ${i + 1}`,
        colorKey: cKey,
        mesh: built.group,
        zOffset: zPos,
        y: 0.05,
        vy: 0,
        runPhase: Math.random() * 6,
        score: Math.floor(Math.random() * 10),
      });
    }
    this.emitLeaderboard();
  }

  private emitLeaderboard(): void {
    const sorted = [...this.aiDinos]
      .sort((a, b) => b.score - a.score)
      .map((a) => ({
        name: a.name,
        score: Math.floor(a.score),
        colorKey: a.colorKey,
      }));
    this.callbacks.onLeaderboardUpdate(sorted);
  }

  private shatterDino(): void {
    this.dinoGroup.visible = false;
    const pal = DINO_PALETTES[this.currentColor];
    const pieceColors = [pal.main, pal.belly, COLORS.yellow, COLORS.white];

    for (let i = 0; i < 28; i++) {
      const sz = 0.28 + Math.random() * 0.42;
      const brick = this.makeBrick(sz, sz * 0.7, sz, pieceColors[i % pieceColors.length], 0.35);
      brick.position.set(
        this.dinoGroup.position.x + (Math.random() - 0.5) * 1.4,
        this.dinoGroup.position.y + 0.6 + Math.random() * 1.8,
        this.dinoGroup.position.z + (Math.random() - 0.5) * 1.2
      );
      this.scene.add(brick);
      this.debrisParticles.push({
        mesh: brick,
        vx: (Math.random() - 0.5) * 10,
        vy: 5 + Math.random() * 9,
        vz: (Math.random() - 0.5) * 10,
        rx: (Math.random() - 0.5) * 10,
        ry: (Math.random() - 0.5) * 10,
      });
    }
  }

  /* --------------------------- Public API --------------------------- */

  public startRun(mode: DinoGameMode, teacherPlayerCount = 5): void {
    this.gameMode = mode;
    this.score = 0;
    this.lastReportedScore = 0;
    this.themeScoreMark = 0;
    this.speed = 13.5;
    this.spawnTimer = 1.4;
    this.dinoY = 0.05;
    this.velocityY = 0;
    this.isGrounded = true;
    this.isDucking = false;
    this.runElapsedSec = 0;
    this.quizzesCorrect = 0;
    this.quizzesAttempted = 0;
    this.leaderboardTimer = 0;

    this.clearDebris();
    this.clearAiDinos();
    this.clearObstacles();
    this.randomizeEnvironment();

    if (mode === 'TEACHER') {
      this.dinoGroup.visible = false;
      this.spawnTeacherPlayers(Math.max(2, Math.min(5, teacherPlayerCount)));
    } else {
      this.dinoGroup.visible = true;
      this.dinoGroup.position.set(-4.0, 0.05, 0);
      this.dinoGroup.scale.set(0.68, 0.68, 0.68);
    }

    this.setCameraMode('cinematic');
    this.simState = 'PLAYING';
    this.callbacks.onScoreUpdate(0);
  }

  public returnToMenu(): void {
    this.clearAiDinos();
    this.clearDebris();
    this.clearObstacles();
    this.dinoGroup.visible = true;
    this.dinoGroup.position.set(-4.0, 0.05, 0);
    this.dinoGroup.scale.set(0.68, 0.68, 0.68);
    this.isDucking = false;
    this.dinoY = 0.05;
    this.velocityY = 0;
    this.isGrounded = true;
    this.simState = 'MENU';
  }

  public setCameraMode(mode: DinoCameraMode): void {
    this.cameraMode = mode;
  }

  public setDinoColor(colorKey: DinoColorKey): void {
    this.currentColor = colorKey;
    const pal = DINO_PALETTES[colorKey];
    this.dinoGroup.traverse((c) => {
      if (c instanceof THREE.Mesh && c.material instanceof THREE.MeshStandardMaterial) {
        if (c.userData.isMainColor) c.material.color.setHex(pal.main);
        if (c.userData.isBellyColor) c.material.color.setHex(pal.belly);
      }
    });
  }

  public setDinoCostume(costume: DinoCostumeKey): void {
    this.currentCostume = costume;
    this.applyCostumeToDino(this.dinoGroup, this.dinoRig.headGroup, costume);
  }

  public triggerJump(): void {
    if (this.simState !== 'PLAYING' || this.gameMode === 'TEACHER') return;
    if (this.isGrounded) {
      this.velocityY = JUMP_FORCE;
      this.isGrounded = false;
      this.callbacks.onJump();
    }
  }

  public setDucking(ducking: boolean): void {
    this.isDucking = ducking;
  }

  public resolveQuizAnswer(isCorrect: boolean): void {
    this.quizzesAttempted++;
    if (isCorrect) {
      this.quizzesCorrect++;
      if (this.activeObstacle) {
        this.scene.remove(this.activeObstacle.group);
        disposeObject3D(this.activeObstacle.group);
        this.obstacles = this.obstacles.filter((o) => o !== this.activeObstacle);
        this.activeObstacle = null;
      }
      this.simState = 'PLAYING';
    } else {
      this.shatterDino();
      this.simState = 'DESTROYED';
      this.gameOverDelay = 1.6;
    }
  }

  /* --------------------------- Render Loop --------------------------- */

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.isRafHandle = false;
      this.afterDraw(this.tick);
    } else {
      this.isRafHandle = true;
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  }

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
        this.frameId = window.setTimeout(cb, 70);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(Math.max((now - this.lastTimestamp) / 1000, 0.001), 0.05);
    this.lastTimestamp = now;

    // Transisi kamera halus
    const targetCam = CAMERA_PRESETS[this.cameraMode];
    this.camera.position.lerp(targetCam.pos, 0.08);
    this.camera.lookAt(targetCam.look);

    if (this.simState === 'MENU') {
      this.runCycle += dt * 4;
      this.dinoGroup.position.y = 0.05 + Math.sin(this.runCycle) * 0.06;
      this.dinoRig.tailGroup.rotation.y = Math.sin(this.runCycle) * 0.14;
      this.dinoRig.jawGroup.rotation.z = Math.sin(this.runCycle * 0.7) * 0.05;
      this.updateTimeOfDay(dt * 0.3);
    } else if (this.simState === 'PLAYING') {
      this.runElapsedSec += dt;
      this.score += dt * (this.speed * 0.8);
      const intScore = Math.floor(this.score);
      if (intScore !== this.lastReportedScore) {
        this.lastReportedScore = intScore;
        this.callbacks.onScoreUpdate(intScore);
      }
      this.speed = Math.min(26, 13.5 + intScore * 0.015);

      if (intScore - this.themeScoreMark >= 160) {
        this.themeScoreMark = intScore;
        this.randomizeEnvironment();
      }

      this.updateTimeOfDay(dt);

      // Gerakkan lintasan
      this.groundTiles.forEach((tile) => {
        tile.position.x -= this.speed * dt;
        if (tile.position.x < -28) {
          tile.position.x += this.groundTiles.length * 14;
        }
      });

      // Parallax background & awan
      this.bgGroups[this.currentBg].forEach((obj) => {
        obj.position.x -= this.speed * 0.22 * dt;
        if (obj.position.x < -38) obj.position.x += 92;
      });
      this.clouds.forEach((c) => {
        c.position.x -= this.speed * 0.12 * dt;
        if (c.position.x < -32) c.position.x += 84;
      });

      // Update Karakter
      if (this.gameMode === 'TEACHER') {
        this.aiDinos.forEach((ai) => {
          ai.runPhase += dt * (this.speed * 0.9);
          ai.score += dt * (this.speed * 0.75 + Math.random() * 2);
          const nearObs = this.obstacles.find(
            (o) =>
              Math.abs(o.group.position.z - ai.zOffset) < 1.1 &&
              o.group.position.x > -3.5 &&
              o.group.position.x < 1.0
          );
          if (nearObs && ai.y <= 0.06) {
            ai.vy = 14.5 + Math.random() * 2;
          }
          ai.vy += GRAVITY * dt;
          ai.y += ai.vy * dt;
          if (ai.y <= 0.05) {
            ai.y = 0.05;
            ai.vy = 0;
          }
          ai.mesh.position.y = ai.y;
          const rig = ai.mesh.userData.rig as DinoRigRefs | undefined;
          if (rig) {
            rig.legL.rotation.z = Math.sin(ai.runPhase) * 0.55;
            rig.legR.rotation.z = -Math.sin(ai.runPhase) * 0.55;
            rig.tailGroup.rotation.y = Math.sin(ai.runPhase * 0.5) * 0.14;
          }
        });

        this.leaderboardTimer += dt;
        if (this.leaderboardTimer >= 0.25) {
          this.leaderboardTimer = 0;
          this.emitLeaderboard();
        }
      } else {
        if (!this.isGrounded) {
          this.velocityY += GRAVITY * dt;
          this.dinoY += this.velocityY * dt;
          if (this.dinoY <= 0.05) {
            this.dinoY = 0.05;
            this.velocityY = 0;
            this.isGrounded = true;
          }
        }
        this.dinoGroup.position.y = this.dinoY;
        const targetScaleY = this.isDucking && this.isGrounded ? 0.44 : 0.68;
        this.dinoGroup.scale.y += (targetScaleY - this.dinoGroup.scale.y) * 0.25;

        this.runCycle += dt * (this.speed * 0.95);
        this.dinoRig.legL.rotation.z = this.isGrounded ? Math.sin(this.runCycle) * 0.55 : 0.3;
        this.dinoRig.legR.rotation.z = this.isGrounded ? -Math.sin(this.runCycle) * 0.55 : -0.3;
        this.dinoRig.armL.rotation.z = Math.cos(this.runCycle) * 0.25;
        this.dinoRig.armR.rotation.z = -Math.cos(this.runCycle) * 0.25;
        this.dinoRig.tailGroup.rotation.y = Math.sin(this.runCycle * 0.5) * 0.15;
      }

      // Spawn Rintangan
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const xSpawn = 26;
        if (this.gameMode === 'TEACHER' && this.aiDinos.length > 0) {
          this.aiDinos.forEach((ai) => {
            const laneX = xSpawn + (Math.random() * 8 - 2);
            const obs =
              Math.random() < 0.35 && intScore > 20
                ? this.createBirdObstacle(laneX, ai.zOffset)
                : this.createCactusObstacle(laneX, ai.zOffset);
            this.obstacles.push(obs);
          });
          this.spawnTimer = Math.max(1.25, 2.35 - this.speed * 0.03) + Math.random() * 0.7;
        } else {
          const obs =
            Math.random() < 0.35 && intScore > 30
              ? this.createBirdObstacle(xSpawn, 0)
              : this.createCactusObstacle(xSpawn, 0);
          this.obstacles.push(obs);
          this.spawnTimer = Math.max(0.9, 1.85 - this.speed * 0.03) + Math.random() * 0.6;
        }
      }

      // Gerakkan rintangan & deteksi tabrakan (Solo/Murid)
      const dinoLeft = -4.55;
      const dinoRight = -3.45;
      const dinoBottom = this.dinoY;
      const dinoTop = this.dinoY + (this.isDucking ? 1.55 : 2.55);

      for (let i = this.obstacles.length - 1; i >= 0; i--) {
        const obs = this.obstacles[i];
        obs.group.position.x -= this.speed * dt;
        if (obs.type === 'bird' && obs.wingL && obs.wingR) {
          obs.flapPhase += dt * 11;
          obs.wingL.rotation.x = Math.sin(obs.flapPhase) * 0.6;
          obs.wingR.rotation.x = -Math.sin(obs.flapPhase) * 0.6;
        }
        if (this.gameMode !== 'TEACHER') {
          const halfW = obs.width / 2;
          const hitX =
            obs.group.position.x - halfW < dinoRight && obs.group.position.x + halfW > dinoLeft;
          const hitY = obs.bottom < dinoTop && obs.bottom + obs.height > dinoBottom;
          if (hitX && hitY) {
            this.simState = 'QUIZ';
            this.activeObstacle = obs;
            this.callbacks.onQuizTrigger();
            break;
          }
        }
        if (obs.group.position.x < -18) {
          this.scene.remove(obs.group);
          disposeObject3D(obs.group);
          this.obstacles.splice(i, 1);
        }
      }
    } else if (this.simState === 'DESTROYED') {
      this.debrisParticles.forEach((p) => {
        p.vy += GRAVITY * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += p.rx * dt;
        p.mesh.rotation.y += p.ry * dt;
        if (p.mesh.position.y < 0.2) {
          p.mesh.position.y = 0.2;
          p.vy *= -0.45;
          p.vx *= 0.85;
          p.vz *= 0.85;
        }
      });
      this.gameOverDelay -= dt;
      if (this.gameOverDelay <= 0) {
        this.simState = 'GAMEOVER';
        this.callbacks.onGameOver(
          Math.floor(this.score),
          this.quizzesCorrect,
          this.quizzesAttempted,
          Math.max(1, Math.round(this.runElapsedSec))
        );
      }
    }

    this.renderer.render(this.scene, this.camera);
    if (!this.firstFrameReported) {
      this.firstFrameReported = true;
      this.callbacks.onFirstFrame?.();
    }
    this.scheduleNextTick();
  };

  public dispose(): void {
    this.disposed = true;
    if (this.frameId !== null) {
      if (this.isRafHandle) {
        window.cancelAnimationFrame(this.frameId);
      } else {
        window.clearTimeout(this.frameId);
      }
      this.frameId = null;
    }
    window.removeEventListener('resize', this.handleResize);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.clearObstacles();
    this.clearDebris();
    this.clearAiDinos();
    disposeObject3D(this.scene);
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

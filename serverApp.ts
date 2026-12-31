import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Express, NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PREFERRED_DATA_DIR = path.resolve(process.cwd(), 'data');
const FALLBACK_DATA_DIR = path.join(os.tmpdir(), 'tata-play-quiz-data');
let activeDataDir = PREFERRED_DATA_DIR;
const ADMIN_AUTH_FILE = () => path.join(activeDataDir, 'admin-auth.json');
const PLATFORM_STORE_FILE = () => path.join(activeDataDir, 'platform-store.json');

const BOOTSTRAP_OWNER_EMAIL = 'kedaikaryacollection@gmail.com';
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;

interface AdminCredentialRecord {
  username: string;
  salt: string;
  passwordHash: string;
  updatedAt: string;
}

interface GameCatalogOverride {
  accessType?: 'free' | 'premium';
  lynkIdUrl?: string;
  hidden?: boolean;
}

interface PlatformStoreData {
  freePlayMode: boolean;
  globalLynkUrl: string;
  gameOverrides: Record<string, GameCatalogOverride>;
  teacherEntitlements: Record<string, 'free' | 'guru_pro'>;
  updatedAt: string;
}

interface AdminTokenPayload {
  sub: 'admin';
  username: string;
  iat: number;
  exp: number;
}

type AuthenticatedAdminRequest = Request & { adminUsername?: string };

function resolveFirebaseConfigFile(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(__dirname, 'firebase-applet-config.json'),
    path.resolve(__dirname, '..', 'firebase-applet-config.json'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

function ensureDataDir(): void {
  try {
    if (!fs.existsSync(activeDataDir)) {
      fs.mkdirSync(activeDataDir, { recursive: true, mode: 0o700 });
    }
    fs.accessSync(activeDataDir, fs.constants.W_OK);
  } catch {
    activeDataDir = FALLBACK_DATA_DIR;
    if (!fs.existsSync(activeDataDir)) {
      fs.mkdirSync(activeDataDir, { recursive: true, mode: 0o700 });
    }
  }
}

function atomicWriteJson(filePath: string, data: unknown): void {
  ensureDataDir();
  const targetPath = path.join(activeDataDir, path.basename(filePath));
  const tempPath = `${targetPath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tempPath, targetPath);
}

function readJsonFile<T>(filePath: string): T | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function loadFirebaseProjectId(): string | null {
  const envProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (envProjectId) return envProjectId;
  const configFile = resolveFirebaseConfigFile();
  if (!configFile) return null;
  const cfg = readJsonFile<{ projectId?: string }>(configFile);
  const projectId = cfg?.projectId?.trim();
  if (!projectId || projectId === 'remixed-project-id') return null;
  return projectId;
}

function getFirebaseAdminAuth() {
  const projectId = loadFirebaseProjectId();
  if (!projectId) return null;
  const adminApp = getApps().length > 0 ? getApp() : initializeApp({ projectId });
  return getAuth(adminApp);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyScryptPassword(password: string, salt: string, expectedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function isValidAdminUsername(username: unknown): username is string {
  return (
    typeof username === 'string' &&
    username.trim().length >= 3 &&
    username.trim().length <= 32 &&
    /^[a-zA-Z0-9_.-]+$/.test(username.trim())
  );
}

function isValidAdminPassword(password: unknown): password is string {
  return typeof password === 'string' && password.length >= 8 && password.length <= 128;
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 350) return null;
  const candidate =
    trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : trimmed.includes(':')
        ? ''
        : `https://${trimmed}`;
  if (!candidate) return null;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function defaultPlatformStore(): PlatformStoreData {
  return {
    freePlayMode: true,
    globalLynkUrl: '',
    gameOverrides: {},
    teacherEntitlements: {},
    updatedAt: new Date().toISOString(),
  };
}

function readPlatformStore(): PlatformStoreData {
  const raw = readJsonFile<Partial<PlatformStoreData>>(PLATFORM_STORE_FILE());
  if (!raw) return defaultPlatformStore();
  return {
    freePlayMode: typeof raw.freePlayMode === 'boolean' ? raw.freePlayMode : true,
    globalLynkUrl: typeof raw.globalLynkUrl === 'string' ? raw.globalLynkUrl : '',
    gameOverrides:
      raw.gameOverrides && typeof raw.gameOverrides === 'object' ? raw.gameOverrides : {},
    teacherEntitlements:
      raw.teacherEntitlements && typeof raw.teacherEntitlements === 'object'
        ? raw.teacherEntitlements
        : {},
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

function signAdminToken(username: string): string {
  const now = Date.now();
  const payload: AdminTokenPayload = {
    sub: 'admin',
    username,
    iat: now,
    exp: now + TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyAdminToken(token: string): AdminTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(body)
    .digest('base64url');
  if (!timingSafeTextEqual(sig, expectedSig)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AdminTokenPayload;
    if (decoded.sub !== 'admin' || !decoded.username || typeof decoded.exp !== 'number') {
      return null;
    }
    if (Date.now() > decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}

function getEnvAdminCredentials(): { username: string; passcode: string } | null {
  const passcode = process.env.ADMIN_PASSCODE?.trim();
  if (!passcode) return null;
  const username = process.env.ADMIN_USERNAME?.trim() || 'admin';
  return { username, passcode };
}

function readStoredAdminRecord(): AdminCredentialRecord | null {
  const rec = readJsonFile<Partial<AdminCredentialRecord>>(ADMIN_AUTH_FILE());
  if (!rec || !rec.username || !rec.salt || !rec.passwordHash) return null;
  return {
    username: rec.username,
    salt: rec.salt,
    passwordHash: rec.passwordHash,
    updatedAt: rec.updatedAt || new Date().toISOString(),
  };
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 12) return false;
  entry.count += 1;
  return true;
}

function requireAdminAuth(req: AuthenticatedAdminRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const payload = token ? verifyAdminToken(token) : null;
  if (!payload) {
    res.status(401).json({ error: 'Sesi Admin tidak valid atau telah kedaluwarsa.' });
    return;
  }
  req.adminUsername = payload.username;
  next();
}

export function createApiApp(): Express {
  const app = express();
  app.set('trust proxy', 1);

  // Guard for serverless runtimes (such as Vercel) that may pre-parse JSON request bodies
  app.use((req, _res, next) => {
    const reqWithBodyFlag = req as Request & { _body?: boolean };
    if (req.readableEnded && req.body !== undefined) {
      reqWithBodyFlag._body = true;
    }
    next();
  });
  app.use(express.json({ limit: '128kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/public-config', (_req, res) => {
    const store = readPlatformStore();
    res.json({
      freePlayMode: store.freePlayMode,
      globalLynkUrl: store.globalLynkUrl,
      gameOverrides: store.gameOverrides,
      updatedAt: store.updatedAt,
    });
  });

  app.get('/api/me/entitlement', async (req, res) => {
    const authHeader = req.headers.authorization;
    const idToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!idToken) {
      res.status(401).json({ error: 'Token Google Firebase diperlukan.' });
      return;
    }

    const adminAuth = getFirebaseAdminAuth();
    if (!adminAuth) {
      res.json({ planTier: 'free', isGoogleAdmin: false });
      return;
    }

    try {
      const decoded = await adminAuth.verifyIdToken(idToken);
      const email = decoded.email?.toLowerCase() ?? '';
      const emailVerified = Boolean(decoded.email_verified);
      const isGoogleAdmin = emailVerified && email === BOOTSTRAP_OWNER_EMAIL;
      const store = readPlatformStore();
      const assignedTier = emailVerified && email ? store.teacherEntitlements[email] : undefined;
      const planTier = isGoogleAdmin ? 'guru_pro' : assignedTier ?? 'free';

      res.json({
        planTier,
        isGoogleAdmin,
        email: emailVerified ? email : null,
      });
    } catch {
      res.status(401).json({ error: 'Token Firebase tidak valid.' });
    }
  });

  app.get('/api/admin/status', (_req, res) => {
    const envCreds = getEnvAdminCredentials();
    const stored = readStoredAdminRecord();
    res.json({
      configured: Boolean(envCreds || stored),
      envOverrideActive: Boolean(envCreds),
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi beberapa menit.' });
      return;
    }

    const envCreds = getEnvAdminCredentials();
    if (envCreds) {
      res.status(409).json({
        error: 'Kredensial Admin dikunci oleh environment server (ADMIN_PASSCODE).',
      });
      return;
    }

    if (readStoredAdminRecord()) {
      res.status(409).json({
        error: 'Akun Admin sudah diaktifkan sebelumnya. Silakan login.',
      });
      return;
    }

    const { username, password } = (req.body ?? {}) as { username?: unknown; password?: unknown };
    if (!isValidAdminUsername(username)) {
      res.status(400).json({
        error: 'Username Admin harus 3–32 karakter (huruf, angka, titik, garis bawah, atau strip).',
      });
      return;
    }
    if (!isValidAdminPassword(password)) {
      res.status(400).json({
        error: 'Password Admin minimal 8 karakter dan maksimal 128 karakter.',
      });
      return;
    }

    const cleanUsername = username.trim();
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);

    atomicWriteJson(ADMIN_AUTH_FILE(), {
      username: cleanUsername,
      salt,
      passwordHash,
      updatedAt: new Date().toISOString(),
    } satisfies AdminCredentialRecord);

    const token = signAdminToken(cleanUsername);
    res.status(201).json({
      token,
      username: cleanUsername,
      envOverrideActive: false,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Terlalu banyak percobaan login. Tunggu beberapa menit.' });
      return;
    }

    const { username, password } = (req.body ?? {}) as { username?: unknown; password?: unknown };
    if (typeof username !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Username dan password wajib diisi.' });
      return;
    }

    const cleanUsername = username.trim();
    const envCreds = getEnvAdminCredentials();

    if (envCreds) {
      const userMatch = timingSafeTextEqual(cleanUsername, envCreds.username);
      const passMatch = timingSafeTextEqual(password, envCreds.passcode);
      if (!userMatch || !passMatch) {
        res.status(401).json({ error: 'Username atau password Admin salah.' });
        return;
      }
      res.json({
        token: signAdminToken(envCreds.username),
        username: envCreds.username,
        envOverrideActive: true,
      });
      return;
    }

    const stored = readStoredAdminRecord();
    if (!stored) {
      res.status(404).json({
        error: 'Akun Admin belum diaktifkan. Silakan buat username & password pertama terlebih dahulu.',
      });
      return;
    }

    const userMatch = timingSafeTextEqual(cleanUsername, stored.username);
    const passMatch = verifyScryptPassword(password, stored.salt, stored.passwordHash);
    if (!userMatch || !passMatch) {
      res.status(401).json({ error: 'Username atau password Admin salah.' });
      return;
    }

    res.json({
      token: signAdminToken(stored.username),
      username: stored.username,
      envOverrideActive: false,
    });
  });

  app.post('/api/admin/logout', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/admin/dashboard', requireAdminAuth, (req: AuthenticatedAdminRequest, res) => {
    const store = readPlatformStore();
    const envCreds = getEnvAdminCredentials();
    res.json({
      username: req.adminUsername || 'admin',
      envOverrideActive: Boolean(envCreds),
      config: store,
    });
  });

  app.put('/api/admin/credentials', requireAdminAuth, (req: AuthenticatedAdminRequest, res) => {
    if (getEnvAdminCredentials()) {
      res.status(409).json({
        error:
          'Username/password sedang dikunci oleh environment server (ADMIN_PASSCODE). Hapus variabel tersebut di Secrets jika ingin mengubah lewat panel.',
      });
      return;
    }

    const stored = readStoredAdminRecord();
    if (!stored) {
      res.status(404).json({ error: 'Data kredensial Admin tidak ditemukan.' });
      return;
    }

    const { currentPassword, newUsername, newPassword } = (req.body ?? {}) as {
      currentPassword?: unknown;
      newUsername?: unknown;
      newPassword?: unknown;
    };

    if (
      typeof currentPassword !== 'string' ||
      !verifyScryptPassword(currentPassword, stored.salt, stored.passwordHash)
    ) {
      res.status(401).json({ error: 'Password saat ini tidak sesuai.' });
      return;
    }

    const targetUsername =
      typeof newUsername === 'string' && newUsername.trim().length > 0
        ? newUsername.trim()
        : stored.username;

    if (!isValidAdminUsername(targetUsername)) {
      res.status(400).json({
        error: 'Username baru harus 3–32 karakter (huruf, angka, titik, garis bawah, atau strip).',
      });
      return;
    }

    const shouldUpdatePassword = typeof newPassword === 'string' && newPassword.length > 0;
    if (shouldUpdatePassword && !isValidAdminPassword(newPassword)) {
      res.status(400).json({
        error: 'Password baru minimal 8 karakter dan maksimal 128 karakter.',
      });
      return;
    }

    const nextSalt = shouldUpdatePassword ? crypto.randomBytes(16).toString('hex') : stored.salt;
    const nextHash = shouldUpdatePassword
      ? hashPassword(newPassword as string, nextSalt)
      : stored.passwordHash;

    atomicWriteJson(ADMIN_AUTH_FILE(), {
      username: targetUsername,
      salt: nextSalt,
      passwordHash: nextHash,
      updatedAt: new Date().toISOString(),
    } satisfies AdminCredentialRecord);

    const freshToken = signAdminToken(targetUsername);
    res.json({
      token: freshToken,
      username: targetUsername,
    });
  });

  app.put('/api/admin/config', requireAdminAuth, (req: AuthenticatedAdminRequest, res) => {
    const body = (req.body ?? {}) as {
      freePlayMode?: unknown;
      globalLynkUrl?: unknown;
      gameOverrides?: unknown;
      teacherEntitlements?: unknown;
    };

    const current = readPlatformStore();

    const nextFreePlay =
      typeof body.freePlayMode === 'boolean' ? body.freePlayMode : current.freePlayMode;

    let nextGlobalLynk = current.globalLynkUrl;
    if (body.globalLynkUrl !== undefined) {
      const sanitized = sanitizeHttpUrl(body.globalLynkUrl);
      if (sanitized === null) {
        res.status(400).json({ error: 'Format URL Lynk.id global tidak valid.' });
        return;
      }
      nextGlobalLynk = sanitized;
    }

    const nextGameOverrides: Record<string, GameCatalogOverride> = { ...current.gameOverrides };
    if (body.gameOverrides !== undefined) {
      if (!body.gameOverrides || typeof body.gameOverrides !== 'object' || Array.isArray(body.gameOverrides)) {
        res.status(400).json({ error: 'Format gameOverrides tidak valid.' });
        return;
      }
      const cleanedMap: Record<string, GameCatalogOverride> = {};
      for (const [gameId, val] of Object.entries(body.gameOverrides)) {
        if (!/^[a-zA-Z0-9_-]{1,128}$/.test(gameId)) continue;
        if (!val || typeof val !== 'object') continue;
        const item = val as Record<string, unknown>;
        const entry: GameCatalogOverride = {};
        if (item.accessType === 'free' || item.accessType === 'premium') {
          entry.accessType = item.accessType;
        }
        if (typeof item.lynkIdUrl === 'string') {
          const cleanUrl = sanitizeHttpUrl(item.lynkIdUrl);
          if (cleanUrl === null) {
            res.status(400).json({ error: `Link Lynk.id untuk "${gameId}" tidak valid.` });
            return;
          }
          if (cleanUrl) entry.lynkIdUrl = cleanUrl;
        }
        if (typeof item.hidden === 'boolean' && item.hidden) {
          entry.hidden = true;
        }
        if (entry.accessType || entry.lynkIdUrl || entry.hidden) {
          cleanedMap[gameId] = entry;
        }
      }
      Object.keys(nextGameOverrides).forEach((k) => delete nextGameOverrides[k]);
      Object.assign(nextGameOverrides, cleanedMap);
    }

    const nextEntitlements: Record<string, 'free' | 'guru_pro'> = {
      ...current.teacherEntitlements,
    };
    if (body.teacherEntitlements !== undefined) {
      if (
        !body.teacherEntitlements ||
        typeof body.teacherEntitlements !== 'object' ||
        Array.isArray(body.teacherEntitlements)
      ) {
        res.status(400).json({ error: 'Format teacherEntitlements tidak valid.' });
        return;
      }
      const cleanedEntitlements: Record<string, 'free' | 'guru_pro'> = {};
      for (const [rawEmail, tier] of Object.entries(body.teacherEntitlements)) {
        const email = rawEmail.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) continue;
        if (tier === 'guru_pro' || tier === 'free') {
          cleanedEntitlements[email] = tier;
        }
      }
      Object.keys(nextEntitlements).forEach((k) => delete nextEntitlements[k]);
      Object.assign(nextEntitlements, cleanedEntitlements);
    }

    const updated: PlatformStoreData = {
      freePlayMode: nextFreePlay,
      globalLynkUrl: nextGlobalLynk,
      gameOverrides: nextGameOverrides,
      teacherEntitlements: nextEntitlements,
      updatedAt: new Date().toISOString(),
    };

    atomicWriteJson(PLATFORM_STORE_FILE(), updated);
    res.json({ config: updated });
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
  });

  return app;
}

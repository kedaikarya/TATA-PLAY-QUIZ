import {
  PlayGameCategory,
  PlayGameStatus,
  PlayDifficulty,
  PlayHistoryEntry,
} from '../types/play';

export interface CategoryVisualMeta {
  label: string;
  shortDesc: string;
  accentHex: string;
  bgSoftClass: string;
  textAccentClass: string;
  borderAccentClass: string;
  chipClass: string;
  tileGlowClass: string;
}

/**
 * Identitas warna kategori permainan sesuai spesifikasi redesign TATA PLAY:
 * Quiz (Biru), True or False (Hijau), Puzzle (Ungu), Board Game (Oranye),
 * Adventure (Cyan / Biru Tua), Word Game (Pink / Magenta).
 */
export const CATEGORY_META: Record<PlayGameCategory, CategoryVisualMeta> = {
  quiz: {
    label: 'Quiz',
    shortDesc: 'Mode serius (Formatif, Sumatif & TKA) maupun bentuk game',
    accentHex: '#3478F6',
    bgSoftClass: 'bg-[#3478F6]/10 dark:bg-[#3478F6]/20',
    textAccentClass: 'text-[#2563EB] dark:text-[#93C5FD]',
    borderAccentClass: 'border-[#3478F6]/30 dark:border-[#3478F6]/45',
    chipClass: 'bg-[#3478F6] text-white',
    tileGlowClass: 'hover:border-[#3478F6] dark:hover:border-[#60A5FA]',
  },
  true_false: {
    label: 'True or False',
    shortDesc: 'Tentukan fakta benar atau salah',
    accentHex: '#25B98A',
    bgSoftClass: 'bg-[#25B98A]/10 dark:bg-[#25B98A]/20',
    textAccentClass: 'text-[#059669] dark:text-[#6EE7B7]',
    borderAccentClass: 'border-[#25B98A]/35 dark:border-[#25B98A]/45',
    chipClass: 'bg-[#25B98A] text-white',
    tileGlowClass: 'hover:border-[#25B98A] dark:hover:border-[#34D399]',
  },
  puzzle: {
    label: 'Puzzle',
    shortDesc: 'Susun urutan & validasi logika',
    accentHex: '#8157D9',
    bgSoftClass: 'bg-[#8157D9]/10 dark:bg-[#8157D9]/20',
    textAccentClass: 'text-[#6D42C7] dark:text-[#C4B5FD]',
    borderAccentClass: 'border-[#8157D9]/35 dark:border-[#8157D9]/45',
    chipClass: 'bg-[#8157D9] text-white',
    tileGlowClass: 'hover:border-[#8157D9] dark:hover:border-[#A78BFA]',
  },
  board_game: {
    label: 'Board Game',
    shortDesc: 'Papan berpetak, dadu, & tantangan',
    accentHex: '#F97316',
    bgSoftClass: 'bg-[#F97316]/10 dark:bg-[#F97316]/20',
    textAccentClass: 'text-[#C2410C] dark:text-[#FDBA74]',
    borderAccentClass: 'border-[#F97316]/35 dark:border-[#F97316]/45',
    chipClass: 'bg-[#F97316] text-white',
    tileGlowClass: 'hover:border-[#F97316] dark:hover:border-[#FB923C]',
  },
  adventure: {
    label: 'Adventure',
    shortDesc: 'Misi cerita bercabang & strategi',
    accentHex: '#0891B2',
    bgSoftClass: 'bg-[#0891B2]/10 dark:bg-[#06B6D4]/20',
    textAccentClass: 'text-[#0E7490] dark:text-[#67E8F9]',
    borderAccentClass: 'border-[#0891B2]/35 dark:border-[#06B6D4]/45',
    chipClass: 'bg-[#0891B2] text-white',
    tileGlowClass: 'hover:border-[#0891B2] dark:hover:border-[#22D3EE]',
  },
  word_game: {
    label: 'Word Game',
    shortDesc: 'Susun huruf & tebak kosakata',
    accentHex: '#DB2777',
    bgSoftClass: 'bg-[#DB2777]/10 dark:bg-[#EC4899]/20',
    textAccentClass: 'text-[#BE185D] dark:text-[#F9A8D4]',
    borderAccentClass: 'border-[#DB2777]/35 dark:border-[#EC4899]/45',
    chipClass: 'bg-[#DB2777] text-white',
    tileGlowClass: 'hover:border-[#DB2777] dark:hover:border-[#F472B6]',
  },
};

export const STATUS_META: Record<
  PlayGameStatus,
  { label: string; textClass: string }
> = {
  draft: { label: 'Draft', textClass: 'text-[#52607A] dark:text-[#9FB0D4]' },
  private: { label: 'Private', textClass: 'text-[#6D42C7] dark:text-[#C4B5FD]' },
  pending_review: { label: 'Menunggu Tinjauan', textClass: 'text-[#2563EB] dark:text-[#93C5FD]' },
  published: { label: 'Dipublikasikan', textClass: 'text-[#059669] dark:text-[#6EE7B7]' },
  rejected: { label: 'Ditolak', textClass: 'text-[#DC2626] dark:text-[#FCA5A5]' },
};

export const DIFFICULTY_LABEL: Record<PlayDifficulty, string> = {
  mudah: 'Mudah',
  sedang: 'Sedang',
  menantang: 'Menantang',
};

export interface PlayerBadge {
  id: string;
  label: string;
  description: string;
  unlocked: boolean;
}

export interface PlayerGamificationStats {
  level: number;
  xp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  progressPct: number;
  gamesPlayed: number;
  averageAccuracy: number;
  streakDays: number;
  badges: PlayerBadge[];
}

/**
 * Menghitung statistik gamifikasi lokal dari riwayat & favorit pengguna.
 * Selalu diberi label "Simulasi Lokal" pada UI agar tidak dianggap data cloud produksi.
 */
export function computeLocalGamification(
  history: PlayHistoryEntry[],
  favoriteCount: number
): PlayerGamificationStats {
  const gamesPlayed = history.length;
  const totalXp = history.reduce((sum, entry) => sum + Math.round(entry.score * 1.5), 0);
  const xpForNextLevel = 200;
  const level = Math.floor(totalXp / xpForNextLevel) + 1;
  const xpIntoLevel = totalXp % xpForNextLevel;
  const progressPct = Math.min(100, Math.round((xpIntoLevel / xpForNextLevel) * 100));

  const averageAccuracy =
    gamesPlayed === 0
      ? 0
      : Math.round(history.reduce((sum, entry) => sum + entry.accuracy, 0) / gamesPlayed);

  const uniqueDays = new Set(
    history.map((entry) => entry.completedAt.slice(0, 10))
  ).size;

  const uniqueCategories = new Set(history.map((entry) => entry.gameType)).size;
  const hasHighAccuracy = history.some((entry) => entry.accuracy >= 90);

  const badges: PlayerBadge[] = [
    {
      id: 'first-play',
      label: 'Langkah Pertama',
      description: 'Selesaikan 1 game pertama',
      unlocked: gamesPlayed >= 1,
    },
    {
      id: 'collector',
      label: 'Kolektor Favorit',
      description: 'Simpan minimal 2 favorit',
      unlocked: favoriteCount >= 2,
    },
    {
      id: 'sharp-mind',
      label: 'Skor Unggul',
      description: 'Raih akurasi minimal 90%',
      unlocked: hasHighAccuracy,
    },
    {
      id: 'explorer',
      label: 'Penjelajah Genre',
      description: 'Mainkan 3 kategori berbeda',
      unlocked: uniqueCategories >= 3,
    },
  ];

  return {
    level,
    xp: totalXp,
    xpIntoLevel,
    xpForNextLevel,
    progressPct,
    gamesPlayed,
    averageAccuracy,
    streakDays: uniqueDays,
    badges,
  };
}

export function calculateAccuracy(score: number, maxScore: number): number {
  if (maxScore <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((score / maxScore) * 100)));
}

export function getPerformanceLabel(accuracy: number): string {
  if (accuracy >= 88) return 'Sangat baik';
  if (accuracy >= 70) return 'Baik';
  if (accuracy >= 50) return 'Cukup baik';
  return 'Perlu latihan ulang';
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs} dtk`;
  return `${mins} mnt ${secs} dtk`;
}

export function formatIndonesianDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return isoString;
  }
}

export function formatShortDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return isoString;
  }
}

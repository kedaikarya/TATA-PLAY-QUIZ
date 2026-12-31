import { EducationLevelConfig, EducationLevelFilter, EducationLevelId } from '../types/tata';

/**
 * Satu sumber data terpusat untuk seluruh jenjang pendidikan TATA GIM.
 * Digunakan oleh Landing Page, Dasbor, TATA PLAY, TATA CREATE, TATA CLASS, dan TATA INSIGHT.
 */
export const EDUCATION_LEVELS: EducationLevelConfig[] = [
  {
    id: 'paud_tk',
    label: 'PAUD/TK',
    shortLabel: 'PAUD/TK',
    classStructureLabel: 'Kelompok usia / belajar',
    classStructureDescription: 'Disesuaikan menurut kelompok usia dan kesiapan bermain anak.',
    classes: [
      'Kelompok Bermain (3–4 thn)',
      'Kelompok A (4–5 thn)',
      'Kelompok B (5–6 thn)',
    ],
    sampleSubjects: [
      'Motorik & Koordinasi',
      'Literasi Dini',
      'Numerasi Dini',
      'Mengenal Alam',
      'Sosial & Emosional',
    ],
  },
  {
    id: 'sd_mi',
    label: 'SD/MI',
    shortLabel: 'SD/MI',
    classStructureLabel: 'Kelas 1–6',
    classStructureDescription: 'Pembagian bertingkat dari kelas awal sampai persiapan kelulusan.',
    classes: ['Kelas 1', 'Kelas 2', 'Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6'],
    sampleSubjects: [
      'Matematika',
      'Bahasa Indonesia',
      'IPAS',
      'Pendidikan Pancasila',
      'Bahasa Inggris',
    ],
  },
  {
    id: 'smp_mts',
    label: 'SMP/MTs',
    shortLabel: 'SMP/MTs',
    classStructureLabel: 'Kelas 7–9',
    classStructureDescription: 'Struktur kelas menengah pertama untuk penguatan literasi, numerasi, dan sains.',
    classes: ['Kelas 7', 'Kelas 8', 'Kelas 9'],
    sampleSubjects: [
      'Matematika',
      'IPA',
      'IPS',
      'Bahasa Indonesia',
      'Bahasa Inggris',
      'Informatika',
    ],
  },
  {
    id: 'sma_ma',
    label: 'SMA/MA',
    shortLabel: 'SMA/MA',
    classStructureLabel: 'Kelas 10–12',
    classStructureDescription: 'Mendukung fase umum dan mata pelajaran peminatan tingkat atas.',
    classes: ['Kelas 10', 'Kelas 11', 'Kelas 12'],
    sampleSubjects: [
      'Matematika',
      'Fisika',
      'Kimia',
      'Biologi',
      'Sejarah',
      'Ekonomi',
      'Bahasa Inggris',
    ],
  },
  {
    id: 'smk',
    label: 'SMK',
    shortLabel: 'SMK',
    classStructureLabel: 'Kelas 10–12 & keahlian',
    classStructureDescription: 'Memadukan kelas 10–12 dengan program keahlian vokasi.',
    classes: ['Kelas 10', 'Kelas 11', 'Kelas 12'],
    vocationalPrograms: [
      'Teknik Komputer & Jaringan',
      'Rekayasa Perangkat Lunak',
      'Desain Komunikasi Visual',
      'Akuntansi & Keuangan Lembaga',
      'Manajemen Perkantoran',
      'Teknik Kendaraan Ringan',
      'Kuliner',
    ],
    sampleSubjects: [
      'Dasar Program Keahlian',
      'Konsentrasi Keahlian',
      'Matematika Vokasi',
      'Bahasa Inggris Kerja',
      'Projek IPAS',
      'Kewirausahaan',
    ],
  },
];

export const EDUCATION_LEVEL_FILTER_OPTIONS: {
  id: EducationLevelFilter;
  label: string;
}[] = [
  { id: 'semua', label: 'Semua' },
  ...EDUCATION_LEVELS.map((level) => ({ id: level.id, label: level.label })),
];

export const EDUCATION_LEVEL_MAP: Record<EducationLevelId, EducationLevelConfig> =
  EDUCATION_LEVELS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<EducationLevelId, EducationLevelConfig>
  );

export function getEducationLevel(id: EducationLevelId): EducationLevelConfig {
  return EDUCATION_LEVEL_MAP[id];
}

export function getEducationLevelLabel(id: EducationLevelId): string {
  return EDUCATION_LEVEL_MAP[id].label;
}

export function getClassesForLevel(id: EducationLevelId): string[] {
  return EDUCATION_LEVEL_MAP[id].classes;
}

export function getVocationalProgramsForLevel(id: EducationLevelId): string[] {
  return EDUCATION_LEVEL_MAP[id].vocationalPrograms ?? [];
}

export function getSubjectsForLevel(id: EducationLevelId): string[] {
  return EDUCATION_LEVEL_MAP[id].sampleSubjects;
}

export function isEducationLevelId(value: unknown): value is EducationLevelId {
  return (
    value === 'paud_tk' ||
    value === 'sd_mi' ||
    value === 'smp_mts' ||
    value === 'sma_ma' ||
    value === 'smk'
  );
}

export function isEducationLevelFilter(value: unknown): value is EducationLevelFilter {
  return value === 'semua' || isEducationLevelId(value);
}

export function formatClassLabel(
  jenjang: EducationLevelId,
  kelas: string,
  programKeahlian?: string
): string {
  if (jenjang === 'smk' && programKeahlian) {
    return `${kelas} · ${programKeahlian}`;
  }
  return kelas;
}

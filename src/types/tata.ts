export type UserRole = 'guru' | 'siswa';

export type EducationLevelId = 'paud_tk' | 'sd_mi' | 'smp_mts' | 'sma_ma' | 'smk';

export type EducationLevelFilter = 'semua' | EducationLevelId;

export type AppRoute =
  | 'beranda'
  | 'dasbor'
  | 'play'
  | 'quiz'
  | 'create'
  | 'login'
  | 'akun';

export type ModuleKey = 'DASHBOARD' | 'PLAY' | 'QUIZ' | 'CREATE';

export type RoadmapStatus = 'aktif' | 'berikutnya' | 'direncanakan';

export type GameMode = 'Mandiri' | 'Kelas Langsung' | 'Kelompok';

export type CreatorMethod = 'template' | 'ai_free';

export type InsightGroupBy =
  | 'jenjang'
  | 'kelas'
  | 'mata_pelajaran'
  | 'materi'
  | 'permainan'
  | 'peserta';

export interface EducationLevelConfig {
  id: EducationLevelId;
  label: string;
  shortLabel: string;
  classStructureLabel: string;
  classStructureDescription: string;
  classes: string[];
  vocationalPrograms?: string[];
  sampleSubjects: string[];
}

export interface RoadmapPhase {
  id: number;
  numberLabel: string;
  title: string;
  summary: string;
  status: RoadmapStatus;
  deliverables: string[];
  route?: AppRoute;
}

export interface LearningActivity {
  id: string;
  title: string;
  module: ModuleKey;
  jenjang: EducationLevelId;
  kelas: string;
  programKeahlian?: string;
  mataPelajaran: string;
  materi: string;
  durasiMenit: number;
  statusGuru: string;
  statusSiswa: string;
  updatedAt: string;
  description: string;
}

export interface ModuleDefinition {
  key: ModuleKey;
  route: AppRoute;
  title: string;
  shortDesc: string;
  releasePhase: string;
  statusLabel: string;
  imageUrl?: string;
  imageAlt?: string;
  highlights: string[];
}

export interface PlayCatalogItem {
  id: string;
  title: string;
  jenjang: EducationLevelId;
  kelas: string;
  programKeahlian?: string;
  mataPelajaran: string;
  materi: string;
  tujuanPembelajaran: string;
  kategoriGame: string;
  jumlahPemain: string;
  durasiMenit: number;
  modePermainan: GameMode;
}

export interface CreateTemplateItem {
  id: string;
  title: string;
  format: string;
  suitableFor: string;
  questionCount: string;
  description: string;
}

export interface GameRoomItem {
  id: string;
  namaRuang: string;
  jenjang: EducationLevelId;
  kelas: string;
  programKeahlian?: string;
  mataPelajaran: string;
  materi: string;
  game: string;
  modePermainan: GameMode;
  kodeRuang: string;
  waktuPermainan: string;
  jumlahPeserta: number;
}

export interface InsightParticipantRecord {
  id: string;
  peserta: string;
  jenjang: EducationLevelId;
  kelas: string;
  programKeahlian?: string;
  mataPelajaran: string;
  materi: string;
  permainan: string;
  skorPermainan: number;
  ketuntasanPersen: number;
  statusLatihan: 'Baik' | 'Sangat baik' | 'Perlu penguatan';
  tanggal: string;
}

export interface CreateDraftPreview {
  id: string;
  method: CreatorMethod;
  title: string;
  jenjang: EducationLevelId;
  kelas: string;
  programKeahlian?: string;
  mataPelajaran: string;
  materi: string;
  formatOrPrompt: string;
  createdAt: string;
}

export interface SubscriptionTier {
  id: string;
  name: string;
  audience: string;
  priceLabel: string;
  cadence: string;
  highlight?: boolean;
  limits: { label: string; value: string }[];
}

export interface LocalWorkspaceState {
  activeRoute: AppRoute;
  activeRole: UserRole;
  reviewedPhases: number[];
  savedNote: string;
  selectedLevelFilter: EducationLevelFilter;
  savedDrafts: CreateDraftPreview[];
  simulatedRooms: GameRoomItem[];
}

import { EducationLevelId, GameMode } from './tata';

export type PlayGameSourceType = 'official' | 'creator';

export type PlayGameStatus =
  | 'draft'
  | 'private'
  | 'pending_review'
  | 'published'
  | 'rejected';

export type PlayGameCategory =
  | 'quiz'
  | 'true_false'
  | 'puzzle'
  | 'board_game'
  | 'adventure'
  | 'word_game';

export type PlayDifficulty = 'mudah' | 'sedang' | 'menantang';

export type PlayAccessType = 'free' | 'premium';

export type PlayNetworkMode = 'offline' | 'online_ready' | 'live_class_ready';

export type PlaySortOption = 'popular' | 'newest' | 'recommended';

export type PlayDurationFilter = 'semua' | 'singkat' | 'sedang' | 'panjang';

export type PlayCatalogTab =
  | 'discover'
  | 'all'
  | 'official'
  | 'creator'
  | 'favorites'
  | 'history';

/* ----------------------------- Gameplay Configs --------------------------- */

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  timeLimitSec?: number;
}

export interface QuizGameConfig {
  kind: 'quiz';
  timerEnabled: boolean;
  defaultTimeLimitSec: number;
  questions: QuizQuestion[];
}

export interface TrueFalseStatement {
  id: string;
  statement: string;
  isTrue: boolean;
  explanation: string;
  tag?: string;
}

export interface TrueFalseGameConfig {
  kind: 'true_false';
  statements: TrueFalseStatement[];
}

export interface PuzzlePiece {
  id: string;
  title: string;
  detail: string;
  codeLabel: string;
}

export interface PuzzleGameConfig {
  kind: 'puzzle';
  prompt: string;
  hint: string;
  orderedPieces: PuzzlePiece[];
  initialOrderIds: string[];
  completionMessage: string;
}

export interface BoardChallenge {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  points: number;
}

export interface BoardTile {
  index: number;
  label: string;
  type: 'start' | 'challenge' | 'bonus' | 'safe' | 'finish';
  bonusPoints?: number;
  challengeId?: string;
}

export interface BoardGameConfig {
  kind: 'board_game';
  boardTitle: string;
  tiles: BoardTile[];
  challenges: BoardChallenge[];
}

export interface AdventureChoice {
  id: string;
  label: string;
  isBest: boolean;
  points: number;
  energyDelta: number;
  feedback: string;
  nextSceneId: string | null;
}

export interface AdventureScene {
  id: string;
  chapterLabel: string;
  location: string;
  narrative: string;
  challengePrompt: string;
  choices: AdventureChoice[];
}

export interface AdventureGameConfig {
  kind: 'adventure';
  missionTitle: string;
  characterName: string;
  startingEnergy: number;
  scenes: AdventureScene[];
  victorySummary: string;
}

export interface WordPuzzleRound {
  id: string;
  clue: string;
  categoryHint: string;
  answer: string;
  scrambledLetters: string[];
  explanation: string;
}

export interface WordGameConfig {
  kind: 'word_game';
  rounds: WordPuzzleRound[];
}

export interface LebahKataWordItem {
  word: string;
  category: string;
  clue: string;
}

export interface LebahKata3DConfig {
  kind: 'lebah_kata_3d';
  wordBanks: {
    id: LebahKataWordItem[];
    en: LebahKataWordItem[];
  };
  defaultDurationSec: number;
}

export interface DinoBricksQuestion {
  question: string;
  options: string[];
  correctIndex: number;
}

export interface DinoBricks3DConfig {
  kind: 'dino_bricks_3d';
  questions: DinoBricksQuestion[];
}

export interface SuhuSubjectData {
  key: string;
  label: string;
  words: string[];
}

export interface SuhuWordGameConfig {
  kind: 'suhu_word_game';
  subjects: SuhuSubjectData[];
}

export interface PasangKataPair {
  left: string;
  word: string;
}

export interface PasangKataPack {
  key: string;
  title: string;
  desc: string;
  isIndo: boolean;
  pairs: PasangKataPair[];
}

export interface PasangKataConfig {
  kind: 'pasang_kata';
  packs: PasangKataPack[];
}

export type CariKataCategoryKey = 'umum' | 'sains' | 'hewan' | 'sekolah';

export interface CariKata3DConfig {
  kind: 'cari_kata_3d';
  wordBanks: Record<CariKataCategoryKey, Record<3 | 4 | 5, string[]>>;
}

export interface PulauPancingFish {
  name: string;
  emoji: string;
  pts: number;
  color: string;
  weight: number;
  isZonk?: boolean;
}

export interface PulauPancingQuizItem {
  q: string;
  options: string[];
  answer: number;
}

export interface PulauPancingConfig {
  kind: 'pulau_pancing';
  fishes: PulauPancingFish[];
  quizzes: PulauPancingQuizItem[];
}

export type MenaraWarnaDifficultyKey = 'sd' | 'smp' | 'sma';

export interface MenaraWarna3DConfig {
  kind: 'menara_warna_3d';
  defaultDifficulty?: MenaraWarnaDifficultyKey;
  defaultRounds?: number;
}

export type KuboMisiTierKey = 'SD' | 'SMP' | 'SMA';

export interface KuboMisi3DConfig {
  kind: 'kubo_misi_3d';
  defaultTier?: KuboMisiTierKey;
}

export type PlayGameConfig =
  | QuizGameConfig
  | TrueFalseGameConfig
  | PuzzleGameConfig
  | BoardGameConfig
  | AdventureGameConfig
  | WordGameConfig
  | LebahKata3DConfig
  | DinoBricks3DConfig
  | SuhuWordGameConfig
  | PasangKataConfig
  | CariKata3DConfig
  | PulauPancingConfig
  | MenaraWarna3DConfig
  | KuboMisi3DConfig;

/* ----------------------------- Main Game Model ---------------------------- */

export interface TataPlayGame {
  id: string;
  title: string;
  description: string;
  sourceType: PlayGameSourceType;
  ownerId: string;
  creatorName: string;
  educationLevels: EducationLevelId[];
  grades: string[];
  subject: string;
  topic: string;
  learningObjectives: string[];
  gameType: PlayGameCategory;
  extraCategories?: PlayGameCategory[];
  difficulty: PlayDifficulty;
  duration: number;
  playerMode: GameMode;
  playerCountLabel: string;
  networkMode: PlayNetworkMode;
  accessType: PlayAccessType;
  lynkIdUrl?: string;
  thumbnail: string;
  instructions: string[];
  status: PlayGameStatus;
  version: string;
  createdAt: string;
  updatedAt: string;
  popularityScore: number;
  isFeatured?: boolean;
  config: PlayGameConfig;
}

/* -------------------------- Scoring & Persistence ------------------------- */

export interface GameRunResult {
  score: number;
  maxScore: number;
  accuracy: number;
  durationSpentSec: number;
  summaryText: string;
  correctCount?: number;
  totalCount?: number;
}

export interface PlayHistoryEntry {
  id: string;
  gameId: string;
  gameTitle: string;
  gameType: PlayGameCategory;
  sourceType: PlayGameSourceType;
  score: number;
  maxScore: number;
  accuracy: number;
  completedAt: string;
  durationSpentSec: number;
  summaryText: string;
}

export interface TataPlayLocalState {
  favorites: string[];
  history: PlayHistoryEntry[];
  statusOverrides: Record<string, PlayGameStatus>;
  muted: boolean;
}

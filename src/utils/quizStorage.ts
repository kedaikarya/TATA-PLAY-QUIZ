import { QuizAttemptRecord, TkaQuizPack } from '../types/quiz';

const TEACHER_QUIZZES_KEY = 'tata_play_quiz_teacher_packs_v1';
const QUIZ_HISTORY_KEY = 'tata_play_quiz_attempts_v1';
const MAX_QUIZ_ATTEMPTS = 50;

export function loadTeacherQuizzes(): TkaQuizPack[] {
  try {
    const raw = window.localStorage.getItem(TEACHER_QUIZZES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is TkaQuizPack =>
        Boolean(item && typeof item.id === 'string' && typeof item.title === 'string' && Array.isArray(item.questions))
    );
  } catch {
    return [];
  }
}

export function saveTeacherQuizzes(quizzes: TkaQuizPack[]): void {
  try {
    window.localStorage.setItem(TEACHER_QUIZZES_KEY, JSON.stringify(quizzes));
  } catch {
    // Abaikan jika penyimpanan lokal tidak tersedia
  }
}

export function loadQuizHistory(): QuizAttemptRecord[] {
  try {
    const raw = window.localStorage.getItem(QUIZ_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QuizAttemptRecord =>
        Boolean(item && typeof item.id === 'string' && typeof item.quizId === 'string')
    );
  } catch {
    return [];
  }
}

export function saveQuizAttempt(attempt: QuizAttemptRecord): QuizAttemptRecord[] {
  const current = loadQuizHistory();
  const next = [attempt, ...current].slice(0, MAX_QUIZ_ATTEMPTS);
  try {
    window.localStorage.setItem(QUIZ_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Abaikan jika penyimpanan lokal tidak tersedia
  }
  return next;
}

export function clearQuizHistory(): void {
  try {
    window.localStorage.removeItem(QUIZ_HISTORY_KEY);
  } catch {
    // Abaikan jika penyimpanan lokal tidak tersedia
  }
}

export interface ManagedOfficialQuizzesState {
  overrides: Record<string, TkaQuizPack>;
  deletedIds: string[];
}

const OFFICIAL_QUIZZES_STATE_KEY = 'tata_play_official_quizzes_managed_v1';

export function loadManagedOfficialQuizzes(): ManagedOfficialQuizzesState {
  try {
    const raw = window.localStorage.getItem(OFFICIAL_QUIZZES_STATE_KEY);
    if (!raw) return { overrides: {}, deletedIds: [] };
    const parsed = JSON.parse(raw) as Partial<ManagedOfficialQuizzesState>;
    const overrides: Record<string, TkaQuizPack> = {};
    if (parsed.overrides && typeof parsed.overrides === 'object') {
      for (const [id, pack] of Object.entries(parsed.overrides)) {
        if (pack && typeof pack.id === 'string' && typeof pack.title === 'string' && Array.isArray(pack.questions)) {
          overrides[id] = pack;
        }
      }
    }
    const deletedIds = Array.isArray(parsed.deletedIds)
      ? parsed.deletedIds.filter((id): id is string => typeof id === 'string')
      : [];
    return { overrides, deletedIds };
  } catch {
    return { overrides: {}, deletedIds: [] };
  }
}

export function saveManagedOfficialQuizzes(state: ManagedOfficialQuizzesState): void {
  try {
    window.localStorage.setItem(OFFICIAL_QUIZZES_STATE_KEY, JSON.stringify(state));
  } catch {
    // Abaikan jika penyimpanan lokal tidak tersedia
  }
}

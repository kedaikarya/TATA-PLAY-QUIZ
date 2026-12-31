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

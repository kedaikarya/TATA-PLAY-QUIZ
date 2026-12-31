import { EducationLevelId } from './tata';

export type QuizQuestionType =
  | 'single_choice'
  | 'multi_choice'
  | 'true_false'
  | 'short_answer';

export interface TkaQuestion {
  id: string;
  type: QuizQuestionType;
  topicTag: string;
  stimulusTitle?: string;
  stimulusText?: string;
  prompt: string;
  options?: string[];
  /** Indeks benar untuk single_choice (1 item) atau multi_choice (>=1 item). Untuk true_false: [0] = Benar, [1] = Salah. */
  correctIndices?: number[];
  /** Jawaban teks/angka untuk short_answer (dipisahkan koma untuk variasi diterima). */
  shortAnswerText?: string;
  explanation: string;
  weight?: number;
}

export type QuizSourceType = 'official_tka' | 'teacher_created';

export type QuizAssessmentCategory = 'formatif' | 'sumatif' | 'tka';

export const QUIZ_ASSESSMENT_LABELS: Record<QuizAssessmentCategory, string> = {
  formatif: 'Formatif',
  sumatif: 'Sumatif',
  tka: 'TKA',
};

export interface TkaQuizPack {
  id: string;
  code: string;
  title: string;
  description: string;
  assessmentType: QuizAssessmentCategory;
  sourceType: QuizSourceType;
  ownerId?: string;
  creatorName: string;
  jenjang: EducationLevelId;
  kelas: string;
  programKeahlian?: string;
  mataPelajaran: string;
  materi: string;
  durationMinutes: number;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
  questions: TkaQuestion[];
}

export type QuizAnswerValue =
  | { kind: 'single'; index: number | null }
  | { kind: 'multi'; indices: number[] }
  | { kind: 'short'; text: string };

export interface QuizAttemptQuestionDetail {
  questionId: string;
  topicTag: string;
  isCorrect: boolean;
  earnedPoints: number;
  maxPoints: number;
  userAnswerLabel: string;
  correctAnswerLabel: string;
}

export interface QuizAttemptRecord {
  id: string;
  quizId: string;
  quizCode: string;
  quizTitle: string;
  assessmentType?: QuizAssessmentCategory;
  sourceType: QuizSourceType;
  jenjang: EducationLevelId;
  kelas: string;
  mataPelajaran: string;
  materi: string;
  participantName: string;
  score100: number;
  correctCount: number;
  totalQuestions: number;
  durationSpentSec: number;
  completedAt: string;
  details: QuizAttemptQuestionDetail[];
}

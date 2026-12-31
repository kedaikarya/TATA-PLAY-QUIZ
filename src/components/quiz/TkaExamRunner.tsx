import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Flag,
  LayoutGrid,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { getEducationLevelLabel } from '../../data/educationLevels';
import {
  QUIZ_ASSESSMENT_LABELS,
  QuizAnswerValue,
  QuizAttemptQuestionDetail,
  QuizAttemptRecord,
  TkaQuestion,
  TkaQuizPack,
} from '../../types/quiz';

interface TkaExamRunnerProps {
  quiz: TkaQuizPack;
  participantName: string;
  onCompleteAttempt: (attempt: QuizAttemptRecord) => void;
  onExit: () => void;
}

type FontScale = 'sm' | 'md' | 'lg';

function createInitialAnswer(question: TkaQuestion): QuizAnswerValue {
  if (question.type === 'multi_choice') {
    return { kind: 'multi', indices: [] };
  }
  if (question.type === 'short_answer') {
    return { kind: 'short', text: '' };
  }
  return { kind: 'single', index: null };
}

function isAnswerFilled(val: QuizAnswerValue | undefined): boolean {
  if (!val) return false;
  if (val.kind === 'single') return val.index !== null;
  if (val.kind === 'multi') return val.indices.length > 0;
  return val.text.trim().length > 0;
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function normalizeShortText(str: string): string {
  return str
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/,/g, '.');
}

function evaluateQuestion(
  q: TkaQuestion,
  ans: QuizAnswerValue | undefined
): QuizAttemptQuestionDetail {
  const maxPoints = q.weight && q.weight > 0 ? q.weight : 20;

  if (q.type === 'short_answer') {
    const rawUser = ans && ans.kind === 'short' ? ans.text.trim() : '';
    const acceptedList = (q.shortAnswerText || '')
      .split(',')
      .map((item) => normalizeShortText(item))
      .filter(Boolean);
    const isCorrect =
      rawUser.length > 0 && acceptedList.includes(normalizeShortText(rawUser));
    return {
      questionId: q.id,
      topicTag: q.topicTag || 'Umum',
      isCorrect,
      earnedPoints: isCorrect ? maxPoints : 0,
      maxPoints,
      userAnswerLabel: rawUser || 'Tidak dijawab',
      correctAnswerLabel: (q.shortAnswerText || '').split(',')[0]?.trim() || '-',
    };
  }

  const options = q.options ?? (q.type === 'true_false' ? ['Benar', 'Salah'] : []);
  const correctIndices = [...(q.correctIndices ?? [0])].sort((a, b) => a - b);
  const correctAnswerLabel =
    correctIndices.map((idx) => options[idx] ?? `Opsi ${idx + 1}`).join(' & ') || '-';

  if (q.type === 'multi_choice') {
    const chosen =
      ans && ans.kind === 'multi' ? [...ans.indices].sort((a, b) => a - b) : [];
    const isCorrect =
      chosen.length === correctIndices.length &&
      chosen.every((val, idx) => val === correctIndices[idx]);
    const userAnswerLabel =
      chosen.length > 0
        ? chosen.map((idx) => options[idx] ?? `Opsi ${idx + 1}`).join(' & ')
        : 'Tidak dijawab';

    return {
      questionId: q.id,
      topicTag: q.topicTag || 'Umum',
      isCorrect,
      earnedPoints: isCorrect ? maxPoints : 0,
      maxPoints,
      userAnswerLabel,
      correctAnswerLabel,
    };
  }

  const selectedIndex = ans && ans.kind === 'single' ? ans.index : null;
  const isCorrect = selectedIndex !== null && correctIndices.includes(selectedIndex);
  const userAnswerLabel =
    selectedIndex !== null ? options[selectedIndex] ?? `Opsi ${selectedIndex + 1}` : 'Tidak dijawab';

  return {
    questionId: q.id,
    topicTag: q.topicTag || 'Umum',
    isCorrect,
    earnedPoints: isCorrect ? maxPoints : 0,
    maxPoints,
    userAnswerLabel,
    correctAnswerLabel,
  };
}

export function TkaExamRunner({
  quiz,
  participantName,
  onCompleteAttempt,
  onExit,
}: TkaExamRunnerProps) {
  const totalSec = Math.max(60, quiz.durationMinutes * 60);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, QuizAnswerValue>>(() => {
    const init: Record<string, QuizAnswerValue> = {};
    quiz.questions.forEach((q) => {
      init[q.id] = createInitialAnswer(q);
    });
    return init;
  });
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [remainingSec, setRemainingSec] = useState(totalSec);
  const [fontScale, setFontScale] = useState<FontScale>('md');
  const [showNavDrawer, setShowNavDrawer] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<QuizAttemptRecord | null>(null);

  const submittedRef = useRef(false);
  const startedAtRef = useRef(Date.now());

  const finalizeExam = useCallback(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setConfirmSubmitOpen(false);

    const details = quiz.questions.map((q) => evaluateQuestion(q, answers[q.id]));
    const totalPoints = details.reduce((s, d) => s + d.maxPoints, 0);
    const earnedPoints = details.reduce((s, d) => s + d.earnedPoints, 0);
    const correctCount = details.filter((d) => d.isCorrect).length;
    const score100 = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0;
    const durationSpentSec = Math.max(
      1,
      Math.min(totalSec, Math.round((Date.now() - startedAtRef.current) / 1000))
    );

    const record: QuizAttemptRecord = {
      id: `qatt-${Date.now()}`,
      quizId: quiz.id,
      quizCode: quiz.code,
      quizTitle: quiz.title,
      sourceType: quiz.sourceType,
      jenjang: quiz.jenjang,
      kelas: quiz.kelas,
      mataPelajaran: quiz.mataPelajaran,
      materi: quiz.materi,
      participantName: participantName.trim() || 'Peserta Latihan',
      score100,
      correctCount,
      totalQuestions: quiz.questions.length,
      durationSpentSec,
      completedAt: new Date().toISOString(),
      details,
    };

    setSubmittedRecord(record);
    onCompleteAttempt(record);
  }, [answers, onCompleteAttempt, participantName, quiz, totalSec]);

  useEffect(() => {
    if (submittedRecord) return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          finalizeExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finalizeExam, submittedRecord]);

  const currentQuestion = quiz.questions[currentIndex];
  const answeredCount = useMemo(
    () => quiz.questions.filter((q) => isAnswerFilled(answers[q.id])).length,
    [answers, quiz.questions]
  );

  const handleRestart = () => {
    submittedRef.current = false;
    startedAtRef.current = Date.now();
    const init: Record<string, QuizAnswerValue> = {};
    quiz.questions.forEach((q) => {
      init[q.id] = createInitialAnswer(q);
    });
    setAnswers(init);
    setFlaggedIds([]);
    setCurrentIndex(0);
    setRemainingSec(totalSec);
    setSubmittedRecord(null);
  };

  /* --------------------------- RESULT & REVIEW UI --------------------------- */
  if (submittedRecord) {
    const topicBreakdown = new Map<string, { correct: number; total: number }>();
    submittedRecord.details.forEach((d) => {
      const prev = topicBreakdown.get(d.topicTag) ?? { correct: 0, total: 0 };
      topicBreakdown.set(d.topicTag, {
        correct: prev.correct + (d.isCorrect ? 1 : 0),
        total: prev.total + 1,
      });
    });

    const assessmentLabel =
      QUIZ_ASSESSMENT_LABELS[quiz.assessmentType ?? 'tka'];
    const predikat =
      submittedRecord.score100 >= 85
        ? `Sangat Baik · Siap ${assessmentLabel}`
        : submittedRecord.score100 >= 70
        ? 'Baik · Terus Berlatih'
        : 'Perlu Penguatan Materi';

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#52607A] hover:text-[#172B59] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali ke Daftar Quiz
          </button>
          <button
            type="button"
            onClick={handleRestart}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#3478F6] bg-[#E9EFFB] hover:bg-[#BBD4FF]/50 rounded-lg cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Kerjakan Ulang
          </button>
        </div>

        {/* Ringkasan Skor */}
        <section className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 pb-6 border-b border-[#D9E2F2]">
            <div>
              <p className="text-xs font-semibold text-[#3478F6] mb-1">
                Hasil Asesmen {QUIZ_ASSESSMENT_LABELS[quiz.assessmentType ?? 'tka']} ·{' '}
                {getEducationLevelLabel(quiz.jenjang)} · {quiz.mataPelajaran}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#172B59]">{quiz.title}</h1>
              <p className="text-xs text-[#52607A] mt-1">
                Peserta: <strong className="text-[#172B59]">{submittedRecord.participantName}</strong> · Kode:{' '}
                <span className="font-mono font-semibold text-[#8157D9]">{quiz.code}</span>
              </p>
            </div>

            <div className="flex items-center gap-4 bg-[#F2F5FC] border border-[#D9E2F2] rounded-xl px-5 py-4 shrink-0">
              <div>
                <p className="text-xs text-[#52607A]">Skor Akhir</p>
                <p className="font-mono tabular-nums text-3xl font-bold text-[#172B59]">
                  {submittedRecord.score100}
                  <span className="text-sm font-medium text-[#52607A]">/100</span>
                </p>
              </div>
              <div className="h-10 w-px bg-[#D9E2F2]" aria-hidden="true" />
              <div className="text-xs space-y-1">
                <p className="font-semibold text-[#25B98A]">{predikat}</p>
                <p className="text-[#52607A] font-mono tabular-nums">
                  {submittedRecord.correctCount}/{submittedRecord.totalQuestions} benar ·{' '}
                  {formatTimer(submittedRecord.durationSpentSec)}
                </p>
              </div>
            </div>
          </div>

          {/* Analisis per Kompetensi / Topik */}
          <div>
            <h2 className="text-sm font-bold text-[#172B59] mb-3">
              Pemetaan Kompetensi & Topik Soal
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {Array.from(topicBreakdown.entries()).map(([topic, stat]) => {
                const pct = Math.round((stat.correct / stat.total) * 100);
                return (
                  <div
                    key={topic}
                    className="p-3.5 rounded-xl bg-[#F2F5FC] border border-[#D9E2F2] space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#172B59] truncate">{topic}</span>
                      <span className="font-mono tabular-nums font-bold text-[#3478F6]">
                        {stat.correct}/{stat.total}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#D9E2F2] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: pct >= 75 ? '#25B98A' : pct >= 50 ? '#3478F6' : '#8157D9',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Pembahasan Lengkap Tiap Soal */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-[#172B59]">
            Pembahasan Soal ({quiz.questions.length} Nomor)
          </h2>
          <div className="space-y-4">
            {quiz.questions.map((q, idx) => {
              const detail = submittedRecord.details[idx];
              return (
                <article
                  key={q.id}
                  className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl p-5 sm:p-6 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold">
                      <span className="font-mono tabular-nums px-2.5 py-0.5 rounded bg-[#E9EFFB] text-[#172B59]">
                        Soal {idx + 1}
                      </span>
                      <span className="text-[#8157D9]">{q.topicTag}</span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                        detail.isCorrect ? 'text-[#059669]' : 'text-[#DC2626]'
                      }`}
                    >
                      {detail.isCorrect ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          Benar (+{detail.earnedPoints} poin)
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4" />
                          Belum Tepat (0/{detail.maxPoints} poin)
                        </>
                      )}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-[#172B59] leading-relaxed">
                    {q.prompt}
                  </p>

                  <div className="grid sm:grid-cols-2 gap-3 text-xs pt-1">
                    <div className="p-3 rounded-lg bg-[#F2F5FC] border border-[#D9E2F2]">
                      <p className="text-[#52607A] mb-0.5">Jawaban Anda</p>
                      <p
                        className={`font-semibold ${
                          detail.isCorrect ? 'text-[#059669]' : 'text-[#DC2626]'
                        }`}
                      >
                        {detail.userAnswerLabel}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-[#F2F5FC] border border-[#D9E2F2]">
                      <p className="text-[#52607A] mb-0.5">Kunci Jawaban</p>
                      <p className="font-semibold text-[#172B59]">{detail.correctAnswerLabel}</p>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-lg bg-[#E9EFFB]/70 border border-[#BBD4FF] text-xs text-[#172B59] leading-relaxed">
                    <strong className="font-semibold text-[#3478F6]">Pembahasan: </strong>
                    {q.explanation}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  if (!currentQuestion) {
    return null;
  }

  const currentAnswer = answers[currentQuestion.id];
  const isFlagged = flaggedIds.includes(currentQuestion.id);
  const hasStimulus = Boolean(currentQuestion.stimulusText?.trim());
  const textSizeClass =
    fontScale === 'sm' ? 'text-sm' : fontScale === 'lg' ? 'text-base sm:text-lg' : 'text-[15px]';

  const typeLabel =
    currentQuestion.type === 'multi_choice'
      ? 'Pilihan Ganda Kompleks (Pilih lebih dari satu)'
      : currentQuestion.type === 'true_false'
      ? 'Benar / Salah'
      : currentQuestion.type === 'short_answer'
      ? 'Isian Singkat'
      : 'Pilihan Ganda';

  const toggleFlag = () => {
    setFlaggedIds((prev) =>
      prev.includes(currentQuestion.id)
        ? prev.filter((id) => id !== currentQuestion.id)
        : [...prev, currentQuestion.id]
    );
  };

  const handleSelectSingle = (index: number) => {
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: { kind: 'single', index },
    }));
  };

  const handleToggleMulti = (index: number) => {
    setAnswers((prev) => {
      const existing = prev[currentQuestion.id];
      const currentIndices = existing && existing.kind === 'multi' ? existing.indices : [];
      const nextIndices = currentIndices.includes(index)
        ? currentIndices.filter((i) => i !== index)
        : [...currentIndices, index];
      return {
        ...prev,
        [currentQuestion.id]: { kind: 'multi', indices: nextIndices },
      };
    });
  };

  const handleChangeShort = (text: string) => {
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: { kind: 'short', text },
    }));
  };

  const optionsList =
    currentQuestion.options ??
    (currentQuestion.type === 'true_false' ? ['Benar', 'Salah'] : []);

  const navigatorContent = (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-[#172B59]">Navigasi Soal</h2>
        <span className="font-mono tabular-nums text-xs text-[#52607A]">
          {answeredCount}/{quiz.questions.length} terisi
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {quiz.questions.map((q, idx) => {
          const filled = isAnswerFilled(answers[q.id]);
          const flagged = flaggedIds.includes(q.id);
          const isCurrent = idx === currentIndex;

          let btnStyle =
            'bg-[#F2F5FC] text-[#1C2435] border-[#D9E2F2] hover:border-[#3478F6]';
          if (flagged) {
            btnStyle = 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]';
          } else if (filled) {
            btnStyle = 'bg-[#172B59] text-white border-[#172B59]';
          }

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => {
                setCurrentIndex(idx);
                setShowNavDrawer(false);
              }}
              className={`h-10 rounded-lg border font-mono tabular-nums text-xs font-bold transition-all cursor-pointer ${btnStyle} ${
                isCurrent ? 'ring-2 ring-[#3478F6] ring-offset-1' : ''
              }`}
              aria-label={`Nomor soal ${idx + 1}`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>

      <div className="pt-3 border-t border-[#D9E2F2] space-y-1.5 text-[11px] text-[#52607A]">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-[#172B59] inline-block shrink-0" />
          <span>Sudah dijawab</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-[#FEF3C7] border border-[#F59E0B] inline-block shrink-0" />
          <span>Ditandai Ragu-ragu</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded bg-[#F2F5FC] border border-[#D9E2F2] inline-block shrink-0" />
          <span>Belum dijawab</span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setConfirmSubmitOpen(true)}
        className="w-full py-2.5 px-4 text-xs font-bold text-white bg-[#25B98A] hover:bg-[#1E9F76] rounded-xl transition-colors cursor-pointer"
      >
        Selesai &amp; Kumpulkan
      </button>
    </div>
  );

  /* ----------------------------- FOCUSED TKA CBT UI ---------------------------- */
  return (
    <div className="space-y-5">
      {/* Header Ujian Fokus TKA */}
      <header className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExit}
            className="p-2 -ml-1 text-[#52607A] hover:text-[#172B59] hover:bg-[#F2F5FC] rounded-lg transition-colors cursor-pointer"
            aria-label="Keluar dari sesi ujian"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-[#3478F6]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                Mode Fokus · Asesmen {QUIZ_ASSESSMENT_LABELS[quiz.assessmentType ?? 'tka']} ·{' '}
                {getEducationLevelLabel(quiz.jenjang)}
              </span>
            </div>
            <h1 className="text-sm sm:text-base font-bold text-[#172B59] truncate">
              {quiz.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Pengatur Ukuran Teks */}
          <div
            className="hidden sm:inline-flex items-center bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg p-0.5 text-xs"
            role="group"
            aria-label="Ukuran huruf soal"
          >
            {(['sm', 'md', 'lg'] as FontScale[]).map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setFontScale(sc)}
                className={`px-2 py-1 rounded font-semibold cursor-pointer ${
                  fontScale === sc
                    ? 'bg-[#FFFFFF] text-[#172B59] shadow-sm'
                    : 'text-[#52607A] hover:text-[#172B59]'
                }`}
              >
                {sc === 'sm' ? 'A-' : sc === 'md' ? 'A' : 'A+'}
              </button>
            ))}
          </div>

          {/* Timer Ujian */}
          <div
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-mono tabular-nums text-xs sm:text-sm font-bold ${
              remainingSec <= 120
                ? 'bg-[#FEE2E2] border-[#FCA5A5] text-[#B91C1C]'
                : 'bg-[#F2F5FC] border-[#D9E2F2] text-[#172B59]'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            {formatTimer(remainingSec)}
          </div>

          <button
            type="button"
            onClick={() => setShowNavDrawer((prev) => !prev)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D9E2F2] bg-[#FFFFFF] text-xs font-semibold text-[#172B59] cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Soal
          </button>
        </div>
      </header>

      {/* Mobile Navigator Drawer */}
      {showNavDrawer && (
        <div className="lg:hidden bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl p-4">
          {navigatorContent}
        </div>
      )}

      {/* Main CBT Grid */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-9 space-y-4">
          <div
            className={`grid gap-5 ${
              hasStimulus ? 'md:grid-cols-12' : 'grid-cols-1'
            }`}
          >
            {/* Panel Stimulus / Wacana (Ala TKA) */}
            {hasStimulus && (
              <section className="md:col-span-5 bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl p-5 sm:p-6 md:max-h-[560px] md:overflow-y-auto space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-[#3478F6]">
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>{currentQuestion.stimulusTitle || 'Wacana / Stimulus'}</span>
                </div>
                <div
                  className={`${textSizeClass} text-[#1C2435]/90 leading-relaxed whitespace-pre-line`}
                >
                  {currentQuestion.stimulusText}
                </div>
              </section>
            )}

            {/* Panel Soal & Jawaban */}
            <section
              className={`${
                hasStimulus ? 'md:col-span-7' : ''
              } bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl p-5 sm:p-6 space-y-5`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#D9E2F2]">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono tabular-nums font-bold px-2.5 py-1 rounded bg-[#172B59] text-white">
                    Soal {currentIndex + 1} / {quiz.questions.length}
                  </span>
                  <span className="font-semibold text-[#8157D9]">
                    {currentQuestion.topicTag}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-[#52607A]">{typeLabel}</span>
              </div>

              <p className={`${textSizeClass} font-semibold text-[#172B59] leading-relaxed`}>
                {currentQuestion.prompt}
              </p>

              {/* Opsi Jawaban */}
              {currentQuestion.type === 'short_answer' ? (
                <div className="space-y-2">
                  <label
                    htmlFor="tka-short-answer"
                    className="block text-xs font-semibold text-[#52607A]"
                  >
                    Ketik jawaban singkat Anda:
                  </label>
                  <input
                    id="tka-short-answer"
                    type="text"
                    value={currentAnswer?.kind === 'short' ? currentAnswer.text : ''}
                    onChange={(e) => handleChangeShort(e.target.value)}
                    placeholder="Masukkan angka atau kata singkat..."
                    className="w-full px-4 py-3 text-sm font-mono bg-[#F2F5FC] border border-[#D9E2F2] rounded-xl text-[#172B59] focus:outline-none focus:ring-2 focus:ring-[#3478F6]/30 focus:border-[#3478F6]"
                  />
                </div>
              ) : currentQuestion.type === 'multi_choice' ? (
                <div className="space-y-2.5">
                  {optionsList.map((opt, idx) => {
                    const selected =
                      currentAnswer?.kind === 'multi' && currentAnswer.indices.includes(idx);
                    const letter = String.fromCharCode(65 + idx);
                    return (
                      <button
                        key={`${currentQuestion.id}-${idx}`}
                        type="button"
                        onClick={() => handleToggleMulti(idx)}
                        className={`w-full text-left p-3.5 rounded-xl border flex items-start gap-3 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#E9EFFB] border-[#3478F6] text-[#172B59]'
                            : 'bg-[#F2F5FC]/60 border-[#D9E2F2] text-[#1C2435] hover:border-[#3478F6]/60'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-md border flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                            selected
                              ? 'bg-[#3478F6] border-[#3478F6] text-white'
                              : 'bg-[#FFFFFF] border-[#CBD5E1] text-[#52607A]'
                          }`}
                        >
                          {selected ? '✓' : letter}
                        </span>
                        <span className={`${textSizeClass} leading-relaxed`}>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {optionsList.map((opt, idx) => {
                    const selected =
                      currentAnswer?.kind === 'single' && currentAnswer.index === idx;
                    const letter =
                      currentQuestion.type === 'true_false'
                        ? idx === 0
                          ? 'B'
                          : 'S'
                        : String.fromCharCode(65 + idx);
                    return (
                      <button
                        key={`${currentQuestion.id}-${idx}`}
                        type="button"
                        onClick={() => handleSelectSingle(idx)}
                        className={`w-full text-left p-3.5 rounded-xl border flex items-start gap-3 transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#E9EFFB] border-[#3478F6] text-[#172B59]'
                            : 'bg-[#F2F5FC]/60 border-[#D9E2F2] text-[#1C2435] hover:border-[#3478F6]/60'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                            selected
                              ? 'bg-[#172B59] border-[#172B59] text-white'
                              : 'bg-[#FFFFFF] border-[#CBD5E1] text-[#52607A]'
                          }`}
                        >
                          {letter}
                        </span>
                        <span className={`${textSizeClass} leading-relaxed`}>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Kontrol Bawah Soal */}
              <div className="pt-4 border-t border-[#D9E2F2] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-[#D9E2F2] text-[#172B59] disabled:opacity-40 hover:bg-[#F2F5FC] cursor-pointer disabled:cursor-not-allowed"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Sebelumnya
                </button>

                <button
                  type="button"
                  onClick={toggleFlag}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    isFlagged
                      ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#92400E]'
                      : 'bg-[#FFFFFF] border-[#D9E2F2] text-[#52607A] hover:text-[#172B59]'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  {isFlagged ? 'Ragu-ragu Aktif' : 'Tandai Ragu-ragu'}
                </button>

                {currentIndex < quiz.questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((i) => Math.min(quiz.questions.length - 1, i + 1))
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#3478F6] hover:bg-[#2563EB] text-white cursor-pointer"
                  >
                    Berikutnya
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmSubmitOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#25B98A] hover:bg-[#1E9F76] text-white cursor-pointer"
                  >
                    Kumpulkan Jawaban
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>

        {/* Desktop Question Navigator */}
        <aside className="hidden lg:block lg:col-span-3 bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl p-5 sticky top-24">
          {navigatorContent}
        </aside>
      </div>

      {/* Modal Konfirmasi Kumpulkan */}
      {confirmSubmitOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#172B59]/55"
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmSubmitOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#FFFFFF] border border-[#D9E2F2] rounded-2xl p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-[#3478F6] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#172B59]">
                  Kumpulkan Jawaban Asesmen?
                </h3>
                <p className="text-xs text-[#52607A] leading-relaxed">
                  Anda telah menjawab{' '}
                  <strong className="text-[#172B59]">
                    {answeredCount} dari {quiz.questions.length} soal
                  </strong>
                  {flaggedIds.length > 0
                    ? ` (masih ada ${flaggedIds.length} soal bertanda ragu-ragu)`
                    : ''}
                  . Setelah dikumpulkan, Anda dapat melihat skor dan pembahasan lengkap.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSubmitOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-[#52607A] hover:text-[#172B59] cursor-pointer"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                onClick={finalizeExam}
                className="px-4 py-2 text-xs font-bold text-white bg-[#25B98A] hover:bg-[#1E9F76] rounded-lg cursor-pointer"
              >
                Ya, Kumpulkan Sekarang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

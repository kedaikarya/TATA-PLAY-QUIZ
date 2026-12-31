import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Clock, X } from 'lucide-react';
import { GameRunResult, QuizGameConfig } from '../../../types/play';
import { calculateAccuracy } from '../../../utils/playScoring';
import { playSoundCue } from '../../../utils/playSound';

interface QuizEngineProps {
  config: QuizGameConfig;
  muted: boolean;
  onComplete: (result: GameRunResult) => void;
}

export function QuizEngine({ config, muted, onComplete }: QuizEngineProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(
    config.questions[0]?.timeLimitSec ?? config.defaultTimeLimitSec
  );
  const startedAtRef = useRef<number>(Date.now());

  const totalQuestions = config.questions.length;
  const currentQuestion = config.questions[currentIndex];
  const isAnswered = selectedOption !== null || timedOut;
  const pointsPerQuestion = 20;
  const maxScore = totalQuestions * pointsPerQuestion;

  useEffect(() => {
    if (!config.timerEnabled || isAnswered) return;
    if (timeLeft <= 0) {
      setTimedOut(true);
      playSoundCue('wrong', muted);
      return;
    }
    const timer = window.setTimeout(() => setTimeLeft((prev) => prev - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [config.timerEnabled, isAnswered, muted, timeLeft]);

  const handleSelectOption = (optionIndex: number) => {
    if (isAnswered) return;
    setSelectedOption(optionIndex);
    const isCorrect = optionIndex === currentQuestion.correctIndex;
    if (isCorrect) {
      setScore((prev) => prev + pointsPerQuestion);
      setCorrectCount((prev) => prev + 1);
      playSoundCue('correct', muted);
    } else {
      playSoundCue('wrong', muted);
    }
  };

  const handleNext = () => {
    if (currentIndex + 1 >= totalQuestions) {
      const durationSpentSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      onComplete({
        score,
        maxScore,
        accuracy: calculateAccuracy(score, maxScore),
        durationSpentSec,
        correctCount,
        totalCount: totalQuestions,
        summaryText: `Berhasil menjawab benar ${correctCount} dari ${totalQuestions} pertanyaan kuis.`,
      });
      return;
    }
    const nextIdx = currentIndex + 1;
    setCurrentIndex(nextIdx);
    setSelectedOption(null);
    setTimedOut(false);
    setTimeLeft(config.questions[nextIdx]?.timeLimitSec ?? config.defaultTimeLimitSec);
    playSoundCue('tap', muted);
  };

  const progressPct = Math.round(((currentIndex + (isAnswered ? 1 : 0)) / totalQuestions) * 100);
  const optionLetters = ['A', 'B', 'C', 'D'];

  return (
    <div className="space-y-6 tp-fade-in">
      {/* Progress & HUD bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-4 text-sm">
          <span className="font-mono tabular-nums font-bold text-[#172B59] dark:text-white">
            Soal {currentIndex + 1}/{totalQuestions}
          </span>
          <span className="text-[#BBD4FF] dark:text-[#263663]" aria-hidden="true">|</span>
          <span className="font-mono tabular-nums font-bold text-[#3478F6] dark:text-[#93C5FD]">
            Skor {score}
          </span>
        </div>

        {config.timerEnabled && (
          <div
            className={`inline-flex items-center gap-1.5 font-mono tabular-nums text-sm font-bold ${
              timeLeft <= 5 && !isAnswered
                ? 'text-[#DC2626] dark:text-[#FCA5A5]'
                : 'text-[#172B59] dark:text-white'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{timeLeft} dtk</span>
          </div>
        )}
      </div>

      <div className="h-2.5 bg-[#E9EFFB] dark:bg-[#0B132B] rounded-full overflow-hidden border border-[#D9E2F2]/60 dark:border-[#263663]">
        <div
          className="h-full bg-[#3478F6] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Pertanyaan */}
      <div className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
        <h2 className="text-xl sm:text-2xl font-bold text-[#172B59] dark:text-white leading-snug">
          {currentQuestion.question}
        </h2>

        <div className="grid sm:grid-cols-2 gap-3.5">
          {currentQuestion.options.map((opt, idx) => {
            const isSelected = selectedOption === idx;
            const isCorrect = idx === currentQuestion.correctIndex;

            let cardStyle =
              'bg-[#F2F5FC] dark:bg-[#0B132B] border-[#D9E2F2] dark:border-[#263663] text-[#1C2435] dark:text-[#E5ECFA] hover:border-[#3478F6] hover:bg-[#E9EFFB] dark:hover:bg-[#1C2A52]';
            if (isAnswered) {
              if (isCorrect) {
                cardStyle =
                  'bg-[#25B98A]/12 dark:bg-[#25B98A]/20 border-[#25B98A] text-[#172B59] dark:text-white';
              } else if (isSelected && !isCorrect) {
                cardStyle =
                  'bg-[#DC2626]/10 dark:bg-[#DC2626]/20 border-[#DC2626] text-[#172B59] dark:text-white';
              } else {
                cardStyle =
                  'bg-[#F2F5FC] dark:bg-[#0B132B]/70 border-[#D9E2F2] dark:border-[#263663] text-[#1C2435]/50 dark:text-[#9FB0D4]/55';
              }
            }

            return (
              <button
                key={opt}
                type="button"
                disabled={isAnswered}
                onClick={() => handleSelectOption(idx)}
                className={`w-full text-left min-h-[58px] px-4 py-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${cardStyle} ${
                  isAnswered ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-[#FFFFFF] dark:bg-[#1C2A52] border border-[#D9E2F2] dark:border-[#263663] flex items-center justify-center font-mono text-xs font-bold text-[#172B59] dark:text-white shrink-0">
                    {optionLetters[idx]}
                  </span>
                  <span className="text-sm sm:text-base font-medium leading-snug">{opt}</span>
                </span>
                {isAnswered && isCorrect && (
                  <Check className="w-5 h-5 text-[#25B98A] dark:text-[#6EE7B7] shrink-0" strokeWidth={2.5} />
                )}
                {isAnswered && isSelected && !isCorrect && (
                  <X className="w-5 h-5 text-[#DC2626] dark:text-[#FCA5A5] shrink-0" strokeWidth={2.5} />
                )}
              </button>
            );
          })}
        </div>

        {/* Umpan balik & pembahasan */}
        {isAnswered && (
          <div className="pt-5 border-t border-[#D9E2F2] dark:border-[#263663] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p
                className={`text-sm font-bold ${
                  selectedOption === currentQuestion.correctIndex
                    ? 'text-[#059669] dark:text-[#6EE7B7]'
                    : 'text-[#8157D9] dark:text-[#C4B5FD]'
                }`}
              >
                {timedOut
                  ? 'Waktu habis'
                  : selectedOption === currentQuestion.correctIndex
                  ? `Jawaban benar (+${pointsPerQuestion} poin)`
                  : 'Jawaban belum tepat'}
              </p>
              <p className="text-sm text-[#52607A] dark:text-[#CBD5F0] leading-relaxed">
                {currentQuestion.explanation}
              </p>
            </div>
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 text-sm font-bold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {currentIndex + 1 >= totalQuestions ? 'Lihat Hasil Akhir' : 'Pertanyaan Berikutnya'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

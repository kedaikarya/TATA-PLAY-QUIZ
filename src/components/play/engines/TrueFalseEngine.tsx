import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import { GameRunResult, TrueFalseGameConfig } from '../../../types/play';
import { calculateAccuracy } from '../../../utils/playScoring';
import { playSoundCue } from '../../../utils/playSound';

interface TrueFalseEngineProps {
  config: TrueFalseGameConfig;
  muted: boolean;
  onComplete: (result: GameRunResult) => void;
}

export function TrueFalseEngine({ config, muted, onComplete }: TrueFalseEngineProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswer, setUserAnswer] = useState<boolean | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const startedAtRef = useRef<number>(Date.now());

  const total = config.statements.length;
  const currentItem = config.statements[currentIndex];
  const isAnswered = userAnswer !== null;
  const basePoints = 15;
  const maxScore = total * basePoints;

  const handleAnswer = useCallback(
    (answer: boolean) => {
      if (userAnswer !== null) return;
      setUserAnswer(answer);
      const isCorrect = answer === currentItem.isTrue;
      if (isCorrect) {
        setScore((prev) => prev + basePoints);
        setStreak((prev) => prev + 1);
        setCorrectCount((prev) => prev + 1);
        playSoundCue('correct', muted);
      } else {
        setStreak(0);
        playSoundCue('wrong', muted);
      }
    },
    [currentItem.isTrue, muted, userAnswer]
  );

  const handleNext = useCallback(() => {
    if (currentIndex + 1 >= total) {
      const durationSpentSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      onComplete({
        score,
        maxScore,
        accuracy: calculateAccuracy(score, maxScore),
        durationSpentSec,
        correctCount,
        totalCount: total,
        summaryText: `Berhasil menilai benar ${correctCount} dari ${total} pernyataan fakta.`,
      });
      return;
    }
    setCurrentIndex((prev) => prev + 1);
    setUserAnswer(null);
    playSoundCue('tap', muted);
  }, [correctCount, currentIndex, maxScore, muted, onComplete, score, total]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (userAnswer === null) {
        if (e.key === 'b' || e.key === 'B' || e.key === 'ArrowLeft') handleAnswer(true);
        if (e.key === 's' || e.key === 'S' || e.key === 'ArrowRight') handleAnswer(false);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAnswer, handleNext, userAnswer]);

  const progressPct = Math.round(((currentIndex + (isAnswered ? 1 : 0)) / total) * 100);

  return (
    <div className="space-y-6 tp-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-4 text-sm">
          <span className="font-mono tabular-nums font-bold text-[#172B59] dark:text-white">
            Pernyataan {currentIndex + 1}/{total}
          </span>
          <span className="text-[#BBD4FF] dark:text-[#263663]" aria-hidden="true">|</span>
          <span className="font-mono tabular-nums font-bold text-[#25B98A] dark:text-[#6EE7B7]">
            Skor {score}
          </span>
        </div>
        <span className="text-xs font-bold text-[#8157D9] dark:text-[#C4B5FD] tabular-nums">
          Beruntun benar: {streak}
        </span>
      </div>

      <div className="h-2.5 bg-[#E9EFFB] dark:bg-[#0B132B] rounded-full overflow-hidden border border-[#D9E2F2]/60 dark:border-[#263663]">
        <div
          className="h-full bg-[#25B98A] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-6 sm:p-10 text-center space-y-8 shadow-sm">
        <div className="space-y-3 max-w-2xl mx-auto">
          {currentItem.tag && (
            <p className="text-xs font-bold text-[#25B98A] dark:text-[#6EE7B7]">
              {currentItem.tag}
            </p>
          )}
          <h2 className="text-xl sm:text-3xl font-bold text-[#172B59] dark:text-white leading-snug">
            “{currentItem.statement}”
          </h2>
          <p className="text-xs text-[#52607A] dark:text-[#9FB0D4]">
            Pintasan keyboard: B / ← untuk Benar · S / → untuk Salah
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 max-w-lg mx-auto">
          <button
            type="button"
            disabled={isAnswered}
            onClick={() => handleAnswer(true)}
            className={`min-h-[88px] rounded-2xl border-2 px-5 py-4 flex flex-col items-center justify-center gap-1.5 transition-all ${
              isAnswered
                ? currentItem.isTrue
                  ? 'bg-[#25B98A]/15 dark:bg-[#25B98A]/25 border-[#25B98A] text-[#172B59] dark:text-white'
                  : userAnswer === true
                  ? 'bg-[#DC2626]/12 dark:bg-[#DC2626]/20 border-[#DC2626] text-[#172B59] dark:text-white'
                  : 'bg-[#F2F5FC] dark:bg-[#0B132B] border-[#D9E2F2] dark:border-[#263663] text-[#1C2435]/40 dark:text-[#9FB0D4]/45'
                : 'bg-[#FFFFFF] dark:bg-[#0B132B] border-[#25B98A] text-[#172B59] dark:text-white hover:bg-[#25B98A] hover:text-white cursor-pointer'
            }`}
          >
            <Check className="w-6 h-6" strokeWidth={2.5} />
            <span className="text-base font-bold">Benar</span>
          </button>

          <button
            type="button"
            disabled={isAnswered}
            onClick={() => handleAnswer(false)}
            className={`min-h-[88px] rounded-2xl border-2 px-5 py-4 flex flex-col items-center justify-center gap-1.5 transition-all ${
              isAnswered
                ? !currentItem.isTrue
                  ? 'bg-[#25B98A]/15 dark:bg-[#25B98A]/25 border-[#25B98A] text-[#172B59] dark:text-white'
                  : userAnswer === false
                  ? 'bg-[#DC2626]/12 dark:bg-[#DC2626]/20 border-[#DC2626] text-[#172B59] dark:text-white'
                  : 'bg-[#F2F5FC] dark:bg-[#0B132B] border-[#D9E2F2] dark:border-[#263663] text-[#1C2435]/40 dark:text-[#9FB0D4]/45'
                : 'bg-[#FFFFFF] dark:bg-[#0B132B] border-[#172B59] dark:border-[#60A5FA] text-[#172B59] dark:text-white hover:bg-[#172B59] dark:hover:bg-[#3478F6] hover:text-white cursor-pointer'
            }`}
          >
            <X className="w-6 h-6" strokeWidth={2.5} />
            <span className="text-base font-bold">Salah</span>
          </button>
        </div>

        {isAnswered && (
          <div className="max-w-2xl mx-auto pt-6 border-t border-[#D9E2F2] dark:border-[#263663] space-y-4">
            <div className="space-y-1">
              <p
                className={`text-sm font-bold ${
                  userAnswer === currentItem.isTrue
                    ? 'text-[#059669] dark:text-[#6EE7B7]'
                    : 'text-[#8157D9] dark:text-[#C4B5FD]'
                }`}
              >
                {userAnswer === currentItem.isTrue
                  ? `Penilaian tepat (+${basePoints} poin)`
                  : `Kurang tepat · Jawaban benar: ${currentItem.isTrue ? 'Benar' : 'Salah'}`}
              </p>
              <p className="text-sm text-[#52607A] dark:text-[#CBD5F0] leading-relaxed">
                {currentItem.explanation}
              </p>
            </div>
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2.5 text-sm font-bold text-white bg-[#25B98A] hover:bg-[#1fa177] rounded-xl transition-colors cursor-pointer"
            >
              {currentIndex + 1 >= total ? 'Lihat Hasil Akhir' : 'Kartu Berikutnya'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

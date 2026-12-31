import { useRef, useState } from 'react';
import { ArrowRight, Check, HelpCircle, RotateCcw } from 'lucide-react';
import { GameRunResult, WordGameConfig } from '../../../types/play';
import { calculateAccuracy } from '../../../utils/playScoring';
import { playSoundCue } from '../../../utils/playSound';

interface WordGameEngineProps {
  config: WordGameConfig;
  muted: boolean;
  onComplete: (result: GameRunResult) => void;
}

export function WordGameEngine({ config, muted, onComplete }: WordGameEngineProps) {
  const [roundIndex, setRoundIndex] = useState(0);
  const [usedTileIndices, setUsedTileIndices] = useState<number[]>([]);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'correct'>('playing');
  const [hintsUsedInRound, setHintsUsedInRound] = useState(0);
  const startedAtRef = useRef<number>(Date.now());

  const totalRounds = config.rounds.length;
  const currentRound = config.rounds[roundIndex];
  const answerChars = currentRound.answer.toUpperCase().split('');
  const maxPointsPerRound = 25;
  const maxScore = totalRounds * maxPointsPerRound;

  const builtWord = usedTileIndices
    .map((tileIdx) => currentRound.scrambledLetters[tileIdx])
    .join('');

  const handlePickTile = (tileIdx: number) => {
    if (status === 'correct' || usedTileIndices.includes(tileIdx)) return;
    if (usedTileIndices.length >= answerChars.length) return;
    setUsedTileIndices((prev) => [...prev, tileIdx]);
    setStatus('playing');
    playSoundCue('tap', muted);
  };

  const handleRemoveSlot = (slotIdx: number) => {
    if (status === 'correct') return;
    setUsedTileIndices((prev) => prev.filter((_, idx) => idx !== slotIdx));
    setStatus('playing');
    playSoundCue('tap', muted);
  };

  const handleClear = () => {
    if (status === 'correct') return;
    setUsedTileIndices([]);
    setStatus('playing');
    playSoundCue('tap', muted);
  };

  const handleHint = () => {
    if (status === 'correct') return;
    const nextPos = usedTileIndices.length;
    if (nextPos >= answerChars.length) return;
    const neededChar = answerChars[nextPos];
    const matchIdx = currentRound.scrambledLetters.findIndex(
      (ch, idx) => ch.toUpperCase() === neededChar && !usedTileIndices.includes(idx)
    );
    if (matchIdx !== -1) {
      setUsedTileIndices((prev) => [...prev, matchIdx]);
      setHintsUsedInRound((prev) => prev + 1);
      setStatus('playing');
      playSoundCue('tap', muted);
    }
  };

  const handleValidate = () => {
    if (builtWord.length < answerChars.length) return;
    if (builtWord.toUpperCase() === currentRound.answer.toUpperCase()) {
      const earned = Math.max(10, maxPointsPerRound - hintsUsedInRound * 5);
      setScore((prev) => prev + earned);
      setCorrectCount((prev) => prev + 1);
      setStatus('correct');
      playSoundCue('correct', muted);
    } else {
      setStatus('wrong');
      playSoundCue('wrong', muted);
    }
  };

  const handleNextRound = () => {
    if (roundIndex + 1 >= totalRounds) {
      const durationSpentSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
      playSoundCue('victory', muted);
      onComplete({
        score,
        maxScore,
        accuracy: calculateAccuracy(score, maxScore),
        durationSpentSec,
        correctCount,
        totalCount: totalRounds,
        summaryText: `Berhasil menyusun ${correctCount} dari ${totalRounds} kata kosakata dengan tepat.`,
      });
      return;
    }
    setRoundIndex((prev) => prev + 1);
    setUsedTileIndices([]);
    setStatus('playing');
    setHintsUsedInRound(0);
    playSoundCue('tap', muted);
  };

  const progressPct = Math.round(((roundIndex + (status === 'correct' ? 1 : 0)) / totalRounds) * 100);

  return (
    <div className="space-y-6 tp-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-4 text-sm">
          <span className="font-mono tabular-nums font-bold text-[#172B59] dark:text-white">
            Kata {roundIndex + 1}/{totalRounds}
          </span>
          <span className="text-[#BBD4FF] dark:text-[#263663]" aria-hidden="true">|</span>
          <span className="font-mono tabular-nums font-bold text-[#DB2777] dark:text-[#F9A8D4]">
            Skor {score}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={status === 'correct' || usedTileIndices.length >= answerChars.length}
            onClick={handleHint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#BE185D] dark:text-[#F9A8D4] bg-[#DB2777]/10 dark:bg-[#EC4899]/20 hover:bg-[#DB2777]/20 disabled:opacity-40 rounded-xl cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Petunjuk Huruf
          </button>
          <button
            type="button"
            disabled={status === 'correct' || usedTileIndices.length === 0}
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#52607A] dark:text-[#CBD5F0] bg-[#E9EFFB] dark:bg-[#1C2A52] hover:bg-[#BBD4FF]/50 dark:hover:bg-[#263663] disabled:opacity-40 rounded-xl cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Ulangi
          </button>
        </div>
      </div>

      <div className="h-2.5 bg-[#E9EFFB] dark:bg-[#0B132B] rounded-full overflow-hidden border border-[#D9E2F2]/60 dark:border-[#263663]">
        <div
          className="h-full bg-[#DB2777] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-6 sm:p-8 text-center space-y-7 shadow-sm">
        <div className="max-w-xl mx-auto space-y-2">
          <p className="text-xs font-bold text-[#DB2777] dark:text-[#F9A8D4]">
            {currentRound.categoryHint}
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-[#172B59] dark:text-white leading-snug">
            {currentRound.clue}
          </h2>
          <p className="text-xs text-[#52607A] dark:text-[#9FB0D4]">
            Ketuk ubin huruf di bawah untuk mengisi {answerChars.length} kotak jawaban.
          </p>
        </div>

        {/* Kotak Jawaban */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {answerChars.map((_, slotIdx) => {
            const tileIdx = usedTileIndices[slotIdx];
            const letter =
              tileIdx !== undefined ? currentRound.scrambledLetters[tileIdx] : '';

            return (
              <button
                key={slotIdx}
                type="button"
                disabled={tileIdx === undefined || status === 'correct'}
                onClick={() => handleRemoveSlot(slotIdx)}
                className={`w-12 h-14 sm:w-14 sm:h-16 rounded-xl border-2 font-mono text-xl sm:text-2xl font-bold flex items-center justify-center transition-colors ${
                  status === 'correct'
                    ? 'bg-[#25B98A]/15 dark:bg-[#25B98A]/25 border-[#25B98A] text-[#172B59] dark:text-white'
                    : status === 'wrong'
                    ? 'bg-[#DC2626]/12 dark:bg-[#DC2626]/20 border-[#DC2626] text-[#172B59] dark:text-white cursor-pointer'
                    : letter
                    ? 'bg-[#DB2777]/10 dark:bg-[#EC4899]/20 border-[#DB2777] dark:border-[#F472B6] text-[#172B59] dark:text-white cursor-pointer'
                    : 'bg-[#F2F5FC] dark:bg-[#0B132B] border-[#D9E2F2] dark:border-[#263663] text-[#1C2435]/30 dark:text-[#9FB0D4]/30'
                }`}
                aria-label={letter ? `Kembalikan huruf ${letter}` : `Kotak kosong ${slotIdx + 1}`}
              >
                {letter}
              </button>
            );
          })}
        </div>

        {/* Bank Huruf Acak */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
          {currentRound.scrambledLetters.map((char, idx) => {
            const isUsed = usedTileIndices.includes(idx);
            return (
              <button
                key={`${char}-${idx}`}
                type="button"
                disabled={isUsed || status === 'correct'}
                onClick={() => handlePickTile(idx)}
                className={`w-12 h-12 sm:w-13 sm:h-13 rounded-xl border font-mono text-lg sm:text-xl font-bold transition-all ${
                  isUsed
                    ? 'bg-[#F2F5FC] dark:bg-[#0B132B] border-[#D9E2F2] dark:border-[#263663] text-[#1C2435]/20 dark:text-[#9FB0D4]/20 cursor-default'
                    : 'bg-[#FFFFFF] dark:bg-[#1C2A52] border-[#F472B6]/60 dark:border-[#F472B6]/45 text-[#172B59] dark:text-white hover:bg-[#DB2777] hover:text-white hover:border-[#DB2777] cursor-pointer shadow-sm'
                }`}
              >
                {char}
              </button>
            );
          })}
        </div>

        {/* Feedback / Action */}
        <div className="pt-5 border-t border-[#D9E2F2] dark:border-[#263663] flex flex-col items-center gap-4">
          {status === 'wrong' && (
            <p className="text-sm font-semibold text-[#DC2626] dark:text-[#FCA5A5]">
              Susunan huruf belum sesuai. Klik huruf di kotak atas untuk memperbaiki urutan.
            </p>
          )}
          {status === 'correct' && (
            <div className="space-y-1 max-w-xl">
              <p className="text-sm font-bold text-[#059669] dark:text-[#6EE7B7] inline-flex items-center gap-1.5">
                <Check className="w-4 h-4" strokeWidth={2.5} />
                Tepat sekali! Kata: {currentRound.answer}
              </p>
              <p className="text-sm text-[#52607A] dark:text-[#CBD5F0] leading-relaxed">
                {currentRound.explanation}
              </p>
            </div>
          )}

          {status === 'correct' ? (
            <button
              type="button"
              onClick={handleNextRound}
              className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2.5 text-sm font-bold text-white bg-[#25B98A] hover:bg-[#1fa177] rounded-xl cursor-pointer"
            >
              {roundIndex + 1 >= totalRounds ? 'Lihat Hasil Akhir' : 'Kata Berikutnya'}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={builtWord.length < answerChars.length}
              onClick={handleValidate}
              className="min-h-[42px] px-6 py-2.5 text-sm font-bold text-white bg-[#DB2777] hover:bg-[#BE185D] disabled:opacity-40 rounded-xl transition-colors cursor-pointer"
            >
              Periksa Jawaban
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

import { useRef, useState } from 'react';
import { Dices, Flag, MapPin, Star } from 'lucide-react';
import { BoardChallenge, BoardGameConfig, GameRunResult } from '../../../types/play';
import { calculateAccuracy } from '../../../utils/playScoring';
import { playSoundCue } from '../../../utils/playSound';

interface BoardGameEngineProps {
  config: BoardGameConfig;
  muted: boolean;
  onComplete: (result: GameRunResult) => void;
}

export function BoardGameEngine({ config, muted, onComplete }: BoardGameEngineProps) {
  const [pawnIndex, setPawnIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [rollsCount, setRollsCount] = useState(0);
  const [lastDice, setLastDice] = useState<number | null>(null);
  const [isRolling, setIsRolling] = useState(false);
  const [eventLog, setEventLog] = useState('Pion siap di petak Mulai. Lempar dadu untuk bergerak!');
  const [activeChallenge, setActiveChallenge] = useState<BoardChallenge | null>(null);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [answeredIds, setAnsweredIds] = useState<string[]>([]);
  const [correctCount, setCorrectCount] = useState(0);
  const startedAtRef = useRef<number>(Date.now());

  const totalTiles = config.tiles.length;
  const finishIndex = totalTiles - 1;
  const progressPct = Math.round((pawnIndex / finishIndex) * 100);
  const maxPossibleScore = 100;

  const handleRollDice = () => {
    if (isRolling || activeChallenge || pawnIndex >= finishIndex) return;
    setIsRolling(true);
    playSoundCue('roll', muted);

    window.setTimeout(() => {
      const dice = Math.floor(Math.random() * 4) + 1;
      const nextIndex = Math.min(finishIndex, pawnIndex + dice);
      const tile = config.tiles[nextIndex];
      setLastDice(dice);
      setPawnIndex(nextIndex);
      setRollsCount((prev) => prev + 1);
      setIsRolling(false);

      if (tile.type === 'finish') {
        const bonus = 25;
        const finalScore = Math.min(maxPossibleScore, score + bonus);
        setScore(finalScore);
        setEventLog(`Dadu ${dice}! Tiba di ${tile.label} (+${bonus} poin finis).`);
        playSoundCue('victory', muted);
        const durationSpentSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
        window.setTimeout(() => {
          onComplete({
            score: finalScore,
            maxScore: maxPossibleScore,
            accuracy: calculateAccuracy(finalScore, maxPossibleScore),
            durationSpentSec,
            correctCount,
            totalCount: Math.max(1, answeredIds.length),
            summaryText: `Mencapai petak Finis dalam ${rollsCount + 1} lemparan dadu dengan ${correctCount} tantangan terjawab benar.`,
          });
        }, 700);
        return;
      }

      if (tile.type === 'bonus') {
        const bonus = tile.bonusPoints ?? 15;
        setScore((prev) => Math.min(maxPossibleScore, prev + bonus));
        setEventLog(`Dadu ${dice}! Berhenti di ${tile.label} (+${bonus} poin bonus).`);
        playSoundCue('correct', muted);
        return;
      }

      if (tile.type === 'challenge' && tile.challengeId) {
        const challenge = config.challenges.find((c) => c.id === tile.challengeId);
        if (challenge) {
          setEventLog(`Dadu ${dice}! Tantangan terbuka di ${tile.label}.`);
          setActiveChallenge(challenge);
          setSelectedOpt(null);
          return;
        }
      }

      setEventLog(`Dadu ${dice}! Pion berpindah ke ${tile.label}. Lempar dadu lagi.`);
    }, 360);
  };

  const handleSelectChallengeOption = (idx: number) => {
    if (!activeChallenge || selectedOpt !== null) return;
    setSelectedOpt(idx);
    setAnsweredIds((prev) =>
      prev.includes(activeChallenge.id) ? prev : [...prev, activeChallenge.id]
    );
    if (idx === activeChallenge.correctIndex) {
      setScore((prev) => Math.min(maxPossibleScore, prev + activeChallenge.points));
      setCorrectCount((prev) => prev + 1);
      playSoundCue('correct', muted);
    } else {
      playSoundCue('wrong', muted);
    }
  };

  const handleCloseChallenge = () => {
    setActiveChallenge(null);
    setSelectedOpt(null);
  };

  return (
    <div className="space-y-6 tp-fade-in">
      {/* HUD */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-4 text-sm">
          <span className="font-mono tabular-nums font-bold text-[#172B59] dark:text-white">
            Petak {pawnIndex + 1}/{totalTiles}
          </span>
          <span className="text-[#BBD4FF] dark:text-[#263663]" aria-hidden="true">|</span>
          <span className="font-mono tabular-nums font-bold text-[#F97316] dark:text-[#FDBA74]">
            Skor {score}
          </span>
          <span className="text-[#BBD4FF] dark:text-[#263663]" aria-hidden="true">|</span>
          <span className="font-mono tabular-nums text-[#52607A] dark:text-[#9FB0D4]">
            Lemparan {rollsCount}
          </span>
        </div>

        <button
          type="button"
          disabled={isRolling || Boolean(activeChallenge) || pawnIndex >= finishIndex}
          onClick={handleRollDice}
          className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-bold text-white bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-50 rounded-xl transition-colors cursor-pointer"
        >
          <Dices className="w-4 h-4" />
          {isRolling ? 'Mengocok...' : 'Lempar Dadu (1–4)'}
        </button>
      </div>

      <div className="h-2.5 bg-[#E9EFFB] dark:bg-[#0B132B] rounded-full overflow-hidden border border-[#D9E2F2]/60 dark:border-[#263663]">
        <div
          className="h-full bg-[#F97316] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Status log */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#E9EFFB] dark:bg-[#1C2A52] border border-[#BBD4FF] dark:border-[#263663] text-sm text-[#172B59] dark:text-[#E5ECFA]">
        <span>{eventLog}</span>
        {lastDice !== null && (
          <span className="font-mono tabular-nums font-bold px-2.5 py-1 rounded-lg bg-[#FFFFFF] dark:bg-[#0B132B] border border-[#F97316]/40 text-[#EA580C] dark:text-[#FDBA74]">
            Dadu: {lastDice}
          </span>
        )}
      </div>

      {/* Papan Permainan 12 Petak */}
      <div className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-5 sm:p-6 shadow-sm">
        <p className="text-xs font-bold text-[#52607A] dark:text-[#9FB0D4] mb-4">
          {config.boardTitle}
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {config.tiles.map((tile) => {
            const hasPawn = pawnIndex === tile.index;
            const isPassed = pawnIndex > tile.index;

            let tileStyle =
              'bg-[#F2F5FC] dark:bg-[#0B132B] border-[#D9E2F2] dark:border-[#263663]';
            if (tile.type === 'start')
              tileStyle =
                'bg-[#E9EFFB] dark:bg-[#1C2A52] border-[#BBD4FF] dark:border-[#3478F6]/45';
            if (tile.type === 'finish')
              tileStyle =
                'bg-[#25B98A]/10 dark:bg-[#25B98A]/20 border-[#25B98A]';
            if (tile.type === 'challenge')
              tileStyle =
                'bg-[#8157D9]/5 dark:bg-[#8157D9]/15 border-[#8157D9]/45';
            if (tile.type === 'bonus')
              tileStyle =
                'bg-[#F97316]/8 dark:bg-[#F97316]/15 border-[#F97316]/45';
            if (hasPawn)
              tileStyle =
                'bg-gradient-to-br from-[#172B59] to-[#3478F6] dark:from-[#F97316] dark:to-[#EA580C] border-transparent text-white shadow-lg scale-[1.02]';

            return (
              <div
                key={tile.index}
                className={`relative rounded-xl border p-3.5 min-h-[96px] flex flex-col justify-between transition-all ${tileStyle}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-mono tabular-nums text-[11px] font-bold ${
                      hasPawn ? 'text-white/85' : 'text-[#52607A] dark:text-[#9FB0D4]'
                    }`}
                  >
                    {String(tile.index + 1).padStart(2, '0')}
                  </span>
                  {tile.type === 'bonus' && (
                    <Star
                      className={`w-3.5 h-3.5 ${
                        hasPawn ? 'text-white' : 'text-[#F97316] dark:text-[#FDBA74]'
                      }`}
                    />
                  )}
                  {tile.type === 'finish' && (
                    <Flag
                      className={`w-3.5 h-3.5 ${
                        hasPawn ? 'text-white' : 'text-[#25B98A] dark:text-[#6EE7B7]'
                      }`}
                    />
                  )}
                  {tile.type === 'challenge' && (
                    <MapPin
                      className={`w-3.5 h-3.5 ${
                        hasPawn ? 'text-white' : 'text-[#8157D9] dark:text-[#C4B5FD]'
                      }`}
                    />
                  )}
                </div>

                <div>
                  <p
                    className={`text-xs font-bold leading-snug ${
                      hasPawn
                        ? 'text-white'
                        : isPassed
                        ? 'text-[#52607A] dark:text-[#9FB0D4]'
                        : 'text-[#172B59] dark:text-white'
                    }`}
                  >
                    {tile.label}
                  </p>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      hasPawn ? 'text-white/85' : 'text-[#52607A] dark:text-[#9FB0D4]'
                    }`}
                  >
                    {hasPawn
                      ? 'Posisi pionmu'
                      : tile.type === 'challenge'
                      ? 'Tantangan'
                      : tile.type === 'bonus'
                      ? `+${tile.bonusPoints ?? 15} poin`
                      : tile.type === 'start'
                      ? 'Titik awal'
                      : tile.type === 'finish'
                      ? 'Garis finis'
                      : 'Petak aman'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal Tantangan Petak */}
      {activeChallenge && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B132B]/70 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl shadow-2xl p-6 space-y-5 tp-fade-in">
            <div>
              <p className="text-xs font-bold text-[#F97316] dark:text-[#FDBA74] mb-1">
                Tantangan Petak · +{activeChallenge.points} poin
              </p>
              <h3 className="text-lg font-bold text-[#172B59] dark:text-white leading-snug">
                {activeChallenge.question}
              </h3>
            </div>

            <div className="space-y-2.5">
              {activeChallenge.options.map((opt, idx) => {
                const isSelected = selectedOpt === idx;
                const isCorrect = idx === activeChallenge.correctIndex;
                let optClass =
                  'bg-[#F2F5FC] dark:bg-[#0B132B] border-[#D9E2F2] dark:border-[#263663] text-[#1C2435] dark:text-[#E5ECFA] hover:border-[#F97316] cursor-pointer';
                if (selectedOpt !== null) {
                  if (isCorrect)
                    optClass =
                      'bg-[#25B98A]/15 dark:bg-[#25B98A]/25 border-[#25B98A] text-[#172B59] dark:text-white';
                  else if (isSelected)
                    optClass =
                      'bg-[#DC2626]/12 dark:bg-[#DC2626]/20 border-[#DC2626] text-[#172B59] dark:text-white';
                  else
                    optClass =
                      'bg-[#F2F5FC] dark:bg-[#0B132B]/70 border-[#D9E2F2] dark:border-[#263663] text-[#1C2435]/45 dark:text-[#9FB0D4]/50';
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={selectedOpt !== null}
                    onClick={() => handleSelectChallengeOption(idx)}
                    className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium transition-colors ${optClass}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {selectedOpt !== null && (
              <div className="pt-4 border-t border-[#D9E2F2] dark:border-[#263663] space-y-3">
                <p className="text-sm text-[#52607A] dark:text-[#CBD5F0] leading-relaxed">
                  {activeChallenge.explanation}
                </p>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleCloseChallenge}
                    className="min-h-[40px] px-4 py-2 text-sm font-bold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-xl cursor-pointer"
                  >
                    Lanjutkan Perjalanan
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

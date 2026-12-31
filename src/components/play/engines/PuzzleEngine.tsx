import { useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, HelpCircle, RotateCcw } from 'lucide-react';
import { GameRunResult, PuzzleGameConfig } from '../../../types/play';
import { calculateAccuracy } from '../../../utils/playScoring';
import { playSoundCue } from '../../../utils/playSound';

interface PuzzleEngineProps {
  config: PuzzleGameConfig;
  muted: boolean;
  onComplete: (result: GameRunResult) => void;
}

export function PuzzleEngine({ config, muted, onComplete }: PuzzleEngineProps) {
  const [orderIds, setOrderIds] = useState<string[]>(() => [...config.initialOrderIds]);
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(null);
  const [moves, setMoves] = useState(0);
  const [checks, setChecks] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const [checkedStatus, setCheckedStatus] = useState<'idle' | 'partial' | 'solved'>('idle');
  const startedAtRef = useRef<number>(Date.now());

  const pieceMap = useMemo(
    () => new Map(config.orderedPieces.map((piece) => [piece.id, piece])),
    [config.orderedPieces]
  );

  const correctCount = useMemo(
    () =>
      orderIds.reduce((count, id, index) => {
        return count + (config.orderedPieces[index]?.id === id ? 1 : 0);
      }, 0),
    [config.orderedPieces, orderIds]
  );

  const totalPieces = config.orderedPieces.length;
  const progressPct = Math.round((correctCount / totalPieces) * 100);

  const swapPositions = (idxA: number, idxB: number) => {
    if (checkedStatus === 'solved' || idxA === idxB || idxB < 0 || idxB >= orderIds.length) {
      return;
    }
    const next = [...orderIds];
    [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
    setOrderIds(next);
    setMoves((prev) => prev + 1);
    setCheckedStatus('idle');
    setSelectedPieceId(null);
    playSoundCue('tap', muted);
  };

  const handlePieceClick = (id: string) => {
    if (checkedStatus === 'solved') return;
    if (!selectedPieceId) {
      setSelectedPieceId(id);
      playSoundCue('tap', muted);
      return;
    }
    if (selectedPieceId === id) {
      setSelectedPieceId(null);
      return;
    }
    const idxA = orderIds.indexOf(selectedPieceId);
    const idxB = orderIds.indexOf(id);
    swapPositions(idxA, idxB);
  };

  const handleValidate = () => {
    setChecks((prev) => prev + 1);
    if (correctCount === totalPieces) {
      setCheckedStatus('solved');
      playSoundCue('victory', muted);
    } else {
      setCheckedStatus('partial');
      playSoundCue('wrong', muted);
    }
  };

  const handleFinish = () => {
    const durationSpentSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    const maxScore = 100;
    const hintPenalty = showHint ? 10 : 0;
    const extraCheckPenalty = Math.max(0, checks - 1) * 8;
    const finalScore = Math.max(60, maxScore - hintPenalty - extraCheckPenalty);
    onComplete({
      score: finalScore,
      maxScore,
      accuracy: calculateAccuracy(finalScore, maxScore),
      durationSpentSec,
      correctCount: totalPieces,
      totalCount: totalPieces,
      summaryText: `Berhasil menyusun seluruh ${totalPieces} potongan dalam ${moves} langkah.`,
    });
  };

  const handleResetOrder = () => {
    setOrderIds([...config.initialOrderIds]);
    setSelectedPieceId(null);
    setCheckedStatus('idle');
    setMoves(0);
    playSoundCue('tap', muted);
  };

  return (
    <div className="space-y-6 tp-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-4 text-sm">
          <span className="font-mono tabular-nums font-bold text-[#172B59] dark:text-white">
            Posisi tepat: {correctCount}/{totalPieces}
          </span>
          <span className="text-[#BBD4FF] dark:text-[#263663]" aria-hidden="true">|</span>
          <span className="font-mono tabular-nums text-[#52607A] dark:text-[#9FB0D4]">
            Langkah: {moves}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHint((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#6D42C7] dark:text-[#C4B5FD] bg-[#8157D9]/10 dark:bg-[#8157D9]/20 hover:bg-[#8157D9]/20 rounded-xl transition-colors cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {showHint ? 'Tutup Petunjuk' : 'Petunjuk'}
          </button>
          <button
            type="button"
            onClick={handleResetOrder}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#52607A] dark:text-[#CBD5F0] bg-[#E9EFFB] dark:bg-[#1C2A52] hover:bg-[#BBD4FF]/50 dark:hover:bg-[#263663] rounded-xl transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Acak Ulang
          </button>
        </div>
      </div>

      <div className="h-2.5 bg-[#E9EFFB] dark:bg-[#0B132B] rounded-full overflow-hidden border border-[#D9E2F2]/60 dark:border-[#263663]">
        <div
          className="h-full bg-[#8157D9] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-6 space-y-5 shadow-sm">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-[#172B59] dark:text-white leading-snug">
            {config.prompt}
          </h2>
          <p className="text-xs text-[#52607A] dark:text-[#9FB0D4] mt-1">
            Klik dua potongan untuk menukar posisinya, atau gunakan tombol panah naik/turun.
          </p>
        </div>

        {showHint && (
          <div className="p-3.5 rounded-xl bg-[#E9EFFB] dark:bg-[#1C2A52] border border-[#BBD4FF] dark:border-[#8157D9]/45 text-sm text-[#172B59] dark:text-[#E5ECFA]">
            <strong className="font-semibold">Petunjuk:</strong> {config.hint}
          </div>
        )}

        <div className="space-y-2.5">
          {orderIds.map((id, index) => {
            const piece = pieceMap.get(id);
            if (!piece) return null;
            const isSelected = selectedPieceId === id;
            const isInCorrectSlot = config.orderedPieces[index]?.id === id;

            let borderStyle =
              'border-[#D9E2F2] dark:border-[#263663] bg-[#F2F5FC] dark:bg-[#0B132B]';
            if (isSelected) {
              borderStyle =
                'border-[#8157D9] bg-[#8157D9]/10 dark:bg-[#8157D9]/20 ring-2 ring-[#8157D9]/25';
            } else if (
              checkedStatus === 'solved' ||
              (checkedStatus === 'partial' && isInCorrectSlot)
            ) {
              borderStyle = 'border-[#25B98A] bg-[#25B98A]/10 dark:bg-[#25B98A]/20';
            } else if (checkedStatus === 'partial' && !isInCorrectSlot) {
              borderStyle = 'border-[#8157D9]/70 bg-[#8157D9]/5 dark:bg-[#8157D9]/12';
            }

            return (
              <div
                key={piece.id}
                className={`rounded-xl border px-4 py-3.5 flex items-center justify-between gap-3 transition-colors ${borderStyle}`}
              >
                <button
                  type="button"
                  onClick={() => handlePieceClick(piece.id)}
                  className="flex-1 text-left flex items-center gap-3.5 min-w-0 cursor-pointer"
                >
                  <span className="w-8 h-8 rounded-lg bg-[#FFFFFF] dark:bg-[#1C2A52] border border-[#D9E2F2] dark:border-[#263663] flex items-center justify-center font-mono text-xs font-bold text-[#172B59] dark:text-white shrink-0">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#172B59] dark:text-white flex items-center gap-2">
                      <span>{piece.title}</span>
                      {checkedStatus !== 'idle' && isInCorrectSlot && (
                        <Check
                          className="w-4 h-4 text-[#25B98A] dark:text-[#6EE7B7] shrink-0"
                          strokeWidth={2.5}
                        />
                      )}
                    </p>
                    <p className="text-xs text-[#52607A] dark:text-[#9FB0D4] mt-0.5 leading-snug">
                      {piece.detail}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={index === 0 || checkedStatus === 'solved'}
                    onClick={() => swapPositions(index, index - 1)}
                    className="p-2 rounded-lg text-[#172B59] dark:text-[#CBD5F0] hover:bg-[#FFFFFF] dark:hover:bg-[#1C2A52] disabled:opacity-30 cursor-pointer"
                    aria-label={`Pindahkan ${piece.title} ke atas`}
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === orderIds.length - 1 || checkedStatus === 'solved'}
                    onClick={() => swapPositions(index, index + 1)}
                    className="p-2 rounded-lg text-[#172B59] dark:text-[#CBD5F0] hover:bg-[#FFFFFF] dark:hover:bg-[#1C2A52] disabled:opacity-30 cursor-pointer"
                    aria-label={`Pindahkan ${piece.title} ke bawah`}
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-4 border-t border-[#D9E2F2] dark:border-[#263663] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-sm">
            {checkedStatus === 'partial' && (
              <p className="text-[#8157D9] dark:text-[#C4B5FD] font-semibold">
                {correctCount} dari {totalPieces} potongan sudah di posisi tepat. Tukar potongan yang belum bertanda centang.
              </p>
            )}
            {checkedStatus === 'solved' && (
              <p className="text-[#059669] dark:text-[#6EE7B7] font-semibold">
                {config.completionMessage}
              </p>
            )}
            {checkedStatus === 'idle' && (
              <p className="text-[#52607A] dark:text-[#9FB0D4]">
                {selectedPieceId
                  ? 'Pilih satu potongan lagi untuk menukar posisinya.'
                  : 'Susun urutan 1 hingga 6 lalu tekan Periksa Susunan.'}
              </p>
            )}
          </div>

          {checkedStatus === 'solved' ? (
            <button
              type="button"
              onClick={handleFinish}
              className="min-h-[42px] px-5 py-2.5 text-sm font-bold text-white bg-[#25B98A] hover:bg-[#1fa177] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Selesai & Lihat Skor
            </button>
          ) : (
            <button
              type="button"
              onClick={handleValidate}
              className="min-h-[42px] px-5 py-2.5 text-sm font-bold text-white bg-[#8157D9] hover:bg-[#6D42C7] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Periksa Susunan
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

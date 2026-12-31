import { Loader2 } from 'lucide-react';
import { TataPlayGame } from '../../types/play';
import { ResilientImage } from '../ResilientImage';

interface GameLoadingOverlayProps {
  game: TataPlayGame;
  categoryLabel: string;
  progress: number;
  stageText: string;
  isFinishing: boolean;
}

export function GameLoadingOverlay({
  game,
  categoryLabel,
  progress,
  stageText,
  isFinishing,
}: GameLoadingOverlayProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      className={`absolute inset-0 z-50 flex items-center justify-center p-4 sm:p-6 rounded-2xl bg-[#F2F5FC] dark:bg-[#0B132B] transition-opacity duration-200 ${
        isFinishing ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-live="polite"
      aria-busy={!isFinishing}
    >
      <div className="w-full max-w-md bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-6 sm:p-7 shadow-lg space-y-5">
        <div className="flex items-center gap-4">
          <div className="w-20 h-14 rounded-xl overflow-hidden shrink-0 bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663]">
            <ResilientImage
              src={game.thumbnail}
              alt={`Sampul ${game.title}`}
              fallbackLabel={game.title}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-xs font-semibold text-[#3478F6] dark:text-[#93C5FD] truncate">
              {categoryLabel} · {game.subject}
            </p>
            <h2 className="text-lg font-bold text-[#172B59] dark:text-white leading-snug line-clamp-2">
              {game.title}
            </h2>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Loader2
                className="w-4 h-4 text-[#3478F6] dark:text-[#93C5FD] animate-spin shrink-0"
                aria-hidden="true"
              />
              <span className="text-sm font-bold text-[#172B59] dark:text-white truncate">
                Sedang memuat permainan...
              </span>
            </div>
            <span className="font-mono tabular-nums text-sm font-bold text-[#3478F6] dark:text-[#93C5FD] shrink-0">
              {clamped}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Sedang memuat permainan"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clamped}
            className="h-3 w-full rounded-full bg-[#E9EFFB] dark:bg-[#1C2A52] border border-[#D9E2F2] dark:border-[#263663] overflow-hidden"
          >
            <div
              className="h-full w-full rounded-full bg-gradient-to-r from-[#3478F6] via-[#2563EB] to-[#25B98A] origin-left transition-transform duration-150 ease-out"
              style={{ transform: `scaleX(${clamped / 100})` }}
            />
          </div>

          <p className="text-xs text-[#52607A] dark:text-[#9FB0D4] truncate">{stageText}</p>
        </div>
      </div>
    </div>
  );
}

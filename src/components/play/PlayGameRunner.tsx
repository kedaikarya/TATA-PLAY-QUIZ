import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameRunResult, TataPlayGame } from '../../types/play';
import {
  CATEGORY_META,
  formatDurationSeconds,
  getPerformanceLabel,
} from '../../utils/playScoring';
import { playSoundCue, unlockAudioContext } from '../../utils/playSound';
import { ResilientImage } from '../ResilientImage';
import { GameLoadingOverlay } from './GameLoadingOverlay';

const AdventureEngine = lazy(() =>
  import('./engines/AdventureEngine').then((m) => ({ default: m.AdventureEngine }))
);
const BoardGameEngine = lazy(() =>
  import('./engines/BoardGameEngine').then((m) => ({ default: m.BoardGameEngine }))
);
const CariKata3DEngine = lazy(() =>
  import('./engines/CariKata3DEngine').then((m) => ({ default: m.CariKata3DEngine }))
);
const DinoBricks3DEngine = lazy(() =>
  import('./engines/DinoBricks3DEngine').then((m) => ({ default: m.DinoBricks3DEngine }))
);
const KuboMisi3DEngine = lazy(() =>
  import('./engines/KuboMisi3DEngine').then((m) => ({ default: m.KuboMisi3DEngine }))
);
const LebahKata3DEngine = lazy(() =>
  import('./engines/LebahKata3DEngine').then((m) => ({ default: m.LebahKata3DEngine }))
);
const MenaraWarna3DEngine = lazy(() =>
  import('./engines/MenaraWarna3DEngine').then((m) => ({ default: m.MenaraWarna3DEngine }))
);
const PasangKataEngine = lazy(() =>
  import('./engines/PasangKataEngine').then((m) => ({ default: m.PasangKataEngine }))
);
const PulauPancingEngine = lazy(() =>
  import('./engines/PulauPancingEngine').then((m) => ({ default: m.PulauPancingEngine }))
);
const PuzzleEngine = lazy(() =>
  import('./engines/PuzzleEngine').then((m) => ({ default: m.PuzzleEngine }))
);
const QuizEngine = lazy(() =>
  import('./engines/QuizEngine').then((m) => ({ default: m.QuizEngine }))
);
const SuhuWordGameEngine = lazy(() =>
  import('./engines/SuhuWordGameEngine').then((m) => ({ default: m.SuhuWordGameEngine }))
);
const TrueFalseEngine = lazy(() =>
  import('./engines/TrueFalseEngine').then((m) => ({ default: m.TrueFalseEngine }))
);
const WordGameEngine = lazy(() =>
  import('./engines/WordGameEngine').then((m) => ({ default: m.WordGameEngine }))
);

function MountReadyPing({ onReady }: { onReady: () => void }) {
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      onReadyRef.current();
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  return null;
}

type RunnerPhase = 'intro' | 'instructions' | 'playing' | 'result';

interface PlayGameRunnerProps {
  game: TataPlayGame;
  muted: boolean;
  onToggleMute: () => void;
  onCompleteRun: (game: TataPlayGame, result: GameRunResult) => void;
  onExit: () => void;
}

export function PlayGameRunner({
  game,
  muted,
  onToggleMute,
  onCompleteRun,
  onExit,
}: PlayGameRunnerProps) {
  const [phase, setPhase] = useState<RunnerPhase>('intro');
  const [runKey, setRunKey] = useState(0);
  const [result, setResult] = useState<GameRunResult | null>(null);

  const [overlayVisible, setOverlayVisible] = useState(false);
  const [overlayFading, setOverlayFading] = useState(false);
  const [displayProgress, setDisplayProgress] = useState(0);
  const [stageText, setStageText] = useState('Memuat modul permainan...');

  const engineReadyRef = useRef(false);
  const targetProgressRef = useRef(18);
  const hasCustomStageRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);

  const category = CATEGORY_META[game.gameType];

  const beginLoadingState = useCallback(() => {
    if (fadeTimerRef.current !== null) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    engineReadyRef.current = false;
    targetProgressRef.current = 18;
    hasCustomStageRef.current = false;
    setDisplayProgress(8);
    setStageText('Memuat modul permainan...');
    setOverlayFading(false);
    setOverlayVisible(true);
  }, []);

  const handleEngineProgress = useCallback((percent: number, nextStage?: string) => {
    const clamped = Math.max(0, Math.min(98, percent));
    if (clamped > targetProgressRef.current) {
      targetProgressRef.current = clamped;
    }
    if (nextStage) {
      hasCustomStageRef.current = true;
      setStageText(nextStage);
    }
  }, []);

  const handleEngineReady = useCallback(() => {
    engineReadyRef.current = true;
    targetProgressRef.current = 100;
    setStageText('Permainan siap!');
  }, []);

  useEffect(() => {
    if (phase !== 'playing') {
      setOverlayVisible(false);
      setOverlayFading(false);
      return;
    }
    beginLoadingState();
  }, [phase, runKey, game.id, beginLoadingState]);

  useEffect(() => {
    if (phase !== 'playing' || !overlayVisible || overlayFading) return;

    const timer = window.setInterval(() => {
      if (!engineReadyRef.current) {
        if (targetProgressRef.current < 84) {
          const step = targetProgressRef.current < 45 ? 3.2 : 1.4;
          targetProgressRef.current = Math.min(84, targetProgressRef.current + step);
        }
        if (!hasCustomStageRef.current && targetProgressRef.current > 48) {
          setStageText('Menyiapkan arena, aturan & soal...');
        }
      }

      setDisplayProgress((prev) => {
        const target = engineReadyRef.current ? 100 : targetProgressRef.current;
        if (prev >= target) {
          if (engineReadyRef.current && prev >= 100) {
            setOverlayFading(true);
            if (fadeTimerRef.current === null) {
              fadeTimerRef.current = window.setTimeout(() => {
                setOverlayVisible(false);
                fadeTimerRef.current = null;
              }, 200);
            }
          }
          return prev;
        }
        const delta = target - prev;
        const inc = engineReadyRef.current
          ? Math.max(5.5, delta * 0.42)
          : Math.max(1.2, delta * 0.25);
        const next = Math.min(target, prev + inc);
        if (engineReadyRef.current && next >= 100) {
          setOverlayFading(true);
          if (fadeTimerRef.current === null) {
            fadeTimerRef.current = window.setTimeout(() => {
              setOverlayVisible(false);
              fadeTimerRef.current = null;
            }, 200);
          }
        }
        return next;
      });
    }, 36);

    return () => window.clearInterval(timer);
  }, [phase, overlayVisible, overlayFading]);

  useEffect(() => {
    return () => {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
    };
  }, []);

  const handleComplete = (finalResult: GameRunResult) => {
    setResult(finalResult);
    setPhase('result');
    playSoundCue('victory', muted);
    onCompleteRun(game, finalResult);
  };

  const handleReplay = () => {
    setResult(null);
    setRunKey((prev) => prev + 1);
    setPhase('playing');
    playSoundCue('tap', muted);
  };

  const renderEngine = () => {
    switch (game.config.kind) {
      case 'quiz':
        return (
          <>
            <QuizEngine key={runKey} config={game.config} muted={muted} onComplete={handleComplete} />
            <MountReadyPing key={`ping-${runKey}`} onReady={handleEngineReady} />
          </>
        );
      case 'true_false':
        return (
          <>
            <TrueFalseEngine
              key={runKey}
              config={game.config}
              muted={muted}
              onComplete={handleComplete}
            />
            <MountReadyPing key={`ping-${runKey}`} onReady={handleEngineReady} />
          </>
        );
      case 'puzzle':
        return (
          <>
            <PuzzleEngine
              key={runKey}
              config={game.config}
              muted={muted}
              onComplete={handleComplete}
            />
            <MountReadyPing key={`ping-${runKey}`} onReady={handleEngineReady} />
          </>
        );
      case 'board_game':
        return (
          <>
            <BoardGameEngine
              key={runKey}
              config={game.config}
              muted={muted}
              onComplete={handleComplete}
            />
            <MountReadyPing key={`ping-${runKey}`} onReady={handleEngineReady} />
          </>
        );
      case 'adventure':
        return (
          <>
            <AdventureEngine
              key={runKey}
              config={game.config}
              muted={muted}
              onComplete={handleComplete}
            />
            <MountReadyPing key={`ping-${runKey}`} onReady={handleEngineReady} />
          </>
        );
      case 'word_game':
        return (
          <>
            <WordGameEngine
              key={runKey}
              config={game.config}
              muted={muted}
              onComplete={handleComplete}
            />
            <MountReadyPing key={`ping-${runKey}`} onReady={handleEngineReady} />
          </>
        );
      case 'lebah_kata_3d':
        return (
          <LebahKata3DEngine
            key={runKey}
            config={game.config}
            muted={muted}
            onToggleMute={onToggleMute}
            onComplete={handleComplete}
            onLoadProgress={handleEngineProgress}
            onReady={handleEngineReady}
          />
        );
      case 'dino_bricks_3d':
        return (
          <DinoBricks3DEngine
            key={runKey}
            config={game.config}
            muted={muted}
            onToggleMute={onToggleMute}
            onComplete={handleComplete}
            onLoadProgress={handleEngineProgress}
            onReady={handleEngineReady}
          />
        );
      case 'suhu_word_game':
        return (
          <>
            <SuhuWordGameEngine
              key={runKey}
              config={game.config}
              muted={muted}
              onComplete={handleComplete}
            />
            <MountReadyPing key={`ping-${runKey}`} onReady={handleEngineReady} />
          </>
        );
      case 'pasang_kata':
        return (
          <>
            <PasangKataEngine
              key={runKey}
              config={game.config}
              muted={muted}
              onToggleMute={onToggleMute}
              onComplete={handleComplete}
            />
            <MountReadyPing key={`ping-${runKey}`} onReady={handleEngineReady} />
          </>
        );
      case 'cari_kata_3d':
        return (
          <CariKata3DEngine
            key={runKey}
            config={game.config}
            muted={muted}
            onToggleMute={onToggleMute}
            onComplete={handleComplete}
            onLoadProgress={handleEngineProgress}
            onReady={handleEngineReady}
          />
        );
      case 'pulau_pancing':
        return (
          <PulauPancingEngine
            key={runKey}
            config={game.config}
            muted={muted}
            onToggleMute={onToggleMute}
            onComplete={handleComplete}
            onLoadProgress={handleEngineProgress}
            onReady={handleEngineReady}
          />
        );
      case 'menara_warna_3d':
        return (
          <MenaraWarna3DEngine
            key={runKey}
            config={game.config}
            muted={muted}
            onToggleMute={onToggleMute}
            onComplete={handleComplete}
            onLoadProgress={handleEngineProgress}
            onReady={handleEngineReady}
          />
        );
      case 'kubo_misi_3d':
        return (
          <KuboMisi3DEngine
            key={runKey}
            config={game.config}
            muted={muted}
            onToggleMute={onToggleMute}
            onComplete={handleComplete}
            onLoadProgress={handleEngineProgress}
            onReady={handleEngineReady}
          />
        );
    }
  };

  return (
    <div className="space-y-6 tp-fade-in">
      {/* Top Runner Controls */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#52607A] dark:text-[#9FB0D4] hover:text-[#172B59] dark:hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Katalog
        </button>

        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-xs font-semibold text-[#52607A] dark:text-[#9FB0D4]">
            <span className={category.textAccentClass}>{category.label}</span> · {game.title}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (muted) {
                  unlockAudioContext();
                }
                onToggleMute();
              }}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#172B59] dark:text-white bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] hover:bg-[#E9EFFB] dark:hover:bg-[#1C2A52] rounded-xl transition-colors cursor-pointer"
              aria-label={muted ? 'Nyalakan efek suara' : 'Bisukan efek suara'}
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{muted ? 'Suara mati' : 'Suara aktif'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Tahap 1: Intro */}
      {phase === 'intro' && (
        <section className="max-w-3xl mx-auto bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl overflow-hidden shadow-sm">
          <div className="relative aspect-[16/9] w-full bg-[#0B132B] max-h-[300px] overflow-hidden">
            <ResilientImage
              src={game.thumbnail}
              alt={`Sampul ${game.title}`}
              fallbackLabel={game.title}
              className="w-full h-full object-cover"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#0B132B]/80 via-[#0B132B]/20 to-transparent"
              aria-hidden="true"
            />
            <span
              className={`absolute bottom-4 left-6 px-3 py-1 rounded-md text-xs font-bold shadow-md ${category.chipClass}`}
            >
              {category.label}
            </span>
          </div>
          <div className="p-6 sm:p-8 space-y-5 text-center">
            <div className="space-y-2 max-w-xl mx-auto">
              <p className="text-xs font-semibold text-[#3478F6] dark:text-[#93C5FD]">
                {game.subject} · {game.duration} menit · {game.playerCountLabel}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#172B59] dark:text-white">
                {game.title}
              </h1>
              <p className="text-sm sm:text-base text-[#52607A] dark:text-[#CBD5F0] leading-relaxed">
                {game.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  unlockAudioContext();
                  setPhase('instructions');
                  playSoundCue('tap', muted);
                }}
                className="min-h-[44px] px-5 py-3 text-sm font-semibold text-[#172B59] dark:text-white bg-[#E9EFFB] dark:bg-[#1C2A52] hover:bg-[#BBD4FF]/55 dark:hover:bg-[#263663] rounded-xl transition-colors cursor-pointer"
              >
                Baca Petunjuk
              </button>
              <button
                type="button"
                onClick={() => {
                  unlockAudioContext();
                  setPhase('playing');
                  playSoundCue('tap', muted);
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-6 py-3 text-sm font-bold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-xl transition-all shadow-md shadow-[#3478F6]/25 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Mulai Bermain
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Tahap 2: Petunjuk Permainan */}
      {phase === 'instructions' && (
        <section className="max-w-2xl mx-auto bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-6 sm:p-8 space-y-6">
          <div>
            <p className={`text-xs font-bold mb-1 ${category.textAccentClass}`}>
              Petunjuk bermain · {category.label}
            </p>
            <h1 className="text-2xl font-bold text-[#172B59] dark:text-white">{game.title}</h1>
          </div>

          <ol className="space-y-3 text-sm sm:text-base text-[#52607A] dark:text-[#CBD5F0]">
            {game.instructions.map((step, idx) => (
              <li key={step} className="flex items-start gap-3">
                <span className="font-mono tabular-nums text-xs font-bold text-[#3478F6] dark:text-[#93C5FD] bg-[#E9EFFB] dark:bg-[#1C2A52] rounded-md px-2.5 py-1 shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[#D9E2F2] dark:border-[#263663]">
            <button
              type="button"
              onClick={() => setPhase('intro')}
              className="px-4 py-2.5 text-sm font-semibold text-[#52607A] dark:text-[#9FB0D4] hover:text-[#172B59] dark:hover:text-white cursor-pointer"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudioContext();
                setPhase('playing');
                playSoundCue('tap', muted);
              }}
              className="inline-flex items-center gap-2 min-h-[44px] px-6 py-2.5 text-sm font-bold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-xl shadow-md shadow-[#3478F6]/25 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Mulai Sekarang
            </button>
          </div>
        </section>
      )}

      {/* Tahap 3: Gameplay Aktif */}
      {phase === 'playing' && (
        <div className={`relative ${overlayVisible ? 'min-h-[480px] sm:min-h-[540px]' : ''}`}>
          <Suspense fallback={null}>{renderEngine()}</Suspense>
          {overlayVisible && (
            <GameLoadingOverlay
              game={game}
              categoryLabel={category.label}
              progress={displayProgress}
              stageText={stageText}
              isFinishing={overlayFading}
            />
          )}
        </div>
      )}

      {/* Tahap 4: Hasil Akhir */}
      {phase === 'result' && result && (
        <section className="max-w-2xl mx-auto bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl overflow-hidden shadow-lg">
          <div className="bg-gradient-to-r from-[#172B59] via-[#274896] to-[#6D42C7] text-white px-6 py-8 text-center space-y-3">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-white/15 border border-white/25 mx-auto">
              <Trophy className="w-8 h-8 text-[#6EE7B7]" strokeWidth={2.2} />
            </div>
            <p className="text-xs font-bold tracking-wide text-[#BBD4FF] uppercase">
              Permainan selesai · {getPerformanceLabel(result.accuracy)}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold">{game.title}</h1>
            <p className="text-sm text-white/85 max-w-lg mx-auto leading-relaxed">
              {result.summaryText}
            </p>
          </div>

          <div className="p-6 sm:p-8 space-y-6 text-center">
            <dl className="grid grid-cols-3 gap-4 py-4 border-b border-[#D9E2F2] dark:border-[#263663]">
              <div>
                <dt className="text-xs text-[#52607A] dark:text-[#9FB0D4]">Skor akhir</dt>
                <dd className="font-mono tabular-nums text-2xl font-bold text-[#3478F6] dark:text-[#93C5FD] mt-1">
                  {result.score}
                  <span className="text-xs text-[#52607A] dark:text-[#9FB0D4] font-normal">/{result.maxScore}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#52607A] dark:text-[#9FB0D4]">Ketepatan</dt>
                <dd className="font-mono tabular-nums text-2xl font-bold text-[#25B98A] dark:text-[#6EE7B7] mt-1">
                  {result.accuracy}%
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#52607A] dark:text-[#9FB0D4]">Durasi</dt>
                <dd className="font-mono tabular-nums text-lg sm:text-xl font-bold text-[#172B59] dark:text-white mt-1.5">
                  {formatDurationSeconds(result.durationSpentSec)}
                </dd>
              </div>
            </dl>

            <p className="text-xs text-[#52607A] dark:text-[#CBD5F0] bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl p-3.5 leading-relaxed">
              Hasil ini otomatis tersimpan ke tab <strong>Riwayat</strong> di browser Anda (+{Math.round(result.score * 1.5)} XP Simulasi Lokal). Skor permainan adalah indikator latihan, bukan otomatis nilai resmi rapor.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleReplay}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-bold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-xl transition-colors shadow-md shadow-[#3478F6]/25 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Mainkan Kembali
              </button>
              <button
                type="button"
                onClick={onExit}
                className="min-h-[44px] px-5 py-2.5 text-sm font-semibold text-[#172B59] dark:text-white bg-[#E9EFFB] dark:bg-[#1C2A52] hover:bg-[#BBD4FF]/55 dark:hover:bg-[#263663] rounded-xl transition-colors cursor-pointer"
              >
                Kembali ke Katalog
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

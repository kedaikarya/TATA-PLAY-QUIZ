import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Camera,
  CheckCircle2,
  Compass,
  Download,
  Flag,
  Gamepad2,
  GraduationCap,
  Maximize2,
  Minimize2,
  Moon,
  Mountain,
  Music,
  Play,
  RotateCcw,
  Sun,
  Sunrise,
  Sunset,
  Trophy,
  Upload,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DinoBricks3DConfig,
  DinoBricksQuestion,
  GameRunResult,
} from '../../../types/play';
import { useGameFullscreen } from '../../../hooks/useGameFullscreen';
import {
  downloadDinoTemplateCsv,
  downloadDinoTemplateJson,
  parseDinoQuestionImport,
} from '../../../utils/dinoQuestionImport';
import { calculateAccuracy } from '../../../utils/playScoring';
import {
  playDinoSfx,
  setDinoBgmMuted,
  startDinoBgm,
  stopDinoBgm,
} from '../../../utils/playSound';
import {
  BG_LABELS,
  DINO_COSTUME_OPTIONS,
  DINO_PALETTES,
  DinoBgTheme,
  DinoBricksSceneController,
  DinoCameraMode,
  DinoColorKey,
  DinoCostumeKey,
  DinoGameMode,
  DinoLeaderboardEntry,
  DinoTimePhase,
  DinoTrackStyle,
  TIME_PHASE_LABELS,
  TRACK_LABELS,
} from './dinoBricksScene';

type ScreenView = 'roles' | 'solo_lobby' | 'teacher_lobby' | 'student_lobby' | 'playing';

interface DinoBricks3DEngineProps {
  config: DinoBricks3DConfig;
  muted: boolean;
  onToggleMute: () => void;
  onComplete: (result: GameRunResult) => void;
  onLoadProgress?: (percent: number, stageText?: string) => void;
  onReady?: () => void;
}

const HIGH_SCORE_STORAGE_KEY = 'dinoBricksHighScore';
const CAMERA_ORDER: DinoCameraMode[] = ['side', 'behind', 'cinematic'];
const CAMERA_LABELS: Record<DinoCameraMode, string> = {
  side: 'Samping',
  behind: 'Belakang',
  cinematic: '3D Miring',
};
const COLOR_KEYS: DinoColorKey[] = ['green', 'blue', 'red', 'purple', 'orange'];
const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function DinoBricks3DEngine({
  config,
  muted,
  onToggleMute,
  onComplete,
  onLoadProgress,
  onReady,
}: DinoBricks3DEngineProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<DinoBricksSceneController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [screen, setScreen] = useState<ScreenView>('roles');
  const [gameMode, setGameMode] = useState<DinoGameMode>('SOLO');
  const [cameraMode, setCameraMode] = useState<DinoCameraMode>('cinematic');
  const [dinoColor, setDinoColor] = useState<DinoColorKey>('green');
  const [dinoCostume, setDinoCostume] = useState<DinoCostumeKey>('classic');
  const [musicEnabled, setMusicEnabled] = useState(true);
  const { isFullscreen, toggleFullscreen: handleToggleFullscreen } = useGameFullscreen(wrapperRef);

  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
      return saved ? Math.max(0, parseInt(saved, 10) || 0) : 0;
    } catch {
      return 0;
    }
  });
  const [timePhase, setTimePhase] = useState<DinoTimePhase>('siang');
  const [trackStyle, setTrackStyle] = useState<DinoTrackStyle>('bricks');
  const [bgTheme, setBgTheme] = useState<DinoBgTheme>('mountain');

  // Lobby Guru & Murid
  const [roomCode, setRoomCode] = useState('DINO-101');
  const [studentName, setStudentName] = useState('Budi');
  const [teacherPlayerCount, setTeacherPlayerCount] = useState(5);
  const [leaderboard, setLeaderboard] = useState<DinoLeaderboardEntry[]>([]);

  // Bank Soal
  const [questionBank, setQuestionBank] = useState<DinoBricksQuestion[]>(() =>
    config.questions.map((q) => ({ ...q, options: [...q.options] }))
  );
  const [uploadStatus, setUploadStatus] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  // Modal Kuis & Game Over
  const [activeQuiz, setActiveQuiz] = useState<DinoBricksQuestion | null>(null);
  const [gameOverStats, setGameOverStats] = useState<{
    finalScore: number;
    quizzesCorrect: number;
    quizzesAttempted: number;
    durationSec: number;
  } | null>(null);

  // Refs agar callback scene selalu membaca state terbaru tanpa recreasi WebGL
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const musicEnabledRef = useRef(musicEnabled);
  musicEnabledRef.current = musicEnabled;
  const questionBankRef = useRef(questionBank);
  questionBankRef.current = questionBank;
  const highScoreRef = useRef(highScore);
  highScoreRef.current = highScore;
  const activeQuizRef = useRef(activeQuiz);
  activeQuizRef.current = activeQuiz;
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const gameOverRef = useRef(gameOverStats);
  gameOverRef.current = gameOverStats;

  // Sinkronisasi BGM dengan global mute & toggle lokal
  useEffect(() => {
    setDinoBgmMuted(muted || !musicEnabled);
  }, [muted, musicEnabled]);

  // Bersihkan audio saat komponen dilepas
  useEffect(() => {
    return () => {
      stopDinoBgm();
    };
  }, []);

  // Pantau lifecycle audio selesai

  const onLoadProgressRef = useRef(onLoadProgress);
  const onReadyRef = useRef(onReady);
  onLoadProgressRef.current = onLoadProgress;
  onReadyRef.current = onReady;

  // Inisialisasi Three.js Scene (ditunda 1 frame agar progress bar muncul instan)
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    let cancelled = false;
    let controller: DinoBricksSceneController | null = null;

    onLoadProgressRef.current?.(32, 'Menyiapkan lintasan & dino 3D...');

    const mountRafId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      onLoadProgressRef.current?.(68, 'Merakit dunia 3D Dino Bricks...');

      try {
        controller = new DinoBricksSceneController(container, {
          onScoreUpdate: (val) => setScore(val),
          onTimePhaseChange: (phase) => setTimePhase(phase),
          onThemeChange: (track, bg) => {
            setTrackStyle(track);
            setBgTheme(bg);
          },
          onLeaderboardUpdate: (entries) => setLeaderboard(entries),
          onJump: () => {
            playDinoSfx('jump', mutedRef.current);
          },
          onQuizTrigger: () => {
            const bank = questionBankRef.current;
            if (bank.length > 0) {
              const picked = bank[Math.floor(Math.random() * bank.length)];
              setActiveQuiz(picked);
            } else {
              controller?.resolveQuizAnswer(true);
            }
          },
          onGameOver: (finalScore, quizzesCorrect, quizzesAttempted, durationSec) => {
            stopDinoBgm();
            if (finalScore > highScoreRef.current) {
              setHighScore(finalScore);
              try {
                window.localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(finalScore));
              } catch {
                // Abaikan kegagalan storage
              }
            }
            setGameOverStats({
              finalScore,
              quizzesCorrect,
              quizzesAttempted,
              durationSec,
            });
          },
          onFirstFrame: () => {
            onLoadProgressRef.current?.(96, 'Menyelesaikan tampilan arena...');
            onReadyRef.current?.();
          },
        });

        sceneRef.current = controller;
        onLoadProgressRef.current?.(90, 'Merender bingkai pertama...');
      } catch {
        onReadyRef.current?.();
      }
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(mountRafId);
      controller?.dispose();
      sceneRef.current = null;
    };
  }, []);

  const handleSelectColor = useCallback((color: DinoColorKey) => {
    setDinoColor(color);
    sceneRef.current?.setDinoColor(color);
  }, []);

  const handleSelectCostume = useCallback((costume: DinoCostumeKey) => {
    setDinoCostume(costume);
    sceneRef.current?.setDinoCostume(costume);
  }, []);

  const handleSelectCamera = useCallback((mode: DinoCameraMode) => {
    setCameraMode(mode);
    sceneRef.current?.setCameraMode(mode);
  }, []);

  const handleCycleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const next = CAMERA_ORDER[(CAMERA_ORDER.indexOf(prev) + 1) % CAMERA_ORDER.length];
      sceneRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  const handleToggleMusic = useCallback(() => {
    setMusicEnabled((prev) => {
      const next = !prev;
      if (next && screenRef.current === 'playing' && !gameOverRef.current) {
        startDinoBgm(mutedRef.current);
      } else {
        setDinoBgmMuted(true);
      }
      return next;
    });
  }, []);


  const handleStartGame = useCallback(
    (mode: DinoGameMode) => {
      setGameMode(mode);
      setScore(0);
      setActiveQuiz(null);
      setGameOverStats(null);
      setCameraMode('cinematic');
      setScreen('playing');
      sceneRef.current?.startRun(mode, teacherPlayerCount);
      if (musicEnabledRef.current) {
        startDinoBgm(mutedRef.current);
      }
    },
    [teacherPlayerCount]
  );

  const handleReturnToMenu = useCallback(() => {
    stopDinoBgm();
    setActiveQuiz(null);
    setGameOverStats(null);
    setLeaderboard([]);
    setScreen('roles');
    sceneRef.current?.returnToMenu();
  }, []);

  const handleAnswerQuiz = useCallback((optionIndex: number) => {
    const quiz = activeQuizRef.current;
    if (!quiz) return;
    const isCorrect = optionIndex === quiz.correctIndex;
    setActiveQuiz(null);
    playDinoSfx(isCorrect ? 'correct' : 'wrong', mutedRef.current);
    sceneRef.current?.resolveQuizAnswer(isCorrect);
  }, []);

  const handleSaveResultToHistory = useCallback(() => {
    if (!gameOverStats) return;
    const accuracy =
      gameOverStats.quizzesAttempted > 0
        ? calculateAccuracy(gameOverStats.quizzesCorrect, gameOverStats.quizzesAttempted)
        : Math.min(100, Math.max(50, Math.round(gameOverStats.finalScore / 3)));
    const maxScore = Math.max(200, gameOverStats.finalScore);
    const runnerLabel =
      gameMode === 'STUDENT' ? `${studentName.trim() || 'Murid'} (${roomCode || 'DINO-101'})` : 'Solo';
    onComplete({
      score: gameOverStats.finalScore,
      maxScore,
      accuracy,
      durationSpentSec: gameOverStats.durationSec,
      summaryText: `Dino Bricks 3D mode ${runnerLabel} berhasil mencapai skor ${gameOverStats.finalScore} dengan ${gameOverStats.quizzesCorrect}/${gameOverStats.quizzesAttempted} jawaban kuis benar.`,
      correctCount: gameOverStats.quizzesCorrect,
      totalCount: gameOverStats.quizzesAttempted,
    });
  }, [gameMode, gameOverStats, onComplete, roomCode, studentName]);

  const handleQuestionFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseDinoQuestionImport(text, file.name, questionBank);
      if (result.items.length > 0) {
        setQuestionBank((prev) => [...prev, ...result.items]);
        const notes: string[] = [];
        if (result.duplicateCount > 0) notes.push(`${result.duplicateCount} duplikat dilewati`);
        if (result.skippedCount > 0) notes.push(`${result.skippedCount} baris tidak valid`);
        setUploadStatus({
          kind: 'success',
          text: `Berhasil menambahkan ${result.items.length} soal${notes.length ? ` (${notes.join(', ')})` : ''}.`,
        });
      } else {
        setUploadStatus({
          kind: 'error',
          text: result.errors[0] || 'Tidak ada soal baru yang dapat diimpor dari file tersebut.',
        });
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.onerror = () => {
      setUploadStatus({ kind: 'error', text: 'Gagal membaca file soal. Coba unggah ulang.' });
    };
    reader.readAsText(file, 'utf-8');
  };

  // Kontrol keyboard (abaikan saat sedang mengetik di input/select/textarea)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (screenRef.current !== 'playing' || activeQuizRef.current || gameOverRef.current) {
        return;
      }

      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        sceneRef.current?.triggerJump();
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        sceneRef.current?.setDucking(true);
      } else if (e.code === 'KeyC') {
        handleCycleCamera();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowDown') {
        sceneRef.current?.setDucking(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleCycleCamera]);

  const renderTimeIcon = () => {
    switch (timePhase) {
      case 'pagi':
        return <Sunrise className="w-3.5 h-3.5 text-amber-600" />;
      case 'siang':
        return <Sun className="w-3.5 h-3.5 text-amber-500" />;
      case 'sore':
        return <Sunset className="w-3.5 h-3.5 text-orange-600" />;
      case 'malam':
        return <Moon className="w-3.5 h-3.5 text-indigo-600" />;
    }
  };

  return (
    <div
      ref={wrapperRef}
      className={`relative w-full h-[640px] sm:h-[680px] rounded-2xl overflow-hidden border border-[#D9E2F2] dark:border-[#263663] shadow-xl bg-[#7dd3fc] select-none ${
        isFullscreen ? 'tp-game-fullscreen' : ''
      }`}
    >
      {/* Kanvas 3D Utama — Terisolasi dari re-render React */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Utilitas Kanan Atas (hanya saat menu / lobby agar tidak bentrok dengan skor) */}
      {screen !== 'playing' && (
        <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleMusic}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/95 border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-emerald-50 shadow-sm transition-colors cursor-pointer"
            title={musicEnabled ? 'Matikan musik latar' : 'Nyalakan musik latar'}
          >
            <Music className={`w-3.5 h-3.5 ${musicEnabled && !muted ? 'text-emerald-600' : 'text-slate-400'}`} />
            <span className="hidden sm:inline">{musicEnabled && !muted ? 'Musik ON' : 'Musik OFF'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/95 border border-slate-200 text-slate-700 hover:bg-slate-100 shadow-sm transition-colors cursor-pointer"
            title={muted ? 'Nyalakan suara' : 'Bisukan suara'}
            aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4 text-emerald-600" />}
          </button>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/95 border border-slate-200 text-slate-700 hover:bg-slate-100 shadow-sm transition-colors cursor-pointer"
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      )}

      {/* HUD Kiri Atas (Saat Bermain) */}
      {screen === 'playing' && (
        <div className="absolute top-3 left-3 z-20 flex flex-col gap-1.5 max-w-[66%]">
          {/* Pilihan Kamera */}
          <div className="flex items-center gap-1 bg-white/95 p-1 rounded-xl shadow-md border border-slate-200 w-fit flex-wrap">
            <Camera className="w-3.5 h-3.5 text-slate-500 ml-1 mr-0.5 hidden sm:block" />
            {CAMERA_ORDER.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => handleSelectCamera(mode)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  cameraMode === mode
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {CAMERA_LABELS[mode]}
              </button>
            ))}
          </div>

          {/* Pilihan Warna Dino */}
          {gameMode !== 'TEACHER' && (
            <div className="flex items-center gap-1.5 bg-white/95 px-2.5 py-1.5 rounded-xl shadow-md border border-emerald-200 w-fit">
              <span className="text-[11px] font-bold text-slate-600 mr-0.5">Warna:</span>
              {COLOR_KEYS.map((key) => {
                const pal = DINO_PALETTES[key];
                const active = dinoColor === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectColor(key)}
                    title={pal.label}
                    aria-label={`Warna ${pal.label}`}
                    className={`w-5 h-5 rounded-full ${pal.swatchClass} transition-transform cursor-pointer ${
                      active ? 'ring-2 ring-slate-900 ring-offset-1 scale-110' : 'hover:scale-110'
                    }`}
                  />
                );
              })}
            </div>
          )}

          {/* Kostum, Musik, Suara, Menu */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {gameMode !== 'TEACHER' && (
              <select
                value={dinoCostume}
                onChange={(e) => handleSelectCostume(e.target.value as DinoCostumeKey)}
                aria-label="Pilih kostum dino"
                className="bg-white/95 px-2.5 py-1 rounded-xl shadow-md border border-amber-300 text-[11px] font-bold text-slate-700 outline-none cursor-pointer"
              >
                {DINO_COSTUME_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleToggleMusic}
              className="inline-flex items-center gap-1 bg-white/95 px-2.5 py-1 rounded-xl shadow-md border border-indigo-200 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50 transition-colors cursor-pointer"
            >
              <Music className="w-3.5 h-3.5" />
              <span>{musicEnabled && !muted ? 'Musik ON' : 'Musik OFF'}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-white/95 shadow-md border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
              title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
              aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              className="inline-flex items-center justify-center w-7 h-7 rounded-xl bg-white/95 shadow-md border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
              title={muted ? 'Nyalakan suara' : 'Bisukan suara'}
              aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-500" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-600" />}
            </button>
            <button
              type="button"
              onClick={handleReturnToMenu}
              className="inline-flex items-center gap-1 bg-white/95 px-2.5 py-1 rounded-xl shadow-md border border-rose-200 text-[11px] font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Menu
            </button>
          </div>

          {/* Indikator Waktu & Tema Lintasan */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="inline-flex items-center gap-1 bg-white/95 px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-700 shadow-sm border border-amber-200">
              {renderTimeIcon()}
              <span>{TIME_PHASE_LABELS[timePhase]}</span>
            </div>
            <div className="inline-flex items-center gap-1 bg-white/95 px-2.5 py-1 rounded-lg text-[11px] font-bold text-emerald-800 shadow-sm border border-emerald-200">
              <Mountain className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {TRACK_LABELS[trackStyle]} · {BG_LABELS[bgTheme]}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* HUD Kanan Atas (Saat Bermain) */}
      {screen === 'playing' && (
        <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
          <div className="bg-white/95 px-4 py-2 rounded-xl shadow-md border border-slate-200 text-right">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Skor</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 leading-none">
              {String(score).padStart(5, '0')}
            </div>
            <div className="font-mono tabular-nums text-[10px] font-bold text-amber-600 mt-0.5">
              Terbaik: {String(highScore).padStart(5, '0')}
            </div>
          </div>

          {gameMode === 'TEACHER' && (
            <div className="bg-white/95 p-2.5 rounded-xl shadow-md border border-indigo-200 w-48">
              <div className="flex items-center justify-between text-[10px] font-bold text-indigo-700 uppercase tracking-wider mb-1.5">
                <span className="inline-flex items-center gap-1">
                  <Trophy className="w-3 h-3" /> Live Ranking
                </span>
                <span>{roomCode || 'DINO-101'}</span>
              </div>
              <div className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700">
                {leaderboard.map((entry, idx) => (
                  <div key={`${entry.name}-${idx}`} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <span className={`w-2 h-2 rounded-full ${DINO_PALETTES[entry.colorKey].swatchClass}`} />
                      <span>
                        {idx + 1}. {entry.name}
                      </span>
                    </span>
                    <span className="font-mono tabular-nums text-indigo-700">{entry.score}</span>
                  </div>
                ))}
              </div>
              <p className="text-[10px] text-slate-400 mt-1.5 text-center">Simulasi lokal multi-dino</p>
            </div>
          )}
        </div>
      )}

      {/* Kontrol Sentuh Mobile / Cepat (Saat Solo/Murid) */}
      {screen === 'playing' && gameMode !== 'TEACHER' && !activeQuiz && !gameOverStats && (
        <div className="absolute bottom-4 inset-x-0 z-20 flex justify-center gap-4 px-4 pointer-events-none">
          <button
            type="button"
            onPointerDown={() => sceneRef.current?.setDucking(true)}
            onPointerUp={() => sceneRef.current?.setDucking(false)}
            onPointerLeave={() => sceneRef.current?.setDucking(false)}
            onPointerCancel={() => sceneRef.current?.setDucking(false)}
            className="pointer-events-auto inline-flex items-center gap-1.5 bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 text-slate-900 font-bold px-5 py-3 rounded-xl border-b-4 border-amber-600 text-sm shadow-lg cursor-pointer"
          >
            <ArrowDown className="w-4 h-4" />
            Nunduk
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              sceneRef.current?.triggerJump();
            }}
            className="pointer-events-auto inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 active:translate-y-0.5 text-white font-bold px-7 py-3 rounded-xl border-b-4 border-emerald-700 text-sm shadow-lg cursor-pointer"
          >
            <ArrowUp className="w-4 h-4" />
            Lompat
          </button>
        </div>
      )}

      {/* Overlay Menu Utama & Lobby (Tanpa backdrop-blur di atas WebGL) */}
      {screen !== 'playing' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/35 p-4 overflow-y-auto">
          {/* Pilihan Peran */}
          {screen === 'roles' && (
            <div className="bg-white/95 p-6 rounded-3xl shadow-2xl border-4 border-emerald-500 max-w-md w-full text-center space-y-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-100 px-3 py-1 rounded-md">
                  <Compass className="w-3.5 h-3.5" />
                  Adventure · 3D Endless Runner
                </div>
                <h2 className="text-3xl font-bold text-slate-800 pt-1">Dino Bricks 3D</h2>
                <p className="text-xs text-slate-500">
                  Lompati kaktus, tunduk dari burung, dan jawab kuis saat menabrak rintangan!
                </p>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => setScreen('solo_lobby')}
                  className="w-full inline-flex items-center justify-center gap-2 bg-amber-400 hover:bg-amber-300 text-slate-900 font-bold py-3 rounded-xl border-b-4 border-amber-600 text-sm transition-colors cursor-pointer"
                >
                  <Gamepad2 className="w-4 h-4" />
                  Main Sendiri (Solo)
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('teacher_lobby')}
                  className="w-full inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 rounded-xl border-b-4 border-indigo-800 text-sm transition-colors cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  Mode Guru (Host & Multi-Dino)
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('student_lobby')}
                  className="w-full inline-flex items-center justify-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-white font-bold py-3 rounded-xl border-b-4 border-emerald-700 text-sm transition-colors cursor-pointer"
                >
                  <GraduationCap className="w-4 h-4" />
                  Mode Murid (Gabung Kode)
                </button>
              </div>

              <p className="text-[11px] text-slate-500">
                Spasi / ↑ Lompat · ↓ Nunduk · C Ganti Kamera · Skor Terbaik:{' '}
                <span className="font-mono font-bold text-amber-700">{highScore}</span>
              </p>
            </div>
          )}

          {/* Lobby Solo */}
          {screen === 'solo_lobby' && (
            <div className="bg-white/95 p-5 rounded-3xl shadow-2xl border-4 border-amber-400 max-w-md w-full space-y-4">
              <div className="text-center">
                <h2 className="text-xl font-bold text-slate-800">Pilih Karakter Dino</h2>
                <p className="text-xs text-slate-500">Sesuaikan warna & kostum sebelum berlari!</p>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <span className="text-xs font-bold text-slate-600">Warna Dino</span>
                    <span className="text-xs font-bold text-emerald-700">
                      {DINO_PALETTES[dinoColor].label}
                    </span>
                  </div>
                  <div className="flex justify-center gap-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                    {COLOR_KEYS.map((key) => {
                      const pal = DINO_PALETTES[key];
                      const active = dinoColor === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleSelectColor(key)}
                          title={pal.label}
                          aria-label={`Pilih warna ${pal.label}`}
                          className={`w-8 h-8 rounded-full ${pal.swatchClass} transition-transform cursor-pointer ${
                            active ? 'ring-2 ring-offset-2 ring-slate-800 scale-110' : 'hover:scale-110'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="dino-solo-costume"
                    className="text-xs font-bold text-slate-600 block mb-1"
                  >
                    Pilih Kostum / Jenis Dino
                  </label>
                  <select
                    id="dino-solo-costume"
                    value={dinoCostume}
                    onChange={(e) => handleSelectCostume(e.target.value as DinoCostumeKey)}
                    className="w-full px-3 py-2 rounded-xl border-2 border-slate-300 text-xs font-bold text-slate-800 bg-white focus:border-amber-500 outline-none cursor-pointer"
                  >
                    {DINO_COSTUME_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setScreen('roles')}
                    className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold py-2.5 rounded-xl text-xs cursor-pointer"
                  >
                    Kembali
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartGame('SOLO')}
                    className="flex-[2] inline-flex items-center justify-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-slate-900 font-bold py-2.5 rounded-xl border-b-4 border-amber-600 text-sm cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Mulai Lari!
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Lobby Guru (Dengan Bank Soal & Import CSV/JSON) */}
          {screen === 'teacher_lobby' && (
            <div className="bg-white/95 p-5 rounded-3xl shadow-2xl border-4 border-indigo-500 max-w-md w-full space-y-3">
              <div className="text-center">
                <h2 className="text-xl font-bold text-indigo-700">Mode Guru (Host)</h2>
                <p className="text-[11px] text-slate-500">
                  Simulasi proyektor lokal — Dino tampil di jalur paralel sesuai jumlah pemain.
                </p>
              </div>

              <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-2.5 text-center">
                <div className="text-[10px] font-bold text-indigo-500 uppercase">
                  Kode Ruang Kelas
                </div>
                <div className="font-mono text-2xl font-bold tracking-widest text-indigo-800">
                  {roomCode}
                </div>
              </div>

              <div>
                <label
                  htmlFor="dino-teacher-count"
                  className="text-xs font-bold text-slate-600 block mb-1"
                >
                  Jumlah Pemain di Lintasan
                </label>
                <select
                  id="dino-teacher-count"
                  value={teacherPlayerCount}
                  onChange={(e) => setTeacherPlayerCount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border-2 border-slate-300 text-xs font-bold text-slate-800 bg-white outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value={2}>2 Pemain (2 Dino)</option>
                  <option value={3}>3 Pemain (3 Dino)</option>
                  <option value={4}>4 Pemain (4 Dino)</option>
                  <option value={5}>5 Pemain (5 Dino)</option>
                </select>
              </div>

              {/* Bank Soal & Import (Hanya di Lobby Guru) */}
              <div className="bg-slate-50 border-2 border-dashed border-indigo-200 rounded-xl p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                    Bank Soal ({questionBank.length} soal)
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => downloadDinoTemplateCsv(questionBank)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-indigo-50 hover:border-indigo-300 transition-colors cursor-pointer"
                  >
                    <Download className="w-3 h-3 text-indigo-600" />
                    Template CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadDinoTemplateJson(questionBank)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-indigo-50 hover:border-indigo-300 transition-colors cursor-pointer"
                  >
                    <Download className="w-3 h-3 text-indigo-600" />
                    Template JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-100 border border-indigo-200 text-[11px] font-bold text-indigo-700 hover:bg-indigo-200 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    Impor Soal
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.txt,.json"
                    onChange={handleQuestionFileChange}
                    className="hidden"
                  />
                </div>

                <p className="text-[10px] text-slate-500 leading-snug">
                  Mendukung file <strong>.csv</strong>, <strong>.txt</strong>, atau <strong>.json</strong>. File Excel/Sheets dapat disimpan sebagai CSV lalu diimpor di sini.
                </p>

                {uploadStatus && (
                  <div
                    className={`flex items-start gap-1.5 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg ${
                      uploadStatus.kind === 'success'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {uploadStatus.kind === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    )}
                    <span>{uploadStatus.text}</span>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setScreen('roles')}
                  className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  onClick={() => handleStartGame('TEACHER')}
                  className="flex-[2] inline-flex items-center justify-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 rounded-xl border-b-4 border-indigo-800 text-sm cursor-pointer"
                >
                  <Flag className="w-4 h-4" />
                  Mulai Pantau!
                </button>
              </div>
            </div>
          )}

          {/* Lobby Murid */}
          {screen === 'student_lobby' && (
            <div className="bg-white/95 p-5 rounded-3xl shadow-2xl border-4 border-emerald-500 max-w-md w-full space-y-3">
              <div className="text-center">
                <h2 className="text-xl font-bold text-emerald-700">Mode Murid</h2>
                <p className="text-xs text-slate-500">
                  Simulasi lokal — masukkan kode ruang & pilih karakter Dino kamu.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="dino-room-input"
                    className="text-[11px] font-bold text-slate-600 block mb-0.5"
                  >
                    Kode Ruang
                  </label>
                  <input
                    id="dino-room-input"
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    maxLength={12}
                    className="w-full px-3 py-1.5 rounded-xl border-2 border-slate-300 text-xs font-mono font-bold uppercase text-slate-800 focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="dino-name-input"
                    className="text-[11px] font-bold text-slate-600 block mb-0.5"
                  >
                    Nama Panggilan
                  </label>
                  <input
                    id="dino-name-input"
                    type="text"
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Budi"
                    maxLength={18}
                    className="w-full px-3 py-1.5 rounded-xl border-2 border-slate-300 text-xs font-bold text-slate-800 focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <span className="text-xs font-bold text-slate-600">Warna Dino</span>
                  <span className="text-xs font-bold text-emerald-700">
                    {DINO_PALETTES[dinoColor].label}
                  </span>
                </div>
                <div className="flex justify-center gap-3 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  {COLOR_KEYS.map((key) => {
                    const pal = DINO_PALETTES[key];
                    const active = dinoColor === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleSelectColor(key)}
                        title={pal.label}
                        aria-label={`Pilih warna ${pal.label}`}
                        className={`w-8 h-8 rounded-full ${pal.swatchClass} transition-transform cursor-pointer ${
                          active ? 'ring-2 ring-offset-2 ring-slate-800 scale-110' : 'hover:scale-110'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="dino-student-costume"
                  className="text-xs font-bold text-slate-600 block mb-1"
                >
                  Pilih Kostum / Jenis Dino
                </label>
                <select
                  id="dino-student-costume"
                  value={dinoCostume}
                  onChange={(e) => handleSelectCostume(e.target.value as DinoCostumeKey)}
                  className="w-full px-3 py-2 rounded-xl border-2 border-slate-300 text-xs font-bold text-slate-800 bg-white focus:border-emerald-500 outline-none cursor-pointer"
                >
                  {DINO_COSTUME_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setScreen('roles')}
                  className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  onClick={() => handleStartGame('STUDENT')}
                  className="flex-[2] inline-flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-white font-bold py-2.5 rounded-xl border-b-4 border-emerald-700 text-sm cursor-pointer"
                >
                  <Gamepad2 className="w-4 h-4" />
                  Gabung & Main!
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Kuis Saat Menabrak Rintangan */}
      {activeQuiz && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="bg-white rounded-3xl shadow-2xl border-4 border-amber-400 max-w-md w-full p-5 text-center space-y-4">
            <div className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-800 text-[11px] font-bold px-3 py-1 rounded-md">
              <AlertTriangle className="w-3.5 h-3.5" />
              TABRAKAN! JAWAB UNTUK LANJUT
            </div>
            <h3 className="text-lg font-bold text-slate-800 leading-snug">
              {activeQuiz.question}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeQuiz.options.map((opt, idx) => (
                <button
                  key={`${idx}-${opt}`}
                  type="button"
                  onClick={() => handleAnswerQuiz(idx)}
                  className="bg-slate-100 hover:bg-amber-200 text-slate-800 font-bold py-2.5 px-3 rounded-xl border-b-4 border-slate-300 hover:border-amber-400 text-xs text-left transition-colors cursor-pointer"
                >
                  <span className="font-mono text-amber-700 mr-1.5">{OPTION_LETTERS[idx]}.</span>
                  {opt}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-slate-500">
              Benar = lanjut berlari · Salah = bricks berantakan!
            </p>
          </div>
        </div>
      )}

      {/* Modal Game Over */}
      {gameOverStats && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900/55 p-4">
          <div className="bg-white rounded-3xl shadow-2xl border-4 border-rose-500 max-w-sm w-full p-6 text-center space-y-4">
            <div className="space-y-1">
              <h2 className="text-2xl font-bold text-rose-600">Bricks Berantakan!</h2>
              <p className="text-xs text-slate-500">
                Jawabanmu belum tepat. Coba lagi untuk memecahkan rekor!
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200 grid grid-cols-2 gap-2">
              <div>
                <div className="text-[10px] font-bold text-slate-500 uppercase">Skor Akhir</div>
                <div className="font-mono tabular-nums text-3xl font-bold text-slate-800">
                  {gameOverStats.finalScore}
                </div>
              </div>
              <div className="border-l border-slate-200">
                <div className="text-[10px] font-bold text-slate-500 uppercase">Kuis Benar</div>
                <div className="font-mono tabular-nums text-2xl font-bold text-emerald-600 mt-1">
                  {gameOverStats.quizzesCorrect}/{gameOverStats.quizzesAttempted}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleSaveResultToHistory}
                className="w-full inline-flex items-center justify-center gap-1.5 bg-[#3478F6] hover:bg-[#2563EB] text-white font-bold py-2.5 rounded-xl text-xs shadow-sm cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                Simpan Skor ke Riwayat TATA PLAY
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleReturnToMenu}
                  className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold py-2.5 rounded-xl text-xs cursor-pointer"
                >
                  Menu
                </button>
                <button
                  type="button"
                  onClick={() => handleStartGame(gameMode)}
                  className="flex-[2] inline-flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-white font-bold py-2.5 rounded-xl border-b-4 border-emerald-700 text-sm cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Main Lagi!
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

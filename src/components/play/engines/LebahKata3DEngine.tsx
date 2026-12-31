import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  HelpCircle,
  Lightbulb,
  Maximize2,
  Minimize2,
  Monitor,
  Music,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Smartphone,
  Trash2,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  GameRunResult,
  LebahKata3DConfig,
  LebahKataWordItem,
} from '../../../types/play';
import {
  downloadLebahWordTemplateCsv,
  downloadLebahWordTemplateJson,
  parseLebahWordImport,
} from '../../../utils/lebahWordImport';
import { calculateAccuracy } from '../../../utils/playScoring';
import {
  playLebahSfx,
  setLebahBgmMuted,
  startLebahBgm,
  stopLebahBgm,
} from '../../../utils/playSound';
import { LebahKataSceneController } from './lebahKataScene';

type LangCode = 'id' | 'en';
type ScreenMode =
  | 'menu'
  | 'join'
  | 'host_lobby'
  | 'host_live'
  | 'play'
  | 'student_wait'
  | 'gameover'
  | 'podium';

interface HostPlayer {
  id: string;
  name: string;
  score: number;
  wordsSolved: number;
  streak: number;
  answeredRound: number;
  isBot: boolean;
}

interface BroadcastPayload {
  type: 'PLAYER_JOIN' | 'SUBMIT_ANSWER' | 'NEW_ROUND' | 'REVEAL_ANSWER' | 'GAME_END';
  roomCode: string;
  playerId?: string;
  playerName?: string;
  score?: number;
  wordsSolved?: number;
  streak?: number;
  round?: number;
  item?: LebahKataWordItem;
  scrambled?: string[];
  duration?: number;
  word?: string;
  rankings?: HostPlayer[];
}

interface LebahKata3DEngineProps {
  config: LebahKata3DConfig;
  muted: boolean;
  onToggleMute: () => void;
  onComplete: (result: GameRunResult) => void;
  onLoadProgress?: (percent: number, stageText?: string) => void;
  onReady?: () => void;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function LebahKata3DEngine({
  config,
  muted,
  onToggleMute,
  onComplete,
  onLoadProgress,
  onReady,
}: LebahKata3DEngineProps) {
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<LebahKataSceneController | null>(null);
  const mpChannelRef = useRef<BroadcastChannel | null>(null);
  const soloStartedAtRef = useRef<number>(Date.now());
  const soloDeckRef = useRef<LebahKataWordItem[]>([]);
  const hostDeckRef = useRef<LebahKataWordItem[]>([]);
  const soloTimerRef = useRef<number | null>(null);
  const hostTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Refs for callbacks read inside Three.js & BroadcastChannel handlers
  const mutedRef = useRef(muted);
  const screenRef = useRef<ScreenMode>('menu');
  const gameModeRef = useRef<'menu' | 'solo' | 'host' | 'player'>('menu');
  const isPausedRef = useRef(false);
  const isTransitioningRef = useRef(false);
  const currentItemRef = useRef<LebahKataWordItem | null>(null);
  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const wordsSolvedRef = useRef(0);
  const roundRef = useRef(1);
  const timeLeftRef = useRef(config.defaultDurationSec);
  const roomCodeRef = useRef('');
  const playerIdRef = useRef(`p_${Math.random().toString(36).slice(2, 8)}`);
  const playerNameRef = useRef('Pemain');
  const hostPlayersRef = useRef<Record<string, HostPlayer>>({});
  const hostRoundIndexRef = useRef(0);
  const hostTotalRoundsRef = useRef(5);
  const hostCurrentWordRef = useRef<LebahKataWordItem | null>(null);
  const hostTimerValRef = useRef(config.defaultDurationSec);

  // UI state
  const [lang, setLang] = useState<LangCode>('id');
  const [screen, setScreen] = useState<ScreenMode>('menu');
  const [gameMode, setGameMode] = useState<'menu' | 'solo' | 'host' | 'player'>('menu');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [bgmEnabled, setBgmEnabled] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // Active play HUD
  const [round, setRound] = useState(1);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [wordsSolved, setWordsSolved] = useState(0);
  const [timeLeft, setTimeLeft] = useState(config.defaultDurationSec);
  const [currentItem, setCurrentItem] = useState<LebahKataWordItem | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [roundResultOverlay, setRoundResultOverlay] = useState<{
    word: string;
    rankText: string;
  } | null>(null);

  // Join modal state
  const [joinName, setJoinName] = useState('');
  const [joinCode, setJoinCode] = useState('');

  // Host state
  const [roomCode, setRoomCode] = useState('');
  const [hostPlayers, setHostPlayers] = useState<HostPlayer[]>([]);
  const [selectedHostRounds, setSelectedHostRounds] = useState(5);
  const [selectedHostDuration, setSelectedHostDuration] = useState(30);
  const [hostRoundCurrent, setHostRoundCurrent] = useState(1);
  const [hostRoundTotal, setHostRoundTotal] = useState(5);
  const [hostTimer, setHostTimer] = useState(30);
  const [hostCurrentWord, setHostCurrentWord] = useState<LebahKataWordItem | null>(null);
  const [hostScrambled, setHostScrambled] = useState<string[]>([]);
  const [hostAnswerRevealed, setHostAnswerRevealed] = useState(false);
  const [podiumRankings, setPodiumRankings] = useState<HostPlayer[]>([]);

  // Custom word bank modal (Guru)
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customWords, setCustomWords] = useState<LebahKataWordItem[]>([]);
  const [useCustomBank, setUseCustomBank] = useState(false);
  const [cwWord, setCwWord] = useState('');
  const [cwCategory, setCwCategory] = useState('');
  const [cwClue, setCwClue] = useState('');
  const [importFeedback, setImportFeedback] = useState<{
    tone: 'success' | 'warning' | 'error';
    message: string;
    details: string[];
  } | null>(null);

  // Sync refs
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);
  useEffect(() => {
    gameModeRef.current = gameMode;
  }, [gameMode]);
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);
  useEffect(() => {
    currentItemRef.current = currentItem;
  }, [currentItem]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2200);
  }, []);

  const clearTimers = useCallback(() => {
    if (soloTimerRef.current) {
      window.clearInterval(soloTimerRef.current);
      soloTimerRef.current = null;
    }
    if (hostTimerRef.current) {
      window.clearInterval(hostTimerRef.current);
      hostTimerRef.current = null;
    }
  }, []);

  const sendMP = useCallback((payload: BroadcastPayload) => {
    mpChannelRef.current?.postMessage(payload);
  }, []);

  const syncHostPlayersState = useCallback(() => {
    const sorted = Object.values(hostPlayersRef.current).sort((a, b) => b.score - a.score);
    setHostPlayers(sorted);
  }, []);

  const triggerGameOver = useCallback(() => {
    clearTimers();
    isTransitioningRef.current = true;
    setScreen('gameover');
  }, [clearTimers]);

  const loadNextSoloRound = useCallback(() => {
    const nextItem = soloDeckRef.current.pop();
    if (!nextItem) {
      triggerGameOver();
      return;
    }
    isTransitioningRef.current = false;
    currentItemRef.current = nextItem;
    setCurrentItem(nextItem);
    timeLeftRef.current = config.defaultDurationSec;
    setTimeLeft(config.defaultDurationSec);
    sceneRef.current?.setupRoundTiles(nextItem.word);

    if (soloTimerRef.current) window.clearInterval(soloTimerRef.current);
    soloTimerRef.current = window.setInterval(() => {
      if (isPausedRef.current || isTransitioningRef.current) return;
      timeLeftRef.current -= 1;
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) {
        triggerGameOver();
      }
    }, 1000);
  }, [config.defaultDurationSec, triggerGameOver]);

  const handleWordFilled = useCallback(
    (guess: string) => {
      const target = currentItemRef.current;
      if (!target || isTransitioningRef.current) return;

      if (guess === target.word) {
        isTransitioningRef.current = true;
        streakRef.current += 1;
        wordsSolvedRef.current += 1;
        const bonus = Math.max(10, timeLeftRef.current * 5) + streakRef.current * 25;
        scoreRef.current += 100 + bonus;

        setStreak(streakRef.current);
        setWordsSolved(wordsSolvedRef.current);
        setScore(scoreRef.current);

        playLebahSfx('correct', mutedRef.current);
        sceneRef.current?.spawnConfetti();
        showToast(`BENAR! +${100 + bonus} poin`);

        if (gameModeRef.current === 'player') {
          sendMP({
            type: 'SUBMIT_ANSWER',
            roomCode: roomCodeRef.current,
            playerId: playerIdRef.current,
            playerName: playerNameRef.current,
            score: scoreRef.current,
            wordsSolved: wordsSolvedRef.current,
            streak: streakRef.current,
            round: roundRef.current,
          });
          window.setTimeout(() => {
            showToast('Menunggu guru melanjutkan ronde...');
          }, 900);
        } else {
          window.setTimeout(() => {
            roundRef.current += 1;
            setRound(roundRef.current);
            loadNextSoloRound();
          }, 1050);
        }
      } else {
        streakRef.current = 0;
        setStreak(0);
        playLebahSfx('wrong', mutedRef.current);
        sceneRef.current?.triggerShake();
        showToast('Belum tepat, coba susun ulang!');
      }
    },
    [loadNextSoloRound, sendMP, showToast]
  );

  const handleWordFilledRef = useRef(handleWordFilled);
  useEffect(() => {
    handleWordFilledRef.current = handleWordFilled;
  }, [handleWordFilled]);

  const onLoadProgressRef = useRef(onLoadProgress);
  const onReadyRef = useRef(onReady);
  onLoadProgressRef.current = onLoadProgress;
  onReadyRef.current = onReady;

  // Mount Three.js scene once (ditunda 1 frame agar progress bar tampil instan)
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    let cancelled = false;
    let controller: LebahKataSceneController | null = null;

    onLoadProgressRef.current?.(30, 'Menyiapkan papan sarang lebah 3D...');

    const mountRafId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      onLoadProgressRef.current?.(66, 'Memuat kilau heksagon & animasi lebah...');

      try {
        controller = new LebahKataSceneController(mount, {
          canInteract: () =>
            (gameModeRef.current === 'solo' || gameModeRef.current === 'player') &&
            !isPausedRef.current &&
            !isTransitioningRef.current,
          onPlace: () => playLebahSfx('place', mutedRef.current),
          onRemove: () => playLebahSfx('remove', mutedRef.current),
          onWordFilled: (guess) => handleWordFilledRef.current(guess),
          onFirstFrame: () => {
            onLoadProgressRef.current?.(96, 'Menyelesaikan pencahayaan 3D...');
            onReadyRef.current?.();
          },
        });
        sceneRef.current = controller;
        onLoadProgressRef.current?.(88, 'Merender bingkai pertama...');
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

  // BroadcastChannel setup (antar tab browser)
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('lebah_kata_3d_v1');
    mpChannelRef.current = ch;

    ch.onmessage = (event: MessageEvent<BroadcastPayload>) => {
      const msg = event.data;
      if (!msg || msg.roomCode !== roomCodeRef.current) return;

      if (gameModeRef.current === 'host') {
        if (msg.type === 'PLAYER_JOIN' && msg.playerId && msg.playerName) {
          hostPlayersRef.current[msg.playerId] = {
            id: msg.playerId,
            name: msg.playerName,
            score: 0,
            wordsSolved: 0,
            streak: 0,
            answeredRound: 0,
            isBot: false,
          };
          syncHostPlayersState();
        } else if (msg.type === 'SUBMIT_ANSWER' && msg.playerId) {
          if (!hostPlayersRef.current[msg.playerId]) {
            hostPlayersRef.current[msg.playerId] = {
              id: msg.playerId,
              name: msg.playerName || 'Pemain',
              score: 0,
              wordsSolved: 0,
              streak: 0,
              answeredRound: 0,
              isBot: false,
            };
          }
          const p = hostPlayersRef.current[msg.playerId];
          p.score = msg.score ?? p.score;
          p.wordsSolved = msg.wordsSolved ?? p.wordsSolved;
          p.streak = msg.streak ?? p.streak;
          p.answeredRound = msg.round ?? p.answeredRound;
          syncHostPlayersState();
        }
      } else if (gameModeRef.current === 'player') {
        if (msg.type === 'NEW_ROUND' && msg.item) {
          setRoundResultOverlay(null);
          roundRef.current = msg.round ?? 1;
          setRound(roundRef.current);
          currentItemRef.current = msg.item;
          setCurrentItem(msg.item);
          isTransitioningRef.current = false;
          timeLeftRef.current = msg.duration ?? 30;
          setTimeLeft(timeLeftRef.current);
          setScreen('play');
          sceneRef.current?.setBoardVisible(true);
          sceneRef.current?.setupRoundTiles(msg.item.word, msg.scrambled);
          if (soloTimerRef.current) window.clearInterval(soloTimerRef.current);
          soloTimerRef.current = window.setInterval(() => {
            if (timeLeftRef.current > 0) {
              timeLeftRef.current -= 1;
              setTimeLeft(timeLeftRef.current);
            }
          }, 1000);
        } else if (msg.type === 'REVEAL_ANSWER') {
          if (soloTimerRef.current) window.clearInterval(soloTimerRef.current);
          isTransitioningRef.current = true;
          const rankIdx = (msg.rankings ?? []).findIndex(
            (r) => r.id === playerIdRef.current
          );
          setRoundResultOverlay({
            word: msg.word ?? '',
            rankText:
              rankIdx >= 0
                ? `Peringkat sementara kamu: #${rankIdx + 1} (${scoreRef.current} poin)`
                : 'Menunggu ronde berikutnya...',
          });
        } else if (msg.type === 'GAME_END') {
          if (soloTimerRef.current) window.clearInterval(soloTimerRef.current);
          setRoundResultOverlay(null);
          sceneRef.current?.setBoardVisible(false);
          setPodiumRankings(msg.rankings ?? []);
          setScreen('podium');
          sceneRef.current?.spawnConfetti();
        }
      }
    };

    return () => {
      ch.close();
      mpChannelRef.current = null;
    };
  }, [syncHostPlayersState]);

  // Keyboard shortcuts during active play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameModeRef.current !== 'solo' && gameModeRef.current !== 'player') return;
      if (isPausedRef.current || isTransitioningRef.current) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const key = e.key.toUpperCase();
      if (key === 'BACKSPACE') {
        e.preventDefault();
        sceneRef.current?.handleKeyInput('BACKSPACE');
      } else if (key === ' ') {
        e.preventDefault();
        sceneRef.current?.shuffleTrayTiles();
        playLebahSfx('shuffle', mutedRef.current);
      } else if (key === 'ESCAPE') {
        sceneRef.current?.clearAnswer();
        playLebahSfx('remove', mutedRef.current);
      } else if (/^[A-Z]$/.test(key)) {
        sceneRef.current?.handleKeyInput(key);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Fullscreen state listener & cleanup
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      window.setTimeout(() => sceneRef.current?.handleResize(), 60);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      clearTimers();
      stopLebahBgm();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [clearTimers]);

  // Sinkronkan musik latar dengan status mute global & tombol musik lokal
  useEffect(() => {
    const shouldMuteBgm = muted || !bgmEnabled;
    setLebahBgmMuted(shouldMuteBgm);
  }, [muted, bgmEnabled]);

  // Mulai musik latar pada interaksi pertama pengguna (kebijakan autoplay browser)
  const ensureBgmStarted = useCallback(() => {
    if (!mutedRef.current && bgmEnabled) {
      startLebahBgm(false);
    }
  }, [bgmEnabled]);

  const toggleBgm = () => {
    if (muted) {
      onToggleMute();
      setBgmEnabled(true);
      startLebahBgm(false);
      showToast('Musik latar & suara aktif.');
      return;
    }
    const next = !bgmEnabled;
    setBgmEnabled(next);
    if (next) {
      startLebahBgm(false);
      showToast('Musik latar aktif.');
    } else {
      setLebahBgmMuted(true);
      showToast('Musik latar dimatikan.');
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      arenaRef.current?.requestFullscreen?.().catch(() => {
        showToast('Mode layar penuh tidak didukung browser ini.');
      });
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  /* --------------------------- Solo Flow Actions --------------------------- */
  const startSoloGame = () => {
    clearTimers();
    soloStartedAtRef.current = Date.now();
    const activeBank =
      useCustomBank && customWords.length > 0
        ? customWords
        : config.wordBanks[lang];
    soloDeckRef.current = shuffleArray(activeBank);
    roundRef.current = 1;
    scoreRef.current = 0;
    streakRef.current = 0;
    wordsSolvedRef.current = 0;
    isPausedRef.current = false;
    isTransitioningRef.current = false;
    gameModeRef.current = 'solo';

    setRound(1);
    setScore(0);
    setStreak(0);
    setWordsSolved(0);
    setIsPaused(false);
    setRoundResultOverlay(null);
    setGameMode('solo');
    setScreen('play');
    sceneRef.current?.setBoardVisible(true);
    playLebahSfx('click', muted);
    loadNextSoloRound();
  };

  const handleUseHint = () => {
    if (gameMode !== 'solo' && gameMode !== 'player') return;
    if (isPaused || isTransitioningRef.current || !currentItem) return;
    const revealed = sceneRef.current?.useHint(currentItem.word);
    if (revealed) {
      scoreRef.current = Math.max(0, scoreRef.current - 25);
      setScore(scoreRef.current);
      showToast(`Petunjuk: huruf "${revealed}" (-25 poin)`);
    }
  };

  const handleShuffle = () => {
    if (isPaused || isTransitioningRef.current) return;
    sceneRef.current?.shuffleTrayTiles();
    playLebahSfx('shuffle', muted);
  };

  const handleClear = () => {
    if (isPaused || isTransitioningRef.current) return;
    sceneRef.current?.clearAnswer();
    playLebahSfx('remove', muted);
  };

  const handleTogglePause = () => {
    if (gameMode !== 'solo' && gameMode !== 'player') return;
    setIsPaused((prev) => !prev);
  };

  const backToMenu = () => {
    clearTimers();
    sceneRef.current?.clearBoardObjects();
    sceneRef.current?.setBoardVisible(false);
    gameModeRef.current = 'menu';
    isPausedRef.current = false;
    setGameMode('menu');
    setIsPaused(false);
    setRoundResultOverlay(null);
    setScreen('menu');
    playLebahSfx('click', muted);
  };

  const handleSaveResultToTataPlay = () => {
    const durationSpentSec = Math.max(
      1,
      Math.round((Date.now() - soloStartedAtRef.current) / 1000)
    );
    const totalWords = config.wordBanks[lang].length;
    const maxScore = Math.max(100, totalWords * 250);
    const normalizedScore = Math.min(maxScore, scoreRef.current);
    onComplete({
      score: normalizedScore,
      maxScore,
      accuracy: calculateAccuracy(wordsSolvedRef.current, totalWords),
      durationSpentSec,
      correctCount: wordsSolvedRef.current,
      totalCount: totalWords,
      summaryText: `Menyelesaikan ${wordsSolvedRef.current} dari ${totalWords} kata pada Lebah Kata 3D (${lang === 'id' ? 'Bahasa Indonesia' : 'English'}) dengan skor ${scoreRef.current}.`,
    });
  };

  /* --------------------------- Host Live Actions --------------------------- */
  const hostRevealAnswer = useCallback(() => {
    if (hostTimerRef.current) {
      window.clearInterval(hostTimerRef.current);
      hostTimerRef.current = null;
    }
    const wordObj = hostCurrentWordRef.current;
    if (!wordObj) return;
    setHostAnswerRevealed(true);
    const rankings = Object.values(hostPlayersRef.current).sort(
      (a, b) => b.score - a.score
    );
    sendMP({
      type: 'REVEAL_ANSWER',
      roomCode: roomCodeRef.current,
      word: wordObj.word,
      rankings,
    });
    playLebahSfx('correct', mutedRef.current);
  }, [sendMP]);

  const hostEndGame = useCallback(() => {
    clearTimers();
    const rankings = Object.values(hostPlayersRef.current).sort(
      (a, b) => b.score - a.score
    );
    sendMP({ type: 'GAME_END', roomCode: roomCodeRef.current, rankings });
    setPodiumRankings(rankings);
    setScreen('podium');
    sceneRef.current?.spawnConfetti();
    playLebahSfx('correct', mutedRef.current);
  }, [clearTimers, sendMP]);

  const launchHostRound = useCallback(() => {
    hostRoundIndexRef.current += 1;
    const nextItem = hostDeckRef.current.pop();
    if (hostRoundIndexRef.current > hostTotalRoundsRef.current || !nextItem) {
      hostEndGame();
      return;
    }

    hostCurrentWordRef.current = nextItem;
    const scrambled = shuffleArray(nextItem.word.split(''));

    setHostRoundCurrent(hostRoundIndexRef.current);
    setHostCurrentWord(nextItem);
    setHostScrambled(scrambled);
    setHostAnswerRevealed(false);

    sendMP({
      type: 'NEW_ROUND',
      roomCode: roomCodeRef.current,
      round: hostRoundIndexRef.current,
      item: nextItem,
      scrambled,
      duration: selectedHostDuration,
    });

    hostTimerValRef.current = selectedHostDuration;
    setHostTimer(selectedHostDuration);
    syncHostPlayersState();

    if (hostTimerRef.current) window.clearInterval(hostTimerRef.current);
    hostTimerRef.current = window.setInterval(() => {
      hostTimerValRef.current -= 1;
      setHostTimer(hostTimerValRef.current);

      Object.values(hostPlayersRef.current).forEach((p) => {
        if (
          p.isBot &&
          p.answeredRound < hostRoundIndexRef.current &&
          Math.random() < 0.14
        ) {
          p.answeredRound = hostRoundIndexRef.current;
          p.score += 120 + hostTimerValRef.current * 4;
          p.wordsSolved += 1;
          p.streak += 1;
          syncHostPlayersState();
        }
      });

      if (hostTimerValRef.current <= 0) {
        hostRevealAnswer();
      }
    }, 1000);
  }, [hostEndGame, hostRevealAnswer, selectedHostDuration, sendMP, syncHostPlayersState]);

  const createHostRoom = () => {
    clearTimers();
    sceneRef.current?.clearBoardObjects();
    sceneRef.current?.setBoardVisible(false);
    const code = 'LK' + Math.floor(100 + Math.random() * 900);
    roomCodeRef.current = code;
    hostPlayersRef.current = {};
    gameModeRef.current = 'host';

    setRoomCode(code);
    setHostPlayers([]);
    setGameMode('host');
    setScreen('host_lobby');
    playLebahSfx('click', muted);
  };

  const addDemoBots = () => {
    ['Alya', 'Bima', 'Citra'].forEach((name, idx) => {
      const id = `bot_${idx}_${Date.now()}`;
      hostPlayersRef.current[id] = {
        id,
        name,
        score: 0,
        wordsSolved: 0,
        streak: 0,
        answeredRound: 0,
        isBot: true,
      };
    });
    syncHostPlayersState();
    showToast('Pemain demo ditambahkan!');
  };

  const copyRoomCode = () => {
    const code = roomCodeRef.current;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).catch(() => {});
    } else {
      const temp = document.createElement('input');
      temp.value = code;
      document.body.appendChild(temp);
      temp.select();
      try {
        document.execCommand('copy');
      } catch {
        // Abaikan jika browser menolak copy otomatis
      }
      temp.remove();
    }
    showToast(`Kode ${code} berhasil disalin!`);
  };

  const startHostGame = () => {
    if (Object.keys(hostPlayersRef.current).length === 0) {
      addDemoBots();
    }
    const activeBank =
      useCustomBank && customWords.length > 0 ? customWords : config.wordBanks[lang];
    hostDeckRef.current = shuffleArray(activeBank);
    hostTotalRoundsRef.current = Math.min(selectedHostRounds, hostDeckRef.current.length);
    hostRoundIndexRef.current = 0;
    setHostRoundTotal(hostTotalRoundsRef.current);
    setScreen('host_live');
    launchHostRound();
  };

  /* --------------------------- Custom Word Bank ---------------------------- */
  const handleAddCustomWord = () => {
    const cleanWord = cwWord.trim().toUpperCase().replace(/[^A-Z]/g, '');
    const cleanCat = cwCategory.trim() || 'Materi Guru';
    const cleanClue = cwClue.trim();
    if (cleanWord.length < 3 || cleanWord.length > 9) {
      showToast('Kata harus 3–9 huruf (A–Z)!');
      return;
    }
    if (!cleanClue) {
      showToast('Petunjuk soal wajib diisi!');
      return;
    }
    setCustomWords((prev) => [
      ...prev,
      { word: cleanWord, category: cleanCat, clue: cleanClue },
    ]);
    setCwWord('');
    setCwClue('');
    setImportFeedback(null);
    showToast(`"${cleanWord}" ditambahkan!`);
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset agar file yang sama dapat diimpor ulang bila diperlukan
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = parseLebahWordImport(text, file.name, customWords);

      if (result.items.length > 0) {
        setCustomWords((prev) => [...prev, ...result.items]);
        setUseCustomBank(true);
        const notes: string[] = [];
        if (result.duplicateCount > 0) notes.push(`${result.duplicateCount} duplikat dilewati`);
        if (result.skippedCount > 0) notes.push(`${result.skippedCount} baris tidak valid`);
        setImportFeedback({
          tone: result.skippedCount > 0 || result.duplicateCount > 0 ? 'warning' : 'success',
          message: `Berhasil mengimpor ${result.items.length} soal dari ${file.name}${notes.length ? ` (${notes.join(', ')})` : ''}.`,
          details: result.errors,
        });
        showToast(`${result.items.length} soal berhasil diimpor!`);
        playLebahSfx('correct', muted);
      } else {
        const extra =
          result.duplicateCount > 0
            ? `${result.duplicateCount} soal sudah ada di daftar.`
            : 'Periksa format file menggunakan template import.';
        setImportFeedback({
          tone: 'error',
          message: `Tidak ada soal baru yang diimpor. ${extra}`,
          details: result.errors,
        });
        showToast('Import gagal, periksa format file.');
      }
    } catch {
      setImportFeedback({
        tone: 'error',
        message: 'Gagal membaca file. Pastikan file berformat CSV, TXT, atau JSON.',
        details: [],
      });
      showToast('Gagal membaca file import.');
    }
  };

  /* --------------------------- Student Join Flow --------------------------- */
  const handleJoinRoom = () => {
    const cleanName = joinName.trim();
    const cleanCode = joinCode.trim().toUpperCase();
    if (!cleanName || !cleanCode) {
      showToast('Isi nama siswa dan kode ruang!');
      return;
    }
    playerNameRef.current = cleanName;
    roomCodeRef.current = cleanCode;
    scoreRef.current = 0;
    streakRef.current = 0;
    wordsSolvedRef.current = 0;
    gameModeRef.current = 'player';

    setRoomCode(cleanCode);
    setScore(0);
    setStreak(0);
    setWordsSolved(0);
    setGameMode('player');
    setScreen('student_wait');
    sendMP({
      type: 'PLAYER_JOIN',
      roomCode: cleanCode,
      playerId: playerIdRef.current,
      playerName: cleanName,
    });
  };

  const answeredCount = hostPlayers.filter(
    (p) => p.answeredRound === hostRoundCurrent
  ).length;

  const podiumSlots = [podiumRankings[1], podiumRankings[0], podiumRankings[2]];
  const podiumHeights = ['h-24', 'h-32', 'h-20'];
  const podiumLabels = ['2', '1', '3'];
  const podiumBgs = [
    'from-slate-300/30 to-slate-500/20 border-slate-300/50 text-slate-100',
    'from-[#ffe28a]/40 to-[#c98b16]/30 border-[#f5c451] text-[#ffe699]',
    'from-amber-600/35 to-amber-800/20 border-amber-500/50 text-amber-200',
  ];

  return (
    <div
      ref={arenaRef}
      onPointerDown={ensureBgmStarted}
      onKeyDown={ensureBgmStarted}
      className="relative w-full h-[calc(100vh-150px)] min-h-[600px] max-h-[820px] rounded-3xl overflow-hidden border border-[#f5c451]/30 shadow-2xl text-[#f8f3e3] select-none"
      style={{
        background:
          'linear-gradient(180deg, #06181a 0%, #041214 55%, #02090a 100%)',
      }}
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 z-0"
        aria-label="Papan ubin heksagon 3D Lebah Kata"
      />

      {/* Toast feedback */}
      {toast && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#071f16]/95 border border-[#f5c451]/55 text-xs sm:text-sm font-bold text-[#ffe699] shadow-xl pointer-events-none whitespace-nowrap">
          {toast}
        </div>
      )}

      {/* Global Arena Utility Controls (Music, Audio & Fullscreen) */}
      <div className="absolute top-3 right-3 z-40 flex items-center gap-2">
        <button
          type="button"
          onClick={toggleBgm}
          title={bgmEnabled && !muted ? 'Matikan musik latar' : 'Nyalakan musik latar'}
          aria-label={bgmEnabled && !muted ? 'Matikan musik latar' : 'Nyalakan musik latar'}
          className={`w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
            bgmEnabled && !muted
              ? 'bg-[#0d3325]/92 border-[#f5c451]/55 text-[#ffe699] hover:border-[#f5c451]'
              : 'bg-[#071b14]/85 border-white/15 text-[#7ca190] hover:border-[#f5c451]/40'
          }`}
        >
          <Music className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          title={muted ? 'Nyalakan suara' : 'Bisukan suara'}
          aria-label={muted ? 'Nyalakan suara' : 'Bisukan suara'}
          className="w-9 h-9 rounded-xl bg-[#0d3325]/92 border border-[#f5c451]/35 hover:border-[#f5c451]/70 text-[#ffe699] flex items-center justify-center cursor-pointer transition-colors"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={toggleFullscreen}
          title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
          aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
          className="w-9 h-9 rounded-xl bg-[#0d3325]/92 border border-[#f5c451]/35 hover:border-[#f5c451]/70 text-[#ffe699] flex items-center justify-center cursor-pointer transition-colors"
        >
          {isFullscreen ? (
            <Minimize2 className="w-4 h-4" />
          ) : (
            <Maximize2 className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* ========================= SCREEN 1: MAIN MENU ========================= */}
      {screen === 'menu' && (
        <div className="relative z-10 h-full flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-3xl p-6 sm:p-8 text-center space-y-5 bg-[#071c14]/94 border border-[#f5c451]/35 shadow-2xl">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#f5c451]/15 border border-[#f5c451]/40 text-[11px] font-bold tracking-wider uppercase text-[#ffe699]">
                Edisi Papan Interaktif 3D
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-wide text-[#ffe28a]">
                LEBAH KATA 3D
              </h2>
              <p className="text-xs sm:text-sm text-[#cde2d7]/90 max-w-md mx-auto leading-relaxed">
                Susun ubin huruf heksagon 3D menggunakan drag-and-drop, klik/tap, atau keyboard. Mendukung mode Solo maupun simulasi ruang Host & Siswa antar tab browser.
              </p>
            </div>

            {/* Language Selector */}
            <div className="inline-flex p-1 rounded-2xl bg-[#04110c] border border-[#f5c451]/25">
              <button
                type="button"
                onClick={() => {
                  setLang('id');
                  playLebahSfx('click', muted);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  lang === 'id'
                    ? 'bg-[#f5c451] text-[#1c1402]'
                    : 'text-[#cde2d7] hover:text-white'
                }`}
              >
                Bahasa Indonesia
              </button>
              <button
                type="button"
                onClick={() => {
                  setLang('en');
                  playLebahSfx('click', muted);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  lang === 'en'
                    ? 'bg-[#f5c451] text-[#1c1402]'
                    : 'text-[#cde2d7] hover:text-white'
                }`}
              >
                English
              </button>
            </div>

            <div className="grid gap-3 pt-1">
              <button
                type="button"
                onClick={startSoloGame}
                className="w-full min-h-[50px] py-3.5 rounded-2xl bg-[#f5c451] hover:bg-[#ffe28a] text-[#1c1402] font-extrabold text-base sm:text-lg flex items-center justify-center gap-2 shadow-lg shadow-[#f5c451]/20 cursor-pointer transition-colors"
              >
                <Play className="w-5 h-5 fill-current" />
                Main Sendiri (Solo)
              </button>

              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={createHostRoom}
                  className="min-h-[46px] py-3 px-4 rounded-2xl bg-[#113d2d] hover:bg-[#19533e] border border-[#f5c451]/35 text-[#f8f3e3] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Monitor className="w-4 h-4 text-[#ffe699]" />
                  Buat Ruang (Host)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScreen('join');
                    playLebahSfx('click', muted);
                  }}
                  className="min-h-[46px] py-3 px-4 rounded-2xl bg-[#113d2d] hover:bg-[#19533e] border border-[#f5c451]/35 text-[#f8f3e3] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Smartphone className="w-4 h-4 text-[#ffe699]" />
                  Gabung Kode
                </button>
              </div>
            </div>

            <p className="text-[11px] text-[#8ab09d]">
              Simulasi ruang lokal antar tab browser · Spasi untuk acak · Esc untuk ulang
            </p>
          </div>
        </div>
      )}

      {/* ========================= SCREEN 2: JOIN ROOM ========================= */}
      {screen === 'join' && (
        <div className="relative z-20 h-full flex items-center justify-center p-4 bg-[#020a07]/75">
          <div className="w-full max-w-md rounded-3xl p-6 space-y-4 bg-[#071c14]/96 border border-[#f5c451]/35 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#f5c451]/20 pb-3">
              <h2 className="text-xl font-bold text-[#ffe699]">Gabung Ruang</h2>
              <button
                type="button"
                onClick={backToMenu}
                aria-label="Kembali ke menu"
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="lk-join-name"
                  className="block text-xs font-bold text-[#cde2d7] mb-1"
                >
                  Nama Siswa
                </label>
                <input
                  id="lk-join-name"
                  type="text"
                  maxLength={16}
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder="Contoh: Raka"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#04110c] border border-[#f5c451]/35 text-[#f8f3e3] placeholder-[#5e8070] font-semibold focus:outline-none focus:border-[#f5c451]"
                />
              </div>
              <div>
                <label
                  htmlFor="lk-join-code"
                  className="block text-xs font-bold text-[#cde2d7] mb-1"
                >
                  Kode Ruang (dari Papan Host)
                </label>
                <input
                  id="lk-join-code"
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Contoh: LK482"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#04110c] border border-[#f5c451]/35 text-[#ffe699] placeholder-[#5e8070] font-mono text-xl tracking-widest uppercase focus:outline-none focus:border-[#f5c451]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleJoinRoom}
              className="w-full min-h-[44px] py-3 rounded-2xl bg-[#f5c451] hover:bg-[#ffe28a] text-[#1c1402] font-extrabold text-sm cursor-pointer"
            >
              Masuk ke Ruang →
            </button>
          </div>
        </div>
      )}

      {/* ======================== SCREEN 3: HOST LOBBY ========================= */}
      {screen === 'host_lobby' && (
        <div className="relative z-10 h-full flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-3xl p-5 sm:p-7 space-y-5 bg-[#071c14]/95 border border-[#f5c451]/35 shadow-2xl my-auto">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f5c451]/20 pb-4 pr-32">
              <div>
                <h2 className="text-2xl font-extrabold text-[#ffe28a]">Lobi Host Live</h2>
                <p className="text-xs text-[#a5c6b6]">
                  Tampilkan di layar kelas (simulasi BroadcastChannel antar tab browser)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setImportFeedback(null);
                    setCustomModalOpen(true);
                  }}
                  className="px-3 py-2 rounded-xl bg-[#113d2d] hover:bg-[#19533e] border border-[#f5c451]/35 text-xs font-bold text-[#ffe699] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Bank Soal & Import
                </button>
                <button
                  type="button"
                  onClick={addDemoBots}
                  className="px-3 py-2 rounded-xl bg-[#113d2d] hover:bg-[#19533e] border border-[#f5c451]/35 text-xs font-bold text-[#e6f3ec] cursor-pointer"
                >
                  + Pemain Demo
                </button>
                <button
                  type="button"
                  onClick={backToMenu}
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>

            <div className="grid md:grid-cols-12 gap-5 items-center">
              <div className="md:col-span-5 text-center p-5 rounded-2xl bg-[#04110c] border border-[#f5c451]/35 space-y-3">
                <div className="text-[11px] font-bold tracking-widest uppercase text-[#a5c6b6]">
                  Kode Ruang
                </div>
                <div className="text-5xl font-extrabold tracking-[0.14em] text-[#ffe28a] font-mono select-text">
                  {roomCode}
                </div>
                <button
                  type="button"
                  onClick={copyRoomCode}
                  className="px-4 py-2 rounded-xl bg-[#113d2d] hover:bg-[#19533e] border border-[#f5c451]/30 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Salin Kode
                </button>
                <div>
                  <span
                    className={`inline-block px-3 py-1 rounded-full text-[11px] font-bold border ${
                      useCustomBank && customWords.length > 0
                        ? 'bg-[#f5c451]/20 border-[#f5c451]/50 text-[#ffe699]'
                        : 'bg-[#133b2c] border-[#f5c451]/25 text-[#cde2d7]'
                    }`}
                  >
                    {useCustomBank && customWords.length > 0
                      ? `Paket Kustom (${customWords.length} soal)`
                      : `Bank Kata Bawaan (${config.wordBanks[lang].length} soal)`}
                  </span>
                </div>
              </div>

              <div className="md:col-span-7 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#ffe699]">
                    Pemain Bergabung ({hostPlayers.length})
                  </h3>
                  <span className="text-xs text-[#9dc0af]">Siap bermain?</span>
                </div>

                <div className="min-h-[120px] max-h-[160px] overflow-y-auto p-3 rounded-2xl bg-[#04110c] border border-[#f5c451]/15 flex flex-wrap content-start gap-2">
                  {hostPlayers.length === 0 ? (
                    <div className="w-full text-center py-8 text-xs text-[#739685]">
                      Menunggu pemain bergabung atau tambahkan pemain demo...
                    </div>
                  ) : (
                    hostPlayers.map((p) => (
                      <span
                        key={p.id}
                        className="px-3 py-1.5 rounded-xl bg-[#103527] border border-[#f5c451]/35 text-xs font-bold text-[#ffe699]"
                      >
                        {p.name}
                      </span>
                    ))
                  )}
                </div>

                <div className="grid sm:grid-cols-2 gap-3 p-3 rounded-2xl bg-[#04110c] border border-[#f5c451]/20">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#9dc0af] mb-1.5">
                      Jumlah Ronde
                    </div>
                    <div className="flex gap-1.5">
                      {[3, 5, 10].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setSelectedHostRounds(n)}
                          className={`flex-1 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                            selectedHostRounds === n
                              ? 'bg-[#f5c451] text-[#1a1302]'
                              : 'bg-[#103024] text-[#d4e8dd] border border-[#f5c451]/25'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#9dc0af] mb-1.5">
                      Durasi per Ronde
                    </div>
                    <div className="flex gap-1.5">
                      {[20, 30, 45].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setSelectedHostDuration(sec)}
                          className={`flex-1 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                            selectedHostDuration === sec
                              ? 'bg-[#f5c451] text-[#1a1302]'
                              : 'bg-[#103024] text-[#d4e8dd] border border-[#f5c451]/25'
                          }`}
                        >
                          {sec} dtk
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={startHostGame}
                  className="w-full min-h-[46px] py-3 rounded-2xl bg-[#f5c451] hover:bg-[#ffe28a] text-[#1c1402] font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Mulai Pertandingan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== SCREEN 3B: CUSTOM WORD MODAL ==================== */}
      {customModalOpen && (
        <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-[#020a07]/85 overflow-y-auto">
          <div className="w-full max-w-xl rounded-3xl p-5 sm:p-6 space-y-4 bg-[#071c14] border border-[#f5c451]/40 shadow-2xl my-auto max-h-[94%] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#f5c451]/20 pb-3">
              <div>
                <h2 className="text-xl font-bold text-[#ffe699]">
                  Bank Soal & Paket Kustom
                </h2>
                <p className="text-xs text-[#a5c6b6]">
                  Tambah manual atau impor banyak soal sekaligus lewat template
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                aria-label="Tutup modal bank soal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Import & Template Box */}
            <div className="rounded-2xl p-3.5 bg-[#04110c] border border-[#f5c451]/25 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#ffe699] flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4" />
                  Import Bank Soal (.csv / .txt / .json)
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      downloadLebahWordTemplateCsv();
                      showToast('Template CSV berhasil diunduh.');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#103326] hover:bg-[#164736] border border-[#f5c451]/25 text-[11px] font-bold text-[#d7eadf] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3 text-[#ffe699]" />
                    Template CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadLebahWordTemplateJson();
                      showToast('Template JSON berhasil diunduh.');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[#103326] hover:bg-[#164736] border border-[#f5c451]/25 text-[11px] font-bold text-[#d7eadf] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3 text-[#ffe699]" />
                    Template JSON
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <input
                  ref={importInputRef}
                  type="file"
                  accept=".csv,.txt,.json,text/csv,text/plain,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-[#f5c451]/15 hover:bg-[#f5c451]/25 border border-[#f5c451]/45 text-xs font-bold text-[#ffe699] inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Pilih File Import
                </button>
                <p className="text-[11px] text-[#8ab09d] leading-snug">
                  Format CSV: <span className="font-mono text-[#cde2d7]">kata,kategori,petunjuk</span>{' '}
                  (pemisah <span className="font-mono">,</span> / <span className="font-mono">;</span> / Tab didukung, contoh:{' '}
                  <span className="font-mono text-[#ffe699]/90">OKSIGEN,IPA,Gas untuk bernapas</span>)
                </p>
              </div>

              {importFeedback && (
                <div
                  className={`rounded-xl px-3 py-2 text-[11px] border space-y-1 ${
                    importFeedback.tone === 'success'
                      ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                      : importFeedback.tone === 'warning'
                        ? 'bg-amber-950/60 border-amber-500/40 text-amber-200'
                        : 'bg-red-950/60 border-red-500/40 text-red-200'
                  }`}
                >
                  <p className="font-bold">{importFeedback.message}</p>
                  {importFeedback.details.length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5 opacity-90">
                      {importFeedback.details.map((detail, idx) => (
                        <li key={idx}>{detail}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#cde2d7] mb-1">
                  Kata (3–9 huruf)
                </label>
                <input
                  type="text"
                  maxLength={9}
                  value={cwWord}
                  onChange={(e) => setCwWord(e.target.value.toUpperCase())}
                  placeholder="Contoh: OKSIGEN"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#04110c] border border-[#f5c451]/35 text-[#ffe699] placeholder-[#5e8070] font-bold uppercase focus:outline-none focus:border-[#f5c451]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#cde2d7] mb-1">
                  Kategori / Mapel
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={cwCategory}
                  onChange={(e) => setCwCategory(e.target.value)}
                  placeholder="Contoh: IPA"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#04110c] border border-[#f5c451]/35 text-[#f8f3e3] placeholder-[#5e8070] font-semibold focus:outline-none focus:border-[#f5c451]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#cde2d7] mb-1">
                Petunjuk / Soal
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={80}
                  value={cwClue}
                  onChange={(e) => setCwClue(e.target.value)}
                  placeholder="Contoh: Gas yang dibutuhkan manusia untuk bernapas"
                  className="flex-1 px-3.5 py-2 rounded-xl bg-[#04110c] border border-[#f5c451]/35 text-[#f8f3e3] placeholder-[#5e8070] text-sm focus:outline-none focus:border-[#f5c451]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomWord}
                  className="px-4 py-2 rounded-xl bg-[#f5c451] text-[#1c1402] font-bold text-sm whitespace-nowrap cursor-pointer"
                >
                  + Tambah
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-[#a5c6b6]">
                  Daftar Soal Kustom ({customWords.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCustomWords([]);
                    setUseCustomBank(false);
                    setImportFeedback(null);
                  }}
                  className="text-red-300 hover:text-red-200 underline cursor-pointer"
                >
                  Hapus Semua
                </button>
              </div>
              <div className="min-h-[96px] max-h-[160px] overflow-y-auto p-2.5 rounded-2xl bg-[#04110c] border border-[#f5c451]/15 space-y-2">
                {customWords.length === 0 ? (
                  <div className="text-center py-6 text-xs text-[#739685]">
                    Belum ada soal kustom. Tambah manual atau import dari template.
                  </div>
                ) : (
                  customWords.map((item, idx) => (
                    <div
                      key={`${item.word}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#071c14] border border-[#f5c451]/20"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-[#ffe699] tracking-wider">
                            {item.word}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#133b2c] text-[#a5c6b6] font-bold">
                            {item.category}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#cde2d7]/80 truncate">
                          {item.clue}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCustomWords((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Hapus ${item.word}`}
                        className="w-7 h-7 rounded-lg bg-red-500/20 hover:bg-red-500/35 text-red-200 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setUseCustomBank(false);
                  setCustomModalOpen(false);
                  showToast('Beralih ke Bank Kata Bawaan.');
                }}
                className="flex-1 py-2.5 rounded-xl bg-[#113d2d] border border-[#f5c451]/30 text-xs font-bold cursor-pointer"
              >
                Pakai Bank Bawaan
              </button>
              <button
                type="button"
                onClick={() => {
                  if (customWords.length > 0) {
                    setUseCustomBank(true);
                    showToast(`Paket kustom aktif (${customWords.length} soal)!`);
                  } else {
                    setUseCustomBank(false);
                    showToast('Belum ada soal kustom, memakai bank bawaan.');
                  }
                  setCustomModalOpen(false);
                }}
                className="flex-[1.5] py-2.5 rounded-xl bg-[#f5c451] text-[#1c1402] text-xs font-extrabold cursor-pointer"
              >
                Simpan & Gunakan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================= SCREEN 4: HOST LIVE ========================= */}
      {screen === 'host_live' && (
        <div className="relative z-10 h-full flex flex-col p-3 sm:p-5 overflow-y-auto">
          <div className="w-full max-w-5xl mx-auto flex flex-col gap-4 my-auto">
            <div className="rounded-2xl px-4 py-3 pr-32 flex flex-wrap items-center justify-between gap-3 bg-[#071c14]/95 border border-[#f5c451]/35">
              <div className="flex items-center gap-3">
                <span className="px-3 py-1 rounded-xl bg-[#f5c451]/20 border border-[#f5c451]/40 text-xs font-bold text-[#ffe699] font-mono">
                  KODE: {roomCode}
                </span>
                <span className="text-sm font-bold text-[#cde2d7]">
                  Ronde <span className="text-[#ffe699]">{hostRoundCurrent}</span>/
                  {hostRoundTotal}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="px-3 py-1 rounded-xl bg-[#04110c] border border-[#f5c451]/30 text-sm font-bold font-mono tabular-nums">
                  {hostTimer} dtk
                </div>
                <div className="px-3 py-1 rounded-xl bg-[#04110c] border border-[#f5c451]/30 text-xs font-bold text-[#a5c6b6]">
                  <span className="text-[#ffe699]">
                    {answeredCount}/{hostPlayers.length}
                  </span>{' '}
                  Menjawab
                </div>
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8 rounded-3xl p-6 sm:p-7 flex flex-col items-center justify-center text-center space-y-5 bg-[#071c14]/95 border border-[#f5c451]/35">
                <span className="px-3.5 py-1 rounded-full bg-[#154231] border border-[#f5c451]/35 text-[11px] font-bold uppercase tracking-widest text-[#ffe699]">
                  {hostCurrentWord?.category ?? 'KATEGORI'}
                </span>
                <h2 className="text-xl sm:text-3xl font-extrabold text-[#fff8e6] leading-snug max-w-2xl">
                  {hostCurrentWord?.clue ?? 'Memuat petunjuk soal...'}
                </h2>
                <p className="text-xs font-bold uppercase tracking-widest text-[#9dc0af]">
                  Susun <span className="text-[#ffe699]">{hostCurrentWord?.word.length ?? 0}</span>{' '}
                  huruf berikut
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {hostScrambled.map((ch, idx) => (
                    <div
                      key={`${ch}-${idx}`}
                      style={{
                        clipPath:
                          'polygon(50% 0%, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%)',
                      }}
                      className="w-12 h-14 sm:w-14 sm:h-16 bg-gradient-to-b from-[#2c8462] to-[#113d2d] flex items-center justify-center text-xl sm:text-2xl font-extrabold text-[#fff7dc] shadow-lg"
                    >
                      {ch}
                    </div>
                  ))}
                </div>

                {hostAnswerRevealed && hostCurrentWord && (
                  <div className="w-full max-w-md py-3 px-5 rounded-2xl bg-[#f5c451]/15 border border-[#f5c451]/55">
                    <div className="text-[10px] font-bold uppercase tracking-widest text-[#cde2d7]">
                      Jawaban Benar
                    </div>
                    <div className="text-3xl font-extrabold tracking-[0.2em] text-[#ffe28a]">
                      {hostCurrentWord.word}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={hostRevealAnswer}
                    className="px-4 py-2.5 rounded-xl bg-[#113d2d] hover:bg-[#19533e] border border-[#f5c451]/35 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Tampilkan Jawaban
                  </button>
                  <button
                    type="button"
                    onClick={launchHostRound}
                    className="px-5 py-2.5 rounded-xl bg-[#f5c451] hover:bg-[#ffe28a] text-[#1c1402] text-xs font-extrabold cursor-pointer"
                  >
                    Ronde Berikutnya →
                  </button>
                  <button
                    type="button"
                    onClick={hostEndGame}
                    className="px-4 py-2.5 rounded-xl bg-red-500/20 hover:bg-red-500/35 border border-red-400/35 text-red-100 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    Akhiri & Podium
                  </button>
                </div>
              </div>

              <div className="lg:col-span-4 rounded-3xl p-5 flex flex-col bg-[#071c14]/95 border border-[#f5c451]/35">
                <div className="flex items-center justify-between border-b border-[#f5c451]/20 pb-3 mb-3">
                  <h3 className="text-base font-bold text-[#ffe699]">Papan Skor</h3>
                  <span className="text-[10px] font-bold text-[#9dc0af] uppercase">
                    Live
                  </span>
                </div>
                <div className="space-y-2 overflow-y-auto max-h-[300px] pr-1">
                  {hostPlayers.map((p, idx) => (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#04110c] border ${
                        idx === 0 ? 'border-[#f5c451]/60' : 'border-[#f5c451]/15'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`font-mono font-bold text-xs w-5 ${
                            idx === 0 ? 'text-[#ffe699]' : 'text-[#8ab09d]'
                          }`}
                        >
                          {idx + 1}.
                        </span>
                        <span className="font-bold text-sm truncate">{p.name}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {p.answeredRound === hostRoundCurrent && (
                          <Check className="w-4 h-4 text-[#25B98A]" strokeWidth={2.5} />
                        )}
                        <span className="font-mono font-bold text-sm text-[#ffe699]">
                          {p.score}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ====================== SCREEN 5: ACTIVE 3D HUD ======================== */}
      {screen === 'play' && (
        <div className="relative z-10 h-full flex flex-col justify-between p-3 sm:p-5 pointer-events-none">
          {/* Top Compact HUD */}
          <div className="w-full max-w-3xl mx-auto flex flex-col gap-2 pointer-events-auto pr-32">
            <div className="rounded-2xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 bg-[#071611]/92 border border-[#f5c451]/40">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={backToMenu}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-[#f8f3e3] cursor-pointer"
                >
                  ← Menu
                </button>
                {gameMode === 'player' && roomCode && (
                  <span className="px-2.5 py-1 rounded-full bg-[#f5c451]/20 border border-[#f5c451]/35 text-[10px] font-bold text-[#ffe699] font-mono">
                    {roomCode}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-4 sm:gap-5 text-center">
                <div className="leading-tight">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-[#f5c451]">
                    Ronde
                  </div>
                  <div className="font-mono text-sm font-bold text-white">{round}</div>
                </div>
                <div className="leading-tight">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-[#f5c451]">
                    Streak
                  </div>
                  <div className="font-mono text-sm font-bold text-amber-300">
                    {streak}
                  </div>
                </div>
                <div className="leading-tight">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-[#f5c451]">
                    Skor
                  </div>
                  <div className="font-mono text-sm font-bold text-[#ffe699]">
                    {score}
                  </div>
                </div>
                <div className="leading-tight px-3 py-1 rounded-xl bg-[#040c09] border border-[#f5c451]/35">
                  <div className="text-[9px] font-bold uppercase tracking-widest text-[#f5c451]">
                    Waktu
                  </div>
                  <div
                    className={`font-mono text-sm font-bold ${
                      timeLeft <= 8 ? 'text-red-300' : 'text-white'
                    }`}
                  >
                    {timeLeft}s
                  </div>
                </div>
              </div>
            </div>

            {currentItem && (
              <div className="mx-auto max-w-2xl rounded-full px-4 py-1.5 bg-[#071611]/92 border border-[#f5c451]/30 text-center">
                <span className="inline-block mr-2 px-2 py-0.5 rounded-full bg-[#f5c451]/20 text-[10px] font-bold uppercase tracking-wider text-[#ffe699]">
                  {currentItem.category}
                </span>
                <span className="text-xs sm:text-sm font-medium text-[#e8f1ec]">
                  {currentItem.clue}
                </span>
              </div>
            )}
          </div>

          {/* Unified Bottom Control Dock */}
          <div className="w-full max-w-xl mx-auto flex items-center justify-center gap-2 pointer-events-auto pb-1">
            <button
              type="button"
              onClick={handleUseHint}
              className="flex-1 min-h-[42px] px-3 py-2 rounded-full bg-[#081510]/94 hover:bg-[#102b21] border border-[#f5c451]/35 text-xs font-bold text-[#f8f3e3] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5 text-[#ffe699]" />
              Bantuan
            </button>
            <button
              type="button"
              onClick={handleShuffle}
              className="flex-1 min-h-[42px] px-3 py-2 rounded-full bg-[#081510]/94 hover:bg-[#102b21] border border-[#f5c451]/35 text-xs font-bold text-[#f8f3e3] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#ffe699]" />
              Acak
            </button>
            <button
              type="button"
              onClick={handleClear}
              className="flex-1 min-h-[42px] px-3 py-2 rounded-full bg-[#081510]/94 hover:bg-[#102b21] border border-[#f5c451]/35 text-xs font-bold text-[#f8f3e3] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#ffe699]" />
              Ulang
            </button>
            <button
              type="button"
              onClick={handleTogglePause}
              className="min-h-[42px] px-4 py-2 rounded-full bg-[#081510]/94 hover:bg-[#102b21] border border-[#f5c451]/35 text-xs font-bold text-[#f8f3e3] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 text-[#ffe699]" />
              Jeda
            </button>
          </div>
        </div>
      )}

      {/* Student Waiting Overlay */}
      {screen === 'student_wait' && (
        <div className="relative z-20 h-full flex items-center justify-center p-4 bg-[#020a07]/70">
          <div className="w-full max-w-sm rounded-3xl p-6 text-center space-y-3 bg-[#071c14]/96 border border-[#f5c451]/35 shadow-2xl">
            <HelpCircle className="w-10 h-10 text-[#ffe699] mx-auto" />
            <h2 className="text-xl font-bold text-[#ffe699]">Menunggu Guru...</h2>
            <p className="text-xs sm:text-sm text-[#cde2d7] leading-relaxed">
              Terhubung ke ruang{' '}
              <strong className="text-[#ffe699] font-mono">{roomCode}</strong> sebagai{' '}
              <strong>{playerNameRef.current}</strong>.
            </p>
            <button
              type="button"
              onClick={backToMenu}
              className="px-4 py-2 rounded-xl bg-[#113d2d] border border-[#f5c451]/30 text-xs font-bold cursor-pointer"
            >
              Keluar Ruang
            </button>
          </div>
        </div>
      )}

      {/* Student Round Result Overlay */}
      {roundResultOverlay && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[#020a07]/80">
          <div className="w-full max-w-sm rounded-3xl p-6 text-center space-y-4 bg-[#071c14] border border-[#f5c451]/45 shadow-2xl">
            <span className="inline-block px-3 py-1 rounded-full bg-[#f5c451]/20 border border-[#f5c451]/40 text-xs font-bold text-[#ffe699]">
              Ronde Selesai
            </span>
            <div className="space-y-1">
              <div className="text-[11px] uppercase tracking-widest text-[#9dc0af]">
                Jawaban Benar
              </div>
              <div className="text-3xl sm:text-4xl font-extrabold tracking-[0.16em] text-[#ffe28a]">
                {roundResultOverlay.word}
              </div>
            </div>
            <p className="text-sm font-semibold text-[#d8eadf]">
              {roundResultOverlay.rankText}
            </p>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {isPaused && screen === 'play' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[#020a07]/80">
          <div className="w-full max-w-xs rounded-3xl p-6 text-center space-y-4 bg-[#071c14] border border-[#f5c451]/45 shadow-2xl">
            <h2 className="text-2xl font-extrabold text-[#ffe28a]">Dijeda</h2>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleTogglePause}
                className="w-full py-3 rounded-2xl bg-[#f5c451] text-[#1c1402] font-extrabold text-sm cursor-pointer"
              >
                Lanjutkan
              </button>
              <button
                type="button"
                onClick={backToMenu}
                className="w-full py-3 rounded-2xl bg-[#113d2d] border border-[#f5c451]/30 text-sm font-bold cursor-pointer"
              >
                Kembali ke Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================== SCREEN 6: GAME OVER ========================== */}
      {screen === 'gameover' && (
        <div className="relative z-30 h-full flex items-center justify-center p-4 bg-[#020a07]/80">
          <div className="w-full max-w-md rounded-3xl p-7 text-center space-y-5 bg-[#071c14] border border-[#f5c451]/45 shadow-2xl">
            <Trophy className="w-12 h-12 text-[#ffe28a] mx-auto" />
            <div>
              <h2 className="text-3xl font-extrabold text-[#ffe28a]">
                Permainan Selesai!
              </h2>
              <p className="text-sm text-[#cde2d7] mt-1">
                Hebat! Simpan skor ke Riwayat TATA PLAY atau mainkan lagi.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-[#04110c] border border-[#f5c451]/25">
                <div className="text-[11px] font-bold uppercase text-[#9dc0af]">
                  Skor Akhir
                </div>
                <div className="font-mono text-3xl font-extrabold text-[#ffe699]">
                  {score}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-[#04110c] border border-[#f5c451]/25">
                <div className="text-[11px] font-bold uppercase text-[#9dc0af]">
                  Kata Terpecahkan
                </div>
                <div className="font-mono text-3xl font-extrabold text-[#ffe699]">
                  {wordsSolved}
                </div>
              </div>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleSaveResultToTataPlay}
                className="w-full min-h-[44px] py-3 rounded-2xl bg-[#f5c451] hover:bg-[#ffe28a] text-[#1c1402] font-extrabold text-sm cursor-pointer"
              >
                Simpan Skor ke Riwayat TATA PLAY
              </button>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={backToMenu}
                  className="flex-1 py-2.5 rounded-2xl bg-[#113d2d] border border-[#f5c451]/30 text-xs font-bold cursor-pointer"
                >
                  Menu Utama
                </button>
                <button
                  type="button"
                  onClick={startSoloGame}
                  className="flex-1 py-2.5 rounded-2xl bg-[#19533e] border border-[#f5c451]/40 text-xs font-bold text-[#ffe699] cursor-pointer"
                >
                  Main Lagi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================= SCREEN 7: PODIUM ============================ */}
      {screen === 'podium' && (
        <div className="relative z-30 h-full flex items-center justify-center p-4 bg-[#020a07]/85 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-3xl p-6 sm:p-7 text-center space-y-5 bg-[#071c14] border border-[#f5c451]/45 shadow-2xl my-auto">
            <div>
              <span className="inline-block px-3 py-1 rounded-full bg-[#f5c451]/20 border border-[#f5c451]/40 text-[11px] font-bold uppercase tracking-widest text-[#ffe699]">
                Hasil Akhir Pertandingan
              </span>
              <h2 className="text-3xl font-extrabold text-[#ffe28a] mt-2">
                Podium Juara
              </h2>
            </div>

            <div className="flex items-end justify-center gap-3 sm:gap-5 pt-2 min-h-[190px]">
              {podiumSlots.map((player, i) => {
                if (!player) return <div key={i} className="w-24 sm:w-28" />;
                return (
                  <div key={player.id} className="flex flex-col items-center w-24 sm:w-32">
                    <div className="font-bold text-sm truncate w-full mb-1">
                      {player.name}
                    </div>
                    <div className="text-xs font-bold font-mono text-[#ffe699] mb-2">
                      {player.score} poin
                    </div>
                    <div
                      className={`w-full ${podiumHeights[i]} rounded-t-2xl bg-gradient-to-b border flex items-center justify-center text-3xl font-extrabold ${podiumBgs[i]}`}
                    >
                      {podiumLabels[i]}
                    </div>
                  </div>
                );
              })}
            </div>

            {podiumRankings.length > 3 && (
              <div className="max-h-[120px] overflow-y-auto space-y-1.5 text-left">
                {podiumRankings.slice(3).map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between px-4 py-2 rounded-xl bg-[#04110c] border border-[#f5c451]/15 text-sm"
                  >
                    <span>
                      <strong className="text-[#9dc0af] mr-2">{idx + 4}.</strong>
                      {p.name}
                    </span>
                    <span className="font-mono font-bold text-[#ffe699]">
                      {p.score}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={backToMenu}
                className="flex-1 py-3 rounded-2xl bg-[#113d2d] border border-[#f5c451]/30 text-sm font-bold cursor-pointer"
              >
                Menu Utama
              </button>
              <button
                type="button"
                onClick={createHostRoom}
                className="flex-1 py-3 rounded-2xl bg-[#f5c451] text-[#1c1402] font-extrabold text-sm cursor-pointer"
              >
                Main Ruang Baru
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

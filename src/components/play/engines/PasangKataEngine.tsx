import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  GraduationCap,
  Home,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  GameRunResult,
  PasangKataConfig,
  PasangKataPack,
  PasangKataPair,
} from '../../../types/play';
import { useGameFullscreen } from '../../../hooks/useGameFullscreen';
import { playPasangSfx } from '../../../utils/playSound';

interface PasangKataEngineProps {
  config: PasangKataConfig;
  muted: boolean;
  onToggleMute: () => void;
  onComplete: (result: GameRunResult) => void;
}

type EngineView = 'home' | 'solo_setup' | 'student_join' | 'teacher' | 'game';

interface RoundCardItem {
  id: string;
  pairId: string;
  left: string;
  word: string;
  colorIndex: number;
}

interface StoredRoomData {
  code: string;
  packKey: string;
  packTitle: string;
  isIndo: boolean;
  rounds: number;
  pairs: PasangKataPair[];
  createdAt: number;
}

interface StoredPlayerRecord {
  id: string;
  name: string;
  status: 'playing' | 'finished';
  score: number;
  mistakes: number;
  elapsedSec: number;
  round: number;
  totalRounds: number;
  updatedAt: number;
}

interface CurveCoord {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
}

interface DragLineState {
  leftId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
}

const PAIRS_PER_ROUND = 4;
const LINE_COLORS = [
  '#EF4444',
  '#F97316',
  '#22C55E',
  '#0EA5E9',
  '#A855F7',
  '#EC4899',
] as const;

const TITLE_WORDS: Array<{ text: string; colors: string[] }> = [
  {
    text: 'PASANG',
    colors: ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#0EA5E9', '#A855F7'],
  },
  {
    text: 'KATA',
    colors: ['#EC4899', '#F59E0B', '#10B981', '#3B82F6'],
  },
];

const BROADCAST_CHANNEL_NAME = 'tata-pasang-kata';
const ROOM_KEY_PREFIX = 'pasang_kata_room_';
const PLAYERS_KEY_PREFIX = 'pasang_kata_players_';

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildCurvePath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = Math.max(42, Math.abs(x2 - x1) * 0.52);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

function parseCustomPairs(raw: string): PasangKataPair[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split('|');
      if (parts.length < 2) return null;
      const left = parts[0].trim();
      const word = parts.slice(1).join(' ').trim().toUpperCase();
      if (!left || !word) return null;
      return { left, word };
    })
    .filter((item): item is PasangKataPair => item !== null);
}

function readStoredRoom(code: string): StoredRoomData | null {
  try {
    const raw = localStorage.getItem(`${ROOM_KEY_PREFIX}${code}`);
    if (!raw) return null;
    return JSON.parse(raw) as StoredRoomData;
  } catch {
    return null;
  }
}

function writeStoredRoom(room: StoredRoomData): void {
  try {
    localStorage.setItem(`${ROOM_KEY_PREFIX}${room.code}`, JSON.stringify(room));
  } catch {
    // Abaikan kuota penyimpanan penuh
  }
}

function readStoredPlayers(code: string): StoredPlayerRecord[] {
  try {
    const raw = localStorage.getItem(`${PLAYERS_KEY_PREFIX}${code}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredPlayerRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function upsertStoredPlayer(code: string, player: StoredPlayerRecord): StoredPlayerRecord[] {
  const current = readStoredPlayers(code);
  const idx = current.findIndex((p) => p.id === player.id);
  const next =
    idx >= 0
      ? current.map((p, i) => (i === idx ? player : p))
      : [...current, player];
  try {
    localStorage.setItem(`${PLAYERS_KEY_PREFIX}${code}`, JSON.stringify(next));
  } catch {
    // Abaikan kuota penyimpanan penuh
  }
  return next;
}

function isEmojiLike(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 4 && !/^[A-Za-z0-9\s]+$/.test(trimmed);
}

const DEFAULT_CUSTOM_TEXT = `🍎 | APEL
🦆 | BEBEK
🌞 | MATAHARI
🤖 | ROBOT
🐱 | KUCING
🚗 | MOBIL`;

export function PasangKataEngine({
  config,
  muted,
  onToggleMute,
  onComplete,
}: PasangKataEngineProps) {
  const packs = useMemo<PasangKataPack[]>(() => config.packs, [config.packs]);
  const defaultPackKey = packs[0]?.key ?? 'classic';

  const [view, setView] = useState<EngineView>('home');
  const [toast, setToast] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { isFullscreen, toggleFullscreen } = useGameFullscreen(containerRef);

  // Solo setup state
  const [soloPackKey, setSoloPackKey] = useState<string>(defaultPackKey);
  const [soloRounds, setSoloRounds] = useState<number>(4);

  // Student join state
  const [studentName, setStudentName] = useState<string>('');
  const [joinCodeInput, setJoinCodeInput] = useState<string>('');
  const [studentError, setStudentError] = useState<string | null>(null);
  const [activeStudentId, setActiveStudentId] = useState<string | null>(null);

  // Teacher mode state
  const [teacherPackKey, setTeacherPackKey] = useState<string>(defaultPackKey);
  const [teacherRounds, setTeacherRounds] = useState<number>(3);
  const [customPairsText, setCustomPairsText] = useState<string>(DEFAULT_CUSTOM_TEXT);
  const [teacherError, setTeacherError] = useState<string | null>(null);
  const [activeTeacherRoom, setActiveTeacherRoom] = useState<StoredRoomData | null>(null);
  const [teacherPlayers, setTeacherPlayers] = useState<StoredPlayerRecord[]>([]);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Active gameplay state
  const [gameMode, setGameMode] = useState<'solo' | 'student'>('solo');
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [activePackTitle, setActivePackTitle] = useState<string>('Classic English');
  const [activeIsIndo, setActiveIsIndo] = useState<boolean>(false);
  const [deckRounds, setDeckRounds] = useState<PasangKataPair[][]>([]);
  const [currentRoundIndex, setCurrentRoundIndex] = useState<number>(0);
  const [leftItems, setLeftItems] = useState<RoundCardItem[]>([]);
  const [rightItems, setRightItems] = useState<RoundCardItem[]>([]);
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [wrongPairKey, setWrongPairKey] = useState<{ leftId: string; rightId: string } | null>(null);
  const [score, setScore] = useState<number>(0);
  const [mistakes, setMistakes] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [timeBonus, setTimeBonus] = useState<number>(0);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [resultModalOpen, setResultModalOpen] = useState<boolean>(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState<boolean>(false);
  const [savedToHistory, setSavedToHistory] = useState<boolean>(false);
  const [matchBanner, setMatchBanner] = useState<string | null>(null);

  // Line drawing geometry state
  const boardRef = useRef<HTMLDivElement | null>(null);
  const leftDotRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const rightDotRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [matchedLines, setMatchedLines] = useState<CurveCoord[]>([]);
  const [dragLine, setDragLine] = useState<DragLineState | null>(null);

  // Refs for timers, speechSynthesis & BroadcastChannel
  const toastTimerRef = useRef<number | null>(null);
  const wrongTimerRef = useRef<number | null>(null);
  const roundAdvanceTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const dragLeftIdRef = useRef<string | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; wasSelected: boolean } | null>(null);
  const activeStartMsRef = useRef<number>(0);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const broadcastEvent = useCallback((payload: { type: string; code: string }) => {
    try {
      channelRef.current?.postMessage(payload);
    } catch {
      // BroadcastChannel tidak tersedia pada beberapa browser lama
    }
  }, []);

  const speakText = useCallback(
    (text: string, indo: boolean, force = false) => {
      if (muted && !force) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = indo ? 'id-ID' : 'en-US';
        utter.rate = indo ? 0.92 : 0.88;
        utter.pitch = 1.05;

        const voices = window.speechSynthesis.getVoices();
        const targetPrefix = indo ? ['id', 'ms'] : ['en-us', 'en'];
        const matchedVoice = voices.find((v) =>
          targetPrefix.some((prefix) => v.lang.toLowerCase().startsWith(prefix))
        );
        if (matchedVoice) {
          utter.voice = matchedVoice;
        }

        utteranceRef.current = utter;
        window.speechSynthesis.speak(utter);
      } catch {
        // Abaikan jika browser memblokir TTS otomatis
      }
    },
    [muted]
  );

  // Setup BroadcastChannel & cross-tab storage listener
  useEffect(() => {
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        channelRef.current = ch;
        ch.onmessage = (event: MessageEvent<{ type?: string; code?: string }>) => {
          const data = event.data;
          if (!data || !data.code) return;
          if (activeTeacherRoom && data.code === activeTeacherRoom.code) {
            setTeacherPlayers(readStoredPlayers(activeTeacherRoom.code));
          }
        };
      }
    } catch {
      channelRef.current = null;
    }

    const handleStorage = (event: StorageEvent) => {
      if (!activeTeacherRoom || !event.key) return;
      if (event.key === `${PLAYERS_KEY_PREFIX}${activeTeacherRoom.code}`) {
        setTeacherPlayers(readStoredPlayers(activeTeacherRoom.code));
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
      try {
        channelRef.current?.close();
      } catch {
        // noop
      }
    };
  }, [activeTeacherRoom]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
      if (roundAdvanceTimerRef.current) window.clearTimeout(roundAdvanceTimerRef.current);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // noop
      }
    };
  }, []);

  // Live timer during active gameplay
  useEffect(() => {
    if (view !== 'game' || isFinished) return;
    const id = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - activeStartMsRef.current) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [view, isFinished]);

  // Sync student status to room storage
  const syncStudentProgress = useCallback(
    (
      nextScore: number,
      nextMistakes: number,
      nextElapsed: number,
      nextRound: number,
      status: 'playing' | 'finished'
    ) => {
      if (gameMode !== 'student' || !activeRoomCode || !activeStudentId) return;
      const cleanName = studentName.trim() || 'Murid';
      upsertStoredPlayer(activeRoomCode, {
        id: activeStudentId,
        name: cleanName,
        status,
        score: nextScore,
        mistakes: nextMistakes,
        elapsedSec: nextElapsed,
        round: nextRound,
        totalRounds: Math.max(1, deckRounds.length),
        updatedAt: Date.now(),
      });
      broadcastEvent({ type: 'player_update', code: activeRoomCode });
    },
    [activeRoomCode, activeStudentId, broadcastEvent, deckRounds.length, gameMode, studentName]
  );

  // Build rounds array from pool
  const buildRoundsDeck = useCallback(
    (pool: PasangKataPair[], roundCount: number): PasangKataPair[][] => {
      const safePool = pool.length >= PAIRS_PER_ROUND ? pool : [...pool, ...pool, ...pool, ...pool];
      const deck: PasangKataPair[][] = [];
      let bag = shuffleArray(safePool);
      for (let r = 0; r < roundCount; r += 1) {
        if (bag.length < PAIRS_PER_ROUND) {
          bag = [...bag, ...shuffleArray(safePool)];
        }
        deck.push(bag.slice(0, PAIRS_PER_ROUND));
        bag = bag.slice(PAIRS_PER_ROUND);
      }
      return deck;
    },
    []
  );

  const loadRoundCards = useCallback((roundPairs: PasangKataPair[], roundIndex: number) => {
    const items: RoundCardItem[] = roundPairs.map((pair, idx) => ({
      id: `r${roundIndex}-p${idx}`,
      pairId: `pair-${roundIndex}-${idx}`,
      left: pair.left,
      word: pair.word.toUpperCase(),
      colorIndex: (idx + roundIndex) % LINE_COLORS.length,
    }));
    setLeftItems(items);
    setRightItems(shuffleArray(items));
    setMatchedPairs({});
    setSelectedLeftId(null);
    setWrongPairKey(null);
    setDragLine(null);
    setMatchedLines([]);
    leftDotRefs.current = {};
    rightDotRefs.current = {};
  }, []);

  const launchGame = useCallback(
    (opts: {
      mode: 'solo' | 'student';
      title: string;
      isIndo: boolean;
      pairs: PasangKataPair[];
      rounds: number;
      roomCode?: string | null;
      studentId?: string | null;
    }) => {
      if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
      if (roundAdvanceTimerRef.current) window.clearTimeout(roundAdvanceTimerRef.current);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);

      const deck = buildRoundsDeck(opts.pairs, opts.rounds);
      setGameMode(opts.mode);
      setActiveRoomCode(opts.roomCode ?? null);
      setActiveStudentId(opts.studentId ?? null);
      setActivePackTitle(opts.title);
      setActiveIsIndo(opts.isIndo);
      setDeckRounds(deck);
      setCurrentRoundIndex(0);
      setScore(0);
      setMistakes(0);
      setElapsedSec(0);
      setTimeBonus(0);
      setIsFinished(false);
      setResultModalOpen(false);
      setConfirmExitOpen(false);
      setSavedToHistory(false);
      setMatchBanner(null);

      activeStartMsRef.current = Date.now();
      loadRoundCards(deck[0], 0);
      setView('game');
      playPasangSfx('tap', muted);

      if (opts.mode === 'student' && opts.roomCode && opts.studentId) {
        upsertStoredPlayer(opts.roomCode, {
          id: opts.studentId,
          name: studentName.trim() || 'Murid',
          status: 'playing',
          score: 0,
          mistakes: 0,
          elapsedSec: 0,
          round: 1,
          totalRounds: deck.length,
          updatedAt: Date.now(),
        });
        broadcastEvent({ type: 'player_update', code: opts.roomCode });
      }
    },
    [broadcastEvent, buildRoundsDeck, loadRoundCards, muted, studentName]
  );

  // Measure curved SVG lines accurately relative to board container
  const recalcLines = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const boardRect = board.getBoundingClientRect();
    const coords: CurveCoord[] = [];
    Object.entries(matchedPairs).forEach(([leftId, rightId]) => {
      const leftEl = leftDotRefs.current[leftId];
      const rightEl = rightDotRefs.current[rightId];
      const item = leftItems.find((entry) => entry.id === leftId);
      if (!leftEl || !rightEl || !item) return;
      const lRect = leftEl.getBoundingClientRect();
      const rRect = rightEl.getBoundingClientRect();
      coords.push({
        id: `${leftId}-${rightId}`,
        x1: lRect.left + lRect.width / 2 - boardRect.left,
        y1: lRect.top + lRect.height / 2 - boardRect.top,
        x2: rRect.left + rRect.width / 2 - boardRect.left,
        y2: rRect.top + rRect.height / 2 - boardRect.top,
        color: LINE_COLORS[item.colorIndex],
      });
    });
    setMatchedLines(coords);
  }, [leftItems, matchedPairs]);

  useLayoutEffect(() => {
    if (view !== 'game') return;
    const rafId = window.requestAnimationFrame(recalcLines);
    return () => window.cancelAnimationFrame(rafId);
  }, [view, leftItems, rightItems, matchedPairs, currentRoundIndex, recalcLines]);

  useEffect(() => {
    if (view !== 'game') return;
    const board = boardRef.current;
    const handleResize = () => recalcLines();
    window.addEventListener('resize', handleResize);
    let observer: ResizeObserver | null = null;
    if (board && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => recalcLines());
      observer.observe(board);
    }
    return () => {
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
    };
  }, [view, recalcLines]);

  const attemptMatch = useCallback(
    (leftId: string, rightId: string) => {
      if (isFinished) return;
      if (matchedPairs[leftId]) return;
      if (Object.values(matchedPairs).includes(rightId)) return;

      const leftItem = leftItems.find((item) => item.id === leftId);
      const rightItem = rightItems.find((item) => item.id === rightId);
      if (!leftItem || !rightItem) return;

      setSelectedLeftId(null);

      if (leftItem.pairId === rightItem.pairId) {
        const nextMatched = { ...matchedPairs, [leftId]: rightId };
        const nextScore = score + 100;
        const nowElapsed = Math.floor((Date.now() - activeStartMsRef.current) / 1000);

        setMatchedPairs(nextMatched);
        setScore(nextScore);
        setElapsedSec(nowElapsed);
        playPasangSfx('correct', muted);
        speakText(leftItem.word.toLowerCase(), activeIsIndo);

        setMatchBanner(`Cocok! +100 · ${leftItem.word}`);
        if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = window.setTimeout(() => setMatchBanner(null), 1100);

        const isRoundDone = Object.keys(nextMatched).length === leftItems.length;
        if (!isRoundDone) {
          syncStudentProgress(nextScore, mistakes, nowElapsed, currentRoundIndex + 1, 'playing');
          return;
        }

        const isLastRound = currentRoundIndex + 1 >= deckRounds.length;
        if (isLastRound) {
          const bonus = Math.max(0, 120 - nowElapsed);
          const finalScore = nextScore + bonus;
          setTimeBonus(bonus);
          setScore(finalScore);
          setIsFinished(true);
          syncStudentProgress(finalScore, mistakes, nowElapsed, deckRounds.length, 'finished');
          roundAdvanceTimerRef.current = window.setTimeout(() => {
            playPasangSfx('win', muted);
            setResultModalOpen(true);
          }, 800);
        } else {
          syncStudentProgress(nextScore, mistakes, nowElapsed, currentRoundIndex + 2, 'playing');
          roundAdvanceTimerRef.current = window.setTimeout(() => {
            const nextIdx = currentRoundIndex + 1;
            setCurrentRoundIndex(nextIdx);
            loadRoundCards(deckRounds[nextIdx], nextIdx);
          }, 950);
        }
      } else {
        const nextMistakes = mistakes + 1;
        const nextScore = Math.max(0, score - 15);
        const nowElapsed = Math.floor((Date.now() - activeStartMsRef.current) / 1000);

        setMistakes(nextMistakes);
        setScore(nextScore);
        setWrongPairKey({ leftId, rightId });
        playPasangSfx('wrong', muted);
        syncStudentProgress(nextScore, nextMistakes, nowElapsed, currentRoundIndex + 1, 'playing');

        if (wrongTimerRef.current) window.clearTimeout(wrongTimerRef.current);
        wrongTimerRef.current = window.setTimeout(() => {
          setWrongPairKey(null);
        }, 450);
      }
    },
    [
      activeIsIndo,
      currentRoundIndex,
      deckRounds,
      isFinished,
      leftItems,
      loadRoundCards,
      matchedPairs,
      mistakes,
      muted,
      rightItems,
      score,
      speakText,
      syncStudentProgress,
    ]
  );

  // Pointer drag line handlers
  const handleStartDrag = (e: React.PointerEvent, leftItem: RoundCardItem) => {
    if (isFinished || matchedPairs[leftItem.id]) return;
    const board = boardRef.current;
    const dotEl = leftDotRefs.current[leftItem.id];
    if (!board || !dotEl) return;

    const boardRect = board.getBoundingClientRect();
    const dotRect = dotEl.getBoundingClientRect();
    const x1 = dotRect.left + dotRect.width / 2 - boardRect.left;
    const y1 = dotRect.top + dotRect.height / 2 - boardRect.top;

    dragLeftIdRef.current = leftItem.id;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      wasSelected: selectedLeftId === leftItem.id,
    };
    setSelectedLeftId(leftItem.id);
    setDragLine({
      leftId: leftItem.id,
      x1,
      y1,
      x2: e.clientX - boardRect.left,
      y2: e.clientY - boardRect.top,
      color: LINE_COLORS[leftItem.colorIndex],
    });
    playPasangSfx('tap', muted);
  };

  useEffect(() => {
    if (!dragLine) return;

    const handleMove = (e: PointerEvent) => {
      const board = boardRef.current;
      if (!board) return;
      const rect = board.getBoundingClientRect();
      setDragLine((prev) =>
        prev
          ? {
              ...prev,
              x2: e.clientX - rect.left,
              y2: e.clientY - rect.top,
            }
          : null
      );
    };

    const handleUp = (e: PointerEvent) => {
      const leftId = dragLeftIdRef.current;
      const startInfo = dragStartRef.current;
      dragLeftIdRef.current = null;
      dragStartRef.current = null;
      setDragLine(null);
      if (!leftId) return;

      const movedDist = startInfo
        ? Math.hypot(e.clientX - startInfo.x, e.clientY - startInfo.y)
        : 999;

      const target = document.elementFromPoint(e.clientX, e.clientY);
      const rightCard = target?.closest?.('[data-right-card-id]') as HTMLElement | null;
      const rightId = rightCard?.getAttribute('data-right-card-id');
      if (rightId) {
        attemptMatch(leftId, rightId);
      } else if (startInfo?.wasSelected && movedDist < 8) {
        setSelectedLeftId(null);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [attemptMatch, dragLine]);

  // Actions
  const handleStartSolo = () => {
    const pack = packs.find((p) => p.key === soloPackKey) ?? packs[0];
    if (!pack) return;
    launchGame({
      mode: 'solo',
      title: pack.title,
      isIndo: pack.isIndo,
      pairs: pack.pairs,
      rounds: soloRounds,
    });
  };

  const handleJoinStudentRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = studentName.trim();
    const code = joinCodeInput.trim().toUpperCase();
    if (!cleanName) {
      setStudentError('Masukkan nama lengkap atau panggilan terlebih dahulu.');
      return;
    }
    if (code.length < 4) {
      setStudentError('Masukkan kode ruangan yang valid (5 huruf/angka dari guru).');
      return;
    }
    const room = readStoredRoom(code);
    if (!room) {
      setStudentError(
        `Ruangan "${code}" tidak ditemukan di browser ini. Pastikan guru sudah membuat ruangan di tab browser yang sama.`
      );
      return;
    }
    setStudentError(null);
    const sid = `stu-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    launchGame({
      mode: 'student',
      title: room.packTitle,
      isIndo: room.isIndo,
      pairs: room.pairs,
      rounds: room.rounds,
      roomCode: room.code,
      studentId: sid,
    });
  };

  const handleCreateTeacherRoom = () => {
    let pairs: PasangKataPair[] = [];
    let packTitle = 'Custom Guru';
    let isIndo = true;

    if (teacherPackKey === 'custom') {
      pairs = parseCustomPairs(customPairsText);
      if (pairs.length < PAIRS_PER_ROUND) {
        setTeacherError(
          `Soal kustom membutuhkan minimal ${PAIRS_PER_ROUND} baris dengan format "Emoji/Teks Kiri | Kata Kanan".`
        );
        return;
      }
      packTitle = 'Soal Kustom Guru';
      isIndo = true;
    } else {
      const selected = packs.find((p) => p.key === teacherPackKey) ?? packs[0];
      if (!selected) return;
      pairs = selected.pairs;
      packTitle = selected.title;
      isIndo = selected.isIndo;
    }

    setTeacherError(null);
    const code = generateRoomCode();
    const room: StoredRoomData = {
      code,
      packKey: teacherPackKey,
      packTitle,
      isIndo,
      rounds: teacherRounds,
      pairs,
      createdAt: Date.now(),
    };
    writeStoredRoom(room);
    setActiveTeacherRoom(room);
    setTeacherPlayers(readStoredPlayers(code));
    broadcastEvent({ type: 'room_created', code });
    playPasangSfx('correct', muted);
    showToast(`Ruangan ${code} siap digunakan!`);
  };

  const handleCopyCode = async () => {
    if (!activeTeacherRoom) return;
    try {
      await navigator.clipboard.writeText(activeTeacherRoom.code);
      setCopiedCode(true);
      showToast(`Kode ${activeTeacherRoom.code} berhasil disalin!`);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      showToast(`Salin kode secara manual: ${activeTeacherRoom.code}`);
    }
  };

  const handleSaveToTataPlay = () => {
    if (savedToHistory) return;
    const totalPairs = Math.max(1, deckRounds.length * PAIRS_PER_ROUND);
    const maxScore = totalPairs * 100 + 120;
    const accuracy = Math.round((totalPairs / Math.max(1, totalPairs + mistakes)) * 100);
    setSavedToHistory(true);
    playPasangSfx('correct', muted);
    onComplete({
      score,
      maxScore,
      accuracy,
      durationSpentSec: elapsedSec,
      correctCount: totalPairs,
      totalCount: totalPairs + mistakes,
      summaryText: `Berhasil mencocokkan ${totalPairs} pasangan kata (${activePackTitle}) dalam ${formatClock(elapsedSec)} dengan ${mistakes} kesalahan dan bonus waktu +${timeBonus}.`,
    });
  };

  const handleReplayCurrent = () => {
    const sourcePack = packs.find((p) => p.title === activePackTitle);
    const pairs =
      activeRoomCode && readStoredRoom(activeRoomCode)
        ? readStoredRoom(activeRoomCode)!.pairs
        : sourcePack?.pairs ?? packs[0].pairs;
    launchGame({
      mode: gameMode,
      title: activePackTitle,
      isIndo: activeIsIndo,
      pairs,
      rounds: deckRounds.length || soloRounds,
      roomCode: activeRoomCode,
      studentId: activeStudentId,
    });
  };

  const sortedPlayers = useMemo(() => {
    return [...teacherPlayers].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.elapsedSec - b.elapsedSec;
    });
  }, [teacherPlayers]);

  const teacherStats = useMemo(() => {
    const total = teacherPlayers.length;
    const done = teacherPlayers.filter((p) => p.status === 'finished').length;
    const avg =
      total > 0
        ? Math.round(teacherPlayers.reduce((sum, p) => sum + p.score, 0) / total)
        : 0;
    return { total, done, avg };
  }, [teacherPlayers]);

  const totalPairsPlanned = Math.max(1, deckRounds.length * PAIRS_PER_ROUND);
  const accuracyPct = Math.round(
    (totalPairsPlanned / Math.max(1, totalPairsPlanned + mistakes)) * 100
  );

  return (
    <div
      ref={containerRef}
      className={`pk-studio-bg relative overflow-hidden text-slate-800 ${
        isFullscreen
          ? 'tp-game-fullscreen tp-game-fullscreen-scroll p-4 sm:p-8 flex flex-col'
          : 'rounded-3xl border border-[#D9E2F2] dark:border-[#263663] shadow-xl p-3 sm:p-6'
      }`}
    >
      {/* Dekorasi Mengambang Halus */}
      <span
        aria-hidden="true"
        className="pk-float-deco pointer-events-none select-none hidden sm:block absolute top-6 left-6 text-3xl opacity-70"
      >
        ✏️
      </span>
      <span
        aria-hidden="true"
        className="pk-float-deco pointer-events-none select-none hidden sm:block absolute top-10 right-8 text-3xl opacity-70"
        style={{ animationDelay: '0.8s' }}
      >
        ⭐
      </span>
      <span
        aria-hidden="true"
        className="pk-float-deco pointer-events-none select-none hidden sm:block absolute bottom-6 left-10 text-3xl opacity-65"
        style={{ animationDelay: '1.4s' }}
      >
        🧩
      </span>

      {/* Toast non-blocking */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[120] bg-slate-900 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-full shadow-xl border border-white/15">
          {toast}
        </div>
      )}

      {/* Header Atas Studio */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 mb-4 sm:mb-6">
        <div className="flex items-center gap-2">
          {view !== 'home' && (
            <button
              type="button"
              onClick={() => {
                playPasangSfx('tap', muted);
                if (view === 'game' && !isFinished) {
                  setConfirmExitOpen(true);
                } else {
                  setView('home');
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/90 hover:bg-white border-2 border-slate-300 shadow-sm text-xs sm:text-sm font-extrabold text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{view === 'game' ? 'Keluar' : 'Menu'}</span>
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 border border-amber-300 text-[11px] sm:text-xs font-extrabold text-amber-900 shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            Word Game · Tarik Garis 3D
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playPasangSfx('tap', muted);
              speakText(activeIsIndo ? 'Pasang Kata' : 'Hello, match the word!', activeIsIndo, true);
              showToast('Menguji suara pelafalan browser...');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 hover:bg-white border-2 border-sky-200 text-sky-700 text-xs font-extrabold shadow-xs cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span className="hidden sm:inline">Tes Suara</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 hover:bg-white border-2 border-slate-200 text-slate-700 text-xs font-extrabold shadow-xs cursor-pointer"
            aria-label={muted ? 'Aktifkan suara' : 'Bisukan suara'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4 text-emerald-600" />}
            <span>{muted ? 'Mati' : 'Aktif'}</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 hover:bg-white border-2 border-slate-200 text-slate-700 text-xs font-extrabold shadow-xs cursor-pointer"
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
            aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Keluar' : 'Layar Penuh'}</span>
          </button>
        </div>
      </div>

      {/* Kontainer Clipboard Kayu Walnut 3D */}
      <div className={`relative z-10 mx-auto pt-5 ${isFullscreen ? 'w-full px-4 sm:px-12' : 'max-w-4xl'}`}>
        {/* Penjepit Logam Krom */}
        <div
          aria-hidden="true"
          className="pk-clipboard-clip absolute top-0 left-1/2 -translate-x-1/2 z-20 w-44 sm:w-56 h-11 flex items-center justify-center gap-4"
        >
          <span className="w-3.5 h-3.5 rounded-full bg-slate-700 border-2 border-slate-300 shadow-inner" />
          <span className="w-14 h-3 rounded-full bg-slate-800/75 border border-white/40" />
          <span className="w-3.5 h-3.5 rounded-full bg-slate-700 border-2 border-slate-300 shadow-inner" />
        </div>

        <div className="pk-clipboard-frame p-3 sm:p-5 pt-7 sm:pt-8">
          <div className="pk-clipboard-paper p-4 sm:p-7 min-h-[420px]">
            {/* -------------------- VIEW: HOME -------------------- */}
            {view === 'home' && (
              <div className="flex flex-col items-center text-center space-y-6 py-2">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                    {TITLE_WORDS.map((wordObj) => (
                      <div key={wordObj.text} className="inline-flex items-center gap-0.5 sm:gap-1">
                        {wordObj.text.split('').map((ch, idx) => (
                          <span
                            key={`${wordObj.text}-${idx}`}
                            className="pk-title-char text-4xl sm:text-6xl font-black tracking-tight"
                            style={{ color: wordObj.colors[idx % wordObj.colors.length] }}
                          >
                            {ch}
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                  <p className="text-sm sm:text-base font-bold text-slate-600 max-w-lg mx-auto">
                    Tarik garis warna dari gambar ke kata yang tepat, dengarkan pelafalannya, dan raih skor tertinggi!
                  </p>
                </div>

                {/* Preview Mini Pasangan */}
                <div className="grid grid-cols-3 gap-2.5 sm:gap-4 w-full max-w-md py-1">
                  {[
                    { icon: '🍎', label: 'APEL', ring: 'border-rose-300 bg-rose-50/70 text-rose-700' },
                    { icon: '🦆', label: 'DUCK', ring: 'border-amber-300 bg-amber-50/70 text-amber-800' },
                    { icon: '🤖', label: 'ROBOT', ring: 'border-sky-300 bg-sky-50/70 text-sky-700' },
                  ].map((demo) => (
                    <div
                      key={demo.label}
                      className={`rounded-2xl border-2 px-3 py-2.5 flex flex-col items-center gap-1 shadow-xs ${demo.ring}`}
                    >
                      <span className="text-2xl sm:text-3xl">{demo.icon}</span>
                      <span className="text-xs font-black tracking-wide">{demo.label}</span>
                    </div>
                  ))}
                </div>

                {/* Tombol Utama 3D */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-2xl pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      playPasangSfx('tap', muted);
                      setView('solo_setup');
                    }}
                    className="pk-btn-3d pk-btn-orange rounded-2xl px-5 py-4 flex flex-col items-center gap-1.5 cursor-pointer"
                  >
                    <User className="w-6 h-6" />
                    <span className="text-base font-black">Mode Solo</span>
                    <span className="text-[11px] font-bold opacity-95">Main mandiri</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playPasangSfx('tap', muted);
                      setStudentError(null);
                      setView('student_join');
                    }}
                    className="pk-btn-3d pk-btn-blue rounded-2xl px-5 py-4 flex flex-col items-center gap-1.5 cursor-pointer"
                  >
                    <Users className="w-6 h-6" />
                    <span className="text-base font-black">Mode Murid</span>
                    <span className="text-[11px] font-bold opacity-95">Gabung kode ruang</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playPasangSfx('tap', muted);
                      setTeacherError(null);
                      setView('teacher');
                    }}
                    className="pk-btn-3d pk-btn-purple rounded-2xl px-5 py-4 flex flex-col items-center gap-1.5 cursor-pointer"
                  >
                    <GraduationCap className="w-6 h-6" />
                    <span className="text-base font-black">Mode Guru</span>
                    <span className="text-[11px] font-bold opacity-95">Buat ruang & soal</span>
                  </button>
                </div>

                <p className="text-[11px] font-semibold text-slate-500">
                  Tip: Bisa seret garis dari titik warna kiri ke kartu kata kanan, atau ketuk kartu kiri lalu kanan.
                </p>
              </div>
            )}

            {/* ----------------- VIEW: SOLO SETUP ----------------- */}
            {view === 'solo_setup' && (
              <div className="space-y-6">
                <div className="text-center space-y-1">
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-800">
                    Pilih Paket Kata Solo
                  </h2>
                  <p className="text-xs sm:text-sm font-semibold text-slate-500">
                    Setiap ronde berisi 4 pasangan gambar dan kata.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {packs.map((pack) => {
                    const active = soloPackKey === pack.key;
                    return (
                      <button
                        key={pack.key}
                        type="button"
                        onClick={() => {
                          playPasangSfx('tap', muted);
                          setSoloPackKey(pack.key);
                        }}
                        className={`text-left rounded-2xl border-2 p-4 transition-all cursor-pointer ${
                          active
                            ? 'bg-amber-50 border-amber-500 shadow-md scale-[1.01]'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-2xl">{pack.pairs[0]?.left ?? '🎯'}</span>
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                              pack.isIndo
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-sky-100 text-sky-700'
                            }`}
                          >
                            {pack.isIndo ? 'Indonesia' : 'English'}
                          </span>
                        </div>
                        <p className="text-sm font-black text-slate-800 mt-2">{pack.title}</p>
                        <p className="text-xs font-medium text-slate-500 mt-0.5">{pack.desc}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="bg-white/90 border-2 border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-black text-slate-500 uppercase tracking-wider">
                      Jumlah Ronde
                    </p>
                    <p className="text-sm font-bold text-slate-700">
                      Total {soloRounds * PAIRS_PER_ROUND} pasangan kata
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {[3, 4, 5].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => {
                          playPasangSfx('tap', muted);
                          setSoloRounds(num);
                        }}
                        className={`px-4 py-2 rounded-xl text-sm font-black border-2 cursor-pointer transition-all ${
                          soloRounds === num
                            ? 'bg-orange-500 border-orange-700 text-white shadow-sm'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {num} Ronde{num === 4 ? ' ★' : ''}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={handleStartSolo}
                    className="pk-btn-3d pk-btn-green rounded-2xl px-8 py-3.5 inline-flex items-center gap-2 text-base font-black cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>Mulai Bermain</span>
                  </button>
                </div>
              </div>
            )}

            {/* ---------------- VIEW: STUDENT JOIN ---------------- */}
            {view === 'student_join' && (
              <form
                onSubmit={handleJoinStudentRoom}
                className="max-w-md mx-auto space-y-5 py-2"
              >
                <div className="text-center space-y-1">
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-800">
                    Gabung Ruangan Kelas
                  </h2>
                  <p className="text-xs sm:text-sm font-semibold text-slate-500">
                    Simulasi lokal antar tab browser — masukkan kode 5 karakter dari Mode Guru.
                  </p>
                </div>

                <div className="space-y-4 bg-white border-2 border-slate-200 rounded-2xl p-5 shadow-xs">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-black text-slate-600 uppercase tracking-wider">
                      Nama Murid
                    </span>
                    <input
                      type="text"
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="Contoh: Budi Santoso"
                      maxLength={30}
                      className="w-full rounded-xl border-2 border-slate-200 focus:border-sky-500 outline-none px-4 py-2.5 text-sm font-bold text-slate-800"
                    />
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-black text-slate-600 uppercase tracking-wider">
                      Kode Ruangan
                    </span>
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="Contoh: K4M9P"
                      maxLength={6}
                      className="w-full rounded-xl border-2 border-slate-200 focus:border-sky-500 outline-none px-4 py-2.5 text-base font-mono font-black tracking-[0.22em] text-center uppercase text-sky-700"
                    />
                  </label>

                  {studentError && (
                    <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                      {studentError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="pk-btn-3d pk-btn-blue w-full rounded-2xl px-6 py-3.5 text-base font-black flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>Masuk & Mulai</span>
                  </button>
                </div>
              </form>
            )}

            {/* ------------------- VIEW: TEACHER ------------------ */}
            {view === 'teacher' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-2xl font-black text-slate-800">
                      Panel Mode Guru
                    </h2>
                    <p className="text-xs font-semibold text-slate-500">
                      Buat kode ruangan & pantau Leaderboard murid (simulasi lokal antar tab browser).
                    </p>
                  </div>
                  <span className="text-[11px] font-black px-3 py-1 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                    Simulasi Lokal Antar Tab
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Pengaturan Ruangan */}
                  <div className="bg-white border-2 border-slate-200 rounded-2xl p-4 space-y-4">
                    <label className="block space-y-1">
                      <span className="text-xs font-black text-slate-600 uppercase tracking-wider">
                        Pilih Paket Soal
                      </span>
                      <select
                        value={teacherPackKey}
                        onChange={(e) => setTeacherPackKey(e.target.value)}
                        className="w-full rounded-xl border-2 border-slate-200 px-3 py-2 text-sm font-bold text-slate-800 outline-none focus:border-purple-500"
                      >
                        {packs.map((pack) => (
                          <option key={pack.key} value={pack.key}>
                            {pack.title} ({pack.isIndo ? 'Indonesia' : 'English'})
                          </option>
                        ))}
                        <option value="custom">Soal Kustom Sendiri</option>
                      </select>
                    </label>

                    {teacherPackKey === 'custom' && (
                      <label className="block space-y-1">
                        <span className="text-xs font-black text-slate-600">
                          Format: Emoji/Teks Kiri | Kata Kanan (min. 4 baris)
                        </span>
                        <textarea
                          rows={5}
                          value={customPairsText}
                          onChange={(e) => setCustomPairsText(e.target.value)}
                          className="w-full rounded-xl border-2 border-slate-200 focus:border-purple-500 outline-none p-3 text-xs font-mono font-bold text-slate-800"
                        />
                      </label>
                    )}

                    <div className="space-y-1.5">
                      <span className="text-xs font-black text-slate-600 uppercase tracking-wider">
                        Jumlah Ronde (1–5)
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {[1, 2, 3, 4, 5].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setTeacherRounds(r)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black border-2 cursor-pointer ${
                              teacherRounds === r
                                ? 'bg-purple-600 border-purple-800 text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            {r} Ronde
                          </button>
                        ))}
                      </div>
                    </div>

                    {teacherError && (
                      <p className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                        {teacherError}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={handleCreateTeacherRoom}
                      className="pk-btn-3d pk-btn-purple w-full rounded-2xl px-5 py-3 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" />
                      <span>{activeTeacherRoom ? 'Buat Kode Baru' : 'Buat Ruangan Kelas'}</span>
                    </button>
                  </div>

                  {/* Info Kode & Statistik */}
                  <div className="bg-white border-2 border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-4">
                    {activeTeacherRoom ? (
                      <>
                        <div className="text-center bg-gradient-to-br from-purple-50 to-sky-50 border-2 border-purple-200 rounded-2xl p-4 space-y-2">
                          <p className="text-[11px] font-black uppercase tracking-wider text-purple-700">
                            Kode Ruangan Aktif · {activeTeacherRoom.packTitle}
                          </p>
                          <div className="text-4xl font-mono font-black tracking-[0.26em] text-slate-900">
                            {activeTeacherRoom.code}
                          </div>
                          <button
                            type="button"
                            onClick={handleCopyCode}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-purple-300 text-purple-700 text-xs font-black hover:bg-purple-50 cursor-pointer"
                          >
                            {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedCode ? 'Tersalin' : 'Salin Kode'}</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center">
                          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
                            <p className="text-[10px] font-bold text-slate-500">Murid Bergabung</p>
                            <p className="text-xl font-black text-slate-800">{teacherStats.total}</p>
                          </div>
                          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5">
                            <p className="text-[10px] font-bold text-emerald-700">Selesai Main</p>
                            <p className="text-xl font-black text-emerald-800">{teacherStats.done}</p>
                          </div>
                          <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5">
                            <p className="text-[10px] font-bold text-amber-700">Rata-rata Skor</p>
                            <p className="text-xl font-black text-amber-800">{teacherStats.avg}</p>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-slate-500 space-y-2">
                        <GraduationCap className="w-10 h-10 text-purple-300" />
                        <p className="text-sm font-bold">Belum ada ruangan aktif.</p>
                        <p className="text-xs">
                          Pilih paket soal lalu klik <strong>Buat Ruangan Kelas</strong> untuk mendapatkan kode 5 karakter.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Live Leaderboard */}
                {activeTeacherRoom && (
                  <div className="bg-white border-2 border-slate-200 rounded-2xl overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-3 bg-slate-50 border-b border-slate-200">
                      <span className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                        <Trophy className="w-4 h-4 text-amber-500" />
                        Leaderboard Langsung
                      </span>
                      <button
                        type="button"
                        onClick={() => setTeacherPlayers(readStoredPlayers(activeTeacherRoom.code))}
                        className="text-[11px] font-extrabold text-sky-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Segarkan
                      </button>
                    </div>
                    {sortedPlayers.length === 0 ? (
                      <p className="p-6 text-center text-xs font-semibold text-slate-500">
                        Menunggu murid bergabung di tab lain menggunakan kode{' '}
                        <strong className="font-mono text-slate-800">{activeTeacherRoom.code}</strong>...
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs sm:text-sm">
                          <thead>
                            <tr className="bg-slate-50/70 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                              <th className="px-4 py-2.5 font-black">#</th>
                              <th className="px-4 py-2.5 font-black">Nama Murid</th>
                              <th className="px-4 py-2.5 font-black">Status</th>
                              <th className="px-4 py-2.5 font-black text-right">Skor</th>
                              <th className="px-4 py-2.5 font-black text-right">Waktu</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sortedPlayers.map((player, idx) => (
                              <tr key={player.id} className="border-b border-slate-100 last:border-0">
                                <td className="px-4 py-2.5 font-mono font-black text-slate-600">
                                  {idx + 1}
                                </td>
                                <td className="px-4 py-2.5 font-bold text-slate-800">
                                  {player.name}
                                </td>
                                <td className="px-4 py-2.5">
                                  <span
                                    className={`inline-block text-[10px] font-black px-2 py-0.5 rounded-full ${
                                      player.status === 'finished'
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    {player.status === 'finished'
                                      ? 'Selesai'
                                      : `Ronde ${player.round}/${player.totalRounds}`}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 font-mono font-black text-right text-sky-700">
                                  {player.score}
                                </td>
                                <td className="px-4 py-2.5 font-mono font-bold text-right text-slate-600">
                                  {formatClock(player.elapsedSec)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* -------------------- VIEW: GAME -------------------- */}
            {view === 'game' && (
              <div className="space-y-4">
                {/* Bar Status Permainan */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white/90 border-2 border-slate-200 rounded-2xl px-4 py-2.5 shadow-xs">
                  <div className="flex items-center gap-3 text-xs sm:text-sm font-black text-slate-700">
                    <span className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 border border-amber-300">
                      Ronde {currentRoundIndex + 1} / {deckRounds.length}
                    </span>
                    <span className="hidden sm:inline text-slate-500">{activePackTitle}</span>
                  </div>

                  <div className="flex items-center gap-3 font-mono text-xs sm:text-sm font-black">
                    <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Skor {score}
                    </span>
                    <span className="px-2.5 py-1 rounded-xl bg-sky-50 text-sky-700 border border-sky-200">
                      {formatClock(elapsedSec)}
                    </span>
                    {mistakes > 0 && (
                      <span className="px-2.5 py-1 rounded-xl bg-rose-50 text-rose-700 border border-rose-200">
                        Salah {mistakes}
                      </span>
                    )}
                  </div>
                </div>

                {/* Banner feedback cocok */}
                <div className="h-7 flex items-center justify-center">
                  {matchBanner ? (
                    <span className="text-xs sm:text-sm font-black px-3.5 py-1 rounded-full bg-emerald-500 text-white shadow-sm">
                      {matchBanner}
                    </span>
                  ) : (
                    <span className="text-xs font-bold text-slate-500">
                      Tarik garis dari titik kiri ke kata kanan yang cocok (atau ketuk keduanya).
                    </span>
                  )}
                </div>

                {/* Papan Tarik Garis */}
                <div ref={boardRef} className="relative py-2">
                  {/* Lapisan Garis SVG Melengkung 3D */}
                  <svg
                    className="pointer-events-none absolute inset-0 w-full h-full z-10 overflow-visible"
                    aria-hidden="true"
                  >
                    {matchedLines.map((line) => {
                      const d = buildCurvePath(line.x1, line.y1, line.x2, line.y2);
                      return (
                        <g key={line.id}>
                          <path
                            d={d}
                            fill="none"
                            stroke="rgba(15, 23, 42, 0.22)"
                            strokeWidth="12"
                            strokeLinecap="round"
                            transform="translate(0, 4)"
                          />
                          <path
                            d={d}
                            fill="none"
                            stroke={line.color}
                            strokeWidth="8"
                            strokeLinecap="round"
                          />
                          <path
                            d={d}
                            fill="none"
                            stroke="rgba(255, 255, 255, 0.55)"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            transform="translate(0, -1.5)"
                          />
                        </g>
                      );
                    })}

                    {dragLine && (
                      <g>
                        <path
                          d={buildCurvePath(dragLine.x1, dragLine.y1, dragLine.x2, dragLine.y2)}
                          fill="none"
                          stroke={dragLine.color}
                          strokeWidth="7"
                          strokeLinecap="round"
                          strokeDasharray="10 8"
                          opacity="0.9"
                        />
                        <circle cx={dragLine.x2} cy={dragLine.y2} r="7" fill={dragLine.color} stroke="#FFFFFF" strokeWidth="2.5" />
                      </g>
                    )}
                  </svg>

                  {/* Kolom Kiri (Gambar/Emoji) & Kanan (Kata) */}
                  <div className="grid grid-cols-[1fr_minmax(56px,110px)_1fr] sm:grid-cols-[1fr_minmax(90px,170px)_1fr] gap-y-4 items-center relative z-20">
                    {leftItems.map((leftItem, rowIndex) => {
                      const rightItem = rightItems[rowIndex];
                      const isLeftMatched = Boolean(matchedPairs[leftItem.id]);
                      const isLeftSelected = selectedLeftId === leftItem.id;
                      const isLeftWrong = wrongPairKey?.leftId === leftItem.id;
                      const leftDotColor = LINE_COLORS[leftItem.colorIndex];

                      const matchedLeftIdForRight = Object.entries(matchedPairs).find(
                        ([, rId]) => rId === rightItem?.id
                      )?.[0];
                      const isRightMatched = Boolean(matchedLeftIdForRight);
                      const isRightWrong = wrongPairKey?.rightId === rightItem?.id;
                      const matchedLeftObj = matchedLeftIdForRight
                        ? leftItems.find((item) => item.id === matchedLeftIdForRight)
                        : null;
                      const rightDotColor = matchedLeftObj
                        ? LINE_COLORS[matchedLeftObj.colorIndex]
                        : '#94A3B8';

                      return (
                        <React.Fragment key={leftItem.id}>
                          {/* Kartu Kiri */}
                          <div
                            onPointerDown={(e) => handleStartDrag(e, leftItem)}
                            className={`pk-match-card px-3 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2 cursor-pointer ${
                              isLeftMatched
                                ? 'is-matched'
                                : isLeftSelected
                                  ? 'is-selected'
                                  : isLeftWrong
                                    ? 'is-wrong'
                                    : ''
                            }`}
                          >
                            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                              <div className="pk-item-stage w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shrink-0">
                                {isEmojiLike(leftItem.left) ? (
                                  <span className="text-3xl sm:text-4xl leading-none select-none">
                                    {leftItem.left}
                                  </span>
                                ) : (
                                  <span className="text-xs sm:text-sm font-black text-slate-800 text-center px-1 break-words leading-tight">
                                    {leftItem.left}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  speakText(leftItem.word.toLowerCase(), activeIsIndo, true);
                                }}
                                className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-full bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-600 cursor-pointer shrink-0"
                                title="Dengar pelafalan"
                                aria-label="Dengar pelafalan"
                              >
                                <Volume2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div
                              ref={(el) => {
                                leftDotRefs.current[leftItem.id] = el;
                              }}
                              className="pk-connector-dot shrink-0 -mr-5 sm:-mr-6"
                              style={{ backgroundColor: leftDotColor }}
                            />
                          </div>

                          {/* Ruang Tengah Kurva SVG */}
                          <div aria-hidden="true" />

                          {/* Kartu Kanan */}
                          {rightItem && (
                            <div
                              data-right-card-id={rightItem.id}
                              onClick={() => {
                                if (!selectedLeftId || isRightMatched || isFinished) return;
                                attemptMatch(selectedLeftId, rightItem.id);
                              }}
                              className={`pk-match-card px-3 py-3 sm:px-4 sm:py-4 flex items-center justify-between gap-2 min-h-[76px] sm:min-h-[88px] cursor-pointer ${
                                isRightMatched
                                  ? 'is-matched'
                                  : isRightWrong
                                    ? 'is-wrong'
                                    : selectedLeftId
                                      ? 'hover:border-sky-400'
                                      : ''
                              }`}
                            >
                              <div
                                ref={(el) => {
                                  rightDotRefs.current[rightItem.id] = el;
                                }}
                                className="pk-connector-dot shrink-0 -ml-5 sm:-ml-6"
                                style={{ backgroundColor: rightDotColor }}
                              />
                              <span className="flex-1 text-center text-sm sm:text-lg font-black tracking-wide text-slate-800 break-words">
                                {rightItem.word}
                              </span>
                            </div>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modal Konfirmasi Keluar */}
      {confirmExitOpen && (
        <div className="fixed inset-0 z-[110] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border-4 border-amber-300 max-w-sm w-full p-6 text-center space-y-4 shadow-2xl">
            <h3 className="text-xl font-black text-slate-800">Keluar dari permainan?</h3>
            <p className="text-sm font-medium text-slate-600">
              Progres ronde yang sedang berjalan akan direset jika kembali ke menu.
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setConfirmExitOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-extrabold cursor-pointer"
              >
                Lanjut Main
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExitOpen(false);
                  setView('home');
                }}
                className="pk-btn-3d pk-btn-pink px-5 py-2.5 rounded-xl text-sm font-black cursor-pointer"
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Hasil Akhir */}
      {resultModalOpen && (
        <div className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border-4 border-emerald-400 max-w-md w-full p-6 sm:p-7 text-center space-y-5 shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-amber-100 border-2 border-amber-300 flex items-center justify-center mx-auto">
              <Trophy className="w-9 h-9 text-amber-500" />
            </div>

            <div className="space-y-1">
              <p className="text-xs font-black uppercase tracking-wider text-emerald-600">
                Hebat! Semua Ronde Selesai
              </p>
              <h3 className="text-2xl sm:text-3xl font-black text-slate-800">
                Skor: {score}
              </h3>
              <p className="text-xs font-bold text-slate-500">
                Termasuk bonus kecepatan waktu +{timeBonus}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-sky-50 border border-sky-200 p-2.5">
                <p className="text-[10px] font-bold text-sky-600">Waktu</p>
                <p className="text-base font-mono font-black text-sky-800">
                  {formatClock(elapsedSec)}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5">
                <p className="text-[10px] font-bold text-emerald-600">Akurasi</p>
                <p className="text-base font-mono font-black text-emerald-800">
                  {accuracyPct}%
                </p>
              </div>
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5">
                <p className="text-[10px] font-bold text-rose-600">Kesalahan</p>
                <p className="text-base font-mono font-black text-rose-800">{mistakes}</p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleSaveToTataPlay}
                disabled={savedToHistory}
                className="pk-btn-3d pk-btn-green w-full rounded-2xl px-5 py-3 text-sm font-black inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
              >
                <Check className="w-4 h-4" />
                <span>
                  {savedToHistory
                    ? 'Tersimpan di Riwayat TATA PLAY'
                    : 'Simpan ke Riwayat TATA PLAY'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleReplayCurrent}
                  className="pk-btn-3d pk-btn-orange rounded-2xl px-4 py-2.5 text-sm font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Main Lagi</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setResultModalOpen(false);
                    setView('home');
                  }}
                  className="pk-btn-3d pk-btn-blue rounded-2xl px-4 py-2.5 text-sm font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-4 h-4" />
                  <span>Menu</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

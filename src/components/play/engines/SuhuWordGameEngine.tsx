import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCopy,
  GraduationCap,
  Home,
  RefreshCw,
  Send,
  Sparkles,
  Target,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { GameRunResult, SuhuWordGameConfig } from '../../../types/play';
import { playSuhuSfx } from '../../../utils/playSound';

type SuhuScreen = 'home' | 'game' | 'teacher';
type SuhuRole = 'home' | 'solo' | 'student' | 'teacher';
type KeycapType = 'normal' | 'blue' | 'indigo' | 'purple' | 'empty';

interface BoardCell {
  isEmpty: boolean;
  letter: string;
  type: KeycapType;
  mult: number;
  anim?: 'shatter' | 'pop' | null;
}

interface FoundWordEntry {
  word: string;
  score: number;
}

interface ToastItem {
  id: number;
  message: string;
  kind: 'info' | 'success' | 'error' | 'warning';
}

interface MagicParticle {
  id: number;
  left: number;
  top: number;
  size: number;
  color: string;
  tx: string;
  ty: string;
  rot: string;
  isSparkle: boolean;
}

interface LeaderboardPlayer {
  name: string;
  score: number;
  wordsFound: number;
}

interface SuhuBroadcastPayload {
  type: 'JOIN' | 'SCORE_UPDATE';
  roomCode: string;
  playerName: string;
  score: number;
  wordsFound: number;
  subjectKey?: string;
}

interface SuhuWordGameEngineProps {
  config: SuhuWordGameConfig;
  muted: boolean;
  onComplete: (result: GameRunResult) => void;
}

const ROWS = 7;
const COLS = 10;
const TOTAL_CELLS = ROWS * COLS;
const EMPTY_INDICES = new Set([12, 27, 42, 57]);
const BROADCAST_CHANNEL_NAME = 'tata-suhu-room';

function randomTileLetter(pool: string): string {
  if (pool && pool.length > 0 && Math.random() < 0.7) {
    return pool[Math.floor(Math.random() * pool.length)];
  }
  const alphabet = 'AAIIUUEEOOBCDFGJKLMNPQRSTVWY';
  return alphabet[Math.floor(Math.random() * alphabet.length)];
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function isAdjacentOrthogonal(a: number, b: number): boolean {
  const r1 = Math.floor(a / COLS);
  const c1 = a % COLS;
  const r2 = Math.floor(b / COLS);
  const c2 = b % COLS;
  return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
}

function isAdjacentAny(a: number, b: number): boolean {
  const r1 = Math.floor(a / COLS);
  const c1 = a % COLS;
  const r2 = Math.floor(b / COLS);
  const c2 = b % COLS;
  return Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1 && a !== b;
}

export function SuhuWordGameEngine({
  config,
  muted,
  onComplete,
}: SuhuWordGameEngineProps) {
  const subjects = config.subjects;
  const defaultSubjectKey = subjects[0]?.key ?? 'ipa';

  const [screen, setScreen] = useState<SuhuScreen>('home');
  const [role, setRole] = useState<SuhuRole>('home');
  const [soloSubjectKey, setSoloSubjectKey] = useState(defaultSubjectKey);
  const [teacherSubjectKey, setTeacherSubjectKey] = useState(defaultSubjectKey);
  const [activeSubjectKey, setActiveSubjectKey] = useState(defaultSubjectKey);

  const [studentNameInput, setStudentNameInput] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [playerName, setPlayerName] = useState('Solo Player');

  const [boardData, setBoardData] = useState<BoardCell[]>([]);
  const [targetWords, setTargetWords] = useState<string[]>([]);
  const [foundWords, setFoundWords] = useState<FoundWordEntry[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [totalScore, setTotalScore] = useState(0);
  const [comboCount, setComboCount] = useState(0);
  const [boardFlash, setBoardFlash] = useState(false);

  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [particles, setParticles] = useState<MagicParticle[]>([]);
  const [floatingCombo, setFloatingCombo] = useState<{ id: number; text: string } | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardPlayer[]>([]);

  const gridRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<number | null>(null);
  const selectedRef = useRef<number[]>([]);
  const boardRef = useRef<BoardCell[]>([]);
  const targetWordsRef = useRef<string[]>([]);
  const foundWordsRef = useRef<FoundWordEntry[]>([]);
  const lastFoundTimeRef = useRef(0);
  const comboTimerRef = useRef<number | null>(null);
  const comboRef = useRef(0);
  const toastIdRef = useRef(0);
  const particleIdRef = useRef(0);
  const runStartTimeRef = useRef<number>(Date.now());
  const mutedRef = useRef(muted);

  mutedRef.current = muted;
  selectedRef.current = selectedIndices;
  boardRef.current = boardData;
  targetWordsRef.current = targetWords;
  foundWordsRef.current = foundWords;
  comboRef.current = comboCount;

  const activeSubject = useMemo(
    () => subjects.find((s) => s.key === activeSubjectKey) ?? subjects[0],
    [activeSubjectKey, subjects]
  );

  const validWordsSet = useMemo(
    () => new Set((activeSubject?.words ?? []).map((w) => w.toUpperCase())),
    [activeSubject]
  );
  const validWordsRef = useRef(validWordsSet);
  validWordsRef.current = validWordsSet;

  const showToast = useCallback((message: string, kind: ToastItem['kind'] = 'info') => {
    const id = ++toastIdRef.current;
    setToasts((prev) => [...prev.slice(-2), { id, message, kind }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 2200);
  }, []);

  const broadcastUpdate = useCallback((payload: SuhuBroadcastPayload) => {
    try {
      channelRef.current?.postMessage(payload);
    } catch {
      // Abaikan jika BroadcastChannel tidak didukung browser
    }
  }, []);

  // Setup BroadcastChannel untuk simulasi sinkronisasi Guru <-> Murid antar tab browser
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channelRef.current = ch;

    ch.onmessage = (event: MessageEvent<SuhuBroadcastPayload>) => {
      const msg = event.data;
      if (!msg || !msg.roomCode) return;
      if (role === 'teacher' && msg.roomCode === roomCode) {
        setLeaderboard((prev) => {
          const existing = prev.find((p) => p.name === msg.playerName);
          const next = existing
            ? prev.map((p) =>
                p.name === msg.playerName
                  ? { ...p, score: Math.max(p.score, msg.score), wordsFound: Math.max(p.wordsFound, msg.wordsFound) }
                  : p
              )
            : [...prev, { name: msg.playerName, score: msg.score, wordsFound: msg.wordsFound }];
          return next.sort((a, b) => b.score - a.score);
        });
      }
    };

    return () => {
      ch.close();
      channelRef.current = null;
    };
  }, [role, roomCode]);

  useEffect(() => {
    return () => {
      if (comboTimerRef.current !== null) {
        window.clearTimeout(comboTimerRef.current);
      }
    };
  }, []);

  const generateNewBoard = useCallback((subjectKey: string) => {
    const subjectObj = subjects.find((s) => s.key === subjectKey) ?? subjects[0];
    const poolWords = subjectObj ? [...subjectObj.words] : [];
    const shuffled = poolWords.sort(() => Math.random() - 0.5);
    const chosenTargets = shuffled.slice(0, Math.min(8, shuffled.length)).map((w) => w.toUpperCase());
    const forcedLetters = chosenTargets.join('');
    let forcedIdx = 0;

    const cells: BoardCell[] = [];
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (EMPTY_INDICES.has(i)) {
        cells.push({ isEmpty: true, letter: '', type: 'empty', mult: 1, anim: null });
        continue;
      }
      const letter =
        forcedIdx < forcedLetters.length
          ? forcedLetters[forcedIdx++]
          : randomTileLetter(forcedLetters);

      const r = Math.random();
      let type: KeycapType = 'normal';
      let mult = 1;
      if (r > 0.94) {
        type = 'purple';
        mult = 3;
      } else if (r > 0.87) {
        type = 'indigo';
        mult = 2;
      } else if (r > 0.7) {
        type = 'blue';
        mult = 2;
      }
      cells.push({ isEmpty: false, letter, type, mult, anim: null });
    }

    setTargetWords(chosenTargets);
    setBoardData(cells);
    setSelectedIndices([]);
  }, [subjects]);

  const resetLocalRun = useCallback(() => {
    setTotalScore(0);
    setFoundWords([]);
    setSelectedIndices([]);
    setComboCount(0);
    lastFoundTimeRef.current = 0;
    runStartTimeRef.current = Date.now();
    if (comboTimerRef.current !== null) {
      window.clearTimeout(comboTimerRef.current);
      comboTimerRef.current = null;
    }
  }, []);

  const spawnParticlesForIndices = useCallback((indices: number[]) => {
    const grid = gridRef.current;
    if (!grid) return;
    const magicPalette = ['#38bdf8', '#a855f7', '#facc15', '#34d399', '#f472b6', '#ffffff'];
    const spawned: MagicParticle[] = [];

    indices.forEach((idx) => {
      const tileEl = grid.querySelector(`[data-suhu-index="${idx}"]`) as HTMLElement | null;
      if (!tileEl) return;
      const rect = tileEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const cell = boardRef.current[idx];
      const primary =
        cell?.type === 'purple'
          ? '#6d28d9'
          : cell?.type === 'indigo'
            ? '#2563eb'
            : cell?.type === 'blue'
              ? '#60a5fa'
              : '#f8fafc';

      for (let i = 0; i < 7; i++) {
        const angle = (Math.PI * 2 * i) / 7 + (Math.random() - 0.5) * 0.5;
        const dist = 35 + Math.random() * 68;
        spawned.push({
          id: ++particleIdRef.current,
          left: cx,
          top: cy,
          size: 5 + Math.random() * 6,
          color: i === 0 ? primary : magicPalette[Math.floor(Math.random() * magicPalette.length)],
          tx: `${Math.cos(angle) * dist}px`,
          ty: `${Math.sin(angle) * dist - 16}px`,
          rot: `${(Math.random() - 0.5) * 420}deg`,
          isSparkle: false,
        });
      }

      for (let i = 0; i < 3; i++) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 20 + Math.random() * 52;
        spawned.push({
          id: ++particleIdRef.current,
          left: cx - 5,
          top: cy - 5,
          size: 10,
          color: '#fde047',
          tx: `${Math.cos(angle) * dist}px`,
          ty: `${Math.sin(angle) * dist}px`,
          rot: '0deg',
          isSparkle: true,
        });
      }
    });

    if (spawned.length === 0) return;
    const spawnedIds = new Set(spawned.map((p) => p.id));
    setParticles((prev) => [...prev, ...spawned]);
    window.setTimeout(() => {
      setParticles((prev) => prev.filter((p) => !spawnedIds.has(p.id)));
    }, 760);
  }, []);

  const submitCurrentWord = useCallback(() => {
    const indices = selectedRef.current;
    const cells = boardRef.current;
    const word = indices.map((i) => cells[i]?.letter ?? '').join('').toUpperCase();

    if (word.length < 3) {
      showToast('Kata minimal 3 huruf!', 'warning');
      return;
    }
    if (!validWordsRef.current.has(word)) {
      playSuhuSfx('error', mutedRef.current);
      showToast(`"${word}" bukan kata materi ${activeSubject?.label ?? ''}`, 'error');
      setSelectedIndices([]);
      return;
    }
    if (foundWordsRef.current.some((fw) => fw.word === word)) {
      showToast(`"${word}" sudah pernah ditemukan!`, 'warning');
      setSelectedIndices([]);
      return;
    }

    const now = Date.now();
    const nextCombo = now - lastFoundTimeRef.current <= 8000 ? Math.min(comboRef.current + 1, 5) : 1;
    lastFoundTimeRef.current = now;
    setComboCount(nextCombo);
    if (comboTimerRef.current !== null) window.clearTimeout(comboTimerRef.current);
    comboTimerRef.current = window.setTimeout(() => {
      setComboCount(0);
    }, 8000);

    let mult = 1;
    indices.forEach((i) => {
      if ((cells[i]?.mult ?? 1) > mult) mult = cells[i].mult;
    });
    const earned = (word.length * 10 + 10) * mult * nextCombo;
    const nextTotal = totalScore + earned;
    const nextFound = [{ word, score: earned }, ...foundWordsRef.current];

    setTotalScore(nextTotal);
    setFoundWords(nextFound);
    playSuhuSfx('success', mutedRef.current);

    if (role === 'student' && roomCode) {
      broadcastUpdate({
        type: 'SCORE_UPDATE',
        roomCode,
        playerName,
        score: nextTotal,
        wordsFound: nextFound.length,
      });
    }

    if (nextCombo >= 2) {
      const fid = ++toastIdRef.current;
      setFloatingCombo({ id: fid, text: `COMBO x${nextCombo}! +${earned}` });
      window.setTimeout(() => {
        setFloatingCombo((prev) => (prev?.id === fid ? null : prev));
      }, 960);
      showToast(`COMBO x${nextCombo}! "${word}" (+${earned} poin)`, 'success');
    } else {
      showToast(`Mantap! "${word}" (+${earned} poin)`, 'success');
    }

    // Efek magic flash + partikel + pecah
    const toReplace = [...indices];
    spawnParticlesForIndices(toReplace);
    setSelectedIndices([]);
    setBoardFlash(true);
    window.setTimeout(() => setBoardFlash(false), 420);

    setBoardData((prev) =>
      prev.map((cell, i) => (toReplace.includes(i) ? { ...cell, anim: 'shatter' } : cell))
    );

    window.setTimeout(() => {
      const pool = targetWordsRef.current.join('');
      setBoardData((prev) =>
        prev.map((cell, i) =>
          toReplace.includes(i)
            ? { ...cell, letter: randomTileLetter(pool), anim: 'pop' }
            : cell
        )
      );
      window.setTimeout(() => {
        setBoardData((prev) =>
          prev.map((cell) => (cell.anim === 'pop' ? { ...cell, anim: null } : cell))
        );
      }, 300);
    }, 360);
  }, [activeSubject, broadcastUpdate, playerName, role, roomCode, showToast, spawnParticlesForIndices, totalScore]);

  const getCellIndexFromClientPoint = (clientX: number, clientY: number): number | null => {
    const el = document.elementFromPoint(clientX, clientY);
    const tile = el?.closest('[data-suhu-index]') as HTMLElement | null;
    if (!tile) return null;
    const raw = tile.dataset.suhuIndex;
    if (raw === undefined) return null;
    const parsed = parseInt(raw, 10);
    return Number.isNaN(parsed) ? null : parsed;
  };

  const swapWithEmpty = useCallback((fromIdx: number, emptyIdx: number) => {
    setBoardData((prev) => {
      const next = [...prev];
      const temp = next[fromIdx];
      next[fromIdx] = next[emptyIdx];
      next[emptyIdx] = temp;
      return next;
    });
    playSuhuSfx('slide', mutedRef.current);
    setSelectedIndices([]);
  }, []);

  const handlePointerStart = useCallback((clientX: number, clientY: number) => {
    const idx = getCellIndexFromClientPoint(clientX, clientY);
    if (idx === null) return;
    const cell = boardRef.current[idx];
    if (!cell || cell.isEmpty) return;

    isDraggingRef.current = true;
    dragStartRef.current = idx;
    setSelectedIndices([idx]);
    playSuhuSfx('tap', mutedRef.current);
  }, []);

  const handlePointerMove = useCallback(
    (clientX: number, clientY: number) => {
      if (!isDraggingRef.current) return;
      const idx = getCellIndexFromClientPoint(clientX, clientY);
      if (idx === null) return;
      const cell = boardRef.current[idx];
      if (!cell) return;

      // Geser ke balok kosong hitam yang bersebelahan ortogonal -> tukar posisi
      if (cell.isEmpty) {
        const startIdx = dragStartRef.current;
        if (
          startIdx !== null &&
          isAdjacentOrthogonal(startIdx, idx) &&
          !boardRef.current[startIdx]?.isEmpty
        ) {
          swapWithEmpty(startIdx, idx);
          dragStartRef.current = idx;
          isDraggingRef.current = false;
        }
        return;
      }

      const currentSel = selectedRef.current;
      const lastIdx = currentSel[currentSel.length - 1];
      if (idx === lastIdx) return;

      // Geser mundur 1 balok untuk batal huruf terakhir
      if (currentSel.length >= 2 && idx === currentSel[currentSel.length - 2]) {
        setSelectedIndices(currentSel.slice(0, -1));
        playSuhuSfx('tap', mutedRef.current);
        return;
      }

      if (!currentSel.includes(idx) && isAdjacentAny(lastIdx, idx)) {
        setSelectedIndices([...currentSel, idx]);
        playSuhuSfx('tap', mutedRef.current);
      }
    },
    [swapWithEmpty]
  );

  const handlePointerEnd = useCallback(() => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    dragStartRef.current = null;
    if (selectedRef.current.length >= 3) {
      submitCurrentWord();
    }
  }, [submitCurrentWord]);

  // Global mouseup / touchend
  useEffect(() => {
    window.addEventListener('mouseup', handlePointerEnd);
    window.addEventListener('touchend', handlePointerEnd);
    return () => {
      window.removeEventListener('mouseup', handlePointerEnd);
      window.removeEventListener('touchend', handlePointerEnd);
    };
  }, [handlePointerEnd]);

  const startSolo = () => {
    setRole('solo');
    setRoomCode('');
    setPlayerName('Solo Player');
    setActiveSubjectKey(soloSubjectKey);
    resetLocalRun();
    generateNewBoard(soloSubjectKey);
    setScreen('game');
  };

  const joinStudent = () => {
    const cleanName = studentNameInput.trim();
    const cleanCode = joinCodeInput.trim().toUpperCase();
    if (!cleanName) {
      showToast('Masukkan nama murid terlebih dahulu!', 'warning');
      return;
    }
    if (cleanCode.length < 4) {
      showToast('Masukkan 4 karakter kode ruang!', 'warning');
      return;
    }
    setRole('student');
    setPlayerName(cleanName);
    setRoomCode(cleanCode);
    setActiveSubjectKey(defaultSubjectKey);
    resetLocalRun();
    generateNewBoard(defaultSubjectKey);
    setScreen('game');
    broadcastUpdate({
      type: 'JOIN',
      roomCode: cleanCode,
      playerName: cleanName,
      score: 0,
      wordsFound: 0,
    });
    showToast(`Berhasil gabung ke ruang ${cleanCode}!`, 'success');
  };

  const createTeacher = () => {
    const code = generateRoomCode();
    setRole('teacher');
    setRoomCode(code);
    setActiveSubjectKey(teacherSubjectKey);
    setLeaderboard([]);
    setScreen('teacher');
    showToast(`Ruangan ${code} siap digunakan!`, 'success');
  };

  const copyRoomCode = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      showToast(`Kode ${roomCode} berhasil disalin!`, 'success');
    } catch {
      showToast(`Salin manual kode: ${roomCode}`, 'info');
    }
  };

  const goHome = () => {
    setRole('home');
    setRoomCode('');
    setScreen('home');
  };

  const handleFinishRun = () => {
    const elapsedSec = Math.max(10, Math.round((Date.now() - runStartTimeRef.current) / 1000));
    const foundTargetCount = targetWords.filter((w) => foundWords.some((fw) => fw.word === w)).length;
    const accuracy =
      targetWords.length > 0
        ? Math.min(100, Math.round((foundTargetCount / targetWords.length) * 100))
        : 0;
    onComplete({
      score: totalScore,
      maxScore: Math.max(totalScore, targetWords.length * 100),
      accuracy: foundWords.length > 0 ? Math.max(accuracy, 40) : 0,
      durationSpentSec: elapsedSec,
      summaryText: `SUHU (${activeSubject?.label ?? 'Kata'}) selesai dengan ${foundWords.length} kata ditemukan dan skor total ${totalScore}.`,
      correctCount: foundWords.length,
      totalCount: targetWords.length,
    });
  };

  const currentWord = selectedIndices.map((i) => boardData[i]?.letter ?? '').join('');

  return (
    <div className="relative w-full rounded-2xl bg-gradient-to-br from-[#E2E8F0] to-[#CBD5E1] dark:from-[#0F172A] dark:to-[#1E293B] border border-[#D9E2F2] dark:border-[#263663] shadow-lg overflow-hidden">
      {/* Header Internal SUHU */}
      <div className="w-full bg-white/95 dark:bg-[#131E3E]/95 border-b border-slate-200 dark:border-[#263663] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={goHome}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="w-9 h-9 bg-slate-900 text-white font-extrabold flex items-center justify-center font-mono text-lg shadow">
            S
          </div>
          <div>
            <h2 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white leading-none">
              SUHU
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-[#9FB0D4] font-medium">
              Susun Huruf — Game Edukatif
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          {roomCode && (
            <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold font-mono">
              KODE: {roomCode}
            </span>
          )}
          <span className="px-2.5 py-1 rounded-lg bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-200 text-xs font-bold uppercase">
            {role === 'home'
              ? 'MENU'
              : role === 'solo'
                ? 'SOLO'
                : role === 'student'
                  ? 'MURID'
                  : 'GURU'}
          </span>
          {screen !== 'home' && (
            <button
              type="button"
              onClick={goHome}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#1C2A52] hover:bg-slate-200 dark:hover:bg-[#263663] text-slate-700 dark:text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              Beranda
            </button>
          )}
        </div>
      </div>

      {/* Toast Notification */}
      <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => {
          const toneClass =
            t.kind === 'success'
              ? 'bg-emerald-600 text-white'
              : t.kind === 'error'
                ? 'bg-rose-600 text-white'
                : t.kind === 'warning'
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-900 text-white';
          return (
            <div
              key={t.id}
              className={`px-4 py-2 rounded-xl shadow-lg text-xs sm:text-sm font-bold ${toneClass}`}
            >
              {t.message}
            </div>
          );
        })}
      </div>

      {/* Partikel Magic */}
      {particles.map((p) => {
        const style = {
          left: `${p.left - (p.isSparkle ? 0 : p.size / 2)}px`,
          top: `${p.top - (p.isSparkle ? 0 : p.size / 2)}px`,
          width: p.isSparkle ? undefined : `${p.size}px`,
          height: p.isSparkle ? undefined : `${p.size}px`,
          backgroundColor: p.isSparkle ? undefined : p.color,
          '--tx': p.tx,
          '--ty': p.ty,
          '--rot': p.rot,
        } as CSSProperties;
        return (
          <div
            key={p.id}
            style={style}
            className={p.isSparkle ? 'suhu-magic-sparkle' : 'suhu-magic-particle'}
          />
        );
      })}

      {/* Floating Combo */}
      {floatingCombo && (
        <div key={floatingCombo.id} className="suhu-floating-combo font-mono">
          {floatingCombo.text}
        </div>
      )}

      {/* Konten Utama */}
      <div className="p-4 sm:p-6">
        {/* ==================== SCREEN: HOME ==================== */}
        {screen === 'home' && (
          <div className="max-w-5xl mx-auto space-y-6">
            <div className="text-center space-y-2">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                SUHU — Susun Huruf
              </h3>
              <p className="text-sm text-slate-600 dark:text-[#CBD5F0] max-w-xl mx-auto">
                Geser balok huruf ke <strong>balok hitam kosong</strong> untuk mengatur posisi, atau geser melewati rangkaian huruf untuk menemukan kata materi pelajaran!
              </p>
            </div>

            {/* Panduan */}
            <div className="bg-white/95 dark:bg-[#131E3E] rounded-2xl p-4 sm:p-5 shadow-md border border-slate-200 dark:border-[#263663] space-y-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-800 dark:text-white">
                <BookOpen className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Panduan Cara Bermain SUHU
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs text-slate-600 dark:text-[#CBD5F0]">
                <div className="bg-slate-50 dark:bg-[#0B132B] rounded-xl p-3 border border-slate-100 dark:border-[#263663]">
                  <div className="font-bold text-slate-800 dark:text-white mb-1">1. Geser Balok</div>
                  Tarik balok huruf ke <strong>4 lubang hitam kosong</strong> (atas, bawah, kiri, kanan) untuk mendekatkan huruf.
                </div>
                <div className="bg-slate-50 dark:bg-[#0B132B] rounded-xl p-3 border border-slate-100 dark:border-[#263663]">
                  <div className="font-bold text-slate-800 dark:text-white mb-1">2. Susun Kata</div>
                  Tekan dan <strong>geser jari/mouse</strong> melewati minimal 3 huruf bersebelahan (mendatar, menurun, diagonal).
                </div>
                <div className="bg-slate-50 dark:bg-[#0B132B] rounded-xl p-3 border border-slate-100 dark:border-[#263663]">
                  <div className="font-bold text-slate-800 dark:text-white mb-1">3. Cek Daftar Target</div>
                  Temukan kata sesuai daftar <strong>Kata yang Dicari</strong> agar balok pecah dan berganti huruf baru.
                </div>
                <div className="bg-slate-50 dark:bg-[#0B132B] rounded-xl p-3 border border-slate-100 dark:border-[#263663]">
                  <div className="font-bold text-slate-800 dark:text-white mb-1">4. Bonus & Combo</div>
                  Gunakan balok biru/ungu (<strong>2x / 3x</strong>) dan temukan kata beruntun dalam 8 detik untuk <strong>COMBO</strong>!
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Solo */}
              <div className="bg-white dark:bg-[#131E3E] rounded-2xl p-5 shadow-md border border-slate-100 dark:border-[#263663] flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                    <Target className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-slate-800 dark:text-white">Main Sendiri</h4>
                    <p className="text-xs text-slate-500 dark:text-[#9FB0D4] mt-1">
                      Latih kosakata sesuai mata pelajaran pilihanmu.
                    </p>
                  </div>
                  <div>
                    <label
                      htmlFor="suhu-solo-subject"
                      className="block text-[11px] font-bold text-slate-500 dark:text-[#9FB0D4] uppercase mb-1"
                    >
                      Pilih Mata Pelajaran
                    </label>
                    <select
                      id="suhu-solo-subject"
                      value={soloSubjectKey}
                      onChange={(e) => setSoloSubjectKey(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#263663] text-sm font-semibold bg-slate-50 dark:bg-[#0B132B] text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      {subjects.map((sub) => (
                        <option key={sub.key} value={sub.key}>
                          {sub.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={startSolo}
                  className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-md transition active:scale-95 cursor-pointer text-sm"
                >
                  Mulai Solo
                </button>
              </div>

              {/* Murid */}
              <div className="bg-white dark:bg-[#131E3E] rounded-2xl p-5 shadow-md border border-slate-100 dark:border-[#263663] flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-slate-800 dark:text-white">Mode Murid</h4>
                    <p className="text-xs text-slate-500 dark:text-[#9FB0D4] mt-1">
                      Gabung ruang kelas lewat simulasi kode antar tab browser.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <div>
                      <label
                        htmlFor="suhu-student-name"
                        className="block text-[11px] font-bold text-slate-500 dark:text-[#9FB0D4] uppercase mb-1"
                      >
                        Nama Murid
                      </label>
                      <input
                        id="suhu-student-name"
                        type="text"
                        value={studentNameInput}
                        onChange={(e) => setStudentNameInput(e.target.value)}
                        placeholder="Contoh: Budi"
                        maxLength={16}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#263663] text-sm font-semibold bg-slate-50 dark:bg-[#0B132B] text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="suhu-join-code"
                        className="block text-[11px] font-bold text-slate-500 dark:text-[#9FB0D4] uppercase mb-1"
                      >
                        Kode Ruang
                      </label>
                      <input
                        id="suhu-join-code"
                        type="text"
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                        placeholder="ABCD"
                        maxLength={4}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#263663] text-sm font-bold font-mono uppercase bg-slate-50 dark:bg-[#0B132B] text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={joinStudent}
                  className="w-full bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-md transition active:scale-95 cursor-pointer text-sm"
                >
                  Gabung Kelas
                </button>
              </div>

              {/* Guru */}
              <div className="bg-white dark:bg-[#131E3E] rounded-2xl p-5 shadow-md border border-slate-100 dark:border-[#263663] flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center">
                    <Users className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-slate-800 dark:text-white">Mode Guru</h4>
                    <p className="text-xs text-slate-500 dark:text-[#9FB0D4] mt-1">
                      Buat ruang permainan baru & pantau <strong>Leaderboard</strong> simulasi lokal antar tab.
                    </p>
                  </div>
                  <div>
                    <label
                      htmlFor="suhu-teacher-subject"
                      className="block text-[11px] font-bold text-slate-500 dark:text-[#9FB0D4] uppercase mb-1"
                    >
                      Pilih Mata Pelajaran
                    </label>
                    <select
                      id="suhu-teacher-subject"
                      value={teacherSubjectKey}
                      onChange={(e) => setTeacherSubjectKey(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#263663] text-sm font-semibold bg-slate-50 dark:bg-[#0B132B] text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer"
                    >
                      {subjects.map((sub) => (
                        <option key={sub.key} value={sub.key}>
                          {sub.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={createTeacher}
                  className="w-full bg-gradient-to-r from-purple-600 to-violet-700 hover:from-purple-700 hover:to-violet-800 text-white font-bold py-2.5 px-4 rounded-xl shadow-md transition active:scale-95 cursor-pointer text-sm"
                >
                  Buat Ruangan Guru
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== SCREEN: GAME (SOLO & MURID) ==================== */}
        {screen === 'game' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Papan Permainan */}
            <div className="lg:col-span-8 flex flex-col gap-3">
              {/* Bar Kata */}
              <div className="bg-white dark:bg-[#131E3E] rounded-2xl p-3 sm:p-4 shadow-md border border-slate-200 dark:border-[#263663] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-h-[36px]">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Kata:
                  </span>
                  <span className="text-xl sm:text-2xl font-extrabold font-mono text-slate-900 dark:text-white tracking-widest">
                    {currentWord || '_'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedIndices([])}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#1C2A52] hover:bg-slate-200 dark:hover:bg-[#263663] text-slate-600 dark:text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={submitCurrentWord}
                    className="inline-flex items-center gap-1 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Cek Kata
                  </button>
                </div>
              </div>

              {/* Papan 7x10 Mekanikal 3D */}
              <div
                className={`suhu-board-frame w-full max-w-[700px] mx-auto ${
                  boardFlash ? 'suhu-board-magic-flash' : ''
                }`}
              >
                <div
                  ref={gridRef}
                  className="suhu-board-grid"
                  onMouseDown={(e) => handlePointerStart(e.clientX, e.clientY)}
                  onMouseMove={(e) => handlePointerMove(e.clientX, e.clientY)}
                  onTouchStart={(e) => {
                    const touch = e.touches[0];
                    if (touch) handlePointerStart(touch.clientX, touch.clientY);
                  }}
                  onTouchMove={(e) => {
                    const touch = e.touches[0];
                    if (touch) handlePointerMove(touch.clientX, touch.clientY);
                  }}
                >
                  {boardData.map((cell, idx) => {
                    if (cell.isEmpty) {
                      return (
                        <div
                          key={idx}
                          data-suhu-index={idx}
                          className="suhu-keycap suhu-keycap-empty"
                        />
                      );
                    }
                    const isSelected = selectedIndices.includes(idx);
                    const animClass =
                      cell.anim === 'shatter'
                        ? 'suhu-tile-shatter'
                        : cell.anim === 'pop'
                          ? 'suhu-tile-pop'
                          : '';
                    return (
                      <div
                        key={idx}
                        data-suhu-index={idx}
                        className={`suhu-keycap suhu-keycap-${cell.type} ${
                          isSelected ? 'is-selected' : ''
                        } ${animClass}`}
                      >
                        <span className="text-sm sm:text-xl leading-none">{cell.letter}</span>
                        {cell.mult > 1 && (
                          <span className="absolute bottom-[1px] right-[2px] text-[7px] font-extrabold leading-none opacity-85">
                            {cell.mult}x
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <p className="text-center text-xs text-slate-600 dark:text-[#9FB0D4] font-medium">
                <strong>Geser jari/mouse</strong> dari balok huruf ke <strong>balok hitam</strong> untuk menggeser posisi, atau geser melewati rangkaian huruf untuk menyusun kata.
              </p>
            </div>

            {/* Kolom Skor & Target */}
            <div className="lg:col-span-4 flex flex-col gap-4">
              {/* Kartu Skor */}
              <div className="bg-white dark:bg-[#131E3E] rounded-2xl p-4 shadow-md border border-slate-200 dark:border-[#263663] grid grid-cols-3 gap-2 text-center">
                <div className="bg-slate-50 dark:bg-[#0B132B] rounded-xl p-2.5 border border-slate-100 dark:border-[#263663]">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Skor Total</div>
                  <div className="text-xl sm:text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 font-mono tabular-nums">
                    {totalScore}
                  </div>
                </div>
                <div className="bg-slate-50 dark:bg-[#0B132B] rounded-xl p-2.5 border border-slate-100 dark:border-[#263663]">
                  <div className="text-[10px] font-bold text-slate-500 uppercase">Ditemukan</div>
                  <div className="text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                    {foundWords.length}
                  </div>
                </div>
                <div className="bg-amber-50 dark:bg-amber-950/40 rounded-xl p-2.5 border border-amber-200 dark:border-amber-800/60">
                  <div className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase">
                    Combo
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                    x{comboCount > 0 ? comboCount : 1}
                  </div>
                </div>
              </div>

              {/* Aksi */}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => generateNewBoard(activeSubjectKey)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 bg-white dark:bg-[#131E3E] hover:bg-slate-50 dark:hover:bg-[#1C2A52] text-slate-700 dark:text-white font-bold py-2.5 px-3 rounded-xl shadow border border-slate-200 dark:border-[#263663] text-xs transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Acak Ulang
                </button>
                <button
                  type="button"
                  onClick={handleFinishRun}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#3478F6] hover:bg-[#2563EB] text-white font-bold py-2.5 px-3 rounded-xl shadow text-xs transition cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  Selesai & Simpan
                </button>
              </div>

              {/* Daftar Kata yang Dicari */}
              <div className="bg-white/95 dark:bg-[#131E3E] rounded-2xl p-4 shadow-md border border-slate-200 dark:border-[#263663] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-white">
                    <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    Kata yang Dicari
                  </h4>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-200">
                    {activeSubject?.label}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {targetWords.map((word) => {
                    const isFound = foundWords.some((fw) => fw.word === word);
                    return (
                      <span
                        key={word}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold font-mono border transition ${
                          isFound
                            ? 'bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 line-through opacity-75'
                            : 'bg-slate-50 dark:bg-[#0B132B] text-slate-700 dark:text-[#CBD5F0] border-slate-200 dark:border-[#263663]'
                        }`}
                      >
                        {isFound ? '✓ ' : ''}
                        {word}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Daftar Kata Ditemukan */}
              <div className="bg-white/95 dark:bg-[#131E3E] rounded-2xl p-4 shadow-md border border-slate-200 dark:border-[#263663] space-y-2.5">
                <h4 className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-white">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Kata yang Sudah Ditemukan
                </h4>
                <div className="flex flex-col gap-1.5 max-h-44 overflow-y-auto">
                  {foundWords.length === 0 ? (
                    <span className="text-xs text-slate-400 italic">
                      Belum ada kata ditemukan.
                    </span>
                  ) : (
                    foundWords.map((item) => (
                      <div
                        key={item.word}
                        className="flex items-center justify-between bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-800/60 px-3 py-1.5 rounded-lg text-xs"
                      >
                        <span className="font-bold font-mono text-emerald-800 dark:text-emerald-200">
                          {item.word}
                        </span>
                        <span className="font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                          +{item.score}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== SCREEN: TEACHER DASHBOARD ==================== */}
        {screen === 'teacher' && (
          <div className="max-w-4xl mx-auto bg-white dark:bg-[#131E3E] rounded-3xl p-6 sm:p-8 shadow-lg border border-slate-100 dark:border-[#263663] space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-[#263663] pb-5">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                  Dasbor Guru — Leaderboard (Simulasi Lokal Antar Tab)
                </span>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
                  Ruang Kelas:{' '}
                  <span className="font-mono text-purple-700 dark:text-purple-300">
                    {roomCode}
                  </span>
                </h3>
                <p className="text-sm text-slate-500 dark:text-[#9FB0D4] mt-1">
                  Mata Pelajaran:{' '}
                  <strong className="text-slate-700 dark:text-white">
                    {activeSubject?.label}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                onClick={copyRoomCode}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-purple-100 dark:bg-purple-900/50 hover:bg-purple-200 dark:hover:bg-purple-900/70 text-purple-700 dark:text-purple-200 text-xs font-bold transition cursor-pointer"
              >
                <ClipboardCopy className="w-4 h-4" />
                Salin Kode
              </button>
            </div>

            <div className="space-y-3">
              <h4 className="text-sm font-bold text-slate-700 dark:text-white uppercase tracking-wider">
                Peringkat Murid
              </h4>
              {leaderboard.length === 0 ? (
                <div className="text-center py-10 px-4 bg-slate-50 dark:bg-[#0B132B] rounded-2xl border border-dashed border-slate-200 dark:border-[#263663] text-slate-500 dark:text-[#9FB0D4] text-sm">
                  Menunggu murid bergabung di tab browser lain dengan kode ruang{' '}
                  <strong className="font-mono text-slate-800 dark:text-white">{roomCode}</strong>...
                </div>
              ) : (
                <div className="space-y-2">
                  {leaderboard.map((p, idx) => (
                    <div
                      key={p.name}
                      className="flex items-center justify-between bg-slate-50 dark:bg-[#0B132B] border border-slate-200 dark:border-[#263663] px-4 py-3 rounded-xl"
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-bold text-xs px-2 py-1 rounded-md bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-200">
                          #{idx + 1}
                        </span>
                        <span className="font-bold text-slate-800 dark:text-white">{p.name}</span>
                      </div>
                      <div className="flex items-center gap-4 text-xs">
                        <span className="text-slate-500 dark:text-[#9FB0D4]">
                          {p.wordsFound} kata
                        </span>
                        <span className="font-mono font-extrabold text-base text-indigo-600 dark:text-indigo-400">
                          {p.score}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

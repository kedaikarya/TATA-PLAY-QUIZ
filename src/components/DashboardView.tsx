import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Gamepad2,
  Medal,
  PenTool,
  RotateCcw,
  Search,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { getEducationLevelLabel } from '../data/educationLevels';
import { TATA_PLAY_GAMES } from '../data/playGames';
import { OFFICIAL_TKA_QUIZZES } from '../data/quizPacks';
import { PlayHistoryEntry } from '../types/play';
import {
  QUIZ_ASSESSMENT_LABELS,
  QuizAttemptRecord,
  TkaQuizPack,
} from '../types/quiz';
import { AppRoute, EducationLevelFilter } from '../types/tata';
import { CATEGORY_META } from '../utils/playScoring';

interface DashboardViewProps {
  levelFilter: EducationLevelFilter;
  teacherQuizzes: TkaQuizPack[];
  officialQuizzes?: TkaQuizPack[];
  quizHistory: QuizAttemptRecord[];
  playHistory: PlayHistoryEntry[];
  onLevelFilterChange: (level: EducationLevelFilter) => void;
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string) => void;
}

type SourceFilter = 'semua' | 'play' | 'quiz';

interface UnifiedPlayerSession {
  id: string;
  itemKey: string;
  source: 'play' | 'quiz';
  playerName: string;
  gameTitle: string;
  categoryLabel: string;
  categoryAccent: string;
  scoreLabel: string;
  accuracyPct: number;
  durationSec: number;
  completedAt: string;
  subtitle?: string;
}

interface GamePlayerSummary {
  key: string;
  title: string;
  source: 'play' | 'quiz';
  categoryLabel: string;
  categoryAccent: string;
  subtitle: string;
  sessionCount: number;
  uniquePlayers: number;
  avgAccuracy: number | null;
  lastPlayedAt: string | null;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '-';
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  if (mins === 0) return `${secs} dtk`;
  return secs > 0 ? `${mins} mnt ${secs} dtk` : `${mins} mnt`;
}

function formatPlayedAt(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString.slice(0, 10) || '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function DashboardView({
  teacherQuizzes,
  officialQuizzes = OFFICIAL_TKA_QUIZZES,
  quizHistory,
  playHistory,
  onNavigate,
}: DashboardViewProps) {
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('semua');
  const [selectedGameKey, setSelectedGameKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const allSessions = useMemo<UnifiedPlayerSession[]>(() => {
    const fromPlay: UnifiedPlayerSession[] = playHistory.map((entry) => {
      const meta = CATEGORY_META[entry.gameType];
      return {
        id: `play-${entry.id}`,
        itemKey: `play:${entry.gameId}`,
        source: 'play',
        playerName: 'Pemain Lokal',
        gameTitle: entry.gameTitle,
        categoryLabel: meta.label,
        categoryAccent: meta.accentHex,
        scoreLabel: `${entry.score}/${entry.maxScore}`,
        accuracyPct: Math.max(0, Math.min(100, Math.round(entry.accuracy))),
        durationSec: entry.durationSpentSec,
        completedAt: entry.completedAt,
        subtitle: entry.summaryText,
      };
    });

    const fromQuiz: UnifiedPlayerSession[] = quizHistory.map((att) => {
      const assessmentLabel = att.assessmentType
        ? QUIZ_ASSESSMENT_LABELS[att.assessmentType]
        : 'TKA';
      const accuracy =
        att.totalQuestions > 0
          ? Math.round((att.correctCount / att.totalQuestions) * 100)
          : Math.round(att.score100);
      return {
        id: `quiz-${att.id}`,
        itemKey: `quiz:${att.quizId}`,
        source: 'quiz',
        playerName: att.participantName?.trim() || 'Peserta Quiz',
        gameTitle: att.quizTitle,
        categoryLabel: `Quiz Fokus · ${assessmentLabel}`,
        categoryAccent: '#3478F6',
        scoreLabel: `${Math.round(att.score100)} (${att.correctCount}/${att.totalQuestions})`,
        accuracyPct: Math.max(0, Math.min(100, accuracy)),
        durationSec: att.durationSpentSec,
        completedAt: att.completedAt,
        subtitle: `${getEducationLevelLabel(att.jenjang)} · ${att.mataPelajaran} · Kode ${att.quizCode}`,
      };
    });

    return [...fromPlay, ...fromQuiz].sort((a, b) =>
      b.completedAt.localeCompare(a.completedAt)
    );
  }, [playHistory, quizHistory]);

  const gameSummaries = useMemo<GamePlayerSummary[]>(() => {
    const map = new Map<
      string,
      {
        summary: GamePlayerSummary;
        players: Set<string>;
        accuracySum: number;
      }
    >();

    // Seed katalog game Play
    if (sourceFilter === 'semua' || sourceFilter === 'play') {
      for (const game of TATA_PLAY_GAMES) {
        const meta = CATEGORY_META[game.gameType];
        const key = `play:${game.id}`;
        map.set(key, {
          summary: {
            key,
            title: game.title,
            source: 'play',
            categoryLabel: meta.label,
            categoryAccent: meta.accentHex,
            subtitle: game.subject,
            sessionCount: 0,
            uniquePlayers: 0,
            avgAccuracy: null,
            lastPlayedAt: null,
          },
          players: new Set(),
          accuracySum: 0,
        });
      }
    }

    // Seed paket Quiz Fokus (resmi + buatan guru)
    if (sourceFilter === 'semua' || sourceFilter === 'quiz') {
      for (const pack of [...officialQuizzes, ...teacherQuizzes]) {
        const key = `quiz:${pack.id}`;
        map.set(key, {
          summary: {
            key,
            title: pack.title,
            source: 'quiz',
            categoryLabel: `Quiz Fokus · ${QUIZ_ASSESSMENT_LABELS[pack.assessmentType]}`,
            categoryAccent: '#3478F6',
            subtitle: `${getEducationLevelLabel(pack.jenjang)} · ${pack.mataPelajaran}`,
            sessionCount: 0,
            uniquePlayers: 0,
            avgAccuracy: null,
            lastPlayedAt: null,
          },
          players: new Set(),
          accuracySum: 0,
        });
      }
    }

    // Gabungkan data sesi nyata
    for (const session of allSessions) {
      if (sourceFilter !== 'semua' && session.source !== sourceFilter) continue;

      let entry = map.get(session.itemKey);
      if (!entry) {
        entry = {
          summary: {
            key: session.itemKey,
            title: session.gameTitle,
            source: session.source,
            categoryLabel: session.categoryLabel,
            categoryAccent: session.categoryAccent,
            subtitle: session.subtitle || (session.source === 'play' ? 'Game Play' : 'Quiz Fokus'),
            sessionCount: 0,
            uniquePlayers: 0,
            avgAccuracy: null,
            lastPlayedAt: null,
          },
          players: new Set(),
          accuracySum: 0,
        };
        map.set(session.itemKey, entry);
      }

      entry.summary.sessionCount += 1;
      entry.players.add(session.playerName.toLowerCase());
      entry.accuracySum += session.accuracyPct;
      if (!entry.summary.lastPlayedAt || session.completedAt > entry.summary.lastPlayedAt) {
        entry.summary.lastPlayedAt = session.completedAt;
      }
    }

    return Array.from(map.values())
      .map(({ summary, players, accuracySum }) => ({
        ...summary,
        uniquePlayers: players.size,
        avgAccuracy:
          summary.sessionCount > 0 ? Math.round(accuracySum / summary.sessionCount) : null,
      }))
      .sort((a, b) => {
        if (b.sessionCount !== a.sessionCount) return b.sessionCount - a.sessionCount;
        if (a.lastPlayedAt && b.lastPlayedAt) {
          return b.lastPlayedAt.localeCompare(a.lastPlayedAt);
        }
        return a.title.localeCompare(b.title, 'id');
      });
  }, [allSessions, officialQuizzes, sourceFilter, teacherQuizzes]);

  const filteredSessions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return allSessions.filter((session) => {
      if (sourceFilter !== 'semua' && session.source !== sourceFilter) return false;
      if (selectedGameKey && session.itemKey !== selectedGameKey) return false;
      if (!query) return true;
      return (
        session.playerName.toLowerCase().includes(query) ||
        session.gameTitle.toLowerCase().includes(query) ||
        session.categoryLabel.toLowerCase().includes(query) ||
        (session.subtitle?.toLowerCase().includes(query) ?? false)
      );
    });
  }, [allSessions, searchQuery, selectedGameKey, sourceFilter]);

  const selectedGameSummary = useMemo(
    () => gameSummaries.find((g) => g.key === selectedGameKey) ?? null,
    [gameSummaries, selectedGameKey]
  );

  const totalQuizPacks = officialQuizzes.length + teacherQuizzes.length;
  const playSessionsCount = allSessions.filter((s) => s.source === 'play').length;
  const quizSessionsCount = allSessions.filter((s) => s.source === 'quiz').length;
  const uniquePlayersTotal = useMemo(() => {
    const names = new Set<string>();
    for (const s of allSessions) {
      names.add(s.playerName.toLowerCase());
    }
    return names.size;
  }, [allSessions]);

  const topGameLeaderboard = useMemo(() => {
    return allSessions
      .filter((s) => s.source === 'play')
      .sort((a, b) => {
        if (b.accuracyPct !== a.accuracyPct) return b.accuracyPct - a.accuracyPct;
        const aRaw = Number(a.scoreLabel.split('/')[0]) || 0;
        const bRaw = Number(b.scoreLabel.split('/')[0]) || 0;
        if (bRaw !== aRaw) return bRaw - aRaw;
        return (a.durationSec || Infinity) - (b.durationSec || Infinity);
      })
      .slice(0, 10);
  }, [allSessions]);

  const topQuizLeaderboard = useMemo(() => {
    const byPlayer = new Map<
      string,
      {
        playerName: string;
        quizCount: number;
        totalScore: number;
        totalCorrect: number;
        totalQuestions: number;
        totalDurationSec: number;
        lastCompletedAt: string;
      }
    >();

    for (const att of quizHistory) {
      const cleanName = att.participantName?.trim() || 'Peserta Quiz';
      const key = cleanName.toLowerCase();
      const score = Math.round(att.score100);
      const existing = byPlayer.get(key);
      if (existing) {
        existing.quizCount += 1;
        existing.totalScore += score;
        existing.totalCorrect += att.correctCount;
        existing.totalQuestions += att.totalQuestions;
        existing.totalDurationSec += att.durationSpentSec || 0;
        if (att.completedAt > existing.lastCompletedAt) {
          existing.lastCompletedAt = att.completedAt;
        }
      } else {
        byPlayer.set(key, {
          playerName: cleanName,
          quizCount: 1,
          totalScore: score,
          totalCorrect: att.correctCount,
          totalQuestions: att.totalQuestions,
          totalDurationSec: att.durationSpentSec || 0,
          lastCompletedAt: att.completedAt,
        });
      }
    }

    return Array.from(byPlayer.values())
      .map((item) => ({
        ...item,
        avgScore: Math.round(item.totalScore / item.quizCount),
        avgDurationSec:
          item.quizCount > 0 ? Math.round(item.totalDurationSec / item.quizCount) : 0,
      }))
      .sort((a, b) => {
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
        return (a.avgDurationSec || Infinity) - (b.avgDurationSec || Infinity);
      })
      .slice(0, 10);
  }, [quizHistory]);

  const getRankStyle = (rank: number) => {
    if (rank === 1) return 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]';
    if (rank === 2) return 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]';
    if (rank === 3) return 'bg-[#FFEDD5] text-[#C2410C] border-[#FED7AA]';
    return 'bg-[#F2F5FC] text-[#1C2435]/70 border-[#D9E2F2]';
  };

  const kpis = [
    {
      label: 'Total Game & Quiz',
      value: `${TATA_PLAY_GAMES.length + totalQuizPacks}`,
      hint: `${TATA_PLAY_GAMES.length} game Play · ${totalQuizPacks} Quiz Fokus`,
    },
    {
      label: 'Total Sesi Bermain',
      value: `${allSessions.length}`,
      hint: 'Riwayat bermain & quiz',
    },
    {
      label: 'Sesi Game Play',
      value: `${playSessionsCount}`,
      hint: 'Dari seluruh kategori Play',
    },
    {
      label: 'Sesi Quiz Fokus',
      value: `${quizSessionsCount}`,
      hint:
        uniquePlayersTotal > 0
          ? `${uniquePlayersTotal} nama pemain tercatat`
          : 'Belum ada peserta tercatat',
    },
  ];

  const handleResetFilters = () => {
    setSourceFilter('semua');
    setSelectedGameKey(null);
    setSearchQuery('');
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#3478F6] mb-1">
            Dashboard · TATA PLAY
          </p>
          <h1
            className="text-2xl sm:text-3xl font-bold tracking-tight text-[#172B59]"
            style={{ textWrap: 'balance' }}
          >
            Data pemain di setiap game
          </h1>
          <p className="text-sm text-[#1C2435]/75 mt-1.5 max-w-2xl">
            Lihat jumlah pemain, skor, durasi, dan waktu bermain dari setiap game Play maupun paket Quiz Fokus.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => onNavigate('play')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#172B59] bg-[#FFFFFF] border border-[#D9E2F2] hover:bg-[#F2F5FC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Gamepad2 className="w-4 h-4 text-[#3478F6]" />
            Buka Play
          </button>
          <button
            type="button"
            onClick={() => onNavigate('create')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#8157D9] hover:bg-[#6D42C7] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Buat Quiz AI
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <section
        aria-label="Ringkasan data pemain"
        className="grid grid-cols-2 lg:grid-cols-4 bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#D9E2F2]"
      >
        {kpis.map((item, idx) => (
          <div
            key={item.label}
            className={`p-5 ${idx % 2 === 1 ? 'border-l border-[#D9E2F2] lg:border-l-0' : ''}`}
          >
            <p className="text-xs font-medium text-[#1C2435]/65">{item.label}</p>
            <p className="font-mono tabular-nums text-2xl font-semibold text-[#172B59] mt-2">
              {item.value}
            </p>
            <p className="text-xs text-[#1C2435]/70 mt-1">{item.hint}</p>
          </div>
        ))}
      </section>

      {/* Leaderboard 10 Besar: Keseluruhan Game & Keseluruhan Quiz Fokus */}
      <section
        aria-label="Leaderboard 10 besar"
        className="grid lg:grid-cols-2 gap-6 items-start"
      >
        {/* Leaderboard Game Play */}
        <div className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#D9E2F2] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#E9EFFB] border border-[#BBD4FF] text-[#3478F6] flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#172B59] truncate">
                  Leaderboard Keseluruhan Game
                </h2>
                <p className="text-xs text-[#1C2435]/65">
                  10 besar skor &amp; akurasi tertinggi lintas game Play
                </p>
              </div>
            </div>
            <span className="text-xs font-mono font-semibold text-[#3478F6] whitespace-nowrap shrink-0">
              Top 10
            </span>
          </div>

          {topGameLeaderboard.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-[#172B59]">
                Belum ada peringkat game
              </p>
              <p className="text-xs text-[#1C2435]/65 mt-1">
                Mainkan game di menu Play untuk mengisi 10 besar.
              </p>
            </div>
          ) : (
            <ol className="divide-y divide-[#D9E2F2]">
              {topGameLeaderboard.map((entry, idx) => {
                const rank = idx + 1;
                return (
                  <li
                    key={entry.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F5FC] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg border text-xs font-mono font-bold flex items-center justify-center shrink-0 ${getRankStyle(
                          rank
                        )}`}
                      >
                        {rank <= 3 ? <Medal className="w-3.5 h-3.5" /> : rank}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#172B59] truncate">
                          {entry.playerName}
                        </p>
                        <p className="text-xs text-[#1C2435]/60 flex items-center gap-1.5 truncate">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: entry.categoryAccent }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{entry.gameTitle}</span>
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono tabular-nums text-sm font-bold text-[#172B59]">
                        {entry.accuracyPct}%
                      </p>
                      <p className="font-mono tabular-nums text-[11px] text-[#1C2435]/60">
                        {entry.scoreLabel} · {formatDuration(entry.durationSec)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Leaderboard Quiz Fokus */}
        <div className="bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#D9E2F2] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-lg bg-[#8157D9]/10 border border-[#8157D9]/25 text-[#8157D9] flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-[#172B59] truncate">
                  Leaderboard Keseluruhan Quiz Fokus
                </h2>
                <p className="text-xs text-[#1C2435]/65">
                  10 besar berdasarkan total skor lintas paket Quiz Fokus
                </p>
              </div>
            </div>
            <span className="text-xs font-mono font-semibold text-[#8157D9] whitespace-nowrap shrink-0">
              Top 10
            </span>
          </div>

          {topQuizLeaderboard.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-[#172B59]">
                Belum ada peringkat Quiz Fokus
              </p>
              <p className="text-xs text-[#1C2435]/65 mt-1">
                Selesaikan Quiz Fokus (Formatif, Sumatif, atau TKA) untuk mengisi 10 besar.
              </p>
            </div>
          ) : (
            <ol className="divide-y divide-[#D9E2F2]">
              {topQuizLeaderboard.map((player, idx) => {
                const rank = idx + 1;
                return (
                  <li
                    key={player.playerName.toLowerCase()}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#F2F5FC] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg border text-xs font-mono font-bold flex items-center justify-center shrink-0 ${getRankStyle(
                          rank
                        )}`}
                      >
                        {rank <= 3 ? <Medal className="w-3.5 h-3.5" /> : rank}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#172B59] truncate">
                          {player.playerName}
                        </p>
                        <p className="text-xs text-[#1C2435]/60 truncate">
                          {player.quizCount} quiz · Rata² {player.avgScore} ·{' '}
                          {player.totalCorrect}/{player.totalQuestions} benar
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono tabular-nums text-sm font-bold text-[#172B59]">
                        {player.totalScore}
                      </p>
                      <p className="font-mono tabular-nums text-[11px] text-[#1C2435]/60">
                        Avg {formatDuration(player.avgDurationSec)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>

      {/* Filter Bar */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 bg-[#E9EFFB] border border-[#D9E2F2] rounded-lg self-start"
          role="tablist"
          aria-label="Filter sumber game"
        >
          {(
            [
              { id: 'semua', label: 'Semua' },
              { id: 'play', label: 'Game Play' },
              { id: 'quiz', label: 'Quiz Fokus' },
            ] as const
          ).map((tab) => {
            const isActive = sourceFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setSourceFilter(tab.id);
                  setSelectedGameKey(null);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#FFFFFF] text-[#172B59] shadow-sm'
                    : 'text-[#1C2435]/70 hover:text-[#172B59]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Main Content: Daftar Game + Tabel Data Pemain */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Daftar Game & Jumlah Pemain */}
        <section
          aria-label="Daftar game dan jumlah pemain"
          className="lg:col-span-5 bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#D9E2F2] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#172B59]">
                Daftar Game ({gameSummaries.length})
              </h2>
              <p className="text-xs text-[#1C2435]/65 mt-0.5">
                Pilih game untuk menyaring data pemainnya.
              </p>
            </div>
            {selectedGameKey && (
              <button
                type="button"
                onClick={() => setSelectedGameKey(null)}
                className="text-xs font-semibold text-[#3478F6] hover:underline whitespace-nowrap cursor-pointer"
              >
                Semua
              </button>
            )}
          </div>

          <div className="max-h-[540px] overflow-y-auto divide-y divide-[#D9E2F2]">
            {gameSummaries.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#1C2435]/70">
                Tidak ada game atau quiz pada filter jenjang ini.
              </div>
            ) : (
              gameSummaries.map((game) => {
                const isSelected = selectedGameKey === game.key;
                return (
                  <button
                    key={game.key}
                    type="button"
                    onClick={() =>
                      setSelectedGameKey((prev) => (prev === game.key ? null : game.key))
                    }
                    className={`w-full text-left px-5 py-3.5 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-[#E9EFFB] border-l-4 border-l-[#3478F6]'
                        : 'hover:bg-[#F2F5FC]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#172B59] truncate">
                        {game.title}
                      </p>
                      <p className="text-xs text-[#1C2435]/65 mt-0.5 flex items-center gap-1.5 truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: game.categoryAccent }}
                          aria-hidden="true"
                        />
                        <span className="font-medium truncate">{game.categoryLabel}</span>
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono tabular-nums text-xs font-semibold ${
                          game.sessionCount > 0 ? 'text-[#172B59]' : 'text-[#1C2435]/45'
                        }`}
                      >
                        {game.sessionCount} sesi
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#1C2435]/60 mt-0.5">
                        {game.avgAccuracy !== null ? `Rata² ${game.avgAccuracy}%` : 'Belum ada'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Tabel Data Pemain */}
        <section
          aria-label="Tabel data pemain"
          className="lg:col-span-7 bg-[#FFFFFF] border border-[#D9E2F2] rounded-xl overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-[#D9E2F2] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-4 h-4 text-[#3478F6] shrink-0" />
                <h2 className="text-base font-bold text-[#172B59] truncate">
                  {selectedGameSummary
                    ? `Pemain · ${selectedGameSummary.title}`
                    : 'Semua Data Pemain'}
                </h2>
                <span className="text-xs font-mono tabular-nums text-[#1C2435]/60 shrink-0">
                  ({filteredSessions.length})
                </span>
              </div>

              {selectedGameSummary && (
                <button
                  type="button"
                  onClick={() => setSelectedGameKey(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#172B59] bg-[#E9EFFB] hover:bg-[#D9E2F2] rounded-md transition-colors cursor-pointer"
                >
                  Hapus filter game
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#1C2435]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama pemain, judul game, atau kategori..."
                className="w-full pl-10 pr-4 py-2 text-sm bg-[#F2F5FC] border border-[#D9E2F2] rounded-lg text-[#1C2435] placeholder:text-[#1C2435]/50 focus:outline-none focus:ring-2 focus:ring-[#3478F6]/30 focus:border-[#3478F6]"
              />
            </div>
          </div>

          {filteredSessions.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-base font-semibold text-[#172B59]">
                {allSessions.length === 0
                  ? 'Belum ada data pemain tercatat'
                  : 'Tidak ada data pemain yang cocok'}
              </p>
              <p className="text-sm text-[#1C2435]/70 mt-1.5 mb-5 max-w-md mx-auto">
                {allSessions.length === 0
                  ? 'Mulai mainkan game di menu Play atau kerjakan Quiz Fokus agar data pemain otomatis muncul di sini.'
                  : 'Coba ubah kata kunci pencarian, pilihan game, atau filter jenjang.'}
              </p>
              {allSessions.length === 0 ? (
                <button
                  type="button"
                  onClick={() => onNavigate('play')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-lg transition-colors cursor-pointer"
                >
                  <Gamepad2 className="w-4 h-4" />
                  Buka Menu Play
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#3478F6] bg-[#E9EFFB] hover:bg-[#BBD4FF]/50 rounded-lg transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Atur Ulang Filter
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D9E2F2] bg-[#F2F5FC] text-xs font-semibold text-[#172B59]">
                    <th className="py-3 px-5">Pemain</th>
                    <th className="py-3 px-4">Game / Quiz</th>
                    <th className="py-3 px-4 text-right">Skor</th>
                    <th className="py-3 px-4 text-right">Durasi</th>
                    <th className="py-3 px-5 text-right">Waktu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D9E2F2]">
                  {filteredSessions.map((session) => (
                    <tr key={session.id} className="hover:bg-[#F2F5FC] transition-colors">
                      <td className="py-3 px-5 whitespace-nowrap">
                        <p className="font-semibold text-[#172B59]">{session.playerName}</p>
                        <p className="text-[11px] text-[#1C2435]/55">
                          {session.source === 'play' ? 'Game Play' : 'Quiz Fokus'}
                        </p>
                      </td>
                      <td className="py-3 px-4 min-w-[180px]">
                        <p className="font-medium text-[#172B59]">{session.gameTitle}</p>
                        <p className="text-[11px] text-[#1C2435]/60 flex items-center gap-1.5 mt-0.5">
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: session.categoryAccent }}
                            aria-hidden="true"
                          />
                          {session.categoryLabel}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <p className="font-mono tabular-nums font-semibold text-[#172B59]">
                          {session.scoreLabel}
                        </p>
                        <p
                          className={`font-mono tabular-nums text-[11px] font-medium ${
                            session.accuracyPct >= 80
                              ? 'text-[#059669]'
                              : session.accuracyPct >= 60
                              ? 'text-[#2563EB]'
                              : 'text-[#8157D9]'
                          }`}
                        >
                          {session.accuracyPct}%
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#1C2435]/75 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 justify-end">
                          <Clock className="w-3 h-3 text-[#1C2435]/45" />
                          {formatDuration(session.durationSec)}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right text-xs text-[#1C2435]/65 whitespace-nowrap">
                        {formatPlayedAt(session.completedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Akses Cepat */}
      <section className="grid sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('play')}
          className="text-left p-4 bg-[#FFFFFF] border border-[#D9E2F2] hover:border-[#3478F6] rounded-xl transition-colors flex items-center justify-between gap-3 group cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-[#F2F5FC] border border-[#D9E2F2] flex items-center justify-center text-[#3478F6] shrink-0">
              <Gamepad2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#172B59] group-hover:text-[#3478F6] transition-colors">
                Play (Game &amp; Quiz)
              </p>
              <p className="text-xs text-[#1C2435]/60 truncate">
                Game 2D/3D, Quiz Fokus &amp; Game
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#1C2435]/40 group-hover:text-[#3478F6] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('create')}
          className="text-left p-4 bg-[#FFFFFF] border border-[#D9E2F2] hover:border-[#8157D9] rounded-xl transition-colors flex items-center justify-between gap-3 group cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-lg bg-[#F2F5FC] border border-[#D9E2F2] flex items-center justify-center text-[#8157D9] shrink-0">
              <PenTool className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#172B59] group-hover:text-[#8157D9] transition-colors">
                Create Quiz (AI)
              </p>
              <p className="text-xs text-[#1C2435]/60 truncate">
                Buat soal otomatis dengan AI
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#1C2435]/40 group-hover:text-[#8157D9] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="text-left p-4 bg-[#E9EFFB] border border-[#BBD4FF] hover:border-[#3478F6] rounded-xl transition-colors flex items-center justify-between gap-3 group cursor-pointer"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#8157D9]">Akun &amp; Sinkronisasi</p>
            <p className="text-sm font-semibold text-[#172B59] mt-0.5 truncate">
              Login Guru &amp; Pengelola
            </p>
          </div>
          <ArrowRight className="w-4 h-4 text-[#3478F6] shrink-0" />
        </button>
      </section>
    </div>
  );
}

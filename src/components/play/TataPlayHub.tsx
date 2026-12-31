import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CheckSquare,
  Clock,
  Compass,
  Dices,
  Flame,
  Heart,
  HelpCircle,
  History,
  Lock,
  Play,
  Puzzle,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Users,
} from 'lucide-react';
import {
  EDUCATION_LEVELS,
  getClassesForLevel,
  getEducationLevelLabel,
} from '../../data/educationLevels';
import {
  DEMO_CURRENT_USER_ID,
  PLAY_THUMBNAILS,
  TATA_PLAY_GAMES,
} from '../../data/playGames';
import { PublicPlatformConfig } from '../../types/platform';
import {
  GameRunResult,
  PlayAccessType,
  PlayCatalogTab,
  PlayDurationFilter,
  PlayGameCategory,
  PlayGameStatus,
  PlayHistoryEntry,
  PlaySortOption,
  TataPlayGame,
  TataPlayLocalState,
} from '../../types/play';
import { EducationLevelFilter, GameMode } from '../../types/tata';
import {
  CATEGORY_META,
  computeLocalGamification,
  formatDurationSeconds,
  formatIndonesianDate,
} from '../../utils/playScoring';
import {
  getEffectiveGameStatus,
  loadPlayState,
  savePlayState,
} from '../../utils/playStorage';
import { LevelFilterBar } from '../EducationControls';
import { ResilientImage } from '../ResilientImage';
import { PlayDetailView } from './PlayDetailView';
import { PlayGameCard } from './PlayGameCard';
import { PlayGameRunner } from './PlayGameRunner';

interface TataPlayHubProps {
  onToast: (message: string) => void;
  publicConfig?: PublicPlatformConfig;
  onRecordCloudPlayEntry?: (entry: PlayHistoryEntry) => void;
}

const ALL_CATEGORIES: PlayGameCategory[] = [
  'quiz',
  'true_false',
  'puzzle',
  'board_game',
  'adventure',
  'word_game',
];

const CATEGORY_ICONS: Record<PlayGameCategory, typeof HelpCircle> = {
  quiz: HelpCircle,
  true_false: CheckSquare,
  puzzle: Puzzle,
  board_game: Dices,
  adventure: Compass,
  word_game: Type,
};

export function TataPlayHub({
  onToast,
  publicConfig,
  onRecordCloudPlayEntry,
}: TataPlayHubProps) {
  const [playState, setPlayState] = useState<TataPlayLocalState>(() => loadPlayState());

  // Navigasi internal TATA PLAY: katalog / detail / runner
  const [activeView, setActiveView] = useState<'catalog' | 'detail' | 'playing'>('catalog');
  const [activeGameId, setActiveGameId] = useState<string | null>(null);

  // Tab & Filter State
  const [tab, setTab] = useState<PlayCatalogTab>('discover');
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<EducationLevelFilter>('semua');
  const [gradeFilter, setGradeFilter] = useState<string>('semua');
  const [subjectFilter, setSubjectFilter] = useState<string>('semua');
  const [categoryFilter, setCategoryFilter] = useState<'semua' | PlayGameCategory>('semua');
  const [durationFilter, setDurationFilter] = useState<PlayDurationFilter>('semua');
  const [playerModeFilter, setPlayerModeFilter] = useState<'semua' | GameMode>('semua');
  const [accessFilter, setAccessFilter] = useState<'semua' | PlayAccessType>('semua');
  const [sortBy, setSortBy] = useState<PlaySortOption>('popular');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(true);

  const featuredRef = useRef<HTMLElement | null>(null);
  const catalogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    savePlayState(playState);
  }, [playState]);

  const effectiveCatalog = useMemo(() => {
    const freePlayMode = publicConfig?.freePlayMode ?? true;
    const overrides = publicConfig?.gameOverrides ?? {};
    return TATA_PLAY_GAMES.map((game) => {
      const ov = overrides[game.id];
      return {
        ...game,
        accessType: (freePlayMode ? 'free' : ov?.accessType ?? game.accessType) as PlayAccessType,
        lynkIdUrl: ov?.lynkIdUrl ?? game.lynkIdUrl,
        __hidden: Boolean(ov?.hidden),
      };
    });
  }, [publicConfig]);

  const gameMap = useMemo(
    () => new Map(effectiveCatalog.map((g) => [g.id, g])),
    [effectiveCatalog]
  );

  // Daftar opsi kelas menyesuaikan jenjang yang dipilih
  const availableGrades = useMemo(() => {
    if (levelFilter === 'semua') {
      const set = new Set<string>();
      TATA_PLAY_GAMES.forEach((g) => g.grades.forEach((gr) => set.add(gr)));
      return Array.from(set);
    }
    return getClassesForLevel(levelFilter);
  }, [levelFilter]);

  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    TATA_PLAY_GAMES.forEach((g) => set.add(g.subject));
    return Array.from(set).sort();
  }, []);

  const handleLevelChange = (nextLevel: EducationLevelFilter) => {
    setLevelFilter(nextLevel);
    setGradeFilter('semua');
  };

  // Visibility rule untuk Creator Games private (hanya terlihat pemiliknya) & Admin hidden toggle
  const visibleGames = useMemo(() => {
    return effectiveCatalog.filter((game) => {
      if (game.__hidden) return false;
      const effectiveStatus = getEffectiveGameStatus(
        game.id,
        game.status,
        playState.statusOverrides
      );
      if (game.sourceType === 'creator' && effectiveStatus === 'private') {
        return game.ownerId === DEMO_CURRENT_USER_ID;
      }
      return true;
    });
  }, [effectiveCatalog, playState.statusOverrides]);

  const categoryCounts = useMemo(() => {
    const counts: Record<PlayGameCategory, number> = {
      quiz: 0,
      true_false: 0,
      puzzle: 0,
      board_game: 0,
      adventure: 0,
      word_game: 0,
    };
    visibleGames.forEach((g) => {
      counts[g.gameType] += 1;
    });
    return counts;
  }, [visibleGames]);

  const filteredGames = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matches = visibleGames.filter((game) => {
      if (tab === 'official' && game.sourceType !== 'official') return false;
      if (tab === 'creator' && game.sourceType !== 'creator') return false;
      if (tab === 'favorites' && !playState.favorites.includes(game.id)) return false;

      if (levelFilter !== 'semua' && !game.educationLevels.includes(levelFilter)) return false;
      if (gradeFilter !== 'semua' && !game.grades.includes(gradeFilter)) return false;
      if (subjectFilter !== 'semua' && game.subject !== subjectFilter) return false;
      if (categoryFilter !== 'semua' && game.gameType !== categoryFilter) return false;
      if (playerModeFilter !== 'semua' && game.playerMode !== playerModeFilter) return false;
      if (accessFilter !== 'semua' && game.accessType !== accessFilter) return false;

      if (durationFilter === 'singkat' && game.duration > 10) return false;
      if (durationFilter === 'sedang' && (game.duration <= 10 || game.duration > 15)) return false;
      if (durationFilter === 'panjang' && game.duration <= 15) return false;

      if (query) {
        const haystack = [
          game.title,
          game.description,
          game.subject,
          game.topic,
          CATEGORY_META[game.gameType].label,
          game.creatorName,
          ...game.educationLevels.map(getEducationLevelLabel),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });

    const sorted = [...matches];
    if (sortBy === 'popular') {
      sorted.sort((a, b) => b.popularityScore - a.popularityScore);
    } else if (sortBy === 'newest') {
      sorted.sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    } else {
      sorted.sort((a, b) => {
        const af = a.isFeatured ? 1 : 0;
        const bf = b.isFeatured ? 1 : 0;
        if (af !== bf) return bf - af;
        return b.popularityScore - a.popularityScore;
      });
    }
    return sorted;
  }, [
    accessFilter,
    categoryFilter,
    durationFilter,
    gradeFilter,
    levelFilter,
    playState.favorites,
    playerModeFilter,
    searchQuery,
    sortBy,
    subjectFilter,
    tab,
    visibleGames,
  ]);

  const featuredGames = useMemo(
    () => visibleGames.filter((g) => g.isFeatured).slice(0, 3),
    [visibleGames]
  );

  const popularPreviewGames = useMemo(
    () => [...visibleGames].sort((a, b) => b.popularityScore - a.popularityScore).slice(0, 3),
    [visibleGames]
  );

  const officialCount = useMemo(
    () => visibleGames.filter((g) => g.sourceType === 'official').length,
    [visibleGames]
  );
  const creatorCount = useMemo(
    () => visibleGames.filter((g) => g.sourceType === 'creator').length,
    [visibleGames]
  );

  const gamification = useMemo(
    () => computeLocalGamification(playState.history, playState.favorites.length),
    [playState.history, playState.favorites.length]
  );

  const activeFilterCount = [
    levelFilter !== 'semua',
    gradeFilter !== 'semua',
    subjectFilter !== 'semua',
    categoryFilter !== 'semua',
    durationFilter !== 'semua',
    playerModeFilter !== 'semua',
    accessFilter !== 'semua',
    searchQuery.trim().length > 0,
  ].filter(Boolean).length;

  const handleResetFilters = () => {
    setSearchQuery('');
    setLevelFilter('semua');
    setGradeFilter('semua');
    setSubjectFilter('semua');
    setCategoryFilter('semua');
    setDurationFilter('semua');
    setPlayerModeFilter('semua');
    setAccessFilter('semua');
    setSortBy('popular');
  };

  const handleToggleFavorite = (gameId: string) => {
    const game = gameMap.get(gameId);
    setPlayState((prev) => {
      const exists = prev.favorites.includes(gameId);
      const nextFavs = exists
        ? prev.favorites.filter((id) => id !== gameId)
        : [gameId, ...prev.favorites];
      onToast(
        exists
          ? `"${game?.title ?? 'Game'}" dihapus dari favorit.`
          : `"${game?.title ?? 'Game'}" disimpan ke favorit.`
      );
      return { ...prev, favorites: nextFavs };
    });
  };

  const handleUpdateCreatorStatus = (gameId: string, nextStatus: PlayGameStatus) => {
    setPlayState((prev) => ({
      ...prev,
      statusOverrides: {
        ...prev.statusOverrides,
        [gameId]: nextStatus,
      },
    }));
    onToast(
      nextStatus === 'pending_review'
        ? 'Pengajuan publikasi disimulasikan (status: Menunggu Tinjauan).'
        : 'Status permainan dikembalikan ke Private.'
    );
  };

  const handleCompleteRun = (game: TataPlayGame, result: GameRunResult) => {
    const entry = {
      id: `hist-${Date.now()}`,
      gameId: game.id,
      gameTitle: game.title,
      gameType: game.gameType,
      sourceType: game.sourceType,
      score: result.score,
      maxScore: result.maxScore,
      accuracy: result.accuracy,
      completedAt: new Date().toISOString(),
      durationSpentSec: result.durationSpentSec,
      summaryText: result.summaryText,
    };
    setPlayState((prev) => ({
      ...prev,
      history: [entry, ...prev.history],
    }));
    onRecordCloudPlayEntry?.(entry);
  };

  const handleClearHistory = () => {
    setPlayState((prev) => ({ ...prev, history: [] }));
    onToast('Riwayat permainan lokal telah dibersihkan.');
  };

  const openDetail = (game: TataPlayGame) => {
    setActiveGameId(game.id);
    setActiveView('detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startPlay = (game: TataPlayGame) => {
    setActiveGameId(game.id);
    setActiveView('playing');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const jumpToCategory = (category: PlayGameCategory) => {
    setCategoryFilter(category);
    setTab('all');
    window.setTimeout(() => {
      catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const activeGame = activeGameId ? gameMap.get(activeGameId) ?? null : null;

  /* ---------------------------- Playing Runtime ---------------------------- */
  if (activeView === 'playing' && activeGame) {
    return (
      <PlayGameRunner
        game={activeGame}
        muted={playState.muted}
        onToggleMute={() =>
          setPlayState((prev) => ({ ...prev, muted: !prev.muted }))
        }
        onCompleteRun={handleCompleteRun}
        onExit={() => {
          setActiveView('catalog');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    );
  }

  /* ----------------------------- Detail Screen ----------------------------- */
  if (activeView === 'detail' && activeGame) {
    return (
      <PlayDetailView
        game={activeGame}
        effectiveStatus={getEffectiveGameStatus(
          activeGame.id,
          activeGame.status,
          playState.statusOverrides
        )}
        isFavorite={playState.favorites.includes(activeGame.id)}
        globalLynkFallback={publicConfig?.globalLynkUrl}
        onBack={() => setActiveView('catalog')}
        onStartPlay={startPlay}
        onToggleFavorite={handleToggleFavorite}
        onUpdateStatus={handleUpdateCreatorStatus}
        onToast={onToast}
      />
    );
  }

  /* ------------------------------ Catalog Hub ------------------------------ */
  const selectClass =
    'w-full px-3 py-2 text-xs font-medium bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl text-[#1C2435] dark:text-[#E5ECFA] focus:outline-none focus:ring-2 focus:ring-[#3478F6]/35 focus:border-[#3478F6] transition-colors';

  const navTabs: { id: PlayCatalogTab; label: string }[] = [
    { id: 'discover', label: 'Discover' },
    { id: 'all', label: 'Semua Game' },
    { id: 'official', label: 'Official Games' },
    { id: 'creator', label: 'Game Guru' },
    { id: 'favorites', label: `Favorit (${playState.favorites.length})` },
    { id: 'history', label: `Riwayat (${playState.history.length})` },
  ];

  const [spotlightGame, ...secondaryFeatured] = featuredGames;
  const isCatalogTab = tab !== 'discover' && tab !== 'history';

  return (
    <div className="space-y-7 tp-fade-in">
      {/* Navigasi Internal TATA PLAY */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1 p-1 bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl overflow-x-auto max-w-full shadow-sm"
          role="tablist"
          aria-label="Navigasi katalog TATA PLAY"
        >
          {navTabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#3478F6] text-white shadow-sm shadow-[#3478F6]/25'
                    : 'text-[#52607A] dark:text-[#9FB0D4] hover:text-[#172B59] dark:hover:text-white hover:bg-[#F2F5FC] dark:hover:bg-[#1C2A52]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {isCatalogTab && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAdvancedFilters((prev) => !prev)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 text-xs font-semibold text-[#172B59] dark:text-white bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] hover:border-[#3478F6] rounded-xl transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#3478F6] dark:text-[#93C5FD]" />
              Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>

            <select
              aria-label="Urutkan permainan"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PlaySortOption)}
              className="min-h-[38px] px-3 py-2 text-xs font-semibold bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-xl text-[#172B59] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#3478F6]/35"
            >
              <option value="popular">Urutkan: Populer</option>
              <option value="newest">Urutkan: Terbaru</option>
              <option value="recommended">Urutkan: Rekomendasi</option>
            </select>
          </div>
        )}
      </div>

      {/* =========================== DISCOVER VIEW =========================== */}
      {tab === 'discover' && (
        <div className="space-y-8 tp-fade-in">
          {/* Hero / Game Discovery */}
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F1E42] via-[#172B59] to-[#4C2A9B] text-white border border-[#263663]/70 shadow-xl shadow-[#172B59]/15 dark:shadow-black/45">
            <div className="absolute inset-0 tp-hero-grid pointer-events-none" aria-hidden="true" />
            <div
              className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#3478F6]/25 blur-3xl pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="absolute -bottom-24 left-12 w-64 h-64 rounded-full bg-[#8157D9]/30 blur-3xl pointer-events-none"
              aria-hidden="true"
            />

            <div className="relative grid lg:grid-cols-12 gap-6 items-center p-6 sm:p-8 lg:p-10">
              <div className="lg:col-span-7 space-y-5">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-[#BBD4FF] backdrop-blur-sm">
                  <Sparkles className="w-3.5 h-3.5 text-[#6EE7B7]" />
                  <span>
                    {publicConfig?.freePlayMode === false
                      ? 'Play · Solo & Murid Gratis'
                      : 'Play · Semua Game Gratis Sementara'}
                  </span>
                </div>

                <div className="space-y-2.5">
                  <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-[1.12]">
                    Temukan Permainan.
                    <br />
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#BBD4FF] via-[#93C5FD] to-[#C4B5FD]">
                      Taklukkan Tantangan.
                    </span>
                  </h1>
                  <p className="text-sm sm:text-base text-white/80 max-w-xl leading-relaxed">
                    Jelajahi berbagai permainan edukatif, asah kemampuan, dan belajar dengan cara yang lebih menyenangkan.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setTab('all');
                      window.setTimeout(() => {
                        catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 60);
                    }}
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-bold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-xl transition-all shadow-lg shadow-[#3478F6]/35 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Jelajahi Game
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      featuredRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 text-sm font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl backdrop-blur-sm transition-colors cursor-pointer"
                  >
                    Game Unggulan
                  </button>
                </div>

                {/* Statistik ringkas katalog */}
                <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 border-t border-white/15 text-xs">
                  <div className="flex items-center gap-2">
                    <dt className="text-white/65">Official</dt>
                    <dd className="font-mono tabular-nums font-bold text-[#93C5FD]">{officialCount}</dd>
                  </div>
                  <div className="flex items-center gap-2">
                    <dt className="text-white/65">Game Guru</dt>
                    <dd className="font-mono tabular-nums font-bold text-[#C4B5FD]">{creatorCount}</dd>
                  </div>
                  <div className="flex items-center gap-2">
                    <dt className="text-white/65">Favorit</dt>
                    <dd className="font-mono tabular-nums font-bold text-white">{playState.favorites.length}</dd>
                  </div>
                  <div className="flex items-center gap-2">
                    <dt className="text-white/65">Riwayat</dt>
                    <dd className="font-mono tabular-nums font-bold text-[#6EE7B7]">{playState.history.length}</dd>
                  </div>
                </dl>
              </div>

              <div className="lg:col-span-5">
                <div className="relative rounded-2xl overflow-hidden border border-white/20 shadow-2xl shadow-black/40 aspect-[16/10] bg-[#0B132B]">
                  <ResilientImage
                    src={PLAY_THUMBNAILS.heroGaming}
                    alt="Ilustrasi 3D platform game edukasi TATA PLAY"
                    fallbackLabel="TATA PLAY"
                    className="w-full h-full object-cover"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-tr from-[#0F1E42]/45 via-transparent to-[#8157D9]/15 pointer-events-none"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Strip Gamifikasi (Explicitly labeled Simulasi Lokal) */}
          <section
            aria-label="Progres bermain lokal"
            className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#3478F6] to-[#8157D9] text-white flex items-center justify-center font-mono font-bold text-sm shadow-sm">
                  L{gamification.level}
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#172B59] dark:text-white leading-tight">
                    Progres Pemain · Level {gamification.level}
                  </h2>
                  <p className="text-xs text-[#52607A] dark:text-[#9FB0D4] font-mono tabular-nums">
                    {gamification.xpIntoLevel}/{gamification.xpForNextLevel} XP menuju Level{' '}
                    {gamification.level + 1} (Total {gamification.xp} XP)
                  </p>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-[#E9EFFB] dark:bg-[#1C2A52] text-[#3478F6] dark:text-[#93C5FD] border border-[#BBD4FF]/60 dark:border-[#263663]">
                Simulasi Lokal
              </span>
            </div>

            <div className="grid lg:grid-cols-12 gap-5 items-center">
              {/* Bar XP + Metrik Ringkas */}
              <div className="lg:col-span-5 space-y-3">
                <div className="h-2.5 rounded-full bg-[#E9EFFB] dark:bg-[#0B132B] overflow-hidden border border-[#D9E2F2]/60 dark:border-[#263663]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#3478F6] via-[#8157D9] to-[#25B98A] transition-all duration-500"
                    style={{ width: `${Math.max(gamification.progressPct, gamification.xp > 0 ? 6 : 0)}%` }}
                  />
                </div>

                <dl className="grid grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl bg-[#F2F5FC] dark:bg-[#0B132B] px-3 py-2 border border-[#D9E2F2] dark:border-[#263663]">
                    <dt className="text-[#52607A] dark:text-[#9FB0D4] flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-[#F97316]" />
                      Streak
                    </dt>
                    <dd className="font-mono tabular-nums font-bold text-[#172B59] dark:text-white mt-0.5">
                      {gamification.streakDays} hr
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#F2F5FC] dark:bg-[#0B132B] px-3 py-2 border border-[#D9E2F2] dark:border-[#263663]">
                    <dt className="text-[#52607A] dark:text-[#9FB0D4]">Dimainkan</dt>
                    <dd className="font-mono tabular-nums font-bold text-[#172B59] dark:text-white mt-0.5">
                      {gamification.gamesPlayed}×
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#F2F5FC] dark:bg-[#0B132B] px-3 py-2 border border-[#D9E2F2] dark:border-[#263663]">
                    <dt className="text-[#52607A] dark:text-[#9FB0D4]">Akurasi</dt>
                    <dd className="font-mono tabular-nums font-bold text-[#25B98A] dark:text-[#6EE7B7] mt-0.5">
                      {gamification.averageAccuracy}%
                    </dd>
                  </div>
                </dl>
              </div>

              {/* 4 Lencana Pencapaian */}
              <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {gamification.badges.map((badge) => (
                  <div
                    key={badge.id}
                    title={badge.description}
                    className={`rounded-xl border p-3 transition-colors ${
                      badge.unlocked
                        ? 'bg-[#25B98A]/10 dark:bg-[#25B98A]/15 border-[#25B98A]/50'
                        : 'bg-[#F2F5FC] dark:bg-[#0B132B] border-[#D9E2F2] dark:border-[#263663] opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <Award
                        className={`w-4 h-4 ${
                          badge.unlocked
                            ? 'text-[#059669] dark:text-[#6EE7B7]'
                            : 'text-[#52607A] dark:text-[#9FB0D4]'
                        }`}
                      />
                      <span
                        className={`text-[10px] font-bold ${
                          badge.unlocked
                            ? 'text-[#059669] dark:text-[#6EE7B7]'
                            : 'text-[#52607A] dark:text-[#9FB0D4]'
                        }`}
                      >
                        {badge.unlocked ? 'Terbuka' : 'Terkunci'}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#172B59] dark:text-white leading-snug">
                      {badge.label}
                    </p>
                    <p className="text-[11px] text-[#52607A] dark:text-[#9FB0D4] mt-0.5 line-clamp-2">
                      {badge.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Featured Games Showcase (1 Spotlight + 2 Sekunder) */}
          {spotlightGame && (
            <section
              ref={featuredRef}
              id="featured-showcase"
              aria-label="Permainan unggulan"
              className="space-y-4 scroll-mt-24"
            >
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#172B59] dark:text-white">
                    Game Unggulan
                  </h2>
                  <p className="text-xs sm:text-sm text-[#52607A] dark:text-[#9FB0D4] mt-0.5">
                    Pilihan permainan paling digemari yang siap langsung dimainkan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('all')}
                  className="text-xs font-semibold text-[#3478F6] dark:text-[#93C5FD] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Lihat semua
                </button>
              </div>

              <div className="grid lg:grid-cols-12 gap-5 items-stretch">
                {/* Spotlight Utama */}
                <article className="group lg:col-span-7 relative rounded-2xl overflow-hidden bg-[#0F1E42] text-white border border-[#263663] min-h-[300px] sm:min-h-[340px] flex flex-col justify-end shadow-lg">
                  <ResilientImage
                    src={spotlightGame.thumbnail}
                    alt={`Sorotan ${spotlightGame.title}`}
                    fallbackLabel={spotlightGame.title}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#0B132B] via-[#0B132B]/55 to-[#0B132B]/15"
                    aria-hidden="true"
                  />

                  <button
                    type="button"
                    onClick={() => handleToggleFavorite(spotlightGame.id)}
                    aria-label={
                      playState.favorites.includes(spotlightGame.id)
                        ? `Hapus ${spotlightGame.title} dari favorit`
                        : `Tambahkan ${spotlightGame.title} ke favorit`
                    }
                    className={`absolute top-4 right-4 w-10 h-10 rounded-xl flex items-center justify-center backdrop-blur-md border transition-all cursor-pointer ${
                      playState.favorites.includes(spotlightGame.id)
                        ? 'bg-[#8157D9] border-[#A78BFA]/70 text-white'
                        : 'bg-[#0B132B]/55 border-white/25 text-white hover:bg-[#8157D9]'
                    }`}
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        playState.favorites.includes(spotlightGame.id) ? 'fill-current' : ''
                      }`}
                    />
                  </button>

                  <div className="relative p-6 sm:p-7 space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                      <span
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold ${
                          CATEGORY_META[spotlightGame.gameType].chipClass
                        }`}
                      >
                        {CATEGORY_META[spotlightGame.gameType].label}
                      </span>
                      <span className="text-[#BBD4FF] inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {spotlightGame.duration} mnt
                      </span>
                      <span className="text-[#BBD4FF] inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {spotlightGame.playerCountLabel}
                      </span>
                      {spotlightGame.accessType === 'premium' && (
                        <span className="text-[#C4B5FD] inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          Premium
                        </span>
                      )}
                    </div>

                    <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                      {spotlightGame.title}
                    </h3>
                    <p className="text-sm text-white/85 max-w-xl line-clamp-2 leading-relaxed">
                      {spotlightGame.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-2.5 pt-2">
                      <button
                        type="button"
                        onClick={() => startPlay(spotlightGame)}
                        className="inline-flex items-center gap-2 min-h-[42px] px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-xl shadow-lg shadow-[#3478F6]/30 transition-all cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        Mainkan Sekarang
                      </button>
                      <button
                        type="button"
                        onClick={() => openDetail(spotlightGame)}
                        className="min-h-[42px] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl backdrop-blur-sm transition-colors cursor-pointer"
                      >
                        Detail
                      </button>
                    </div>
                  </div>
                </article>

                {/* 2 Kartu Featured Sekunder */}
                <div className="lg:col-span-5 grid sm:grid-cols-2 lg:grid-cols-1 gap-5">
                  {secondaryFeatured.map((game) => {
                    const cat = CATEGORY_META[game.gameType];
                    const fav = playState.favorites.includes(game.id);
                    return (
                      <article
                        key={game.id}
                        className="group relative rounded-2xl overflow-hidden bg-[#0F1E42] text-white border border-[#263663] min-h-[160px] flex flex-col justify-end shadow-md"
                      >
                        <ResilientImage
                          src={game.thumbnail}
                          alt={`Unggulan ${game.title}`}
                          fallbackLabel={game.title}
                          className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div
                          className="absolute inset-0 bg-gradient-to-t from-[#0B132B] via-[#0B132B]/55 to-transparent"
                          aria-hidden="true"
                        />

                        <button
                          type="button"
                          onClick={() => handleToggleFavorite(game.id)}
                          aria-label={
                            fav
                              ? `Hapus ${game.title} dari favorit`
                              : `Tambahkan ${game.title} ke favorit`
                          }
                          className={`absolute top-3 right-3 w-8 h-8 rounded-lg flex items-center justify-center backdrop-blur-md border transition-all cursor-pointer ${
                            fav
                              ? 'bg-[#8157D9] border-[#A78BFA]/70 text-white'
                              : 'bg-[#0B132B]/55 border-white/20 text-white hover:bg-[#8157D9]'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${fav ? 'fill-current' : ''}`} />
                        </button>

                        <div className="relative p-4 flex items-end justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${cat.chipClass}`}
                            >
                              {cat.label}
                            </span>
                            <h3 className="text-base font-bold truncate">{game.title}</h3>
                            <p className="text-[11px] text-[#BBD4FF] font-mono tabular-nums">
                              {game.duration} mnt · {game.playerCountLabel}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openDetail(game)}
                              className="px-2.5 py-2 text-[11px] font-semibold text-white bg-white/15 hover:bg-white/25 rounded-lg backdrop-blur-sm cursor-pointer"
                            >
                              Detail
                            </button>
                            <button
                              type="button"
                              onClick={() => startPlay(game)}
                              className="inline-flex items-center gap-1 px-3 py-2 text-[11px] font-bold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-lg cursor-pointer"
                            >
                              <Play className="w-3 h-3 fill-current" />
                              Main
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* 6 Visual Category Cards / Icon Tiles */}
          <section aria-label="Kategori permainan" className="space-y-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-[#172B59] dark:text-white">
                Pilih Kategori Permainan
              </h2>
              <p className="text-xs sm:text-sm text-[#52607A] dark:text-[#9FB0D4] mt-0.5">
                Enam mekanisme interaktif berbeda dengan aksen warna khas untuk memudahkan penemuan.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {ALL_CATEGORIES.map((cat) => {
                const meta = CATEGORY_META[cat];
                const Icon = CATEGORY_ICONS[cat];
                const count = categoryCounts[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => jumpToCategory(cat)}
                    className={`group text-left bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-5 flex items-start gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:hover:shadow-black/35 cursor-pointer ${meta.tileGlowClass}`}
                  >
                    <span
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${meta.bgSoftClass} ${meta.textAccentClass}`}
                    >
                      <Icon className="w-6 h-6" strokeWidth={2.1} />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#172B59] dark:text-white">
                          {meta.label}
                        </h3>
                        <span
                          className={`font-mono tabular-nums text-[11px] font-bold ${meta.textAccentClass}`}
                        >
                          {count} game
                        </span>
                      </div>
                      <p className="text-xs text-[#52607A] dark:text-[#9FB0D4] leading-relaxed">
                        {meta.shortDesc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Populer Minggu Ini */}
          <section aria-label="Permainan populer" className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-[#172B59] dark:text-white">
                  Populer di Katalog
                </h2>
                <p className="text-xs sm:text-sm text-[#52607A] dark:text-[#9FB0D4] mt-0.5">
                  Akses cepat ke permainan dengan skor popularitas tertinggi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  handleResetFilters();
                  setTab('all');
                }}
                className="text-xs font-semibold text-[#3478F6] dark:text-[#93C5FD] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Jelajahi {visibleGames.length} game
              </button>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {popularPreviewGames.map((game) => (
                <PlayGameCard
                  key={game.id}
                  game={game}
                  effectiveStatus={getEffectiveGameStatus(
                    game.id,
                    game.status,
                    playState.statusOverrides
                  )}
                  isFavorite={playState.favorites.includes(game.id)}
                  onViewDetail={openDetail}
                  onPlay={startPlay}
                  onToggleFavorite={handleToggleFavorite}
                />
              ))}
            </div>
          </section>
        </div>
      )}

      {/* =========================== HISTORY VIEW =========================== */}
      {tab === 'history' && (
        <section className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl overflow-hidden shadow-sm tp-fade-in">
          <div className="px-6 py-4 border-b border-[#D9E2F2] dark:border-[#263663] flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <History className="w-4 h-4 text-[#3478F6] dark:text-[#93C5FD]" />
              <h2 className="text-base font-bold text-[#172B59] dark:text-white">
                Riwayat permainan ({playState.history.length})
              </h2>
            </div>
            {playState.history.length > 0 && (
              <button
                type="button"
                onClick={handleClearHistory}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52607A] dark:text-[#9FB0D4] hover:text-[#DC2626] dark:hover:text-[#FCA5A5] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus Riwayat
              </button>
            )}
          </div>

          {playState.history.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Clock className="w-9 h-9 text-[#3478F6]/65 dark:text-[#93C5FD]/65 mx-auto" />
              <p className="text-base font-bold text-[#172B59] dark:text-white">
                Belum ada riwayat permainan
              </p>
              <p className="text-sm text-[#52607A] dark:text-[#9FB0D4] max-w-md mx-auto">
                Selesaikan salah satu permainan di katalog untuk mencatat skor terakhir, akurasi, dan XP Simulasi Lokal di sini.
              </p>
              <button
                type="button"
                onClick={() => setTab('all')}
                className="min-h-[42px] px-5 py-2 text-sm font-bold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-xl cursor-pointer"
              >
                Jelajahi Katalog
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#D9E2F2] dark:border-[#263663] bg-[#F2F5FC] dark:bg-[#0B132B] text-xs font-semibold text-[#172B59] dark:text-[#CBD5F0]">
                    <th className="py-3 px-6">Permainan</th>
                    <th className="py-3 px-4">Kategori</th>
                    <th className="py-3 px-4">Tanggal</th>
                    <th className="py-3 px-4 text-right">Durasi</th>
                    <th className="py-3 px-4 text-right">Skor terakhir</th>
                    <th className="py-3 px-6 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D9E2F2] dark:divide-[#263663]">
                  {playState.history.map((entry) => {
                    const game = gameMap.get(entry.gameId);
                    const cat = CATEGORY_META[entry.gameType];
                    return (
                      <tr
                        key={entry.id}
                        className="hover:bg-[#F2F5FC] dark:hover:bg-[#1C2A52]/60 transition-colors"
                      >
                        <td className="py-3.5 px-6">
                          <p className="font-semibold text-[#172B59] dark:text-white">
                            {entry.gameTitle}
                          </p>
                          <p className="text-xs text-[#52607A] dark:text-[#9FB0D4] mt-0.5 line-clamp-1">
                            {entry.summaryText}
                          </p>
                        </td>
                        <td
                          className={`py-3.5 px-4 text-xs font-semibold whitespace-nowrap ${cat.textAccentClass}`}
                        >
                          {cat.label}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#52607A] dark:text-[#9FB0D4] whitespace-nowrap">
                          {formatIndonesianDate(entry.completedAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#52607A] dark:text-[#9FB0D4] whitespace-nowrap">
                          {formatDurationSeconds(entry.durationSpentSec)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <span className="font-mono tabular-nums font-bold text-[#3478F6] dark:text-[#93C5FD]">
                            {entry.score}/{entry.maxScore}
                          </span>
                          <span className="text-xs text-[#52607A] dark:text-[#9FB0D4] ml-1.5">
                            ({entry.accuracy}%)
                          </span>
                        </td>
                        <td className="py-3.5 px-6 text-right">
                          {game && (
                            <button
                              type="button"
                              onClick={() => startPlay(game)}
                              className="text-xs font-bold text-[#3478F6] dark:text-[#93C5FD] hover:underline cursor-pointer whitespace-nowrap"
                            >
                              Main Lagi
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* =========================== CATALOG VIEW =========================== */}
      {isCatalogTab && (
        <div ref={catalogRef} className="space-y-6 scroll-mt-24 tp-fade-in">
          {/* Search & Filter Panel */}
          <div className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-5 space-y-4 shadow-sm">
            <div className="relative">
              <Search className="w-4 h-4 text-[#52607A] dark:text-[#9FB0D4] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul permainan, topik, mata pelajaran, atau pembuat..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl text-[#1C2435] dark:text-white placeholder:text-[#52607A] dark:placeholder:text-[#9FB0D4]/75 focus:outline-none focus:ring-2 focus:ring-[#3478F6]/35 focus:border-[#3478F6] transition-colors"
              />
            </div>

            {/* Quick 6-category switcher dengan aksen warna unik */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCategoryFilter('semua')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                  categoryFilter === 'semua'
                    ? 'bg-[#172B59] dark:bg-[#3478F6] border-[#172B59] dark:border-[#3478F6] text-white'
                    : 'bg-[#F2F5FC] dark:bg-[#0B132B] border-[#D9E2F2] dark:border-[#263663] text-[#52607A] dark:text-[#CBD5F0] hover:border-[#3478F6]'
                }`}
              >
                Semua Kategori
              </button>
              {ALL_CATEGORIES.map((cat) => {
                const meta = CATEGORY_META[cat];
                const active = categoryFilter === cat;
                const Icon = CATEGORY_ICONS[cat];
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                      active
                        ? `${meta.chipClass} border-transparent shadow-sm`
                        : `bg-[#F2F5FC] dark:bg-[#0B132B] border-[#D9E2F2] dark:border-[#263663] text-[#52607A] dark:text-[#CBD5F0] ${meta.tileGlowClass}`
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {meta.label}
                  </button>
                );
              })}
            </div>

            {showAdvancedFilters && (
              <div className="space-y-4 pt-4 border-t border-[#D9E2F2] dark:border-[#263663]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#172B59] dark:text-white">
                    Jenjang pendidikan ({EDUCATION_LEVELS.length} jenjang)
                  </span>
                  <LevelFilterBar
                    value={levelFilter}
                    onChange={handleLevelChange}
                    ariaLabel="Filter jenjang TATA PLAY"
                  />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                  <div>
                    <label
                      htmlFor="pf-grade"
                      className="block text-[11px] font-semibold text-[#52607A] dark:text-[#9FB0D4] mb-1"
                    >
                      {levelFilter === 'paud_tk' ? 'Kelompok Belajar' : 'Kelas'}
                    </label>
                    <select
                      id="pf-grade"
                      value={gradeFilter}
                      onChange={(e) => setGradeFilter(e.target.value)}
                      className={selectClass}
                    >
                      <option value="semua">Semua Kelas</option>
                      {availableGrades.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="pf-subject"
                      className="block text-[11px] font-semibold text-[#52607A] dark:text-[#9FB0D4] mb-1"
                    >
                      Mata Pelajaran
                    </label>
                    <select
                      id="pf-subject"
                      value={subjectFilter}
                      onChange={(e) => setSubjectFilter(e.target.value)}
                      className={selectClass}
                    >
                      <option value="semua">Semua Mapel</option>
                      {availableSubjects.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="pf-duration"
                      className="block text-[11px] font-semibold text-[#52607A] dark:text-[#9FB0D4] mb-1"
                    >
                      Durasi
                    </label>
                    <select
                      id="pf-duration"
                      value={durationFilter}
                      onChange={(e) => setDurationFilter(e.target.value as PlayDurationFilter)}
                      className={selectClass}
                    >
                      <option value="semua">Semua Durasi</option>
                      <option value="singkat">≤ 10 menit</option>
                      <option value="sedang">11–15 menit</option>
                      <option value="panjang">&gt; 15 menit</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="pf-players"
                      className="block text-[11px] font-semibold text-[#52607A] dark:text-[#9FB0D4] mb-1"
                    >
                      Jumlah / Mode Pemain
                    </label>
                    <select
                      id="pf-players"
                      value={playerModeFilter}
                      onChange={(e) => setPlayerModeFilter(e.target.value as 'semua' | GameMode)}
                      className={selectClass}
                    >
                      <option value="semua">Semua Mode</option>
                      <option value="Mandiri">Mandiri</option>
                      <option value="Kelompok">Kelompok</option>
                      <option value="Kelas Langsung">Kelas Langsung</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="pf-access"
                      className="block text-[11px] font-semibold text-[#52607A] dark:text-[#9FB0D4] mb-1"
                    >
                      Akses
                    </label>
                    <select
                      id="pf-access"
                      value={accessFilter}
                      onChange={(e) => setAccessFilter(e.target.value as 'semua' | PlayAccessType)}
                      className={selectClass}
                    >
                      <option value="semua">Semua Akses</option>
                      <option value="free">Gratis</option>
                      <option value="premium">Terkunci (Paket)</option>
                    </select>
                  </div>
                </div>

                {activeFilterCount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs font-medium text-[#52607A] dark:text-[#9FB0D4]">
                      {activeFilterCount} filter aktif diterapkan
                    </span>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3478F6] dark:text-[#93C5FD] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Atur Ulang Semua Filter
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Daftar Hasil Permainan */}
          <div className="flex items-center justify-between text-xs text-[#52607A] dark:text-[#9FB0D4] px-1">
            <span className="tabular-nums">
              Menampilkan <strong className="text-[#172B59] dark:text-white">{filteredGames.length}</strong> permainan
            </span>
            {tab === 'favorites' && (
              <span className="inline-flex items-center gap-1 text-[#8157D9] dark:text-[#C4B5FD] font-semibold">
                <Heart className="w-3.5 h-3.5 fill-current" />
                Tersimpan di browser
              </span>
            )}
          </div>

          {filteredGames.length === 0 ? (
            <div className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-10 text-center space-y-3">
              <p className="text-base font-bold text-[#172B59] dark:text-white">
                {tab === 'favorites'
                  ? 'Belum ada permainan favorit yang cocok'
                  : 'Tidak ada permainan yang sesuai dengan filter'}
              </p>
              <p className="text-sm text-[#52607A] dark:text-[#9FB0D4] max-w-md mx-auto">
                {tab === 'favorites'
                  ? 'Klik ikon hati pada kartu permainan untuk menyimpannya di daftar favoritmu.'
                  : 'Coba longgarkan filter jenjang, kelas, mata pelajaran, durasi, atau kata kunci pencarian.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  handleResetFilters();
                  if (tab === 'favorites') setTab('all');
                }}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 text-sm font-semibold text-[#3478F6] dark:text-[#93C5FD] bg-[#E9EFFB] dark:bg-[#1C2A52] hover:bg-[#BBD4FF]/50 dark:hover:bg-[#263663] rounded-xl cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                {tab === 'favorites' ? 'Lihat Semua Game' : 'Atur Ulang Filter'}
              </button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredGames.map((game) => (
                <PlayGameCard
                  key={game.id}
                  game={game}
                  effectiveStatus={getEffectiveGameStatus(
                    game.id,
                    game.status,
                    playState.statusOverrides
                  )}
                  isFavorite={playState.favorites.includes(game.id)}
                  onViewDetail={openDetail}
                  onPlay={startPlay}
                  onToggleFavorite={handleToggleFavorite}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

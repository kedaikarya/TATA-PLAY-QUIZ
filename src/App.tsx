/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { CreateQuizStudio } from './components/create/CreateQuizStudio';
import { DashboardView } from './components/DashboardView';
import { AccountPlansView } from './components/ModuleShellViews';
import { TataPlayHub } from './components/play/TataPlayHub';
import { ThemeSwitcher } from './components/play/ThemeSwitcher';
import { Toast } from './components/Toast';
import { WorkspaceShell } from './components/WorkspaceShell';
import { useFirebaseAuth } from './contexts/FirebaseAuthContext';
import { BRAND_NAME, loadWorkspaceState, saveWorkspaceState } from './data/tataData';
import { OFFICIAL_TKA_QUIZZES } from './data/quizPacks';
import {
  deleteQuizFromCloud,
  fetchMyPlayHistory,
  fetchMyQuizAttempts,
  fetchQuizzesFromCloud,
  savePlayHistoryToCloud,
  saveQuizAttemptToCloud,
  saveQuizToCloud,
  toggleQuizPublishInCloud,
} from './services/firestoreSync';
import { PublicPlatformConfig } from './types/platform';
import { PlayHistoryEntry } from './types/play';
import { QuizAttemptRecord, TkaQuizPack } from './types/quiz';
import {
  AppRoute,
  EducationLevelFilter,
  LocalWorkspaceState,
} from './types/tata';
import { playFuturisticPlayIntro, unlockAudioContext } from './utils/playSound';
import { loadPlayState, savePlayState } from './utils/playStorage';
import {
  loadManagedOfficialQuizzes,
  loadQuizHistory,
  loadTeacherQuizzes,
  ManagedOfficialQuizzesState,
  saveManagedOfficialQuizzes,
  saveQuizAttempt,
  saveTeacherQuizzes,
} from './utils/quizStorage';
import {
  applyThemeToDocument,
  loadThemeMode,
  saveThemeMode,
  ThemeMode,
} from './utils/theme';

const DEFAULT_PUBLIC_CONFIG: PublicPlatformConfig = {
  freePlayMode: true,
  globalLynkUrl: '',
  gameOverrides: {},
  updatedAt: '',
};

function isAdminRouteActive(): boolean {
  if (typeof window === 'undefined') return false;
  const normalizedPath = window.location.pathname.replace(/\/+$/, '');
  const normalizedHash = window.location.hash.replace(/\/+$/, '');
  return normalizedPath === '/admin' || normalizedHash === '#/admin';
}

export default function App() {
  const { authReady, user, planTier, signInWithGoogle } = useFirebaseAuth();

  const [initialAdminVisit] = useState<boolean>(() => isAdminRouteActive());
  const [adminSession, setAdminSession] = useState<{ token: string; username: string } | null>(
    null
  );
  const [state, setState] = useState<LocalWorkspaceState>(() => {
    const loaded = loadWorkspaceState();
    return isAdminRouteActive() ? { ...loaded, activeRoute: 'login' } : loaded;
  });
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [playMuted, setPlayMuted] = useState<boolean>(() => loadPlayState().muted);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [publicConfig, setPublicConfig] = useState<PublicPlatformConfig>(DEFAULT_PUBLIC_CONFIG);
  const [teacherQuizzes, setTeacherQuizzes] = useState<TkaQuizPack[]>(() =>
    loadTeacherQuizzes()
  );
  const [managedOfficialState, setManagedOfficialState] = useState<ManagedOfficialQuizzesState>(
    () => loadManagedOfficialQuizzes()
  );
  const [quizHistory, setQuizHistory] = useState<QuizAttemptRecord[]>(() =>
    loadQuizHistory()
  );
  const [cloudPlayHistory, setCloudPlayHistory] = useState<PlayHistoryEntry[]>([]);
  const [pendingEditQuiz, setPendingEditQuiz] = useState<TkaQuizPack | null>(null);

  const officialQuizIds = useMemo(
    () => new Set(OFFICIAL_TKA_QUIZZES.map((q) => q.id)),
    []
  );

  const effectiveOfficialQuizzes = useMemo(
    () =>
      OFFICIAL_TKA_QUIZZES.filter(
        (pack) => !managedOfficialState.deletedIds.includes(pack.id)
      ).map((pack) => managedOfficialState.overrides[pack.id] ?? pack),
    [managedOfficialState]
  );

  const isFirebaseAdmin = Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === 'kedaikaryacollection@gmail.com'
  );
  const isAdminUser = Boolean(adminSession) || isFirebaseAdmin;

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  const refreshPublicConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/public-config');
      if (!res.ok) return;
      const cfg = (await res.json()) as PublicPlatformConfig;
      setPublicConfig(cfg);
    } catch {
      // Gunakan konfigurasi default jika jaringan sibuk
    }
  }, []);

  useEffect(() => {
    const handleRouteChange = () => {
      if (isAdminRouteActive()) {
        setState((prev) => ({ ...prev, activeRoute: 'login' }));
      }
    };
    window.addEventListener('popstate', handleRouteChange);
    window.addEventListener('hashchange', handleRouteChange);
    return () => {
      window.removeEventListener('popstate', handleRouteChange);
      window.removeEventListener('hashchange', handleRouteChange);
    };
  }, []);

  useEffect(() => {
    void refreshPublicConfig();
  }, [refreshPublicConfig]);

  useEffect(() => {
    saveWorkspaceState(state);
  }, [state]);

  useEffect(() => {
    saveTeacherQuizzes(teacherQuizzes);
  }, [teacherQuizzes]);

  useEffect(() => {
    saveManagedOfficialQuizzes(managedOfficialState);
  }, [managedOfficialState]);

  useEffect(() => {
    saveThemeMode(themeMode);
  }, [themeMode]);

  useEffect(() => {
    document.title = BRAND_NAME;
  }, [state.activeRoute]);

  // Sinkronisasi data dari Firestore saat auth siap / user login
  useEffect(() => {
    if (!authReady) return;
    let active = true;

    const syncFromCloud = async () => {
      try {
        const cloudQuizzes = await fetchQuizzesFromCloud(user?.uid ?? null, isFirebaseAdmin);
        if (!active) return;
        setTeacherQuizzes((local) => {
          const map = new Map<string, TkaQuizPack>();
          cloudQuizzes.forEach((q) => map.set(q.id, q));
          local.forEach((q) => {
            if (!map.has(q.id)) map.set(q.id, q);
          });
          return Array.from(map.values());
        });

        if (user) {
          const [attempts, playRuns] = await Promise.all([
            fetchMyQuizAttempts(user.uid),
            fetchMyPlayHistory(user.uid),
          ]);
          if (!active) return;
          setQuizHistory((local) => {
            const map = new Map<string, QuizAttemptRecord>();
            attempts.forEach((a) => map.set(a.id, a));
            local.forEach((a) => {
              if (!map.has(a.id)) map.set(a.id, a);
            });
            return Array.from(map.values()).sort(
              (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
            );
          });
          setCloudPlayHistory(playRuns);
        } else {
          setCloudPlayHistory([]);
        }
      } catch {
        // Tetap aman pada mode lokal bila koneksi Firestore terkendala
      }
    };

    void syncFromCloud();
    return () => {
      active = false;
    };
  }, [authReady, isFirebaseAdmin, user]);

  useEffect(() => {
    if (state.activeRoute !== 'play' && state.activeRoute !== 'quiz') {
      document.documentElement.classList.remove('dark');
      document.documentElement.dataset.theme = 'light';
      return;
    }

    applyThemeToDocument(themeMode);

    if (themeMode !== 'system' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => applyThemeToDocument('system');
    media.addEventListener('change', handleMediaChange);
    return () => media.removeEventListener('change', handleMediaChange);
  }, [state.activeRoute, themeMode]);

  const handleThemeChange = useCallback(
    (mode: ThemeMode) => {
      setThemeMode(mode);
      const label = mode === 'dark' ? 'Dark' : mode === 'light' ? 'Light' : 'System';
      showToast(`Tema Play diubah ke mode ${label}.`);
    },
    [showToast]
  );

  const handleTogglePlayMute = useCallback(() => {
    const next = !playMuted;
    const current = loadPlayState();
    savePlayState({ ...current, muted: next });
    setPlayMuted(next);
    if (!next) {
      unlockAudioContext();
      void playFuturisticPlayIntro(false);
      showToast('Audio futuristik Play diaktifkan.');
    } else {
      showToast('Audio Play dibisukan.');
    }
  }, [playMuted, showToast]);

  const handleNavigate = useCallback((route: AppRoute) => {
    setState((prev) => ({
      ...prev,
      activeRoute: route === 'beranda' ? 'dasbor' : route,
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleLevelFilterChange = useCallback((level: EducationLevelFilter) => {
    setState((prev) => ({ ...prev, selectedLevelFilter: level }));
  }, []);

  const handleSaveQuiz = useCallback(
    (quiz: TkaQuizPack) => {
      if (officialQuizIds.has(quiz.id)) {
        const updatedOfficial: TkaQuizPack = {
          ...quiz,
          sourceType: 'official_tka',
        };
        setManagedOfficialState((prev) => ({
          ...prev,
          overrides: {
            ...prev.overrides,
            [updatedOfficial.id]: updatedOfficial,
          },
          deletedIds: prev.deletedIds.filter((id) => id !== updatedOfficial.id),
        }));
        setPendingEditQuiz(null);
        return;
      }

      const enriched: TkaQuizPack = {
        ...quiz,
        ownerId: quiz.ownerId ?? user?.uid,
        creatorName: quiz.creatorName || user?.displayName || (isAdminUser ? 'Admin TATA PLAY' : 'Guru'),
      };
      setTeacherQuizzes((prev) => {
        const exists = prev.some((q) => q.id === enriched.id);
        return exists ? prev.map((q) => (q.id === enriched.id ? enriched : q)) : [enriched, ...prev];
      });
      setPendingEditQuiz(null);
      if (user) {
        const targetOwnerId = enriched.ownerId || user.uid;
        void saveQuizToCloud(
          enriched,
          targetOwnerId,
          enriched.creatorName || user.displayName || user.email || 'Guru'
        ).catch(() =>
          showToast('Quiz tersimpan lokal, namun gagal sinkron ke cloud (periksa izin akun).')
        );
      } else if (isAdminUser) {
        showToast('Perubahan disimpan secara lokal. Masuk Google admin untuk sinkron ke cloud.');
      }
    },
    [isAdminUser, officialQuizIds, showToast, user]
  );

  const handleDeleteQuiz = useCallback(
    (id: string) => {
      if (officialQuizIds.has(id)) {
        setManagedOfficialState((prev) => ({
          ...prev,
          deletedIds: prev.deletedIds.includes(id) ? prev.deletedIds : [...prev.deletedIds, id],
        }));
        if (pendingEditQuiz?.id === id) {
          setPendingEditQuiz(null);
        }
        showToast('Quiz Fokus bawaan dihapus dari tampilan.');
        return;
      }

      setTeacherQuizzes((prev) => prev.filter((q) => q.id !== id));
      if (pendingEditQuiz?.id === id) {
        setPendingEditQuiz(null);
      }
      if (user) {
        void deleteQuizFromCloud(id).catch(() =>
          showToast('Quiz dihapus lokal, namun gagal menghapus dari cloud (perlu izin pemilik/admin).')
        );
      }
      showToast('Quiz Fokus dihapus.');
    },
    [officialQuizIds, pendingEditQuiz?.id, showToast, user]
  );

  const handleRestoreOfficialQuizzes = useCallback(() => {
    setManagedOfficialState((prev) => ({ ...prev, deletedIds: [] }));
    showToast('Semua Quiz Fokus bawaan (TKA, Formatif, Sumatif) dipulihkan.');
  }, [showToast]);

  const handleStartEditQuiz = useCallback(
    (quiz: TkaQuizPack) => {
      setPendingEditQuiz(quiz);
      setState((prev) => ({ ...prev, activeRoute: 'create' }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleTogglePublishQuiz = useCallback(
    (id: string) => {
      if (officialQuizIds.has(id)) {
        const base = OFFICIAL_TKA_QUIZZES.find((q) => q.id === id);
        if (!base) return;
        setManagedOfficialState((prev) => {
          const current = prev.overrides[id] ?? base;
          return {
            ...prev,
            overrides: {
              ...prev.overrides,
              [id]: { ...current, isPublished: !current.isPublished },
            },
          };
        });
        showToast('Status publikasi quiz bawaan diperbarui.');
        return;
      }

      setTeacherQuizzes((prev) =>
        prev.map((q) => {
          if (q.id !== id) return q;
          const nextPublished = !q.isPublished;
          if (user) {
            void toggleQuizPublishInCloud(id, nextPublished).catch(() =>
              showToast('Status berubah lokal, namun gagal sinkron ke cloud.')
            );
          }
          return { ...q, isPublished: nextPublished };
        })
      );
      showToast('Status publikasi quiz diperbarui.');
    },
    [officialQuizIds, showToast, user]
  );

  const handleRecordQuizAttempt = useCallback(
    (attempt: QuizAttemptRecord) => {
      const next = saveQuizAttempt(attempt);
      setQuizHistory(next);
      if (user) {
        void saveQuizAttemptToCloud(attempt, user.uid).catch(() => undefined);
      }
    },
    [user]
  );

  const handleRecordCloudPlayEntry = useCallback(
    (entry: PlayHistoryEntry) => {
      if (!user) return;
      setCloudPlayHistory((prev) => [entry, ...prev]);
      void savePlayHistoryToCloud(entry, user.uid).catch(() => undefined);
    },
    [user]
  );

  const handleQuickGoogleSignIn = useCallback(() => {
    void signInWithGoogle('guru').then((res) => {
      if (res.ok) showToast('Berhasil masuk dengan akun Google.');
      else if (res.error) showToast(res.error);
    });
  }, [showToast, signInWithGoogle]);

  const mergedPlayHistory = useMemo(() => {
    const localHistory = state.activeRoute === 'dasbor' ? loadPlayState().history : [];
    const map = new Map<string, PlayHistoryEntry>();
    cloudPlayHistory.forEach((h) => map.set(h.id, h));
    localHistory.forEach((h) => {
      if (!map.has(h.id)) map.set(h.id, h);
    });
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
    );
  }, [cloudPlayHistory, state.activeRoute]);

  return (
    <>
      <WorkspaceShell
        activeRoute={state.activeRoute}
        userEmail={user?.email}
        planTier={planTier}
        onNavigate={handleNavigate}
        headerExtras={
          state.activeRoute === 'play' || state.activeRoute === 'quiz' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlayMute}
                aria-pressed={!playMuted}
                title={playMuted ? 'Aktifkan audio Play' : 'Bisukan audio Play'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  playMuted
                    ? 'bg-[#E9EFFB] dark:bg-[#1C2A52] border-[#D9E2F2] dark:border-[#263663] text-[#52607A] dark:text-[#9FB0D4]'
                    : 'bg-[#E9EFFB] dark:bg-[#1C2A52] border-[#3478F6]/40 dark:border-[#3478F6]/60 text-[#3478F6] dark:text-[#93C5FD]'
                }`}
              >
                {playMuted ? (
                  <VolumeX className="w-3.5 h-3.5" strokeWidth={2} />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" strokeWidth={2} />
                )}
                <span className="hidden sm:inline">
                  {playMuted ? 'Audio Off' : 'Audio On'}
                </span>
              </button>
              <ThemeSwitcher mode={themeMode} onChange={handleThemeChange} />
            </div>
          ) : undefined
        }
      >
        {state.activeRoute === 'dasbor' && (
          <DashboardView
            levelFilter={state.selectedLevelFilter}
            teacherQuizzes={teacherQuizzes}
            officialQuizzes={effectiveOfficialQuizzes}
            quizHistory={quizHistory}
            playHistory={mergedPlayHistory}
            onLevelFilterChange={handleLevelFilterChange}
            onNavigate={handleNavigate}
            onToast={showToast}
          />
        )}
        {(state.activeRoute === 'play' || state.activeRoute === 'quiz') && (
          <TataPlayHub
            onToast={showToast}
            publicConfig={publicConfig}
            onRecordCloudPlayEntry={handleRecordCloudPlayEntry}
            teacherQuizzes={teacherQuizzes}
            officialQuizzes={effectiveOfficialQuizzes}
            quizHistory={quizHistory}
            onRecordQuizAttempt={handleRecordQuizAttempt}
            onClearQuizHistory={() => setQuizHistory([])}
            onNavigate={handleNavigate}
            initialCategory={state.activeRoute === 'quiz' ? 'quiz' : 'semua'}
            initialQuizMode="fokus"
            muted={playMuted}
            onToggleMute={handleTogglePlayMute}
            isAdmin={isAdminUser}
            onEditQuiz={handleStartEditQuiz}
            onDeleteQuiz={handleDeleteQuiz}
            onTogglePublishQuiz={handleTogglePublishQuiz}
          />
        )}
        {state.activeRoute === 'create' && (
          <CreateQuizStudio
            teacherQuizzes={teacherQuizzes}
            userEmail={user?.email}
            planTier={planTier}
            onSignInGoogle={handleQuickGoogleSignIn}
            onSaveQuiz={handleSaveQuiz}
            onDeleteQuiz={handleDeleteQuiz}
            onTogglePublish={handleTogglePublishQuiz}
            onNavigate={handleNavigate}
            onToast={showToast}
            quizToEdit={pendingEditQuiz}
            onCancelEdit={() => setPendingEditQuiz(null)}
            isAdmin={isAdminUser}
          />
        )}
        {(state.activeRoute === 'login' || state.activeRoute === 'akun') && (
          <AccountPlansView
            section={state.activeRoute}
            publicConfig={publicConfig}
            initialLoginMode={initialAdminVisit ? 'password' : 'google'}
            adminToken={adminSession?.token ?? null}
            adminUsername={adminSession?.username ?? 'admin'}
            onAdminSessionChange={setAdminSession}
            onRefreshPublicConfig={refreshPublicConfig}
            onNavigate={handleNavigate}
            onToast={showToast}
            teacherQuizzes={teacherQuizzes}
            officialQuizzes={effectiveOfficialQuizzes}
            deletedOfficialQuizCount={managedOfficialState.deletedIds.length}
            onRestoreOfficialQuizzes={handleRestoreOfficialQuizzes}
            onEditQuiz={handleStartEditQuiz}
            onDeleteQuiz={handleDeleteQuiz}
            onTogglePublishQuiz={handleTogglePublishQuiz}
          />
        )}
      </WorkspaceShell>
      <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
    </>
  );
}

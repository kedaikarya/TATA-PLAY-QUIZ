/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CreateQuizStudio } from './components/create/CreateQuizStudio';
import { DashboardView } from './components/DashboardView';
import { LandingPage } from './components/LandingPage';
import { AccountPlansView } from './components/ModuleShellViews';
import { TataPlayHub } from './components/play/TataPlayHub';
import { ThemeSwitcher } from './components/play/ThemeSwitcher';
import { TataQuizHub } from './components/quiz/TataQuizHub';
import { Toast } from './components/Toast';
import { WorkspaceShell } from './components/WorkspaceShell';
import { useFirebaseAuth } from './contexts/FirebaseAuthContext';
import { BRAND_NAME, loadWorkspaceState, saveWorkspaceState } from './data/tataData';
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
import { loadPlayState } from './utils/playStorage';
import {
  loadQuizHistory,
  loadTeacherQuizzes,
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
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [publicConfig, setPublicConfig] = useState<PublicPlatformConfig>(DEFAULT_PUBLIC_CONFIG);
  const [teacherQuizzes, setTeacherQuizzes] = useState<TkaQuizPack[]>(() =>
    loadTeacherQuizzes()
  );
  const [quizHistory, setQuizHistory] = useState<QuizAttemptRecord[]>(() =>
    loadQuizHistory()
  );
  const [cloudPlayHistory, setCloudPlayHistory] = useState<PlayHistoryEntry[]>([]);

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
        const cloudQuizzes = await fetchQuizzesFromCloud(user?.uid ?? null);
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
  }, [authReady, user]);

  useEffect(() => {
    if (state.activeRoute !== 'play') {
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

  const handleNavigate = useCallback((route: AppRoute) => {
    setState((prev) => ({
      ...prev,
      activeRoute: route,
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleLevelFilterChange = useCallback((level: EducationLevelFilter) => {
    setState((prev) => ({ ...prev, selectedLevelFilter: level }));
  }, []);

  const handleSaveQuiz = useCallback(
    (quiz: TkaQuizPack) => {
      const enriched: TkaQuizPack = {
        ...quiz,
        ownerId: user?.uid ?? quiz.ownerId,
        creatorName: user?.displayName || quiz.creatorName,
      };
      setTeacherQuizzes((prev) => {
        const exists = prev.some((q) => q.id === enriched.id);
        return exists ? prev.map((q) => (q.id === enriched.id ? enriched : q)) : [enriched, ...prev];
      });
      if (user) {
        void saveQuizToCloud(enriched, user.uid, user.displayName || user.email || 'Guru').catch(
          () => showToast('Quiz tersimpan lokal, namun gagal sinkron ke cloud.')
        );
      }
    },
    [showToast, user]
  );

  const handleDeleteQuiz = useCallback(
    (id: string) => {
      setTeacherQuizzes((prev) => prev.filter((q) => q.id !== id));
      if (user) {
        void deleteQuizFromCloud(id).catch(() => undefined);
      }
      showToast('Quiz dihapus.');
    },
    [showToast, user]
  );

  const handleTogglePublishQuiz = useCallback(
    (id: string) => {
      setTeacherQuizzes((prev) =>
        prev.map((q) => {
          if (q.id !== id) return q;
          const nextPublished = !q.isPublished;
          if (user) {
            void toggleQuizPublishInCloud(id, nextPublished).catch(() => undefined);
          }
          return { ...q, isPublished: nextPublished };
        })
      );
      showToast('Status publikasi quiz diperbarui.');
    },
    [showToast, user]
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

  if (state.activeRoute === 'beranda') {
    return (
      <>
        <LandingPage onNavigate={handleNavigate} />
        <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
      </>
    );
  }

  return (
    <>
      <WorkspaceShell
        activeRoute={state.activeRoute}
        userEmail={user?.email}
        planTier={planTier}
        onNavigate={handleNavigate}
        headerExtras={
          state.activeRoute === 'play' ? (
            <ThemeSwitcher mode={themeMode} onChange={handleThemeChange} />
          ) : undefined
        }
      >
        {state.activeRoute === 'dasbor' && (
          <DashboardView
            levelFilter={state.selectedLevelFilter}
            teacherQuizzes={teacherQuizzes}
            quizHistory={quizHistory}
            playHistory={mergedPlayHistory}
            onLevelFilterChange={handleLevelFilterChange}
            onNavigate={handleNavigate}
            onToast={showToast}
          />
        )}
        {state.activeRoute === 'play' && (
          <TataPlayHub
            onToast={showToast}
            publicConfig={publicConfig}
            onRecordCloudPlayEntry={handleRecordCloudPlayEntry}
          />
        )}
        {state.activeRoute === 'quiz' && (
          <TataQuizHub
            teacherQuizzes={teacherQuizzes}
            quizHistory={quizHistory}
            onRecordAttempt={handleRecordQuizAttempt}
            onClearHistory={() => setQuizHistory([])}
            onNavigate={handleNavigate}
            onToast={showToast}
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
          />
        )}
      </WorkspaceShell>
      <Toast message={toastMessage} onDismiss={() => setToastMessage(null)} />
    </>
  );
}

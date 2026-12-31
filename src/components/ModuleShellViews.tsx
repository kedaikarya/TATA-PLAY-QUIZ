import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Code2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  Pencil,
  RefreshCw,
  Save,
  Settings2,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { getEducationLevelLabel } from '../data/educationLevels';
import { TATA_PLAY_GAMES } from '../data/playGames';
import {
  BRAND_NAME,
  loadLynkStoreUrl,
  normalizeLynkUrl,
  SUBSCRIPTION_TIERS,
} from '../data/tataData';
import { useFirebaseAuth } from '../contexts/FirebaseAuthContext';
import {
  AdminAuthStatus,
  AdminDashboardData,
  GameCatalogOverride,
  PlanTier,
  PublicPlatformConfig,
} from '../types/platform';
import { QUIZ_ASSESSMENT_LABELS, TkaQuizPack } from '../types/quiz';
import { AppRoute } from '../types/tata';

interface AccountPlansViewProps {
  section: 'login' | 'akun';
  publicConfig: PublicPlatformConfig;
  initialLoginMode?: 'google' | 'password';
  adminToken: string | null;
  adminUsername: string;
  onAdminSessionChange: (session: { token: string; username: string } | null) => void;
  onRefreshPublicConfig: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
  onToast: (message: string) => void;
  teacherQuizzes?: TkaQuizPack[];
  officialQuizzes?: TkaQuizPack[];
  deletedOfficialQuizCount?: number;
  onRestoreOfficialQuizzes?: () => void;
  onEditQuiz?: (quiz: TkaQuizPack) => void;
  onDeleteQuiz?: (id: string) => void;
  onTogglePublishQuiz?: (id: string) => void;
}

type AuthFlowStep = 'choose' | 'email_form' | 'admin_form';
type EmailAuthTab = 'register' | 'signin';
type AdminPanelTab = 'catalog' | 'quizzes' | 'teachers' | 'credentials';

function GoogleLogoSvg() {
  return (
    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.21-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.02c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.27v3.12A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.26A7.2 7.2 0 0 1 4.9 12c0-.78.14-1.54.38-2.26V6.62H1.27A12 12 0 0 0 0 12c0 1.93.46 3.76 1.27 5.38l4.01-3.12Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.78c1.76 0 3.34.61 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.12C6.23 6.89 8.88 4.78 12 4.78Z"
      />
    </svg>
  );
}

export function AccountPlansView({
  section,
  publicConfig,
  initialLoginMode = 'google',
  adminToken,
  adminUsername,
  onAdminSessionChange,
  onRefreshPublicConfig,
  onNavigate,
  onToast,
  teacherQuizzes = [],
  officialQuizzes = [],
  deletedOfficialQuizCount = 0,
  onRestoreOfficialQuizzes,
  onEditQuiz,
  onDeleteQuiz,
  onTogglePublishQuiz,
}: AccountPlansViewProps) {
  const {
    authReady,
    user,
    planTier,
    authBusy,
    signInWithGoogle,
    registerWithEmail,
    signInWithEmail,
    resendVerificationEmail,
    reloadUserStatus,
    signOutGoogle,
    refreshEntitlement,
  } = useFirebaseAuth();

  const [authStep, setAuthStep] = useState<AuthFlowStep>(
    initialLoginMode === 'password' ? 'admin_form' : 'choose'
  );
  const [identifierInput, setIdentifierInput] = useState(
    initialLoginMode === 'password' ? 'admin' : ''
  );
  const [emailAuthTab, setEmailAuthTab] = useState<EmailAuthTab>('register');
  const [emailFullName, setEmailFullName] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [showEmailPass, setShowEmailPass] = useState(false);

  // Status bootstrap server (token sesi Admin disimpan di App state, bukan localStorage)
  const [adminStatus, setAdminStatus] = useState<AdminAuthStatus>({
    configured: true,
    envOverrideActive: false,
  });
  const [statusLoaded, setStatusLoaded] = useState(false);
  const [adminEnvLocked, setAdminEnvLocked] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminPanelTab>('catalog');

  // Form login biasa / aktivasi pertama (Admin)
  const [loginUsername, setLoginUsername] = useState('admin');
  const [loginPassword, setLoginPassword] = useState('');
  const [confirmBootstrapPass, setConfirmBootstrapPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Draft pengelolaan Admin
  const [draftFreePlayMode, setDraftFreePlayMode] = useState<boolean>(publicConfig.freePlayMode);
  const [draftGlobalLynkUrl, setDraftGlobalLynkUrl] = useState<string>(publicConfig.globalLynkUrl);
  const [draftOverrides, setDraftOverrides] = useState<Record<string, GameCatalogOverride>>(
    publicConfig.gameOverrides
  );
  const [draftTeachers, setDraftTeachers] = useState<Record<string, PlanTier>>({});
  const [newTeacherEmail, setNewTeacherEmail] = useState('');
  const [newTeacherTier, setNewTeacherTier] = useState<PlanTier>('guru_pro');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [quizSearch, setQuizSearch] = useState('');
  const [quizTypeFilter, setQuizTypeFilter] = useState<'semua' | 'tka' | 'formatif' | 'sumatif'>(
    'semua'
  );
  const [confirmDeleteQuizId, setConfirmDeleteQuizId] = useState<string | null>(null);

  // Form ubah username & password
  const [credCurrentPass, setCredCurrentPass] = useState('');
  const [credNewUsername, setCredNewUsername] = useState('');
  const [credNewPassword, setCredNewPassword] = useState('');
  const [credConfirmPassword, setCredConfirmPassword] = useState('');

  const effectiveGlobalLynkUrl =
    normalizeLynkUrl(publicConfig.globalLynkUrl) ?? normalizeLynkUrl(loadLynkStoreUrl());

  const loadAdminStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/status');
      if (!res.ok) return;
      const data = (await res.json()) as AdminAuthStatus;
      setAdminStatus(data);
    } catch {
      // Abaikan jika server sedang restart
    } finally {
      setStatusLoaded(true);
    }
  }, []);

  const loadAdminDashboard = useCallback(
    async (token: string) => {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        onAdminSessionChange(null);
        onToast('Sesi pengelola berakhir. Silakan masuk kembali.');
        return;
      }
      if (!res.ok) return;
      const payload = (await res.json()) as AdminDashboardData;
      onAdminSessionChange({ token, username: payload.username });
      setAdminEnvLocked(payload.envOverrideActive);
      setDraftFreePlayMode(payload.config.freePlayMode);
      setDraftGlobalLynkUrl(payload.config.globalLynkUrl);
      setDraftOverrides(payload.config.gameOverrides);
      setDraftTeachers(payload.config.teacherEntitlements);
      setCredNewUsername(payload.username);
    },
    [onAdminSessionChange, onToast]
  );

  useEffect(() => {
    void loadAdminStatus();
  }, [loadAdminStatus]);

  useEffect(() => {
    if (adminToken && section === 'login') {
      void loadAdminDashboard(adminToken);
    }
  }, [adminToken, loadAdminDashboard, section]);

  useEffect(() => {
    if (initialLoginMode === 'password') {
      setAuthStep('admin_form');
      setLoginUsername('admin');
    }
  }, [initialLoginMode]);

  useEffect(() => {
    if (!adminToken) {
      setDraftFreePlayMode(publicConfig.freePlayMode);
      setDraftGlobalLynkUrl(publicConfig.globalLynkUrl);
      setDraftOverrides(publicConfig.gameOverrides);
    }
  }, [adminToken, publicConfig]);

  const handleGoogleLogin = async () => {
    const res = await signInWithGoogle('guru');
    if (res.ok) {
      onToast('Berhasil masuk dengan akun Google.');
    } else if (res.error) {
      onToast(res.error);
    }
  };

  const handleIdentifierContinue = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = identifierInput.trim();
    if (!cleaned) {
      onToast('Masukkan alamat email atau username terlebih dahulu.');
      return;
    }

    if (cleaned.includes('@')) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) {
        onToast('Format email belum valid. Periksa kembali alamat email Anda.');
        return;
      }
      setEmailAuthTab('register');
      setEmailPassword('');
      setAuthStep('email_form');
      return;
    }

    setLoginUsername(cleaned);
    setLoginPassword('');
    setConfirmBootstrapPass('');
    setAuthStep('admin_form');
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedEmail = identifierInput.trim().toLowerCase();
    if (emailAuthTab === 'register') {
      const res = await registerWithEmail(cleanedEmail, emailPassword, emailFullName, 'guru');
      if (res.ok) {
        setEmailPassword('');
        onToast(
          res.needsVerification
            ? 'Pendaftaran berhasil! Cek kotak masuk email Anda untuk tautan verifikasi.'
            : 'Pendaftaran berhasil dan akun sudah aktif.'
        );
      } else if (res.error) {
        onToast(res.error);
      }
      return;
    }

    const res = await signInWithEmail(cleanedEmail, emailPassword, 'guru');
    if (res.ok) {
      setEmailPassword('');
      onToast(
        res.needsVerification
          ? 'Berhasil masuk. Silakan verifikasi email Anda agar sinkronisasi cloud aktif.'
          : 'Berhasil masuk menggunakan email.'
      );
    } else if (res.error) {
      onToast(res.error);
    }
  };

  const handleGoogleLogout = async () => {
    await signOutGoogle();
    setAuthStep('choose');
    onToast('Anda telah keluar dari akun.');
  };

  const handleAdminBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginPassword !== confirmBootstrapPass) {
      onToast('Konfirmasi password tidak sama dengan password yang dimasukkan.');
      return;
    }
    setAdminBusy(true);
    try {
      const res = await fetch('/api/admin/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        username?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        onToast(data.error || 'Gagal mengaktifkan akun Admin.');
        return;
      }
      onAdminSessionChange({
        token: data.token,
        username: data.username || loginUsername.trim(),
      });
      setAdminStatus({ configured: true, envOverrideActive: false });
      setLoginPassword('');
      setConfirmBootstrapPass('');
      await loadAdminDashboard(data.token);
      onToast('Akun Admin berhasil diaktifkan dan masuk.');
    } catch {
      onToast('Tidak dapat terhubung ke server.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        username?: string;
        envOverrideActive?: boolean;
        error?: string;
      };
      if (!res.ok || !data.token) {
        onToast(data.error || 'Username atau password tidak sesuai.');
        return;
      }
      onAdminSessionChange({
        token: data.token,
        username: data.username || loginUsername.trim(),
      });
      setAdminEnvLocked(Boolean(data.envOverrideActive));
      setLoginPassword('');
      await loadAdminDashboard(data.token);
      onToast(`Masuk sebagai Admin (@${data.username}).`);
    } catch {
      onToast('Gagal menghubungi server.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleAdminLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' }).catch(() => undefined);
    onAdminSessionChange(null);
    setCredCurrentPass('');
    setCredNewPassword('');
    setCredConfirmPassword('');
    onToast('Anda telah keluar dari sesi Admin.');
  };

  const handleSaveCatalogConfig = async (
    nextTeachersOverride?: Record<string, PlanTier>
  ) => {
    if (!adminToken) return;
    setAdminBusy(true);
    try {
      const res = await fetch('/api/admin/config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          freePlayMode: draftFreePlayMode,
          globalLynkUrl: draftGlobalLynkUrl,
          gameOverrides: draftOverrides,
          teacherEntitlements: nextTeachersOverride ?? draftTeachers,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onToast(data.error || 'Gagal menyimpan konfigurasi.');
        return;
      }
      await onRefreshPublicConfig();
      await refreshEntitlement();
      onToast('Pengaturan katalog, Lynk.id, dan paket guru disimpan.');
    } catch {
      onToast('Gagal menghubungi server saat menyimpan pengaturan.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleAddTeacherEntitlement = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedEmail = newTeacherEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanedEmail)) {
      onToast('Masukkan alamat email Google guru yang valid.');
      return;
    }
    const nextMap: Record<string, PlanTier> = {
      ...draftTeachers,
      [cleanedEmail]: newTeacherTier,
    };
    setDraftTeachers(nextMap);
    setNewTeacherEmail('');
    await handleSaveCatalogConfig(nextMap);
  };

  const handleToggleTeacherTier = async (email: string) => {
    const current = draftTeachers[email] ?? 'free';
    const nextMap: Record<string, PlanTier> = {
      ...draftTeachers,
      [email]: current === 'guru_pro' ? 'free' : 'guru_pro',
    };
    setDraftTeachers(nextMap);
    await handleSaveCatalogConfig(nextMap);
  };

  const handleRemoveTeacher = async (email: string) => {
    const nextMap = { ...draftTeachers };
    delete nextMap[email];
    setDraftTeachers(nextMap);
    await handleSaveCatalogConfig(nextMap);
  };

  const handleUpdateCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    if (credNewPassword && credNewPassword !== credConfirmPassword) {
      onToast('Konfirmasi password baru tidak sama.');
      return;
    }
    setAdminBusy(true);
    try {
      const res = await fetch('/api/admin/credentials', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          currentPassword: credCurrentPass,
          newUsername: credNewUsername.trim(),
          newPassword: credNewPassword,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        username?: string;
        error?: string;
      };
      if (!res.ok || !data.token) {
        onToast(data.error || 'Gagal memperbarui username atau password.');
        return;
      }
      onAdminSessionChange({
        token: data.token,
        username: data.username || credNewUsername.trim(),
      });
      setCredCurrentPass('');
      setCredNewPassword('');
      setCredConfirmPassword('');
      onToast('Username & password Admin berhasil diperbarui.');
    } catch {
      onToast('Gagal menghubungi server.');
    } finally {
      setAdminBusy(false);
    }
  };

  const updateGameOverride = (gameId: string, patch: Partial<GameCatalogOverride>) => {
    setDraftOverrides((prev) => ({
      ...prev,
      [gameId]: {
        ...prev[gameId],
        ...patch,
      },
    }));
  };

  const filteredCatalogGames = TATA_PLAY_GAMES.filter((g) => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      g.title.toLowerCase().includes(q) ||
      g.subject.toLowerCase().includes(q) ||
      g.id.toLowerCase().includes(q)
    );
  });

  const allManagedQuizzes = [...teacherQuizzes, ...officialQuizzes];

  const filteredAdminQuizzes = allManagedQuizzes.filter((pack) => {
    const type = pack.assessmentType ?? 'tka';
    if (quizTypeFilter !== 'semua' && type !== quizTypeFilter) return false;
    const q = quizSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      pack.title.toLowerCase().includes(q) ||
      pack.code.toLowerCase().includes(q) ||
      pack.mataPelajaran.toLowerCase().includes(q) ||
      pack.creatorName.toLowerCase().includes(q) ||
      QUIZ_ASSESSMENT_LABELS[type].toLowerCase().includes(q) ||
      getEducationLevelLabel(pack.jenjang).toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-8 tp-fade-in">
      {section === 'login' && (
        <>
          {/* KARTU LOGIN MINIMALIS 2 OPSI (SEPERTI REFERENSI) */}
          {!adminToken && (
            <section className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl px-5 py-10 sm:px-10 sm:py-12">
              <div className="max-w-[400px] mx-auto space-y-6">
                {/* Jika pengguna sudah login Google / Email */}
                {authReady && user && authStep !== 'admin_form' ? (
                  <div className="space-y-5 text-center">
                    <div className="w-12 h-12 rounded-full bg-[#25B98A]/12 text-[#059669] dark:text-[#6EE7B7] flex items-center justify-center mx-auto">
                      <UserCheck className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h1 className="text-2xl font-bold tracking-tight text-[#172B59] dark:text-white">
                        {user.displayName || 'Akun Terhubung'}
                      </h1>
                      <p className="text-sm text-[#52607A] dark:text-[#CBD5F0] break-all">
                        {user.email}
                      </p>
                      <p className="text-xs font-semibold text-[#3478F6] dark:text-[#93C5FD] pt-1">
                        {planTier === 'guru_pro' ? 'Paket Guru Aktif' : 'Akun Dasar (Gratis)'}
                        {!user.emailVerified && ' · Menunggu Verifikasi Email'}
                      </p>
                    </div>

                    {!user.emailVerified && (
                      <div className="p-4 rounded-xl bg-[#FEF3C7]/65 dark:bg-[#78350F]/30 border border-[#F59E0B]/40 text-left space-y-2.5">
                        <p className="text-xs text-[#92400E] dark:text-[#FDE68A] leading-relaxed">
                          Tautan verifikasi dikirim ke <strong>{user.email}</strong>. Verifikasi email diperlukan agar penyimpanan kuis cloud aktif.
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() =>
                              void resendVerificationEmail().then((r) =>
                                onToast(
                                  r.ok
                                    ? 'Email verifikasi dikirim ulang.'
                                    : r.error || 'Gagal mengirim email.'
                                )
                              )
                            }
                            className="px-3 py-1.5 text-xs font-semibold bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-lg text-[#172B59] dark:text-white cursor-pointer"
                          >
                            Kirim Ulang
                          </button>
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() =>
                              void reloadUserStatus().then((verified) =>
                                onToast(
                                  verified
                                    ? 'Email berhasil terverifikasi!'
                                    : 'Email belum terverifikasi. Cek folder spam atau inbox Anda.'
                                )
                              )
                            }
                            className="px-3 py-1.5 text-xs font-semibold bg-[#0284C7] text-white rounded-lg cursor-pointer"
                          >
                            Saya Sudah Verifikasi
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2.5 pt-2">
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() =>
                          void refreshEntitlement().then(() => onToast('Status paket diperbarui.'))
                        }
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#172B59] dark:text-white bg-[#F1F5F9] dark:bg-[#0B132B] hover:bg-[#E2E8F0] dark:hover:bg-[#1C2A52] rounded-xl transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-4 h-4 text-[#3478F6]" />
                        Segarkan Status Paket
                      </button>

                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void handleGoogleLogout()}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#DC2626] bg-[#FEE2E2]/80 hover:bg-[#FEE2E2] rounded-xl transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        Keluar Akun
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setLoginUsername('admin');
                        setAuthStep('admin_form');
                      }}
                      className="text-xs font-medium text-[#52607A] dark:text-[#9FB0D4] hover:text-[#172B59] dark:hover:text-white underline underline-offset-4 cursor-pointer"
                    >
                      Masuk sebagai Pengelola (Admin)
                    </button>
                  </div>
                ) : authStep === 'choose' ? (
                  /* LANGKAH 1: TAMPILAN 2 OPSI MINIMALIS */
                  <div className="space-y-6">
                    <div className="text-center space-y-1.5">
                      <h1
                        className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#172B59] dark:text-white"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        Selamat Datang di {BRAND_NAME}
                      </h1>
                      <p className="text-sm text-[#52607A] dark:text-[#CBD5F0]">
                        Masuk atau daftar untuk membuka seluruh fitur
                      </p>
                    </div>

                    {/* Opsi 1: Lanjutkan dengan Google */}
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handleGoogleLogin()}
                      className="w-full min-h-[48px] px-4 py-2.5 bg-[#FFFFFF] dark:bg-[#0B132B] hover:bg-[#F8FAFC] dark:hover:bg-[#1C2A52] border border-[#D9E2F2] dark:border-[#263663] rounded-xl flex items-center justify-center gap-3 text-sm font-semibold text-[#172B59] dark:text-white transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      <GoogleLogoSvg />
                      <span>{authBusy ? 'Menghubungkan...' : 'Lanjutkan dengan Google'}</span>
                    </button>

                    {/* Pembatas ATAU */}
                    <div className="relative flex items-center justify-center">
                      <span className="w-full border-t border-[#E2E8F0] dark:border-[#263663]" />
                      <span className="px-3 bg-[#FFFFFF] dark:bg-[#131E3E] text-xs font-semibold text-[#94A3B8] shrink-0">
                        ATAU
                      </span>
                      <span className="w-full border-t border-[#E2E8F0] dark:border-[#263663]" />
                    </div>

                    {/* Opsi 2: Isi Email Sendiri untuk Mendaftar / Masuk */}
                    <form onSubmit={handleIdentifierContinue} className="space-y-3">
                      <div>
                        <label htmlFor="tata-login-identifier" className="sr-only">
                          Masukkan email atau username
                        </label>
                        <input
                          id="tata-login-identifier"
                          type="text"
                          autoComplete="username"
                          value={identifierInput}
                          onChange={(e) => setIdentifierInput(e.target.value)}
                          placeholder="Masukkan email atau username"
                          className="w-full min-h-[48px] px-4 py-3 text-sm bg-[#F1F5F9] dark:bg-[#0B132B] border border-transparent focus:border-[#0284C7] focus:bg-[#FFFFFF] dark:focus:bg-[#0B132B] rounded-xl text-[#172B59] dark:text-white placeholder:text-[#94A3B8] outline-none transition-colors"
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full min-h-[48px] px-4 py-3 text-sm font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-xl transition-colors cursor-pointer"
                      >
                        Lanjutkan
                      </button>
                    </form>

                    <p className="text-center text-xs text-[#64748B] dark:text-[#9FB0D4] leading-relaxed">
                      Dengan melanjutkan, Anda menyetujui{' '}
                      <span className="font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                        Ketentuan Layanan
                      </span>{' '}
                      dan{' '}
                      <span className="font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                        Kebijakan Privasi
                      </span>{' '}
                      {BRAND_NAME}.
                    </p>
                  </div>
                ) : authStep === 'email_form' ? (
                  /* LANGKAH 2A: PENDAFTARAN / MASUK DENGAN EMAIL */
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setAuthStep('choose')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52607A] dark:text-[#9FB0D4] hover:text-[#172B59] dark:hover:text-white cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Ganti
                      </button>
                      <span className="text-xs font-medium text-[#0284C7] dark:text-[#38BDF8] truncate max-w-[240px]">
                        {identifierInput.trim().toLowerCase()}
                      </span>
                    </div>

                    <div className="text-center space-y-1">
                      <h1 className="text-xl font-bold text-[#172B59] dark:text-white">
                        {emailAuthTab === 'register'
                          ? 'Buat Akun dengan Email'
                          : 'Masuk dengan Email'}
                      </h1>
                      <p className="text-xs text-[#52607A] dark:text-[#CBD5F0]">
                        {emailAuthTab === 'register'
                          ? 'Lengkapi nama dan kata sandi untuk mendaftar sebagai guru.'
                          : 'Masukkan kata sandi akun email Anda.'}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F5F9] dark:bg-[#0B132B] rounded-xl">
                      <button
                        type="button"
                        onClick={() => setEmailAuthTab('register')}
                        className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                          emailAuthTab === 'register'
                            ? 'bg-[#FFFFFF] dark:bg-[#131E3E] text-[#172B59] dark:text-white shadow-sm'
                            : 'text-[#52607A] dark:text-[#9FB0D4]'
                        }`}
                      >
                        Daftar Baru
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmailAuthTab('signin')}
                        className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                          emailAuthTab === 'signin'
                            ? 'bg-[#FFFFFF] dark:bg-[#131E3E] text-[#172B59] dark:text-white shadow-sm'
                            : 'text-[#52607A] dark:text-[#9FB0D4]'
                        }`}
                      >
                        Sudah Punya Akun
                      </button>
                    </div>

                    <form onSubmit={handleEmailAuthSubmit} className="space-y-3">
                      {emailAuthTab === 'register' && (
                        <div>
                          <label
                            htmlFor="email-reg-name"
                            className="block text-xs font-semibold text-[#172B59] dark:text-white mb-1"
                          >
                            Nama Lengkap
                          </label>
                          <input
                            id="email-reg-name"
                            type="text"
                            required
                            value={emailFullName}
                            onChange={(e) => setEmailFullName(e.target.value)}
                            placeholder="Misal: Ibu Sari Wijaya"
                            className="w-full min-h-[46px] px-4 py-2.5 text-sm bg-[#F1F5F9] dark:bg-[#0B132B] border border-transparent focus:border-[#0284C7] rounded-xl text-[#172B59] dark:text-white outline-none"
                          />
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="email-auth-pass"
                          className="block text-xs font-semibold text-[#172B59] dark:text-white mb-1"
                        >
                          Kata Sandi
                        </label>
                        <div className="relative">
                          <input
                            id="email-auth-pass"
                            type={showEmailPass ? 'text' : 'password'}
                            required
                            minLength={8}
                            autoComplete={
                              emailAuthTab === 'register' ? 'new-password' : 'current-password'
                            }
                            value={emailPassword}
                            onChange={(e) => setEmailPassword(e.target.value)}
                            placeholder="Minimal 8 karakter"
                            className="w-full min-h-[46px] px-4 py-2.5 pr-10 text-sm bg-[#F1F5F9] dark:bg-[#0B132B] border border-transparent focus:border-[#0284C7] rounded-xl text-[#172B59] dark:text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowEmailPass((v) => !v)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#52607A] hover:text-[#172B59] cursor-pointer"
                            aria-label="Tampilkan atau sembunyikan kata sandi"
                          >
                            {showEmailPass ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={authBusy}
                        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                      >
                        <Mail className="w-4 h-4" />
                        {authBusy
                          ? 'Memproses...'
                          : emailAuthTab === 'register'
                            ? 'Daftar & Lanjutkan'
                            : 'Masuk dengan Email'}
                      </button>
                    </form>
                  </div>
                ) : (
                  /* LANGKAH 2B: LOGIN BIASA PENGELOLA (ADMIN) */
                  <div className="space-y-5">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setAuthStep('choose')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52607A] dark:text-[#9FB0D4] hover:text-[#172B59] dark:hover:text-white cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Kembali
                      </button>
                      <span className="text-xs font-semibold text-[#8157D9] dark:text-[#C4B5FD]">
                        @{loginUsername || 'admin'}
                      </span>
                    </div>

                    <div className="text-center space-y-1">
                      <h1 className="text-xl font-bold text-[#172B59] dark:text-white">
                        {!statusLoaded
                          ? 'Memeriksa Akun...'
                          : adminStatus.configured
                            ? 'Masuk Pengelola'
                            : 'Aktivasi Pertama Akun Admin'}
                      </h1>
                      <p className="text-xs text-[#52607A] dark:text-[#CBD5F0]">
                        {adminStatus.configured
                          ? 'Masukkan password pengelola untuk membuka kontrol katalog & paket guru.'
                          : 'Belum ada kredensial tersimpan. Buat password pertama Anda untuk mengaktifkan akun.'}
                      </p>
                    </div>

                    <form
                      onSubmit={adminStatus.configured ? handleAdminLogin : handleAdminBootstrap}
                      className="space-y-3"
                    >
                      <div>
                        <label
                          htmlFor="unified-admin-user"
                          className="block text-xs font-semibold text-[#172B59] dark:text-white mb-1"
                        >
                          Username
                        </label>
                        <input
                          id="unified-admin-user"
                          type="text"
                          required
                          autoComplete="username"
                          value={loginUsername}
                          onChange={(e) => setLoginUsername(e.target.value)}
                          placeholder="admin"
                          className="w-full min-h-[46px] px-4 py-2.5 text-sm bg-[#F1F5F9] dark:bg-[#0B132B] border border-transparent focus:border-[#0284C7] rounded-xl text-[#172B59] dark:text-white outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="unified-admin-pass"
                          className="block text-xs font-semibold text-[#172B59] dark:text-white mb-1"
                        >
                          Password
                        </label>
                        <div className="relative">
                          <input
                            id="unified-admin-pass"
                            type={showLoginPass ? 'text' : 'password'}
                            required
                            autoComplete={
                              adminStatus.configured ? 'current-password' : 'new-password'
                            }
                            minLength={adminStatus.configured ? 1 : 8}
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="Masukkan password"
                            className="w-full min-h-[46px] px-4 py-2.5 pr-10 text-sm bg-[#F1F5F9] dark:bg-[#0B132B] border border-transparent focus:border-[#0284C7] rounded-xl text-[#172B59] dark:text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPass((v) => !v)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#52607A] hover:text-[#172B59] cursor-pointer"
                            aria-label="Tampilkan atau sembunyikan password"
                          >
                            {showLoginPass ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {statusLoaded && !adminStatus.configured && (
                        <div>
                          <label
                            htmlFor="unified-admin-confirm"
                            className="block text-xs font-semibold text-[#172B59] dark:text-white mb-1"
                          >
                            Ulangi Password
                          </label>
                          <input
                            id="unified-admin-confirm"
                            type={showLoginPass ? 'text' : 'password'}
                            required
                            minLength={8}
                            value={confirmBootstrapPass}
                            onChange={(e) => setConfirmBootstrapPass(e.target.value)}
                            placeholder="Ketik ulang password"
                            className="w-full min-h-[46px] px-4 py-2.5 text-sm bg-[#F1F5F9] dark:bg-[#0B132B] border border-transparent focus:border-[#0284C7] rounded-xl text-[#172B59] dark:text-white outline-none"
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={adminBusy || !statusLoaded}
                        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-bold text-white bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        {adminBusy
                          ? 'Memproses...'
                          : adminStatus.configured
                            ? 'Masuk'
                            : 'Aktifkan & Masuk'}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* KONSOL PENGELOLA (HANYA TAMPIL SETELAH LOGIN ADMIN BERHASIL) */}
          {adminToken && (
            <section className="bg-[#FFFFFF] dark:bg-[#131E3E] border-2 border-[#8157D9]/45 rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#D9E2F2] dark:border-[#263663]">
            <div>
              <p className="text-xs font-bold text-[#8157D9] dark:text-[#C4B5FD]">
                Sesi Pengelola Aktif · @{adminUsername}
              </p>
              <h2 className="text-xl font-bold text-[#172B59] dark:text-white">
                Pengaturan Katalog Play, Lynk.id, Paket Guru &amp; Akun Admin
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl">
                <button
                  type="button"
                  onClick={() => setAdminTab('catalog')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                    adminTab === 'catalog'
                      ? 'bg-[#FFFFFF] dark:bg-[#1C2A52] text-[#172B59] dark:text-white shadow-sm'
                      : 'text-[#52607A] dark:text-[#9FB0D4]'
                  }`}
                >
                  Katalog &amp; Lynk.id
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('quizzes')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                    adminTab === 'quizzes'
                      ? 'bg-[#FFFFFF] dark:bg-[#1C2A52] text-[#172B59] dark:text-white shadow-sm'
                      : 'text-[#52607A] dark:text-[#9FB0D4]'
                  }`}
                >
                  Quiz Fokus ({allManagedQuizzes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('teachers')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                    adminTab === 'teachers'
                      ? 'bg-[#FFFFFF] dark:bg-[#1C2A52] text-[#172B59] dark:text-white shadow-sm'
                      : 'text-[#52607A] dark:text-[#9FB0D4]'
                  }`}
                >
                  Paket Guru ({Object.keys(draftTeachers).length})
                </button>
                <button
                  type="button"
                  onClick={() => setAdminTab('credentials')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                    adminTab === 'credentials'
                      ? 'bg-[#FFFFFF] dark:bg-[#1C2A52] text-[#172B59] dark:text-white shadow-sm'
                      : 'text-[#52607A] dark:text-[#9FB0D4]'
                  }`}
                >
                  Edit Username &amp; Password
                </button>
              </div>

              <button
                type="button"
                onClick={() => void handleAdminLogout()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#DC2626] bg-[#FEE2E2]/75 hover:bg-[#FEE2E2] rounded-xl cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar Admin
              </button>
            </div>
          </div>

          {adminTab === 'catalog' && (
            <div className="space-y-5">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663]">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftFreePlayMode}
                      onChange={(e) => setDraftFreePlayMode(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-[#25B98A]"
                    />
                    <div>
                      <span className="block text-sm font-bold text-[#172B59] dark:text-white">
                        Mode Katalog Gratis Sementara
                      </span>
                      <span className="block text-xs text-[#52607A] dark:text-[#9FB0D4] mt-0.5">
                        Jika dicentang, semua game di Play tampil gratis. Nonaktifkan untuk menerapkan label <strong>Gratis</strong> vs <strong>Paket Guru</strong> per game.
                      </span>
                    </div>
                  </label>
                </div>

                <div className="p-4 rounded-xl bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] space-y-1.5">
                  <label
                    htmlFor="admin-global-lynk"
                    className="block text-xs font-bold text-[#172B59] dark:text-white"
                  >
                    Link Toko Global Lynk.id (Semua Game)
                  </label>
                  <input
                    id="admin-global-lynk"
                    type="text"
                    value={draftGlobalLynkUrl}
                    onChange={(e) => setDraftGlobalLynkUrl(e.target.value)}
                    placeholder="https://lynk.id/toko-anda"
                    className="w-full px-3 py-2 text-xs bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-lg text-[#1C2435] dark:text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="search"
                  value={catalogSearch}
                  onChange={(e) => setCatalogSearch(e.target.value)}
                  placeholder="Cari judul game di katalog..."
                  className="w-full sm:w-72 px-3.5 py-2 text-xs bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl text-[#1C2435] dark:text-white"
                />
                <button
                  type="button"
                  disabled={adminBusy}
                  onClick={() => void handleSaveCatalogConfig()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-[#25B98A] hover:bg-[#1E9F76] disabled:opacity-60 rounded-xl cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  Simpan Pengaturan Katalog
                </button>
              </div>

              <div className="max-h-96 overflow-y-auto border border-[#D9E2F2] dark:border-[#263663] rounded-xl divide-y divide-[#D9E2F2] dark:divide-[#263663]">
                {filteredCatalogGames.map((game) => {
                  const ov = draftOverrides[game.id] ?? {};
                  const currentAccess = ov.accessType ?? game.accessType;
                  const currentLynk = ov.lynkIdUrl ?? '';
                  const isHidden = Boolean(ov.hidden);

                  return (
                    <div
                      key={game.id}
                      className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#FFFFFF] dark:bg-[#131E3E]"
                    >
                      <div className="min-w-0 lg:w-1/3">
                        <p className="text-sm font-bold text-[#172B59] dark:text-white truncate">
                          {game.title}
                        </p>
                        <p className="text-[11px] text-[#52607A] dark:text-[#9FB0D4]">
                          {game.subject} · {game.playerMode}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
                        <select
                          aria-label={`Akses ${game.title}`}
                          value={currentAccess}
                          onChange={(e) =>
                            updateGameOverride(game.id, {
                              accessType: e.target.value as 'free' | 'premium',
                            })
                          }
                          className="px-2.5 py-1.5 text-xs font-semibold bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-lg text-[#172B59] dark:text-white"
                        >
                          <option value="free">Gratis</option>
                          <option value="premium">Paket Guru</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => updateGameOverride(game.id, { hidden: !isHidden })}
                          className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                            isHidden
                              ? 'bg-[#FEE2E2] border-[#FCA5A5] text-[#DC2626]'
                              : 'bg-[#F2F5FC] dark:bg-[#0B132B] border-[#D9E2F2] dark:border-[#263663] text-[#52607A] dark:text-[#CBD5F0]'
                          }`}
                        >
                          {isHidden ? 'Tersembunyi' : 'Tampil'}
                        </button>

                        <input
                          type="text"
                          value={currentLynk}
                          onChange={(e) =>
                            updateGameOverride(game.id, { lynkIdUrl: e.target.value })
                          }
                          placeholder="Link Lynk.id khusus game (opsional)"
                          className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-lg text-[#1C2435] dark:text-white"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {adminTab === 'quizzes' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={quizSearch}
                    onChange={(e) => setQuizSearch(e.target.value)}
                    placeholder="Cari judul, kode, mapel, atau pembuat quiz..."
                    className="w-full sm:w-72 px-3.5 py-2 text-xs bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl text-[#1C2435] dark:text-white"
                  />
                  <div className="inline-flex items-center gap-1 p-1 bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl">
                    {(
                      [
                        { id: 'semua', label: 'Semua' },
                        { id: 'tka', label: 'TKA' },
                        { id: 'formatif', label: 'Formatif' },
                        { id: 'sumatif', label: 'Sumatif' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setQuizTypeFilter(opt.id)}
                        className={`px-2.5 py-1 text-xs font-semibold rounded-lg cursor-pointer ${
                          quizTypeFilter === opt.id
                            ? 'bg-[#FFFFFF] dark:bg-[#1C2A52] text-[#172B59] dark:text-white shadow-sm'
                            : 'text-[#52607A] dark:text-[#9FB0D4]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {deletedOfficialQuizCount > 0 && onRestoreOfficialQuizzes && (
                    <button
                      type="button"
                      onClick={onRestoreOfficialQuizzes}
                      className="px-3 py-2 text-xs font-semibold text-[#3478F6] bg-[#E9EFFB] dark:bg-[#1C2A52] hover:bg-[#D9E2F2] rounded-xl cursor-pointer"
                    >
                      Pulihkan Quiz Bawaan ({deletedOfficialQuizCount})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate('create')}
                    className="px-3.5 py-2 text-xs font-bold text-white bg-[#8157D9] hover:bg-[#6D42C7] rounded-xl cursor-pointer"
                  >
                    + Buat Quiz Fokus Baru
                  </button>
                </div>
              </div>

              {filteredAdminQuizzes.length === 0 ? (
                <div className="p-8 text-center rounded-xl border border-[#D9E2F2] dark:border-[#263663] bg-[#F2F5FC] dark:bg-[#0B132B]">
                  <p className="text-sm font-bold text-[#172B59] dark:text-white">
                    {allManagedQuizzes.length === 0
                      ? 'Belum ada Quiz Fokus yang tersedia'
                      : 'Tidak ada Quiz Fokus yang cocok dengan filter'}
                  </p>
                  <p className="text-xs text-[#52607A] dark:text-[#9FB0D4] mt-1">
                    {allManagedQuizzes.length === 0
                      ? 'Buat quiz baru atau pulihkan quiz bawaan bila sebelumnya dihapus.'
                      : 'Coba ubah kata kunci pencarian atau jenis asesmen.'}
                  </p>
                </div>
              ) : (
                <div className="max-h-[460px] overflow-y-auto border border-[#D9E2F2] dark:border-[#263663] rounded-xl divide-y divide-[#D9E2F2] dark:divide-[#263663]">
                  {filteredAdminQuizzes.map((pack) => {
                    const isOfficial = pack.sourceType === 'official_tka';
                    return (
                      <div
                        key={pack.id}
                        className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#FFFFFF] dark:bg-[#131E3E]"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-[#172B59] dark:text-white truncate">
                              {pack.title}
                            </p>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                isOfficial
                                  ? 'bg-[#E9EFFB] dark:bg-[#1C2A52] text-[#3478F6] dark:text-[#93C5FD]'
                                  : 'bg-[#8157D9]/12 dark:bg-[#8157D9]/25 text-[#8157D9] dark:text-[#C4B5FD]'
                              }`}
                            >
                              {isOfficial ? 'Bawaan Resmi' : 'Quiz Guru'}
                            </span>
                            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] text-[#172B59] dark:text-white">
                              {pack.code}
                            </span>
                          </div>
                          <p className="text-xs text-[#52607A] dark:text-[#9FB0D4]">
                            {QUIZ_ASSESSMENT_LABELS[pack.assessmentType ?? 'tka']} ·{' '}
                            {getEducationLevelLabel(pack.jenjang)} · {pack.mataPelajaran} ·{' '}
                            {pack.questions.length} soal · {pack.durationMinutes} mnt · oleh{' '}
                            {pack.creatorName}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {onTogglePublishQuiz && (
                            <button
                              type="button"
                              onClick={() => onTogglePublishQuiz(pack.id)}
                              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                                pack.isPublished
                                  ? 'bg-[#25B98A]/10 border-[#25B98A]/35 text-[#059669] dark:text-[#6EE7B7]'
                                  : 'bg-[#FEF3C7]/70 border-[#F59E0B]/40 text-[#B45309] dark:text-[#FDE68A]'
                              }`}
                            >
                              {pack.isPublished ? 'Aktif' : 'Draf'}
                            </button>
                          )}
                          {onEditQuiz && (
                            <button
                              type="button"
                              onClick={() => onEditQuiz(pack)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#172B59] dark:text-white bg-[#E9EFFB] dark:bg-[#1C2A52] hover:bg-[#D9E2F2] dark:hover:bg-[#263663] rounded-lg cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Edit
                            </button>
                          )}
                          {onDeleteQuiz &&
                            (confirmDeleteQuizId === pack.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteQuizId(null);
                                    onDeleteQuiz(pack.id);
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-bold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer"
                                >
                                  Yakin Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteQuizId(null)}
                                  className="px-2 py-1.5 text-xs font-semibold text-[#52607A] dark:text-[#9FB0D4] bg-[#F2F5FC] dark:bg-[#0B132B] rounded-lg cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteQuizId(pack.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#DC2626] bg-[#FEE2E2]/80 hover:bg-[#FEE2E2] rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Hapus
                              </button>
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <p className="text-[11px] text-[#52607A] dark:text-[#9FB0D4] leading-relaxed">
                Perubahan pada Quiz Fokus <strong>Bawaan Resmi</strong> (TKA, Formatif, Sumatif) tersimpan di perangkat ini. Untuk menghapus atau mengedit quiz milik guru lain di cloud Firestore, pastikan Anda masuk dengan akun Google admin terverifikasi.
              </p>
            </div>
          )}

          {adminTab === 'teachers' && (
            <div className="space-y-5">
              <form
                onSubmit={handleAddTeacherEntitlement}
                className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
              >
                <div className="flex-1">
                  <label
                    htmlFor="teacher-email-grant"
                    className="block text-xs font-semibold text-[#172B59] dark:text-white mb-1"
                  >
                    Email Akun Google Guru
                  </label>
                  <input
                    id="teacher-email-grant"
                    type="email"
                    required
                    value={newTeacherEmail}
                    onChange={(e) => setNewTeacherEmail(e.target.value)}
                    placeholder="contoh.guru@gmail.com"
                    className="w-full px-3.5 py-2 text-sm bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl text-[#1C2435] dark:text-white"
                  />
                </div>
                <div>
                  <label
                    htmlFor="teacher-tier-grant"
                    className="block text-xs font-semibold text-[#172B59] dark:text-white mb-1"
                  >
                    Status Paket
                  </label>
                  <select
                    id="teacher-tier-grant"
                    value={newTeacherTier}
                    onChange={(e) => setNewTeacherTier(e.target.value as PlanTier)}
                    className="w-full px-3.5 py-2 text-sm bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl text-[#1C2435] dark:text-white"
                  >
                    <option value="guru_pro">Paket Guru Aktif</option>
                    <option value="free">Gratis</option>
                  </select>
                </div>
                <button
                  type="submit"
                  disabled={adminBusy}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-xl cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Simpan Guru
                </button>
              </form>

              <div className="border border-[#D9E2F2] dark:border-[#263663] rounded-xl overflow-hidden">
                {Object.keys(draftTeachers).length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#52607A] dark:text-[#9FB0D4]">
                    <Users className="w-6 h-6 mx-auto mb-2 text-[#3478F6]/60" />
                    Belum ada email guru yang diatur manual. Tambahkan email Google guru di atas untuk mengaktifkan Paket Guru.
                  </div>
                ) : (
                  <div className="divide-y divide-[#D9E2F2] dark:divide-[#263663]">
                    {Object.entries(draftTeachers).map(([email, tier]) => (
                      <div
                        key={email}
                        className="p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <span className="text-sm font-medium text-[#172B59] dark:text-white">
                          {email}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleToggleTeacherTier(email)}
                            className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                              tier === 'guru_pro'
                                ? 'bg-[#25B98A]/15 text-[#059669]'
                                : 'bg-[#E9EFFB] text-[#52607A]'
                            }`}
                          >
                            {tier === 'guru_pro' ? 'Paket Guru Aktif' : 'Gratis'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRemoveTeacher(email)}
                            className="p-1.5 text-[#52607A] hover:text-[#DC2626] cursor-pointer"
                            aria-label={`Hapus ${email}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {adminTab === 'credentials' && (
            <form onSubmit={handleUpdateCredentials} className="max-w-md space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#172B59] dark:text-white">
                <Settings2 className="w-4 h-4 text-[#8157D9]" />
                Ubah Username &amp; Password Admin
              </div>

              {adminEnvLocked ? (
                <p className="text-xs text-[#DC2626] bg-[#FEE2E2]/60 p-3 rounded-xl">
                  Saat ini environment server <code>ADMIN_PASSCODE</code> sedang aktif sehingga mengunci perubahan kredensial lewat web. Hapus secret <code>ADMIN_PASSCODE</code> jika ingin menggantinya dari sini.
                </p>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="cred-current"
                      className="block text-xs font-semibold text-[#172B59] dark:text-white mb-1"
                    >
                      Password Saat Ini
                    </label>
                    <input
                      id="cred-current"
                      type="password"
                      required
                      value={credCurrentPass}
                      onChange={(e) => setCredCurrentPass(e.target.value)}
                      placeholder="Masukkan password saat ini"
                      className="w-full px-3.5 py-2 text-sm bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl text-[#1C2435] dark:text-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cred-new-user"
                      className="block text-xs font-semibold text-[#172B59] dark:text-white mb-1"
                    >
                      Username Admin Baru
                    </label>
                    <input
                      id="cred-new-user"
                      type="text"
                      required
                      minLength={3}
                      maxLength={32}
                      value={credNewUsername}
                      onChange={(e) => setCredNewUsername(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl text-[#1C2435] dark:text-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cred-new-pass"
                      className="block text-xs font-semibold text-[#172B59] dark:text-white mb-1"
                    >
                      Password Baru (kosongkan jika hanya ubah username)
                    </label>
                    <input
                      id="cred-new-pass"
                      type="password"
                      minLength={8}
                      value={credNewPassword}
                      onChange={(e) => setCredNewPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      className="w-full px-3.5 py-2 text-sm bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl text-[#1C2435] dark:text-white"
                    />
                  </div>

                  {credNewPassword && (
                    <div>
                      <label
                        htmlFor="cred-confirm-pass"
                        className="block text-xs font-semibold text-[#172B59] dark:text-white mb-1"
                      >
                        Ulangi Password Baru
                      </label>
                      <input
                        id="cred-confirm-pass"
                        type="password"
                        minLength={8}
                        value={credConfirmPassword}
                        onChange={(e) => setCredConfirmPassword(e.target.value)}
                        placeholder="Ketik ulang password baru"
                        className="w-full px-3.5 py-2 text-sm bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] rounded-xl text-[#1C2435] dark:text-white"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={adminBusy}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-[#8157D9] hover:bg-[#6D42C7] disabled:opacity-60 rounded-xl cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    Simpan Username &amp; Password
                  </button>
                </>
              )}
            </form>
          )}
            </section>
          )}
        </>
      )}

      {section === 'akun' && (
        <>
          {/* Ringkasan Status Akun & Tautan ke Menu Login */}
          <section className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#3478F6] dark:text-[#93C5FD]">
                Status Keanggotaan
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-[#172B59] dark:text-white">
                {user
                  ? `${user.displayName || user.email} · ${
                      planTier === 'guru_pro' ? 'Paket Guru Aktif' : 'Akun Dasar (Gratis)'
                    }`
                  : adminToken
                    ? `Pengelola Aktif (@${adminUsername})`
                    : 'Akun & Paket Platform'}
              </h1>
              <p className="text-xs sm:text-sm text-[#52607A] dark:text-[#CBD5F0]">
                {user
                  ? user.email
                  : adminToken
                    ? 'Anda sedang masuk sebagai pengelola. Buka menu Login untuk mengatur katalog & akun guru.'
                    : 'Masuk dengan Google atau daftar menggunakan email Anda untuk menyinkronkan kuis ke cloud.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {user && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() =>
                    void refreshEntitlement().then(() => onToast('Status paket diperbarui.'))
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#172B59] dark:text-white bg-[#F2F5FC] dark:bg-[#0B132B] border border-[#D9E2F2] dark:border-[#263663] hover:border-[#3478F6] rounded-xl cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#3478F6]" />
                  Segarkan Paket
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-[#3478F6] hover:bg-[#2563EB] rounded-xl transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                {user || adminToken ? 'Kelola Sesi Login' : 'Buka Menu Login'}
              </button>
            </div>
          </section>

          {/* Etalase Kode HTML Kreator di Lynk.id */}
          <section className="bg-[#FFFFFF] dark:bg-[#131E3E] border border-[#D9E2F2] dark:border-[#263663] rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#8157D9]/10 text-[#8157D9] dark:text-[#C4B5FD]">
            <Code2 className="w-3.5 h-3.5" />
            Etalase Kreator · Lynk.id
          </span>
          <h2 className="text-xl sm:text-2xl font-bold text-[#172B59] dark:text-white">
            Kode HTML Game Mandiri untuk Diedit di AI Lain
          </h2>
          <p className="text-sm text-[#52607A] dark:text-[#CBD5F0] leading-relaxed">
            Guru atau kreator yang ingin mengunduh file{' '}
            <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-[#F2F5FC] dark:bg-[#0B132B]">
              .html
            </code>{' '}
            utuh agar bebas dimodifikasi memakai AI lain maupun dijalankan offline dapat mendapatkannya melalui etalase <strong>Lynk.id</strong>.
          </p>
        </div>

        <div className="shrink-0">
          {effectiveGlobalLynkUrl ? (
            <a
              href={effectiveGlobalLynkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-3 text-sm font-bold text-white bg-[#8157D9] hover:bg-[#6D42C7] rounded-xl shadow-md shadow-[#8157D9]/25 transition-colors whitespace-nowrap"
            >
              <Code2 className="w-4 h-4" />
              <span>Buka Katalog HTML di Lynk.id</span>
              <ExternalLink className="w-4 h-4" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() =>
                onToast('Katalog Lynk.id akan segera tersedia. Nantikan tautan resminya.')
              }
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-3 text-sm font-bold text-white bg-[#8157D9] hover:bg-[#6D42C7] rounded-xl shadow-md shadow-[#8157D9]/25 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Code2 className="w-4 h-4" />
              <span>Buka Katalog HTML di Lynk.id</span>
              <ExternalLink className="w-4 h-4" />
            </button>
          )}
        </div>
      </section>

      {/* Rancangan Paket 3 Lapis */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[#172B59] dark:text-white">
            Struktur Paket {BRAND_NAME}
          </h2>
          <p className="text-sm text-[#52607A] dark:text-[#9FB0D4] mt-0.5">
            Model 3 lapis: bermain gratis untuk siswa &amp; solo, Paket Guru untuk fitur buat kode, dan kode HTML mandiri di Lynk.id.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          {SUBSCRIPTION_TIERS.map((tier) => {
            const isCreatorTier = tier.id === 'tier-kreator';
            const isFreeTier = tier.id === 'tier-gratis';

            return (
              <article
                key={tier.id}
                className={`flex flex-col justify-between p-6 rounded-2xl border bg-[#FFFFFF] dark:bg-[#131E3E] ${
                  tier.highlight
                    ? 'border-[#3478F6] shadow-md shadow-[#3478F6]/10'
                    : isCreatorTier
                      ? 'border-[#8157D9]/60'
                      : 'border-[#D9E2F2] dark:border-[#263663]'
                }`}
              >
                <div>
                  <p className="text-xs font-medium text-[#52607A] dark:text-[#9FB0D4] mb-2">
                    {tier.audience}
                  </p>
                  <h3 className="text-lg font-bold text-[#172B59] dark:text-white">{tier.name}</h3>
                  <p className="font-mono tabular-nums text-2xl font-semibold text-[#172B59] dark:text-white mt-3">
                    {tier.priceLabel}
                  </p>
                  <p className="text-xs text-[#52607A] dark:text-[#9FB0D4] mt-1">{tier.cadence}</p>

                  <dl className="mt-6 pt-5 border-t border-[#D9E2F2] dark:border-[#263663] space-y-3 text-sm">
                    {tier.limits.map((limit) => (
                      <div key={limit.label} className="flex items-start justify-between gap-3">
                        <dt className="text-[#52607A] dark:text-[#CBD5F0]">{limit.label}</dt>
                        <dd className="font-semibold text-[#172B59] dark:text-white text-right">
                          {limit.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {isCreatorTier ? (
                  effectiveGlobalLynkUrl ? (
                    <a
                      href={effectiveGlobalLynkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-[#8157D9] hover:bg-[#6D42C7] text-white transition-colors"
                    >
                      <span>Buka Etalase Lynk.id</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        onToast('Katalog Lynk.id akan segera tersedia. Nantikan tautan resminya.')
                      }
                      className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-[#8157D9] hover:bg-[#6D42C7] text-white transition-colors cursor-pointer"
                    >
                      <span>Buka Etalase Lynk.id</span>
                      <ExternalLink className="w-4 h-4" />
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (isFreeTier) {
                        onToast('Mode Solo Play, Murid masuk kode, dan Quiz latihan dasar aktif gratis.');
                      } else if (!user) {
                        void handleGoogleLogin();
                      } else {
                        onToast(
                          planTier === 'guru_pro'
                            ? 'Paket Guru Anda sudah aktif pada akun Google ini.'
                            : 'Akun Google Anda terhubung. Pengelola dapat mengaktifkan Paket Guru untuk email Anda.'
                        );
                      }
                    }}
                    className={`mt-6 w-full px-4 py-2.5 text-sm font-semibold rounded-xl transition-colors cursor-pointer ${
                      tier.highlight
                        ? 'bg-[#3478F6] hover:bg-[#2563EB] text-white'
                        : 'bg-[#E9EFFB] dark:bg-[#1C2A52] hover:bg-[#BBD4FF]/50 dark:hover:bg-[#263663] text-[#172B59] dark:text-white'
                    }`}
                  >
                    {isFreeTier
                      ? 'Aktif Sekarang (Gratis)'
                      : !user
                        ? 'Daftar / Masuk dengan Google'
                        : planTier === 'guru_pro'
                          ? 'Paket Guru Aktif'
                          : 'Terhubung (Status: Gratis)'}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>
        </>
      )}
    </div>
  );
}

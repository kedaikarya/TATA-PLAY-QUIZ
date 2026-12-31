import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { PlanTier } from '../types/platform';
import { UserRole } from '../types/tata';

interface FirebaseAuthContextValue {
  authReady: boolean;
  user: User | null;
  planTier: PlanTier;
  isGoogleAdmin: boolean;
  authBusy: boolean;
  signInWithGoogle: (preferredRole?: UserRole) => Promise<{ ok: boolean; error?: string }>;
  registerWithEmail: (
    email: string,
    password: string,
    displayName?: string,
    preferredRole?: UserRole
  ) => Promise<{ ok: boolean; needsVerification?: boolean; error?: string }>;
  signInWithEmail: (
    email: string,
    password: string,
    preferredRole?: UserRole
  ) => Promise<{ ok: boolean; needsVerification?: boolean; error?: string }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; error?: string }>;
  reloadUserStatus: () => Promise<boolean>;
  signOutGoogle: () => Promise<void>;
  refreshEntitlement: () => Promise<void>;
  syncUserRole: (role: UserRole) => Promise<void>;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

export function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [planTier, setPlanTier] = useState<PlanTier>('free');
  const [isGoogleAdmin, setIsGoogleAdmin] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const fetchServerEntitlement = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setPlanTier('free');
      setIsGoogleAdmin(false);
      return;
    }

    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/me/entitlement', {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        planTier?: PlanTier;
        isGoogleAdmin?: boolean;
      };
      setPlanTier(data.planTier === 'guru_pro' ? 'guru_pro' : 'free');
      setIsGoogleAdmin(Boolean(data.isGoogleAdmin));
    } catch {
      // Tetap gunakan fallback aman jika server sedang restart
    }
  }, []);

  const ensureUserProfile = useCallback(
    async (firebaseUser: User, preferredRole: UserRole = 'guru') => {
      if (!firebaseUser.emailVerified) return;
      const uid = firebaseUser.uid;
      const path = `users/${uid}`;
      const ref = doc(db, 'users', uid);

      try {
        const snap = await getDoc(ref);
        const safeName = (firebaseUser.displayName || firebaseUser.email || 'Pengguna').slice(0, 120);
        const safeEmail = (firebaseUser.email || 'user@tata.local').slice(0, 160);
        const safePhoto = firebaseUser.photoURL?.slice(0, 500);

        if (!snap.exists()) {
          await setDoc(ref, {
            uid,
            email: safeEmail,
            displayName: safeName,
            ...(safePhoto ? { photoURL: safePhoto } : {}),
            role: preferredRole,
            planTier: 'free',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            displayName: safeName,
            ...(safePhoto ? { photoURL: safePhoto } : {}),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        await Promise.all([
          fetchServerEntitlement(nextUser),
          ensureUserProfile(nextUser, 'guru').catch(() => undefined),
        ]);
      } else {
        setPlanTier('free');
        setIsGoogleAdmin(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [ensureUserProfile, fetchServerEntitlement]);

  const signInWithGoogle = useCallback(
    async (preferredRole: UserRole = 'guru'): Promise<{ ok: boolean; error?: string }> => {
      setAuthBusy(true);
      try {
        const cred = await signInWithPopup(auth, googleProvider);
        await ensureUserProfile(cred.user, preferredRole);
        await fetchServerEntitlement(cred.user);
        return { ok: true };
      } catch (error) {
        const msg =
          error instanceof Error && error.message.includes('popup-closed-by-user')
            ? 'Jendela login Google ditutup sebelum selesai.'
            : 'Gagal masuk dengan Google. Pastikan popup diizinkan di browser.';
        return { ok: false, error: msg };
      } finally {
        setAuthBusy(false);
      }
    },
    [ensureUserProfile, fetchServerEntitlement]
  );

  const mapFirebaseAuthError = (error: unknown, fallback: string): string => {
    const code =
      typeof error === 'object' && error && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    if (code === 'auth/email-already-in-use') {
      return 'Email ini sudah terdaftar. Silakan pindah ke tab Masuk dengan Email.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Email atau kata sandi tidak sesuai.';
    }
    if (code === 'auth/weak-password') {
      return 'Kata sandi terlalu lemah. Gunakan minimal 8 karakter.';
    }
    if (code === 'auth/invalid-email') {
      return 'Format alamat email tidak valid.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'Login Email/Password belum diaktifkan di Firebase Console. Gunakan Lanjutkan dengan Google atau aktifkan provider Email/Password di Firebase.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Terlalu banyak percobaan. Silakan tunggu beberapa menit lalu coba lagi.';
    }
    return fallback;
  };

  const registerWithEmail = useCallback(
    async (
      email: string,
      password: string,
      displayName?: string,
      preferredRole: UserRole = 'guru'
    ): Promise<{ ok: boolean; needsVerification?: boolean; error?: string }> => {
      setAuthBusy(true);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanName = displayName?.trim();
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName.slice(0, 120) }).catch(
            () => undefined
          );
        }
        await sendEmailVerification(cred.user).catch(() => undefined);
        await ensureUserProfile(cred.user, preferredRole).catch(() => undefined);
        await fetchServerEntitlement(cred.user);
        return { ok: true, needsVerification: !cred.user.emailVerified };
      } catch (error) {
        return {
          ok: false,
          error: mapFirebaseAuthError(error, 'Gagal mendaftar menggunakan email.'),
        };
      } finally {
        setAuthBusy(false);
      }
    },
    [ensureUserProfile, fetchServerEntitlement]
  );

  const signInWithEmail = useCallback(
    async (
      email: string,
      password: string,
      preferredRole: UserRole = 'guru'
    ): Promise<{ ok: boolean; needsVerification?: boolean; error?: string }> => {
      setAuthBusy(true);
      try {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await ensureUserProfile(cred.user, preferredRole).catch(() => undefined);
        await fetchServerEntitlement(cred.user);
        return { ok: true, needsVerification: !cred.user.emailVerified };
      } catch (error) {
        return {
          ok: false,
          error: mapFirebaseAuthError(error, 'Gagal masuk menggunakan email dan kata sandi.'),
        };
      } finally {
        setAuthBusy(false);
      }
    },
    [ensureUserProfile, fetchServerEntitlement]
  );

  const resendVerificationEmail = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    const current = auth.currentUser;
    if (!current) return { ok: false, error: 'Tidak ada akun yang sedang masuk.' };
    setAuthBusy(true);
    try {
      await sendEmailVerification(current);
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: mapFirebaseAuthError(error, 'Gagal mengirim ulang email verifikasi.'),
      };
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const reloadUserStatus = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    setAuthBusy(true);
    try {
      await reload(current);
      setUser(auth.currentUser);
      if (auth.currentUser) {
        await ensureUserProfile(auth.currentUser, 'guru').catch(() => undefined);
        await fetchServerEntitlement(auth.currentUser);
      }
      return Boolean(auth.currentUser?.emailVerified);
    } finally {
      setAuthBusy(false);
    }
  }, [ensureUserProfile, fetchServerEntitlement]);

  const signOutGoogle = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      setPlanTier('free');
      setIsGoogleAdmin(false);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const refreshEntitlement = useCallback(async () => {
    await fetchServerEntitlement(auth.currentUser);
  }, [fetchServerEntitlement]);

  const syncUserRole = useCallback(async (role: UserRole) => {
    const current = auth.currentUser;
    if (!current) return;
    const path = `users/${current.uid}`;
    try {
      await updateDoc(doc(db, 'users', current.uid), {
        role,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }, []);

  return (
    <FirebaseAuthContext.Provider
      value={{
        authReady,
        user,
        planTier,
        isGoogleAdmin,
        authBusy,
        signInWithGoogle,
        registerWithEmail,
        signInWithEmail,
        resendVerificationEmail,
        reloadUserStatus,
        signOutGoogle,
        refreshEntitlement,
        syncUserRole,
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth(): FirebaseAuthContextValue {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth harus digunakan di dalam FirebaseAuthProvider.');
  }
  return ctx;
}

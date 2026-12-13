import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleProvider, logAndFormatFirestoreError, OperationType } from '../lib/firebase';
import { clearDriveSession } from '../lib/googleDriveBackup';
import { logActivity } from '../lib/activityLogger';
import { localNowTimeLabel, localTodayISO } from '../lib/formatters';
import {
  BOOTSTRAPPED_MANAGER_EMAIL,
  FIELD_LIMITS,
  Permission,
  SYSTEM_ROLES_SEED,
  type EmployeeAttendance,
  type RoleDefinition,
  type StaffInvite,
  type UserProfile,
} from '../types/lpk';

interface AuthContextValue {
  firebaseUser: User | null;
  authReady: boolean;
  profile: UserProfile | null;
  profileLoading: boolean;
  roles: RoleDefinition[];
  activeRole: RoleDefinition | null;
  previewRoleId: string | null;
  setPreviewRoleId: (roleId: string | null) => void;
  effectiveRole: RoleDefinition | null;
  isManager: boolean;
  hasPermission: (perm: Permission) => boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  logUserAction: (action: string, module: string, details: string, targetId?: string) => Promise<void>;
  authError: string | null;
  attendanceDateKey: string;
  todayAttendance: EmployeeAttendance | null;
  attendanceLoading: boolean;
  submitDailyAttendance: (selfieDataUrl: string, notes?: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function sanitizeEmailToId(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 128);
}

function getAttendanceSessionFlagKey(uid: string, dateKey: string): string {
  return `lpk_att_session_${uid}_${dateKey}`;
}

function getCompactDeviceInfo(): string {
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent || '';
  const platform = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(ua)
      ? 'iOS'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Perangkat';
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Browser';
  return `${browser} · ${platform}`.slice(0, 120);
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [previewRoleId, setPreviewRoleId] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Daily Attendance & Login Session State
  const [attendanceDateKey, setAttendanceDateKey] = useState<string>(() => localTodayISO());
  const [todayAttendance, setTodayAttendance] = useState<EmployeeAttendance | null>(null);
  const [attendanceLoading, setAttendanceLoading] = useState<boolean>(true);
  const sessionTrackedRef = useRef<string | null>(null);
  const freshLoginRef = useRef<boolean>(false);
  const profileRef = useRef<UserProfile | null>(null);
  const activeRoleRef = useRef<RoleDefinition | null>(null);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    const syncDate = () => {
      const latestDate = localTodayISO();
      setAttendanceDateKey((prev) => (prev === latestDate ? prev : latestDate));
    };
    const intervalId = window.setInterval(syncDate, 30000);
    window.addEventListener('focus', syncDate);
    document.addEventListener('visibilitychange', syncDate);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncDate);
      document.removeEventListener('visibilitychange', syncDate);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        clearDriveSession();
        setProfile(null);
        setRoles([]);
        setPreviewRoleId(null);
        setProfileLoading(false);
        setTodayAttendance(null);
        setAttendanceLoading(false);
        sessionTrackedRef.current = null;
      }
    });
    return unsubscribe;
  }, []);

  // Ensure user profile exists and subscribe to real-time updates
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    let cancelled = false;
    setProfileLoading(true);
    const currentUser = firebaseUser;
    const uid = currentUser.uid;
    const email = (currentUser.email || '').toLowerCase();
    const isBootstrapped = email === BOOTSTRAPPED_MANAGER_EMAIL && currentUser.emailVerified;
    const userRef = doc(db, 'users', uid);

    const unsubContainer: { unsub?: () => void } = {};
    const isFreshSignIn = freshLoginRef.current;
    freshLoginRef.current = false;

    async function verifyAndSubscribeUserProfile() {
      try {
        const snap = await getDoc(userRef);
        if (cancelled) return;

        if (!snap.exists()) {
          let assignedRoleId = isBootstrapped ? 'manajer' : '';
          let assignedDivision = isBootstrapped ? 'Eksekutif & Manajemen' : '';
          let authorized = isBootstrapped;

          if (!isBootstrapped && email && currentUser.emailVerified) {
            const inviteKey = sanitizeEmailToId(email);
            try {
              const inviteSnap = await getDoc(doc(db, 'staffInvites', inviteKey));
              if (inviteSnap.exists()) {
                const inviteData = inviteSnap.data() as StaffInvite;
                assignedRoleId = inviteData.roleId;
                assignedDivision = inviteData.division;
                authorized = true;
              }
            } catch {
              authorized = false;
            }
          }

          if (!authorized) {
            setAuthError(
              `Akses ditolak: Email Google (${currentUser.email || '-'}) belum terdaftar sebagai staf LPK. Silakan hubungi Manajer untuk mendaftarkan email Anda terlebih dahulu.`
            );
            setProfile(null);
            setProfileLoading(false);
            await signOut(auth).catch(() => {});
            return;
          }

          const newProfile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
            uid,
            email: currentUser.email || '',
            displayName: (currentUser.displayName || email.split('@')[0] || 'Staf LPK').slice(0, 100),
            roleId: assignedRoleId,
            division: assignedDivision,
            status: 'active',
          };

          await setDoc(userRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          if (!isBootstrapped && email) {
            try {
              await deleteDoc(doc(db, 'staffInvites', sanitizeEmailToId(email)));
            } catch {
              // Cleanup optional
            }
          }

          logActivity({
            actorUid: uid,
            actorName: newProfile.displayName,
            actorEmail: newProfile.email,
            actorRole: assignedRoleId,
            actorDivision: assignedDivision,
            action: 'FIRST_LOGIN',
            module: 'Auth',
            targetId: uid,
            details: `Akun staf terotorisasi diaktifkan sebagai ${assignedRoleId} (${assignedDivision}).`,
          }).catch(() => {});
        } else {
          const existingProfile = snap.data() as UserProfile;
          if (!isBootstrapped && existingProfile.status !== 'active') {
            const reason =
              existingProfile.status === 'suspended'
                ? `Akses ditolak: Akun staf (${currentUser.email || '-'}) berstatus nonaktif. Hubungi Manajer untuk mengaktifkan kembali akses Anda.`
                : `Akses ditolak: Akun (${currentUser.email || '-'}) belum terdaftar aktif sebagai staf resmi LPK.`;
            setAuthError(reason);
            setProfile(null);
            setProfileLoading(false);
            await signOut(auth).catch(() => {});
            return;
          }

          if (isFreshSignIn) {
            logActivity({
              actorUid: uid,
              actorName: existingProfile.displayName || currentUser.displayName || 'Staf LPK',
              actorEmail: existingProfile.email || currentUser.email || '',
              actorRole: existingProfile.roleId || 'Staf',
              actorDivision: existingProfile.division || 'Internal LPK',
              action: 'LOGIN',
              module: 'Auth',
              targetId: uid,
              details: 'Pengguna berhasil masuk ke portal internal LPK.',
            }).catch(() => {});
          }
        }

        if (cancelled) return;

        unsubContainer.unsub = onSnapshot(
          userRef,
          (snapshot) => {
            if (cancelled) return;
            if (!snapshot.exists()) {
              if (!isBootstrapped) {
                setAuthError(
                  `Akses dicabut: Email (${currentUser.email || '-'}) tidak lagi terdaftar sebagai staf LPK.`
                );
                setProfile(null);
                setProfileLoading(false);
                signOut(auth).catch(() => {});
              }
              return;
            }
            const nextProfile = snapshot.data() as UserProfile;
            if (!isBootstrapped && nextProfile.status !== 'active') {
              setAuthError(
                `Akses ditolak: Akun staf (${nextProfile.email}) berstatus nonaktif.`
              );
              setProfile(null);
              setProfileLoading(false);
              signOut(auth).catch(() => {});
              return;
            }
            setProfile(nextProfile);
            setProfileLoading(false);
          },
          (error) => {
            if (!cancelled) {
              setAuthError(logAndFormatFirestoreError(error, OperationType.GET, `users/${uid}`));
              setProfileLoading(false);
            }
          }
        );
      } catch (error) {
        if (!cancelled) {
          setAuthError(logAndFormatFirestoreError(error, OperationType.WRITE, `users/${uid}`));
          setProfileLoading(false);
        }
      }
    }

    verifyAndSubscribeUserProfile();

    return () => {
      cancelled = true;
      unsubContainer.unsub?.();
    };
  }, [authReady, firebaseUser]);

  // Subscribe to roles collection once user is active or bootstrapped manager
  const isBootstrappedManager = useMemo(() => {
    return (
      !!firebaseUser &&
      firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_MANAGER_EMAIL &&
      firebaseUser.emailVerified
    );
  }, [firebaseUser]);

  const isActiveUser = useMemo(() => {
    return isBootstrappedManager || profile?.status === 'active';
  }, [isBootstrappedManager, profile]);

  useEffect(() => {
    if (!authReady || !firebaseUser || !isActiveUser) return;

    const rolesRef = collection(db, 'roles');
    let seededOnce = false;

    const unsubRoles = onSnapshot(
      rolesRef,
      async (snapshot) => {
        if (snapshot.empty && isBootstrappedManager && !seededOnce) {
          seededOnce = true;
          try {
            const batch = writeBatch(db);
            for (const roleSeed of SYSTEM_ROLES_SEED) {
              batch.set(doc(db, 'roles', roleSeed.id), {
                ...roleSeed,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            await batch.commit();
          } catch (error) {
            setAuthError(logAndFormatFirestoreError(error, OperationType.WRITE, 'roles'));
          }
          return;
        }

        const list = snapshot.docs.map((d) => d.data() as RoleDefinition);
        list.sort((a, b) => (a.isSystem === b.isSystem ? a.name.localeCompare(b.name) : a.isSystem ? -1 : 1));
        setRoles(list);
      },
      (error) => {
        setAuthError(logAndFormatFirestoreError(error, OperationType.LIST, 'roles'));
      }
    );

    return unsubRoles;
  }, [authReady, firebaseUser, isActiveUser, isBootstrappedManager]);

  const activeRole = useMemo(() => {
    if (!profile && !isBootstrappedManager) return null;
    const targetId = isBootstrappedManager ? 'manajer' : profile?.roleId;
    const found = roles.find((r) => r.id === targetId);
    if (found) return found;
    const fallback = SYSTEM_ROLES_SEED.find((r) => r.id === targetId);
    return fallback ? ({ ...fallback } as RoleDefinition) : null;
  }, [profile, roles, isBootstrappedManager]);

  const isManager = useMemo(() => {
    return isBootstrappedManager || (profile?.status === 'active' && profile?.roleId === 'manajer');
  }, [isBootstrappedManager, profile]);

  const effectiveRole = useMemo(() => {
    if (isManager && previewRoleId) {
      const preview = roles.find((r) => r.id === previewRoleId);
      if (preview) return preview;
    }
    return activeRole;
  }, [isManager, previewRoleId, roles, activeRole]);

  useEffect(() => {
    activeRoleRef.current = activeRole;
  }, [activeRole]);

  const hasPermission = useCallback(
    (perm: Permission): boolean => {
      if (isManager && !previewRoleId) return true;
      if (isManager && previewRoleId && effectiveRole) {
        return effectiveRole.permissions.includes(perm);
      }
      if (!isActiveUser || !activeRole) return false;
      return activeRole.permissions.includes(perm);
    },
    [isManager, previewRoleId, effectiveRole, isActiveUser, activeRole]
  );

  const logUserAction = useCallback(
    async (action: string, module: string, details: string, targetId = '') => {
      if (!firebaseUser || (!isActiveUser && !isBootstrappedManager)) return;
      await logActivity({
        actorUid: firebaseUser.uid,
        actorName: profile?.displayName || firebaseUser.displayName || 'Staf LPK',
        actorEmail: profile?.email || firebaseUser.email || '',
        actorRole: activeRole?.name || profile?.roleId || 'Manajer',
        actorDivision: activeRole?.division || profile?.division || 'Eksekutif',
        action,
        module,
        targetId,
        details,
      });
    },
    [firebaseUser, isActiveUser, isBootstrappedManager, profile, activeRole]
  );

  // Monitor today's attendance document for non-Manager active staff & track same-day re-logins
  useEffect(() => {
    if (!authReady || !firebaseUser || !isActiveUser || isManager) {
      setTodayAttendance(null);
      setAttendanceLoading(false);
      return;
    }

    let cancelled = false;
    setAttendanceLoading(true);
    const uid = firebaseUser.uid;
    const attendanceId = `${uid}_${attendanceDateKey}`;
    const attendanceRef = doc(db, 'attendances', attendanceId);

    const unsubAttendance = onSnapshot(
      attendanceRef,
      (snapshot) => {
        if (cancelled) return;
        if (snapshot.exists()) {
          const data = {
            ...(snapshot.data() as Omit<EmployeeAttendance, 'id'>),
            id: snapshot.id,
          };
          setTodayAttendance(data);
          setAttendanceLoading(false);

          const sessionFlagKey = getAttendanceSessionFlagKey(uid, attendanceDateKey);
          const alreadyTrackedInTab =
            sessionTrackedRef.current === attendanceId ||
            (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(sessionFlagKey) === '1');

          if (!alreadyTrackedInTab) {
            sessionTrackedRef.current = attendanceId;
            try {
              sessionStorage.setItem(sessionFlagKey, '1');
            } catch {
              // ignore storage errors
            }

            const nowTime = localNowTimeLabel();
            const nextSessions = Math.min(1000, (data.loginSessions || 1) + 1);
            updateDoc(attendanceRef, {
              loginSessions: nextSessions,
              lastLoginAt: nowTime,
              deviceInfo: getCompactDeviceInfo(),
              updatedAt: serverTimestamp(),
            }).catch(() => {});

            const latestProfile = profileRef.current;
            const latestRole = activeRoleRef.current;
            logActivity({
              actorUid: uid,
              actorName: latestProfile?.displayName || firebaseUser.displayName || 'Staf LPK',
              actorEmail: latestProfile?.email || firebaseUser.email || '',
              actorRole: latestRole?.name || latestProfile?.roleId || 'Staf',
              actorDivision: latestRole?.division || latestProfile?.division || 'Internal LPK',
              action: 'LOGIN_SESSION_RESUMED',
              module: 'Absensi',
              targetId: attendanceId,
              details: `Masuk kembali di hari yang sama (${attendanceDateKey}) — sesi ke-${nextSessions} tanpa selfie ulang.`,
            }).catch(() => {});
          }
        } else {
          setTodayAttendance(null);
          setAttendanceLoading(false);
          sessionTrackedRef.current = null;
        }
      },
      (error) => {
        if (!cancelled) {
          setAuthError(logAndFormatFirestoreError(error, OperationType.GET, `attendances/${attendanceId}`));
          setAttendanceLoading(false);
        }
      }
    );

    return () => {
      cancelled = true;
      unsubAttendance();
    };
  }, [authReady, firebaseUser, isActiveUser, isManager, attendanceDateKey]);

  const submitDailyAttendance = useCallback(
    async (selfieDataUrl: string, notes = '') => {
      if (!firebaseUser || !isActiveUser) {
        throw new Error('Sesi pengguna belum aktif.');
      }
      const trimmedSelfie = selfieDataUrl.trim();
      if (!trimmedSelfie.startsWith('data:image/') || trimmedSelfie.length > FIELD_LIMITS.SELFIE_MAX_BYTES) {
        throw new Error('Ukuran foto selfie melebihi batas atau format tidak valid. Silakan potret ulang.');
      }

      const dateKey = localTodayISO();
      const nowTime = localNowTimeLabel();
      const uid = firebaseUser.uid;
      const attendanceId = `${uid}_${dateKey}`;
      const sessionFlagKey = getAttendanceSessionFlagKey(uid, dateKey);

      const userName = (profile?.displayName || firebaseUser.displayName || 'Staf LPK').slice(0, 100);
      const userEmail = (profile?.email || firebaseUser.email || 'staff@lpk.local').slice(0, 120);
      const roleName = (activeRole?.name || (isBootstrappedManager ? 'Manajer' : profile?.roleId) || 'Staf LPK').slice(0, 60);
      const division = (activeRole?.division || profile?.division || 'Internal LPK').slice(0, 60);

      sessionTrackedRef.current = attendanceId;
      try {
        sessionStorage.setItem(sessionFlagKey, '1');
      } catch {
        // ignore storage errors
      }

      try {
        await setDoc(doc(db, 'attendances', attendanceId), {
          uid,
          userName,
          userEmail,
          roleName,
          division,
          date: dateKey,
          checkInTime: nowTime,
          selfieDataUrl: trimmedSelfie,
          notes: notes.trim().slice(0, FIELD_LIMITS.ATTENDANCE_NOTES_MAX),
          loginSessions: 1,
          lastLoginAt: nowTime,
          deviceInfo: getCompactDeviceInfo(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        sessionTrackedRef.current = null;
        try {
          sessionStorage.removeItem(sessionFlagKey);
        } catch {
          // ignore
        }
        throw new Error(logAndFormatFirestoreError(error, OperationType.CREATE, `attendances/${attendanceId}`));
      }

      logActivity({
        actorUid: uid,
        actorName: userName,
        actorEmail: userEmail,
        actorRole: roleName,
        actorDivision: division,
        action: 'ATTENDANCE_CHECKIN',
        module: 'Absensi',
        targetId: attendanceId,
        details: `Verifikasi kehadiran selfie berhasil dicatat pada ${dateKey} pukul ${nowTime}.`,
      }).catch(() => {});
    },
    [firebaseUser, isActiveUser, profile, activeRole, isBootstrappedManager]
  );

  const signInWithGoogle = async () => {
    setAuthError(null);
    freshLoginRef.current = true;
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      freshLoginRef.current = false;
      const msg = error instanceof Error ? error.message : 'Gagal masuk dengan Google.';
      setAuthError(msg);
    }
  };

  const logout = async () => {
    if (firebaseUser) {
      const sessionFlagKey = getAttendanceSessionFlagKey(firebaseUser.uid, attendanceDateKey);
      try {
        sessionStorage.removeItem(sessionFlagKey);
      } catch {
        // ignore
      }
      if (isActiveUser || isBootstrappedManager) {
        await logUserAction('LOGOUT', 'Auth', 'Pengguna keluar dari portal internal LPK.', firebaseUser.uid).catch(() => {});
      }
    }
    clearDriveSession();
    sessionTrackedRef.current = null;
    setPreviewRoleId(null);
    setTodayAttendance(null);
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        authReady,
        profile,
        profileLoading,
        roles,
        activeRole,
        previewRoleId,
        setPreviewRoleId,
        effectiveRole,
        isManager,
        hasPermission,
        signInWithGoogle,
        logout,
        logUserAction,
        authError,
        attendanceDateKey,
        todayAttendance,
        attendanceLoading,
        submitDailyAttendance,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

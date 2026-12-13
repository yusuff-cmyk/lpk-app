import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  MailCheck,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { sanitizeEmailToId, useAuth } from '../../contexts/AuthContext';
import { db, logAndFormatFirestoreError, OperationType } from '../../lib/firebase';
import {
  BOOTSTRAPPED_MANAGER_EMAIL,
  Permission,
  type Candidate,
  type EmployeeAttendance,
  type Sponsor,
  type StaffInvite,
  type UserProfile,
} from '../../types/lpk';
import { PaginationBar } from '../PaginationBar';
import { SponsorsView } from './SponsorsView';

interface StaffSponsorsViewProps {
  sponsors: Sponsor[];
  candidates: Candidate[];
}

type TeamSubTab = 'staff' | 'sponsors';

export const StaffSponsorsView: React.FC<StaffSponsorsViewProps> = ({
  sponsors,
  candidates,
}) => {
  const {
    firebaseUser,
    roles,
    isManager,
    previewRoleId,
    hasPermission,
    attendanceDateKey,
    logUserAction,
  } = useAuth();

  const effectiveIsManager = isManager && !previewRoleId;
  const canViewStaff = effectiveIsManager;
  const canViewSponsors =
    effectiveIsManager ||
    hasPermission(Permission.MANAGE_SPONSORS) ||
    hasPermission(Permission.MANAGE_CANDIDATES) ||
    hasPermission(Permission.MANAGE_MARKETING);

  const [subTab, setSubTab] = useState<TeamSubTab>(() =>
    canViewStaff ? 'staff' : 'sponsors'
  );

  useEffect(() => {
    if (subTab === 'staff' && !canViewStaff && canViewSponsors) {
      setSubTab('sponsors');
    } else if (subTab === 'sponsors' && !canViewSponsors && canViewStaff) {
      setSubTab('staff');
    }
  }, [subTab, canViewStaff, canViewSponsors]);

  // Staff & Employees state (Manager only)
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [invites, setInvites] = useState<(StaffInvite & { id: string })[]>([]);
  const [todayAttendances, setTodayAttendances] = useState<EmployeeAttendance[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);

  // Filters & Pagination
  const [search, setSearch] = useState('');
  const [divisionFilter, setDivisionFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'active' | 'pending' | 'suspended'>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modals & Action Feedback
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    email: '',
    displayName: '',
    roleId: 'administrasi',
  });
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!canViewStaff) {
      setUsers([]);
      setInvites([]);
      setTodayAttendances([]);
      setLoadingStaff(false);
      return;
    }

    setLoadingStaff(true);
    setErrorMsg(null);

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setUsers(snap.docs.map((d) => d.data() as UserProfile));
        setLoadingStaff(false);
      },
      (err) => {
        setErrorMsg(logAndFormatFirestoreError(err, OperationType.LIST, 'users'));
        setLoadingStaff(false);
      }
    );

    const unsubInvites = onSnapshot(
      query(collection(db, 'staffInvites'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => {
        setInvites(snap.docs.map((d) => ({ ...(d.data() as StaffInvite), id: d.id })));
      },
      (err) => setErrorMsg(logAndFormatFirestoreError(err, OperationType.LIST, 'staffInvites'))
    );

    const unsubAttendances = onSnapshot(
      query(
        collection(db, 'attendances'),
        where('date', '==', attendanceDateKey),
        limit(100)
      ),
      (snap) => {
        setTodayAttendances(
          snap.docs.map((d) => ({
            ...(d.data() as Omit<EmployeeAttendance, 'id'>),
            id: d.id,
          }))
        );
      },
      () => {
        // Non-blocking: attendance badge simply remains unavailable if denied
      }
    );

    return () => {
      unsubUsers();
      unsubInvites();
      unsubAttendances();
    };
  }, [canViewStaff, attendanceDateKey]);

  const todayAttendanceByUid = useMemo(() => {
    const map = new Map<string, EmployeeAttendance>();
    for (const att of todayAttendances) {
      map.set(att.uid, att);
    }
    return map;
  }, [todayAttendances]);

  const roleNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of roles) {
      map.set(r.id, r.name);
    }
    return map;
  }, [roles]);

  const divisionOptions = useMemo(() => {
    const set = new Set<string>();
    for (const u of users) {
      if (u.division) set.add(u.division);
    }
    for (const r of roles) {
      if (r.division) set.add(r.division);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [users, roles]);

  const staffStats = useMemo(() => {
    const activeCount = users.filter((u) => u.status === 'active').length;
    const pendingOrSuspended = users.filter((u) => u.status !== 'active').length;
    const activeDivisions = new Set(users.filter((u) => u.status === 'active').map((u) => u.division)).size;
    return {
      totalUsers: users.length,
      activeCount,
      pendingOrSuspended,
      presentTodayCount: todayAttendances.length,
      invitesCount: invites.length,
      activeDivisions,
    };
  }, [users, todayAttendances, invites]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (divisionFilter !== 'ALL' && u.division !== divisionFilter) return false;
      if (statusFilter !== 'ALL' && u.status !== statusFilter) return false;
      if (!q) return true;
      const roleLabel = (roleNameById.get(u.roleId) || u.roleId).toLowerCase();
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.division.toLowerCase().includes(q) ||
        roleLabel.includes(q)
      );
    });
  }, [users, search, divisionFilter, statusFilter, roleNameById]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, divisionFilter, statusFilter, pageSize]);

  const paginatedUsers = useMemo(() => {
    const totalPages = Math.max(1, Math.ceil(filteredUsers.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const start = (safePage - 1) * pageSize;
    return filteredUsers.slice(start, start + pageSize);
  }, [filteredUsers, currentPage, pageSize]);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !canViewStaff || saving) return;
    setErrorMsg(null);
    const email = inviteForm.email.trim().toLowerCase();
    if (!email.includes('@')) {
      setErrorMsg('Masukkan alamat email Google staf yang valid.');
      return;
    }
    const targetRole = roles.find((r) => r.id === inviteForm.roleId);
    if (!targetRole) {
      setErrorMsg('Pilih role/divisi yang valid.');
      return;
    }

    setSaving(true);
    try {
      const inviteId = sanitizeEmailToId(email);
      await setDoc(doc(db, 'staffInvites', inviteId), {
        email,
        displayName: inviteForm.displayName.trim().slice(0, 100) || email.split('@')[0],
        roleId: targetRole.id,
        division: targetRole.division,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      await logUserAction(
        'INVITE_STAFF',
        'Staf & Karyawan',
        `Mengundang staf ${email} ke divisi ${targetRole.division} (${targetRole.name}).`,
        inviteId
      );
      setInviteModalOpen(false);
      setInviteForm({ email: '', displayName: '', roleId: 'administrasi' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      setErrorMsg(logAndFormatFirestoreError(error, OperationType.CREATE, 'staffInvites'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInvite = async (inv: StaffInvite & { id: string }) => {
    if (!canViewStaff) return;
    setErrorMsg(null);
    try {
      await deleteDoc(doc(db, 'staffInvites', inv.id));
      await logUserAction(
        'REVOKE_INVITE',
        'Staf & Karyawan',
        `Membatalkan undangan staf ${inv.email}.`,
        inv.id
      );
    } catch (error) {
      setErrorMsg(logAndFormatFirestoreError(error, OperationType.DELETE, `staffInvites/${inv.id}`));
    }
  };

  const handleUpdateUserAccess = async (
    targetUser: UserProfile,
    newRoleId: string,
    newStatus: 'active' | 'pending' | 'suspended'
  ) => {
    if (!canViewStaff) return;
    setErrorMsg(null);
    const selectedRole = roles.find((r) => r.id === newRoleId);
    const division = selectedRole?.division || targetUser.division;
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        roleId: newRoleId,
        division,
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
      await logUserAction(
        'UPDATE_USER_ACCESS',
        'Staf & Karyawan',
        `Mengubah akses ${targetUser.email} menjadi role ${newRoleId} (${division}), status: ${newStatus}.`,
        targetUser.uid
      );
    } catch (error) {
      setErrorMsg(logAndFormatFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`));
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!canViewStaff || !deleteTarget) return;
    if (
      deleteTarget.uid === firebaseUser?.uid ||
      deleteTarget.email.toLowerCase() === BOOTSTRAPPED_MANAGER_EMAIL
    ) {
      setDeleteTarget(null);
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      await deleteDoc(doc(db, 'users', deleteTarget.uid));
      logUserAction(
        'DELETE_USER',
        'Staf & Karyawan',
        `Menghapus pendaftaran staf ${deleteTarget.email} dari sistem.`,
        deleteTarget.uid
      ).catch(() => {});
      setDeleteTarget(null);
    } catch (error) {
      setErrorMsg(logAndFormatFirestoreError(error, OperationType.DELETE, `users/${deleteTarget.uid}`));
    } finally {
      setSaving(false);
    }
  };

  // Non-manager staff with sponsor permissions see Sponsor & Referal directly
  if (!canViewStaff && canViewSponsors) {
    return <SponsorsView sponsors={sponsors} candidates={candidates} />;
  }

  if (inviteModalOpen && canViewStaff && !deleteTarget) {
    return (
      <div className="space-y-5 max-w-2xl mx-auto">
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setInviteModalOpen(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3.5 py-2 text-xs font-semibold text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-700"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali
            </button>
            <div>
              <h2 className="text-base font-bold text-graphite-900 dark:text-graphite-100 text-balance">
                Daftarkan Akun Google Staf LPK
              </h2>
              <p className="text-xs text-graphite-500 dark:text-graphite-400">
                Pra-daftarkan email Google staf baru dan tetapkan role serta divisinya
              </p>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-3.5 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={handleCreateInvite}
          className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5 sm:p-6 space-y-4 text-xs"
        >
          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1.5">
              Email Google Staf *
            </label>
            <input
              type="email"
              required
              value={inviteForm.email}
              onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
              placeholder="staf@perusahaan.com"
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
            />
          </div>
          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1.5">
              Nama Lengkap Staf *
            </label>
            <input
              type="text"
              required
              value={inviteForm.displayName}
              onChange={(e) => setInviteForm({ ...inviteForm, displayName: e.target.value })}
              placeholder="Nama lengkap karyawan / instruktur"
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
            />
          </div>
          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1.5">
              Tetapkan Role & Divisi *
            </label>
            <select
              value={inviteForm.roleId}
              onChange={(e) => setInviteForm({ ...inviteForm, roleId: e.target.value })}
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} — {r.division}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap justify-end gap-2 pt-4 border-t border-graphite-200 dark:border-graphite-800">
            <button
              type="button"
              onClick={() => {
                setInviteModalOpen(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="min-h-[44px] rounded-lg border border-graphite-200 dark:border-graphite-700 px-4 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-50 px-5 py-2 font-semibold text-white"
            >
              {saving ? 'Menyimpan...' : 'Daftarkan Staf'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Unified Header & Segmented Switcher */}
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-petrol-50 dark:bg-petrol-950/60 border border-petrol-200 dark:border-petrol-800/70 flex items-center justify-center text-petrol-700 dark:text-petrol-400 shrink-0">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-graphite-900 dark:text-graphite-100 text-balance">
              Staf, Karyawan & Mitra Sponsor LPK
            </h2>
            <p className="text-xs text-graphite-500 dark:text-graphite-400">
              Pantau daftar seluruh staf/karyawan internal, penetapan divisi akses, serta data Sponsor & Referal peserta.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-graphite-100 dark:bg-graphite-800 self-start md:self-auto">
          {canViewStaff && (
            <button
              type="button"
              onClick={() => setSubTab('staff')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'staff'
                  ? 'bg-white dark:bg-graphite-900 text-graphite-900 dark:text-graphite-100 shadow-xs'
                  : 'text-graphite-600 dark:text-graphite-400 hover:text-graphite-900 dark:hover:text-graphite-200'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Daftar Staf & Karyawan ({users.length})
            </button>
          )}
          {canViewSponsors && (
            <button
              type="button"
              onClick={() => setSubTab('sponsors')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'sponsors'
                  ? 'bg-white dark:bg-graphite-900 text-graphite-900 dark:text-graphite-100 shadow-xs'
                  : 'text-graphite-600 dark:text-graphite-400 hover:text-graphite-900 dark:hover:text-graphite-200'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              Sponsor & Referal ({sponsors.length})
            </button>
          )}
        </div>
      </div>

      {subTab === 'staff' && canViewStaff && (
        <div className="space-y-6">
          {/* KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-graphite-500 dark:text-graphite-400">
                  Staf & Karyawan Aktif
                </span>
                <Users className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono-tabular text-graphite-900 dark:text-graphite-100">
                {staffStats.activeCount}
              </div>
              <div className="mt-1 text-xs text-graphite-500 dark:text-graphite-400">
                Dari {staffStats.totalUsers} akun terdaftar ({staffStats.pendingOrSuspended} nonaktif/pending)
              </div>
            </div>

            <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-graphite-500 dark:text-graphite-400">
                  Hadir Hari Ini
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono-tabular text-graphite-900 dark:text-graphite-100">
                {staffStats.presentTodayCount}
              </div>
              <div className="mt-1 text-xs text-graphite-500 dark:text-graphite-400 font-mono-tabular">
                Absen selfie tanggal {attendanceDateKey}
              </div>
            </div>

            <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-graphite-500 dark:text-graphite-400">
                  Email Siap Login
                </span>
                <MailCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono-tabular text-graphite-900 dark:text-graphite-100">
                {staffStats.invitesCount}
              </div>
              <div className="mt-1 text-xs text-graphite-500 dark:text-graphite-400">
                Undangan email menunggu login pertama
              </div>
            </div>

            <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-graphite-500 dark:text-graphite-400">
                  Divisi & Sponsor
                </span>
                <Building2 className="w-4 h-4 text-petrol-600 dark:text-petrol-400" />
              </div>
              <div className="mt-2 text-2xl font-bold font-mono-tabular text-graphite-900 dark:text-graphite-100">
                {staffStats.activeDivisions} Divisi
              </div>
              <div className="mt-1 text-xs text-graphite-500 dark:text-graphite-400">
                {sponsors.filter((s) => s.status === 'aktif').length} sponsor aktif terhubung
              </div>
            </div>
          </div>

          {errorMsg && !inviteModalOpen && !deleteTarget && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="font-semibold hover:underline shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {/* Toolbar */}
          <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-graphite-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, email, jabatan, atau divisi..."
                  className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 pl-9 pr-3 py-2 text-xs text-graphite-900 dark:text-graphite-100 focus:outline-none focus:ring-2 focus:ring-petrol-600/30 focus:border-petrol-600"
                />
              </div>

              <select
                value={divisionFilter}
                onChange={(e) => setDivisionFilter(e.target.value)}
                className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs text-graphite-800 dark:text-graphite-100"
              >
                <option value="ALL">Semua Divisi</option>
                {divisionOptions.map((divName) => (
                  <option key={divName} value={divName}>
                    {divName}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'ALL' | 'active' | 'pending' | 'suspended')
                }
                className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs text-graphite-800 dark:text-graphite-100"
              >
                <option value="ALL">Semua Status</option>
                <option value="active">Aktif</option>
                <option value="pending">Menunggu Persetujuan</option>
                <option value="suspended">Dinonaktifkan</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setInviteModalOpen(true);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-1.5 min-h-[44px] rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap self-start sm:self-auto"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Daftarkan Email Staf
            </button>
          </div>

          {/* Staff & Employees Directory Table */}
          <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-graphite-200 dark:border-graphite-800">
              <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
                Daftar Staf & Karyawan LPK
              </h3>
              <p className="text-xs text-graphite-500 dark:text-graphite-400">
                Seluruh akun staf dan karyawan yang terdaftar beserta divisi, status kehadiran hari ini, dan kontrol akses
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-graphite-50 dark:bg-graphite-800/60 text-graphite-500 dark:text-graphite-400 border-b border-graphite-200 dark:border-graphite-800">
                  <tr>
                    <th className="px-4 py-3 font-medium">Nama & Email Karyawan</th>
                    <th className="px-4 py-3 font-medium">Role / Jabatan</th>
                    <th className="px-4 py-3 font-medium">Divisi</th>
                    <th className="px-4 py-3 font-medium">Kehadiran Hari Ini</th>
                    <th className="px-4 py-3 font-medium">Status Akses</th>
                    <th className="px-4 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-graphite-200 dark:divide-graphite-800">
                  {loadingStaff ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-graphite-500 dark:text-graphite-400">
                        Memuat daftar staf dan karyawan...
                      </td>
                    </tr>
                  ) : paginatedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-graphite-500 dark:text-graphite-400">
                        Tidak ada staf atau karyawan yang cocok dengan filter pencarian.
                      </td>
                    </tr>
                  ) : (
                    paginatedUsers.map((u) => {
                      const isSelfBootstrapped =
                        u.email.toLowerCase() === BOOTSTRAPPED_MANAGER_EMAIL ||
                        u.uid === firebaseUser?.uid;
                      const att = todayAttendanceByUid.get(u.uid);
                      const isUserManager = u.roleId === 'manajer';

                      return (
                        <tr key={u.uid} className="hover:bg-graphite-50 dark:hover:bg-graphite-800/40">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-graphite-900 dark:text-graphite-100">
                                {u.displayName}
                              </span>
                              {isSelfBootstrapped && (
                                <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-petrol-50 dark:bg-petrol-950/60 text-petrol-700 dark:text-petrol-300 border border-petrol-200 dark:border-petrol-800">
                                  Manajer Utama
                                </span>
                              )}
                            </div>
                            <div className="text-graphite-500 dark:text-graphite-400">{u.email}</div>
                          </td>

                          <td className="px-4 py-3">
                            <select
                              disabled={isSelfBootstrapped}
                              value={u.roleId}
                              onChange={(e) =>
                                handleUpdateUserAccess(
                                  u,
                                  e.target.value,
                                  u.status === 'pending' ? 'active' : u.status
                                )
                              }
                              className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-2.5 py-1.5 text-xs text-graphite-900 dark:text-graphite-100 disabled:opacity-60"
                            >
                              {u.roleId === 'pending' && (
                                <option value="pending">Belum Ditetapkan</option>
                              )}
                              {roles.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name}
                                </option>
                              ))}
                            </select>
                          </td>

                          <td className="px-4 py-3 text-graphite-700 dark:text-graphite-200">
                            {u.division}
                          </td>

                          <td className="px-4 py-3 whitespace-nowrap">
                            {att ? (
                              <div className="inline-flex items-center gap-1.5 font-mono-tabular text-emerald-700 dark:text-emerald-400 font-medium">
                                <Clock className="w-3.5 h-3.5" />
                                <span>
                                  Masuk {att.checkInTime} ({att.loginSessions}x)
                                </span>
                              </div>
                            ) : isUserManager ? (
                              <span className="text-graphite-500 dark:text-graphite-400">
                                Bebas Wajib Absen
                              </span>
                            ) : (
                              <span className="text-graphite-400 dark:text-graphite-500">
                                Belum Absen Hari Ini
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3">
                            <select
                              disabled={isSelfBootstrapped}
                              value={u.status}
                              onChange={(e) =>
                                handleUpdateUserAccess(
                                  u,
                                  u.roleId === 'pending' ? 'administrasi' : u.roleId,
                                  e.target.value as 'active' | 'pending' | 'suspended'
                                )
                              }
                              className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-2.5 py-1.5 text-xs text-graphite-900 dark:text-graphite-100 disabled:opacity-60"
                            >
                              <option value="active">Aktif</option>
                              <option value="pending">Menunggu Persetujuan</option>
                              <option value="suspended">Dinonaktifkan</option>
                            </select>
                          </td>

                          <td className="px-4 py-3 text-right">
                            {!isSelfBootstrapped && (
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(u)}
                                className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                                title="Hapus Pendaftaran Staf"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {filteredUsers.length > 0 && (
              <PaginationBar
                currentPage={currentPage}
                totalItems={filteredUsers.length}
                pageSize={pageSize}
                itemLabel="staf & karyawan"
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            )}
          </div>

          {/* Pending Staff Invites Table */}
          <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-graphite-200 dark:border-graphite-800">
              <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
                Email Staf Terdaftar / Siap Login ({invites.length})
              </h3>
              <p className="text-xs text-graphite-500 dark:text-graphite-400">
                Hanya email Google di daftar ini (atau staf aktif di atas) yang diizinkan masuk ke portal LPK
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-graphite-50 dark:bg-graphite-800/60 text-graphite-500 dark:text-graphite-400 border-b border-graphite-200 dark:border-graphite-800">
                  <tr>
                    <th className="px-4 py-3 font-medium">Email Google Staf</th>
                    <th className="px-4 py-3 font-medium">Nama</th>
                    <th className="px-4 py-3 font-medium">Role & Divisi</th>
                    <th className="px-4 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-graphite-200 dark:divide-graphite-800">
                  {invites.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-graphite-500 dark:text-graphite-400">
                        Belum ada undangan staf tertunda.
                      </td>
                    </tr>
                  ) : (
                    invites.map((inv) => (
                      <tr key={inv.id} className="hover:bg-graphite-50 dark:hover:bg-graphite-800/40">
                        <td className="px-4 py-3 font-medium text-graphite-900 dark:text-graphite-100">
                          {inv.email}
                        </td>
                        <td className="px-4 py-3 text-graphite-600 dark:text-graphite-300">
                          {inv.displayName}
                        </td>
                        <td className="px-4 py-3 text-graphite-700 dark:text-graphite-200">
                          {roleNameById.get(inv.roleId) || inv.roleId} · {inv.division}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteInvite(inv)}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                            title="Batalkan Undangan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'sponsors' && canViewSponsors && (
        <SponsorsView sponsors={sponsors} candidates={candidates} />
      )}

      {/* Delete Staff Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-graphite-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-6 my-auto max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-graphite-200 dark:border-graphite-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
                    Hapus Pendaftaran Staf?
                  </h3>
                  <p className="text-[11px] text-graphite-500 dark:text-graphite-400">
                    Konfirmasi pencabutan akses staf LPK
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeleteTarget(null)}
                className="p-1.5 text-graphite-400 hover:text-graphite-700 dark:hover:text-graphite-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-2.5 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <div className="mt-4 space-y-2.5 text-xs text-graphite-600 dark:text-graphite-300">
              <p>Anda akan menghapus akses akun staf berikut dari sistem portal LPK:</p>
              <div className="rounded-lg border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/50 p-3 space-y-0.5">
                <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                  {deleteTarget.displayName}
                </div>
                <div className="text-graphite-500 dark:text-graphite-400">{deleteTarget.email}</div>
                <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
                  {roleNameById.get(deleteTarget.roleId) || deleteTarget.roleId} · {deleteTarget.division}
                </div>
              </div>
              <p className="text-[11px] text-red-600 dark:text-red-400">
                Pengguna tidak akan bisa masuk lagi ke portal kecuali didaftarkan ulang.
              </p>
            </div>

            <div className="mt-5 pt-3 border-t border-graphite-200 dark:border-graphite-800 flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] rounded-lg border border-graphite-200 dark:border-graphite-700 px-4 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-50 dark:hover:bg-graphite-800"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDeleteUser}
                className="min-h-[44px] rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white"
              >
                {saving ? 'Menghapus...' : 'Ya, Hapus Staf'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  Edit3,
  Plus,
  Shield,
  Trash2,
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
} from 'firebase/firestore';
import { sanitizeEmailToId, useAuth } from '../../contexts/AuthContext';
import { db, logAndFormatFirestoreError, OperationType } from '../../lib/firebase';
import {
  BOOTSTRAPPED_MANAGER_EMAIL,
  FIELD_LIMITS,
  PERMISSION_LABELS,
  Permission,
  type RoleDefinition,
  type StaffInvite,
  type UserProfile,
} from '../../types/lpk';

export const RolesUsersView: React.FC = () => {
  const { firebaseUser, roles, isManager, hasPermission, logUserAction } = useAuth();
  const [subTab, setSubTab] = useState<'roles' | 'users'>('roles');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [invites, setInvites] = useState<(StaffInvite & { id: string })[]>([]);

  const canManageRoles = isManager || hasPermission(Permission.MANAGE_ROLES);
  const canManageUsers = isManager || hasPermission(Permission.MANAGE_USERS);

  // Role modal state
  const [roleModalOpen, setRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDefinition | null>(null);
  const [roleForm, setRoleForm] = useState({
    id: '',
    name: '',
    division: '',
    description: '',
    permissions: [Permission.VIEW_DASHBOARD] as Permission[],
  });

  // Invite modal state
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    email: '',
    displayName: '',
    roleId: 'administrasi',
  });

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isManager) return;
    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => setUsers(snap.docs.map((d) => d.data() as UserProfile)),
      (err) => setErrorMsg(logAndFormatFirestoreError(err, OperationType.LIST, 'users'))
    );
    const unsubInvites = onSnapshot(
      query(collection(db, 'staffInvites'), orderBy('createdAt', 'desc'), limit(50)),
      (snap) => setInvites(snap.docs.map((d) => ({ ...(d.data() as StaffInvite), id: d.id }))),
      (err) => setErrorMsg(logAndFormatFirestoreError(err, OperationType.LIST, 'staffInvites'))
    );
    return () => {
      unsubUsers();
      unsubInvites();
    };
  }, [isManager]);

  const openCreateRole = () => {
    setEditingRole(null);
    setErrorMsg(null);
    setRoleForm({
      id: '',
      name: '',
      division: '',
      description: '',
      permissions: [Permission.VIEW_DASHBOARD],
    });
    setRoleModalOpen(true);
  };

  const openEditRole = (role: RoleDefinition) => {
    setEditingRole(role);
    setErrorMsg(null);
    setRoleForm({
      id: role.id,
      name: role.name,
      division: role.division,
      description: role.description,
      permissions: [...role.permissions],
    });
    setRoleModalOpen(true);
  };

  const togglePermission = (perm: Permission) => {
    setRoleForm((prev) => {
      const exists = prev.permissions.includes(perm);
      const next = exists
        ? prev.permissions.filter((p) => p !== perm)
        : [...prev.permissions, perm];
      return { ...prev, permissions: next };
    });
  };

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageRoles || saving) return;
    setErrorMsg(null);

    const roleId = (editingRole ? editingRole.id : roleForm.id || roleForm.name)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_\-]/g, '_')
      .slice(0, FIELD_LIMITS.ROLE_ID_MAX);

    if (roleId.length < 2) {
      setErrorMsg('ID Role minimal 2 karakter huruf/angka.');
      return;
    }
    if (!editingRole && roles.some((r) => r.id === roleId)) {
      setErrorMsg(`Role dengan ID "${roleId}" sudah terdaftar. Gunakan nama role lain.`);
      return;
    }
    if (roleForm.permissions.length === 0) {
      setErrorMsg('Pilih minimal 1 hak akses izin untuk role ini.');
      return;
    }

    setSaving(true);
    try {
      if (!editingRole) {
        await setDoc(doc(db, 'roles', roleId), {
          id: roleId,
          name: roleForm.name.trim().slice(0, FIELD_LIMITS.ROLE_NAME_MAX),
          division: roleForm.division.trim().slice(0, FIELD_LIMITS.DIVISION_MAX),
          description: roleForm.description.trim().slice(0, FIELD_LIMITS.ROLE_DESC_MAX),
          permissions: roleForm.permissions,
          isSystem: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logUserAction(
          'CREATE_ROLE',
          'RBAC',
          `Membuat role/divisi baru "${roleForm.name}" (${roleForm.division}) dengan ${roleForm.permissions.length} izin.`,
          roleId
        );
      } else {
        await updateDoc(doc(db, 'roles', editingRole.id), {
          name: roleForm.name.trim().slice(0, FIELD_LIMITS.ROLE_NAME_MAX),
          division: roleForm.division.trim().slice(0, FIELD_LIMITS.DIVISION_MAX),
          description: roleForm.description.trim().slice(0, FIELD_LIMITS.ROLE_DESC_MAX),
          permissions: roleForm.permissions,
          updatedAt: serverTimestamp(),
        });
        await logUserAction(
          'UPDATE_ROLE',
          'RBAC',
          `Memperbarui hak akses role "${roleForm.name}" (${roleForm.permissions.length} izin aktif).`,
          editingRole.id
        );
      }
      setRoleModalOpen(false);
    } catch (error) {
      setErrorMsg(
        logAndFormatFirestoreError(
          error,
          editingRole ? OperationType.UPDATE : OperationType.CREATE,
          'roles'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRole = async (role: RoleDefinition) => {
    if (!canManageRoles || role.isSystem) return;
    try {
      await deleteDoc(doc(db, 'roles', role.id));
      await logUserAction('DELETE_ROLE', 'RBAC', `Menghapus role kustom "${role.name}".`, role.id);
    } catch (error) {
      setErrorMsg(logAndFormatFirestoreError(error, OperationType.DELETE, `roles/${role.id}`));
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !canManageUsers || saving) return;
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
        'RBAC',
        `Mengundang staf ${email} ke divisi ${targetRole.division} (${targetRole.name}).`,
        inviteId
      );
      setInviteModalOpen(false);
      setInviteForm({ email: '', displayName: '', roleId: 'administrasi' });
    } catch (error) {
      setErrorMsg(logAndFormatFirestoreError(error, OperationType.CREATE, 'staffInvites'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInvite = async (inv: StaffInvite & { id: string }) => {
    try {
      await deleteDoc(doc(db, 'staffInvites', inv.id));
      await logUserAction('REVOKE_INVITE', 'RBAC', `Membatalkan undangan staf ${inv.email}.`, inv.id);
    } catch (error) {
      setErrorMsg(logAndFormatFirestoreError(error, OperationType.DELETE, `staffInvites/${inv.id}`));
    }
  };

  const handleUpdateUserAccess = async (
    targetUser: UserProfile,
    newRoleId: string,
    newStatus: 'active' | 'pending' | 'suspended'
  ) => {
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
        'RBAC',
        `Mengubah akses ${targetUser.email} menjadi role ${newRoleId} (${division}), status: ${newStatus}.`,
        targetUser.uid
      );
    } catch (error) {
      setErrorMsg(logAndFormatFirestoreError(error, OperationType.UPDATE, `users/${targetUser.uid}`));
    }
  };

  const handleDeleteUser = async (targetUser: UserProfile) => {
    if (!isManager || targetUser.uid === firebaseUser?.uid) return;
    if (targetUser.email.toLowerCase() === BOOTSTRAPPED_MANAGER_EMAIL) return;
    setErrorMsg(null);
    try {
      await deleteDoc(doc(db, 'users', targetUser.uid));
      logUserAction(
        'DELETE_USER',
        'RBAC',
        `Menghapus pendaftaran staf ${targetUser.email} dari sistem.`,
        targetUser.uid
      ).catch(() => {});
    } catch (error) {
      setErrorMsg(logAndFormatFirestoreError(error, OperationType.DELETE, `users/${targetUser.uid}`));
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start">
          <button
            type="button"
            onClick={() => setSubTab('roles')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              subTab === 'roles'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Role & Divisi ({roles.length})
          </button>
          {isManager && (
            <button
              type="button"
              onClick={() => setSubTab('users')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                subTab === 'users'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Pengguna & Undangan ({users.length})
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {subTab === 'roles' && canManageRoles && (
            <button
              type="button"
              onClick={openCreateRole}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Role / Divisi
            </button>
          )}
          {subTab === 'users' && canManageUsers && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setInviteModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Daftarkan Email Staf
            </button>
          )}
        </div>
      </div>

      {subTab === 'roles' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {roles.map((role) => (
            <div
              key={role.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {role.division} · {role.isSystem ? 'Role Bawaan' : 'Role Kustom'}
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-slate-100">
                      {role.name}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1">
                    {canManageRoles && (
                      <button
                        type="button"
                        onClick={() => openEditRole(role)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="Atur Izin Role"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {canManageRoles && !role.isSystem && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRole(role)}
                        className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                        title="Hapus Role Kustom"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {role.description}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Hak Akses ({role.permissions.length} izin):
                </div>
                <div className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  {role.permissions.map((p) => PERMISSION_LABELS[p]?.label || p).join(' · ')}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Active & Pending Staff Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Daftar Pengguna Terdaftar (RBAC)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tetapkan Role/Divisi atau setujui akun staf baru yang telah login
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-medium">Nama & Email</th>
                    <th className="px-4 py-3 font-medium">Role / Divisi</th>
                    <th className="px-4 py-3 font-medium">Status Akses</th>
                    <th className="px-4 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {users.map((u) => {
                    const isSelfBootstrapped =
                      u.email.toLowerCase() === BOOTSTRAPPED_MANAGER_EMAIL || u.uid === firebaseUser?.uid;
                    return (
                      <tr key={u.uid} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{u.displayName}</div>
                          <div className="text-slate-500 dark:text-slate-400">{u.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            disabled={isSelfBootstrapped}
                            value={u.roleId}
                            onChange={(e) => handleUpdateUserAccess(u, e.target.value, u.status === 'pending' ? 'active' : u.status)}
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
                          >
                            {u.roleId === 'pending' && <option value="pending">Belum Ditetapkan</option>}
                            {roles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name} — {r.division}
                              </option>
                            ))}
                          </select>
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
                            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 disabled:opacity-60"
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
                              onClick={() => handleDeleteUser(u)}
                              className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                              title="Hapus Pendaftaran Staf"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pending Staff Invites */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Email Staf Terdaftar / Siap Login ({invites.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hanya email Google di daftar ini (atau staf aktif di atas) yang diizinkan masuk ke portal LPK
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-medium">Email Google Staf</th>
                    <th className="px-4 py-3 font-medium">Nama</th>
                    <th className="px-4 py-3 font-medium">Role & Divisi</th>
                    <th className="px-4 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {invites.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                        Belum ada undangan staf tertunda.
                      </td>
                    </tr>
                  ) : (
                    invites.map((inv) => (
                      <tr key={inv.id}>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">{inv.email}</td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{inv.displayName}</td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-200">
                          {inv.roleId} · {inv.division}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteInvite(inv)}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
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

      {/* Create/Edit Role Modal */}
      {roleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingRole ? `Atur Role: ${editingRole.name}` : 'Tambah Role / Divisi Baru'}
              </h3>
              <button type="button" onClick={() => setRoleModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-2.5 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSaveRole} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Nama Jabatan / Role *</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.ROLE_NAME_MAX}
                    value={roleForm.name}
                    onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
                    placeholder="misal: Pengajar Bahasa"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Nama Divisi *</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.DIVISION_MAX}
                    value={roleForm.division}
                    onChange={(e) => setRoleForm({ ...roleForm, division: e.target.value })}
                    placeholder="misal: Divisi Pendidikan & Bahasa"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Deskripsi Tugas</label>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.ROLE_DESC_MAX}
                  value={roleForm.description}
                  onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Matriks Hak Akses RBAC ({roleForm.permissions.length} dipilih)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {Object.values(Permission).map((perm) => {
                    const checked = roleForm.permissions.includes(perm);
                    const info = PERMISSION_LABELS[perm];
                    return (
                      <label
                        key={perm}
                        className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer transition-colors ${
                          checked
                            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30 dark:border-blue-500'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePermission(perm)}
                          className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                        />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{info.label}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">{info.description}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setRoleModalOpen(false)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 font-medium">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 py-2 font-semibold text-white">
                  {saving ? 'Menyimpan...' : 'Simpan Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invite Staff Modal */}
      {inviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Daftarkan Akun Google Staf LPK
              </h3>
              <button type="button" onClick={() => setInviteModalOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-2.5 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleCreateInvite} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Email Google Staf *</label>
                <input
                  type="email"
                  required
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
                  placeholder="staf@perusahaan.com"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Nama Lengkap Staf *</label>
                <input
                  type="text"
                  required
                  value={inviteForm.displayName}
                  onChange={(e) => setInviteForm({ ...inviteForm, displayName: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Tetapkan Role & Divisi *</label>
                <select
                  value={inviteForm.roleId}
                  onChange={(e) => setInviteForm({ ...inviteForm, roleId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} — {r.division}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setInviteModalOpen(false)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 py-2 font-semibold text-white">
                  {saving ? 'Menyimpan...' : 'Daftarkan Staf'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

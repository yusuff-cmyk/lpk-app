import React, { useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  Plus,
  Shield,
  Trash2,
} from 'lucide-react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { db, logAndFormatFirestoreError, OperationType } from '../../lib/firebase';
import {
  FIELD_LIMITS,
  PERMISSION_LABELS,
  Permission,
  type RoleDefinition,
} from '../../types/lpk';

export const RolesUsersView: React.FC = () => {
  const { roles, isManager, hasPermission, logUserAction } = useAuth();

  const canManageRoles = isManager || hasPermission(Permission.MANAGE_ROLES);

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

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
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

  if (roleModalOpen) {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-5 flex items-start gap-3">
          <button
            type="button"
            onClick={() => {
              setRoleModalOpen(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs font-semibold text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-700 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali
          </button>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-graphite-900 dark:text-graphite-100 text-balance">
              {editingRole ? `Atur Role: ${editingRole.name}` : 'Tambah Role / Divisi Baru'}
            </h2>
            <p className="text-xs text-graphite-500 dark:text-graphite-400">
              Konfigurasikan nama jabatan, divisi, dan matriks izin hak akses portal
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-3.5 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={handleSaveRole}
          className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-6 space-y-5 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                Nama Jabatan / Role *
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.ROLE_NAME_MAX}
                value={roleForm.name}
                onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })}
                placeholder="misal: Pengajar Bahasa"
                className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                Nama Divisi *
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.DIVISION_MAX}
                value={roleForm.division}
                onChange={(e) => setRoleForm({ ...roleForm, division: e.target.value })}
                placeholder="misal: Divisi Pendidikan & Bahasa"
                className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              Deskripsi Tugas
            </label>
            <input
              type="text"
              maxLength={FIELD_LIMITS.ROLE_DESC_MAX}
              value={roleForm.description}
              onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })}
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2"
            />
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <label className="block font-semibold text-graphite-800 dark:text-graphite-200">
                Matriks Hak Akses RBAC ({roleForm.permissions.length} dipilih)
              </label>
              <button
                type="button"
                onClick={() => {
                  const allPerms = Object.values(Permission);
                  setRoleForm((prev) => ({
                    ...prev,
                    permissions:
                      prev.permissions.length === allPerms.length
                        ? [Permission.VIEW_DASHBOARD]
                        : allPerms,
                  }));
                }}
                className="text-xs font-semibold text-petrol-700 dark:text-petrol-400 hover:underline"
              >
                {roleForm.permissions.length === Object.values(Permission).length
                  ? 'Reset Minimal'
                  : 'Pilih Semua Izin'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {Object.values(Permission).map((perm) => {
                const checked = roleForm.permissions.includes(perm);
                const info = PERMISSION_LABELS[perm];
                return (
                  <label
                    key={perm}
                    className={`flex items-start gap-2.5 rounded-lg border p-3 cursor-pointer transition-colors ${
                      checked
                        ? 'border-petrol-600 bg-petrol-50/70 dark:bg-petrol-950/30 dark:border-petrol-500'
                        : 'border-graphite-200 dark:border-graphite-800 hover:bg-graphite-50 dark:hover:bg-graphite-800/50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePermission(perm)}
                      className="mt-0.5 rounded border-graphite-300 accent-petrol-700 text-petrol-700 focus:ring-petrol-600"
                    />
                    <div>
                      <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                        {info.label}
                      </div>
                      <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
                        {info.description}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-graphite-200 dark:border-graphite-800">
            <button
              type="button"
              onClick={() => {
                setRoleModalOpen(false);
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
              {saving ? 'Menyimpan...' : 'Simpan Role'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-petrol-50 dark:bg-petrol-950/60 border border-petrol-200 dark:border-petrol-800/70 flex items-center justify-center text-petrol-700 dark:text-petrol-400 shrink-0">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
              Matriks Konfigurasi Role & Divisi ({roles.length})
            </h3>
            <p className="text-xs text-graphite-500 dark:text-graphite-400">
              Atur divisi kerja beserta hak akses modul termasuk Hybrid Backup dan audit sistem.
            </p>
          </div>
        </div>

        {canManageRoles && (
          <button
            type="button"
            onClick={openCreateRole}
            className="inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Role / Divisi
          </button>
        )}
      </div>

      {errorMsg && !roleModalOpen && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {roles.map((role) => (
          <div
            key={role.id}
            className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-graphite-500 dark:text-graphite-400">
                    {role.division} · {role.isSystem ? 'Role Bawaan' : 'Role Kustom'}
                  </div>
                  <h3 className="mt-1 text-base font-bold text-graphite-900 dark:text-graphite-100">
                    {role.name}
                  </h3>
                </div>
                <div className="flex items-center gap-1">
                  {canManageRoles && (
                    <button
                      type="button"
                      onClick={() => openEditRole(role)}
                      className="p-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 text-graphite-600 dark:text-graphite-300 hover:bg-graphite-100 dark:hover:bg-graphite-800"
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
              <p className="mt-2 text-xs text-graphite-600 dark:text-graphite-300 leading-relaxed">
                {role.description}
              </p>
            </div>

            <div className="mt-4 pt-3 border-t border-graphite-200 dark:border-graphite-800 text-xs">
              <div className="font-semibold text-graphite-800 dark:text-graphite-200 mb-1">
                Hak Akses ({role.permissions.length} izin):
              </div>
              <div className="text-graphite-500 dark:text-graphite-400 leading-relaxed">
                {role.permissions.map((p) => PERMISSION_LABELS[p]?.label || p).join(' · ')}
              </div>
            </div>
          </div>
        ))}
      </div>

    </div>
  );
};

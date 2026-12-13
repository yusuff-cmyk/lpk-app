import React, { useEffect, useState } from 'react';
import { DatabaseBackup, Settings, Shield } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Permission } from '../../types/lpk';
import { BackupView } from './BackupView';
import { RolesUsersView } from './RolesUsersView';

type SettingsSubTab = 'roles' | 'backup';

export const SettingsView: React.FC = () => {
  const { isManager, previewRoleId, hasPermission } = useAuth();

  const effectiveIsManager = isManager && !previewRoleId;
  const canManageRoles = effectiveIsManager || hasPermission(Permission.MANAGE_ROLES);
  const canManageBackup = effectiveIsManager || hasPermission(Permission.MANAGE_BACKUP);

  const [subTab, setSubTab] = useState<SettingsSubTab>(() =>
    canManageRoles ? 'roles' : 'backup'
  );

  useEffect(() => {
    if (subTab === 'roles' && !canManageRoles && canManageBackup) {
      setSubTab('backup');
    } else if (subTab === 'backup' && !canManageBackup && canManageRoles) {
      setSubTab('roles');
    }
  }, [subTab, canManageRoles, canManageBackup]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-petrol-50 dark:bg-petrol-950/60 border border-petrol-200 dark:border-petrol-800/70 flex items-center justify-center text-petrol-700 dark:text-petrol-400 shrink-0">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-graphite-900 dark:text-graphite-100 text-balance">
              Pengaturan Sistem & Keamanan
            </h2>
            <p className="text-xs text-graphite-500 dark:text-graphite-400">
              Kelola konfigurasi hak akses Role/Divisi serta pencadangan Hybrid Backup (Google Drive & Lokal).
            </p>
          </div>
        </div>

        <div className="inline-flex items-center p-1 rounded-lg bg-graphite-100 dark:bg-graphite-800 self-start md:self-auto">
          {canManageRoles && (
            <button
              type="button"
              onClick={() => setSubTab('roles')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'roles'
                  ? 'bg-white dark:bg-graphite-900 text-graphite-900 dark:text-graphite-100 shadow-xs'
                  : 'text-graphite-600 dark:text-graphite-400 hover:text-graphite-900 dark:hover:text-graphite-200'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Konfigurasi Role
            </button>
          )}
          {canManageBackup && (
            <button
              type="button"
              onClick={() => setSubTab('backup')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'backup'
                  ? 'bg-white dark:bg-graphite-900 text-graphite-900 dark:text-graphite-100 shadow-xs'
                  : 'text-graphite-600 dark:text-graphite-400 hover:text-graphite-900 dark:hover:text-graphite-200'
              }`}
            >
              <DatabaseBackup className="w-3.5 h-3.5" />
              Hybrid Backup
            </button>
          )}
        </div>
      </div>

      {subTab === 'roles' && canManageRoles && <RolesUsersView />}
      {subTab === 'backup' && canManageBackup && <BackupView />}
    </div>
  );
};

import React from 'react';
import { Clock, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export const PendingApprovalScreen: React.FC = () => {
  const { profile, logout } = useAuth();
  const isSuspended = profile?.status === 'suspended';

  return (
    <div className="min-h-screen flex items-center justify-center bg-graphite-50 dark:bg-graphite-950 p-6">
      <div className="w-full max-w-md rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-8">
        <div className="flex items-center gap-3">
          {isSuspended ? (
            <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0" />
          ) : (
            <Clock className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0" />
          )}
          <h1 className="text-lg font-semibold text-graphite-900 dark:text-graphite-100">
            {isSuspended ? 'Akses Akun Dinonaktifkan' : 'Menunggu Aktivasi Manajer'}
          </h1>
        </div>

        <p className="mt-3 text-sm text-graphite-600 dark:text-graphite-300 leading-relaxed">
          {isSuspended
            ? `Akun Anda (${profile?.email}) saat ini berstatus nonaktif. Silakan hubungi Manajer LPK untuk mengaktifkan kembali hak akses divisi Anda.`
            : `Akun Anda (${profile?.email}) telah tercatat di sistem internal LPK. Demi keamanan RBAC, Manajer harus menetapkan Role dan Divisi Anda terlebih dahulu sebelum Anda dapat mengakses modul kerja.`}
        </p>

        <div className="mt-6 pt-5 border-t border-graphite-200 dark:border-graphite-800 flex items-center justify-between text-xs text-graphite-500 dark:text-graphite-400">
          <span>Status: {isSuspended ? 'Suspended' : 'Pending Verification'}</span>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-1.5 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );
};

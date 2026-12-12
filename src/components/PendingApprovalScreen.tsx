import React from 'react';
import { Clock, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export const PendingApprovalScreen: React.FC = () => {
  const { profile, logout } = useAuth();
  const isSuspended = profile?.status === 'suspended';

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
        <div className="flex items-center gap-3">
          {isSuspended ? (
            <ShieldAlert className="w-6 h-6 text-red-600 dark:text-red-400 shrink-0" />
          ) : (
            <Clock className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0" />
          )}
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {isSuspended ? 'Akses Akun Dinonaktifkan' : 'Menunggu Aktivasi Manajer'}
          </h1>
        </div>

        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {isSuspended
            ? `Akun Anda (${profile?.email}) saat ini berstatus nonaktif. Silakan hubungi Manajer LPK untuk mengaktifkan kembali hak akses divisi Anda.`
            : `Akun Anda (${profile?.email}) telah tercatat di sistem internal LPK. Demi keamanan RBAC, Manajer harus menetapkan Role dan Divisi Anda terlebih dahulu sebelum Anda dapat mengakses modul kerja.`}
        </p>

        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Status: {isSuspended ? 'Suspended' : 'Pending Verification'}</span>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );
};

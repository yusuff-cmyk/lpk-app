import React from 'react';
import { Globe2, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { MobileInstallQRCard } from './MobileInstallQRCard';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ theme, onToggleTheme }) => {
  const { signInWithGoogle, authError } = useAuth();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <header className="flex items-center justify-between gap-8 px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-lg bg-blue-700 flex items-center justify-center text-white">
            <Globe2 className="w-4 h-4" />
          </div>
          <span className="text-base font-bold tracking-tight">LPK NusaGlobal ERP</span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Ubah tema"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs font-semibold tracking-wide text-blue-700 dark:text-blue-400">
                Portal Internal Perusahaan LPK
              </p>
              <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
                Sistem Manajemen Pendaftaran, Penyaluran & Keuangan
              </h1>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Kelola alur rekrutmen tenaga kerja luar negeri lintas divisi dengan hak akses berbasis peran (RBAC), pelaporan keuangan real-time, invoicing peserta, serta audit log aktivitas.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-4 pt-6 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">6+ Divisi Terintegrasi</p>
                <p className="mt-1 text-slate-500 dark:text-slate-400">
                  Manajer, Administrasi, Keuangan, Marketing, HR & Operasional
                </p>
              </div>
              <div>
                <p className="font-semibold text-slate-900 dark:text-slate-100">Ekspor & Cloud Sync</p>
                <p className="mt-1 text-slate-500 dark:text-slate-400">
                  Basis data Firestore real-time dengan ekspor Excel & PDF
                </p>
              </div>
            </div>

            <MobileInstallQRCard />
          </div>

          <div className="lg:col-span-5 p-8 sm:p-10 flex flex-col justify-center bg-slate-50/70 dark:bg-slate-900/60">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <ShieldCheck className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <h2 className="text-base font-semibold">Masuk Akun Staf</h2>
            </div>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Gunakan akun Google perusahaan Anda yang terdaftar untuk mengakses dashboard sesuai divisi.
            </p>

            {authError && (
              <div className="mt-4 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
                {authError}
              </div>
            )}

            <button
              type="button"
              onClick={signInWithGoogle}
              className="mt-6 w-full inline-flex items-center justify-center gap-3 rounded-lg bg-blue-700 hover:bg-blue-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              Masuk dengan Google
            </button>

            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              Hanya akun Google yang sudah didaftarkan sebagai staf oleh Manajer yang dapat masuk ke sistem.
            </p>
          </div>
        </div>
      </main>

      <OfflineIndicator />
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Clock,
  Globe2,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Shield,
  Sun,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { AttendanceSelfieGate } from './components/AttendanceSelfieGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginScreen } from './components/LoginScreen';
import { PendingApprovalScreen } from './components/PendingApprovalScreen';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ActivityLogsView } from './components/views/ActivityLogsView';
import { AttendanceView } from './components/views/AttendanceView';
import { CandidatesView } from './components/views/CandidatesView';
import { DashboardView } from './components/views/DashboardView';
import { FinanceView } from './components/views/FinanceView';
import { MarketingView } from './components/views/MarketingView';
import { RolesUsersView } from './components/views/RolesUsersView';
import { SponsorsView } from './components/views/SponsorsView';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { useTheme } from './hooks/useTheme';
import { exportCandidatesExcel, exportFinanceExcel, exportFinancePDF } from './lib/exportUtils';
import { db, logAndFormatFirestoreError, OperationType } from './lib/firebase';
import {
  Permission,
  type ActivityLog,
  type Candidate,
  type FinancialTransaction,
  type Invoice,
  type MarketingCampaign,
  type Sponsor,
} from './types/lpk';

type NavTab = 'dashboard' | 'candidates' | 'sponsors' | 'finance' | 'marketing' | 'attendance' | 'rbac' | 'logs';

const TAB_LABELS: Record<NavTab, string> = {
  dashboard: 'Dashboard',
  candidates: 'Peserta & Scan Dokumen',
  sponsors: 'Sponsor & Referal',
  finance: 'Keuangan & Invoicing',
  marketing: 'Marketing & Leads',
  attendance: 'Absensi & Sesi Login',
  rbac: 'Role, Divisi & Staf',
  logs: 'Log Aktivitas',
};

const AppWorkspace: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const {
    firebaseUser,
    authReady,
    profile,
    profileLoading,
    roles,
    activeRole,
    effectiveRole,
    previewRoleId,
    setPreviewRoleId,
    isManager,
    hasPermission,
    logout,
    logUserAction,
    todayAttendance,
    attendanceLoading,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [sponsors, setSponsors] = useState<Sponsor[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);

  const isActivated = isManager || profile?.status === 'active';
  const actualPerms = activeRole?.permissions ?? [];
  const canReadCandidates =
    isManager ||
    actualPerms.includes(Permission.MANAGE_CANDIDATES) ||
    actualPerms.includes(Permission.MANAGE_SPONSORS) ||
    actualPerms.includes(Permission.MANAGE_HR) ||
    actualPerms.includes(Permission.MANAGE_OPERATIONS) ||
    actualPerms.includes(Permission.MANAGE_MARKETING) ||
    actualPerms.includes(Permission.MANAGE_INVOICES);
  const canReadSponsors =
    isManager ||
    actualPerms.includes(Permission.MANAGE_SPONSORS) ||
    actualPerms.includes(Permission.MANAGE_CANDIDATES) ||
    actualPerms.includes(Permission.MANAGE_MARKETING) ||
    actualPerms.includes(Permission.MANAGE_FINANCE);
  const canReadInvoices =
    isManager ||
    actualPerms.includes(Permission.MANAGE_INVOICES) ||
    actualPerms.includes(Permission.MANAGE_FINANCE);
  const canReadFinance = isManager || actualPerms.includes(Permission.MANAGE_FINANCE);
  const canReadMarketing = isManager || actualPerms.includes(Permission.MANAGE_MARKETING);
  const canReadLogs = isManager || actualPerms.includes(Permission.VIEW_ACTIVITY_LOGS);

  useEffect(() => {
    if (!authReady || !firebaseUser || !isActivated) {
      setDataLoading(false);
      return;
    }

    setDataLoading(true);
    setSyncError(null);
    const unsubs: (() => void)[] = [];

    if (canReadCandidates) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'candidates'), orderBy('createdAt', 'desc'), limit(150)),
          (snap) => {
            setCandidates(snap.docs.map((d) => ({ ...(d.data() as Omit<Candidate, 'id'>), id: d.id })));
            setDataLoading(false);
          },
          (err) => {
            setSyncError(logAndFormatFirestoreError(err, OperationType.LIST, 'candidates'));
            setDataLoading(false);
          }
        )
      );
    }

    if (canReadSponsors) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'sponsors'), orderBy('createdAt', 'desc'), limit(150)),
          (snap) => setSponsors(snap.docs.map((d) => ({ ...(d.data() as Omit<Sponsor, 'id'>), id: d.id }))),
          (err) => setSyncError(logAndFormatFirestoreError(err, OperationType.LIST, 'sponsors'))
        )
      );
    }

    if (canReadInvoices) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'invoices'), orderBy('createdAt', 'desc'), limit(150)),
          (snap) => setInvoices(snap.docs.map((d) => ({ ...(d.data() as Omit<Invoice, 'id'>), id: d.id }))),
          (err) => setSyncError(logAndFormatFirestoreError(err, OperationType.LIST, 'invoices'))
        )
      );
    }

    if (canReadFinance) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'transactions'), orderBy('date', 'desc'), limit(200)),
          (snap) => setTransactions(snap.docs.map((d) => ({ ...(d.data() as Omit<FinancialTransaction, 'id'>), id: d.id }))),
          (err) => setSyncError(logAndFormatFirestoreError(err, OperationType.LIST, 'transactions'))
        )
      );
    }

    if (canReadMarketing) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'campaigns'), orderBy('createdAt', 'desc'), limit(100)),
          (snap) => setCampaigns(snap.docs.map((d) => ({ ...(d.data() as Omit<MarketingCampaign, 'id'>), id: d.id }))),
          (err) => setSyncError(logAndFormatFirestoreError(err, OperationType.LIST, 'campaigns'))
        )
      );
    }

    if (canReadLogs) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(150)),
          (snap) => setLogs(snap.docs.map((d) => ({ ...(d.data() as Omit<ActivityLog, 'id'>), id: d.id }))),
          (err) => setSyncError(logAndFormatFirestoreError(err, OperationType.LIST, 'activityLogs'))
        )
      );
    }

    const timer = setTimeout(() => setDataLoading(false), 600);
    return () => {
      clearTimeout(timer);
      unsubs.forEach((u) => u());
    };
  }, [
    authReady,
    firebaseUser,
    isActivated,
    canReadCandidates,
    canReadSponsors,
    canReadInvoices,
    canReadFinance,
    canReadMarketing,
    canReadLogs,
  ]);

  const navItems = useMemo(() => {
    const items: { id: NavTab; label: string; icon: React.ReactNode; visible: boolean }[] = [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: <LayoutDashboard className="w-4 h-4" />,
        visible: hasPermission(Permission.VIEW_DASHBOARD),
      },
      {
        id: 'candidates',
        label: 'Peserta & Dokumen',
        icon: <Users className="w-4 h-4" />,
        visible:
          hasPermission(Permission.MANAGE_CANDIDATES) ||
          hasPermission(Permission.MANAGE_HR) ||
          hasPermission(Permission.MANAGE_OPERATIONS) ||
          hasPermission(Permission.MANAGE_INVOICES),
      },
      {
        id: 'sponsors',
        label: 'Sponsor & Referal',
        icon: <UserCheck className="w-4 h-4" />,
        visible:
          hasPermission(Permission.MANAGE_SPONSORS) ||
          hasPermission(Permission.MANAGE_CANDIDATES) ||
          hasPermission(Permission.MANAGE_MARKETING),
      },
      {
        id: 'finance',
        label: 'Keuangan & Invoicing',
        icon: <Wallet className="w-4 h-4" />,
        visible:
          hasPermission(Permission.MANAGE_FINANCE) ||
          hasPermission(Permission.MANAGE_INVOICES),
      },
      {
        id: 'marketing',
        label: 'Marketing & Leads',
        icon: <Megaphone className="w-4 h-4" />,
        visible: hasPermission(Permission.MANAGE_MARKETING),
      },
      {
        id: 'attendance',
        label: 'Absensi & Sesi Login',
        icon: <Clock className="w-4 h-4" />,
        visible: true,
      },
      {
        id: 'rbac',
        label: 'Role, Divisi & Staf',
        icon: <Shield className="w-4 h-4" />,
        visible:
          hasPermission(Permission.MANAGE_ROLES) ||
          hasPermission(Permission.MANAGE_USERS),
      },
      {
        id: 'logs',
        label: 'Log Aktivitas',
        icon: <Activity className="w-4 h-4" />,
        visible: hasPermission(Permission.VIEW_ACTIVITY_LOGS),
      },
    ];
    return items.filter((item) => item.visible);
  }, [hasPermission]);

  // Keep active tab valid when role preview changes
  useEffect(() => {
    if (navItems.length > 0 && !navItems.some((n) => n.id === activeTab)) {
      setActiveTab(navItems[0].id);
    }
  }, [navItems, activeTab]);

  if (!authReady || (firebaseUser && profileLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Memuat ruang kerja LPK NusaGlobal...
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginScreen theme={theme} onToggleTheme={toggleTheme} />;
  }

  if (!isActivated) {
    return <PendingApprovalScreen />;
  }

  if (!isManager && attendanceLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Memeriksa sesi login dan status absensi hari ini...
        </div>
      </div>
    );
  }

  if (!isManager && !todayAttendance) {
    return <AttendanceSelfieGate theme={theme} onToggleTheme={toggleTheme} />;
  }

  const navigateTo = (tab: string) => {
    if (navItems.some((n) => n.id === tab)) {
      setActiveTab(tab as NavTab);
      setSidebarOpen(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2.5 whitespace-nowrap">
              <div className="w-8 h-8 rounded-lg bg-blue-700 flex items-center justify-center text-white shrink-0">
                <Globe2 className="w-4 h-4" />
              </div>
              <span className="text-sm font-bold tracking-tight">LPK NusaGlobal</span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              aria-label="Tutup menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Manager Preview Switcher */}
          {isManager && roles.length > 0 && (
            <div className="mx-3 mt-4 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
                Pratinjau Tampilan Divisi
              </label>
              <select
                value={previewRoleId || ''}
                onChange={(e) => setPreviewRoleId(e.target.value || null)}
                className="w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="">Manajer (Akses Penuh)</option>
                {roles
                  .filter((r) => r.id !== 'manajer')
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.division})
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="text-xs space-y-0.5">
            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {profile?.displayName || firebaseUser.displayName}
            </div>
            <div className="text-slate-500 dark:text-slate-400 truncate">
              {effectiveRole?.name || 'Manajer'} · {effectiveRole?.division || 'Eksekutif'}
            </div>
            {todayAttendance ? (
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono-tabular">
                Absen masuk: {todayAttendance.checkInTime} · Sesi {todayAttendance.loginSessions}x
              </div>
            ) : isManager ? (
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Bebas wajib absen (Manajer)
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Akun
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm truncate">
              <span className="text-slate-500 dark:text-slate-400 hidden sm:inline">Portal Internal</span>
              <span className="text-slate-400 hidden sm:inline">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {TAB_LABELS[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Ganti mode terang atau gelap"
              title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {syncError && (
            <div className="mb-4 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
              <span>{syncError}</span>
              <button
                type="button"
                onClick={() => setSyncError(null)}
                className="font-semibold hover:underline shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              candidates={candidates}
              sponsors={sponsors}
              invoices={invoices}
              transactions={transactions}
              campaigns={campaigns}
              logs={logs}
              loading={dataLoading}
              onNavigate={navigateTo}
              onExportCandidatesExcel={() => {
                exportCandidatesExcel(candidates);
                logUserAction('EXPORT_EXCEL', 'Laporan', 'Mengekspor rekapitulasi peserta ke Excel.').catch(() => {});
              }}
              onExportFinanceExcel={() => {
                exportFinanceExcel(invoices, transactions);
                logUserAction('EXPORT_EXCEL', 'Laporan', 'Mengekspor laporan keuangan ke Excel.').catch(() => {});
              }}
              onExportFinancePDF={() => {
                exportFinancePDF(invoices, transactions);
                logUserAction('EXPORT_PDF', 'Laporan', 'Mengekspor laporan keuangan ke PDF.').catch(() => {});
              }}
            />
          )}

          {activeTab === 'candidates' && (
            <CandidatesView candidates={candidates} sponsors={sponsors} />
          )}

          {activeTab === 'sponsors' && (
            <SponsorsView sponsors={sponsors} candidates={candidates} />
          )}

          {activeTab === 'finance' && (
            <FinanceView
              candidates={candidates}
              invoices={invoices}
              transactions={transactions}
            />
          )}

          {activeTab === 'marketing' && <MarketingView campaigns={campaigns} />}

          {activeTab === 'attendance' && <AttendanceView />}

          {activeTab === 'rbac' && <RolesUsersView />}

          {activeTab === 'logs' && <ActivityLogsView logs={logs} />}
        </main>
      </div>

      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppWorkspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}

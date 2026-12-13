import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Briefcase,
  Clock,
  Ellipsis,
  Globe2,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Megaphone,
  Moon,
  Settings,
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
import { SettingsView } from './components/views/SettingsView';
import { StaffSponsorsView } from './components/views/StaffSponsorsView';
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

type NavTab = 'dashboard' | 'candidates' | 'team' | 'finance' | 'marketing' | 'attendance' | 'settings' | 'logs';

const TAB_LABELS: Record<NavTab, string> = {
  dashboard: 'Dashboard',
  candidates: 'Peserta & Scan Dokumen',
  team: 'Staf, Karyawan & Sponsor',
  finance: 'Keuangan & Invoicing',
  marketing: 'Marketing & Leads',
  attendance: 'Absensi & Sesi Login',
  settings: 'Pengaturan',
  logs: 'Log Aktivitas',
};

const MOBILE_SHORT_LABELS: Record<NavTab, string> = {
  dashboard: 'Menu',
  candidates: 'Peserta',
  team: 'Staf',
  finance: 'Keuangan',
  marketing: 'Marketing',
  attendance: 'Absensi',
  settings: 'Atur',
  logs: 'Log',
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
  const [mobileMenuSheetOpen, setMobileMenuSheetOpen] = useState(false);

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

  const effectiveIsManager = isManager && !previewRoleId;

  const navItems = useMemo(() => {
    const items: {
      id: NavTab;
      label: string;
      shortLabel: string;
      icon: React.ReactNode;
      mobileIcon: React.ReactNode;
      visible: boolean;
    }[] = [
      {
        id: 'dashboard',
        label: 'Dashboard',
        shortLabel: MOBILE_SHORT_LABELS.dashboard,
        icon: <LayoutDashboard className="w-4 h-4" />,
        mobileIcon: <LayoutGrid className="w-5 h-5" />,
        visible: hasPermission(Permission.VIEW_DASHBOARD),
      },
      {
        id: 'candidates',
        label: 'Peserta & Dokumen',
        shortLabel: MOBILE_SHORT_LABELS.candidates,
        icon: <Users className="w-4 h-4" />,
        mobileIcon: <Users className="w-5 h-5" />,
        visible:
          hasPermission(Permission.MANAGE_CANDIDATES) ||
          hasPermission(Permission.MANAGE_HR) ||
          hasPermission(Permission.MANAGE_OPERATIONS) ||
          hasPermission(Permission.MANAGE_INVOICES),
      },
      {
        id: 'team',
        label: effectiveIsManager ? 'Staf, Karyawan & Sponsor' : 'Sponsor & Referal',
        shortLabel: effectiveIsManager ? 'Staf' : 'Sponsor',
        icon: effectiveIsManager ? (
          <Briefcase className="w-4 h-4" />
        ) : (
          <UserCheck className="w-4 h-4" />
        ),
        mobileIcon: effectiveIsManager ? (
          <Briefcase className="w-5 h-5" />
        ) : (
          <UserCheck className="w-5 h-5" />
        ),
        visible:
          effectiveIsManager ||
          hasPermission(Permission.MANAGE_SPONSORS) ||
          hasPermission(Permission.MANAGE_CANDIDATES) ||
          hasPermission(Permission.MANAGE_MARKETING),
      },
      {
        id: 'finance',
        label: 'Keuangan & Invoicing',
        shortLabel: MOBILE_SHORT_LABELS.finance,
        icon: <Wallet className="w-4 h-4" />,
        mobileIcon: <Wallet className="w-5 h-5" />,
        visible:
          hasPermission(Permission.MANAGE_FINANCE) ||
          hasPermission(Permission.MANAGE_INVOICES),
      },
      {
        id: 'marketing',
        label: 'Marketing & Leads',
        shortLabel: MOBILE_SHORT_LABELS.marketing,
        icon: <Megaphone className="w-4 h-4" />,
        mobileIcon: <Megaphone className="w-5 h-5" />,
        visible: hasPermission(Permission.MANAGE_MARKETING),
      },
      {
        id: 'attendance',
        label: 'Absensi & Sesi Login',
        shortLabel: MOBILE_SHORT_LABELS.attendance,
        icon: <Clock className="w-4 h-4" />,
        mobileIcon: <Clock className="w-5 h-5" />,
        visible: true,
      },
      {
        id: 'settings',
        label: 'Pengaturan',
        shortLabel: MOBILE_SHORT_LABELS.settings,
        icon: <Settings className="w-4 h-4" />,
        mobileIcon: <Settings className="w-5 h-5" />,
        visible:
          effectiveIsManager ||
          hasPermission(Permission.MANAGE_ROLES) ||
          hasPermission(Permission.MANAGE_BACKUP),
      },
      {
        id: 'logs',
        label: 'Log Aktivitas',
        shortLabel: MOBILE_SHORT_LABELS.logs,
        icon: <Activity className="w-4 h-4" />,
        mobileIcon: <Activity className="w-5 h-5" />,
        visible: hasPermission(Permission.VIEW_ACTIVITY_LOGS),
      },
    ];
    return items.filter((item) => item.visible);
  }, [hasPermission, effectiveIsManager]);

  // Mobile bottom bar picks Dashboard ("Menu") + up to 3 top operational tabs + "Lainnya" sheet trigger
  const mobileQuickTabs = useMemo(() => {
    const homeItem = navItems.find((n) => n.id === 'dashboard');
    const others = navItems.filter((n) => n.id !== 'dashboard').slice(0, 3);
    return homeItem ? [homeItem, ...others] : navItems.slice(0, 4);
  }, [navItems]);

  const activeTitle =
    activeTab === 'team' && !effectiveIsManager
      ? 'Sponsor & Referal'
      : TAB_LABELS[activeTab];

  // Keep active tab valid when role preview changes
  useEffect(() => {
    if (navItems.length > 0 && !navItems.some((n) => n.id === activeTab)) {
      setActiveTab(navItems[0].id);
    }
  }, [navItems, activeTab]);

  if (!authReady || (firebaseUser && profileLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-graphite-50 dark:bg-graphite-950">
        <div className="text-sm font-medium text-graphite-600 dark:text-graphite-300">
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
      <div className="min-h-screen flex items-center justify-center bg-graphite-50 dark:bg-graphite-950">
        <div className="text-sm font-medium text-graphite-600 dark:text-graphite-300">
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
      setMobileMenuSheetOpen(false);
    }
  };

  const isMoreTabActive =
    activeTab !== 'dashboard' && !mobileQuickTabs.some((item) => item.id === activeTab);

  return (
    <div className="min-h-screen flex bg-graphite-50 dark:bg-graphite-950 text-graphite-900 dark:text-graphite-100">
      {/* Desktop-Only Sidebar (No sidebar menu on smartphone) */}
      <aside className="hidden lg:flex lg:static w-64 shrink-0 border-r border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 flex-col justify-between">
        <div>
          <div className="h-16 px-5 flex items-center justify-between border-b border-graphite-200 dark:border-graphite-800">
            <div className="flex items-center gap-2.5 whitespace-nowrap">
              <div className="w-8 h-8 rounded-lg bg-petrol-700 dark:bg-petrol-600 flex items-center justify-center text-white shrink-0">
                <Globe2 className="w-4 h-4" />
              </div>
              <span className="text-sm font-semibold tracking-tight text-graphite-900 dark:text-graphite-100">
                LPK NusaGlobal
              </span>
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-xs transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-petrol-50 dark:bg-petrol-950/70 text-petrol-800 dark:text-petrol-300 border border-petrol-200/80 dark:border-petrol-800/60 font-semibold'
                      : 'text-graphite-600 dark:text-graphite-300 border border-transparent font-medium hover:bg-graphite-100 dark:hover:bg-graphite-800 hover:text-graphite-900 dark:hover:text-graphite-100'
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
            <div className="mx-3 mt-4 p-3 rounded-lg border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40">
              <label className="block text-[11px] font-semibold text-graphite-500 dark:text-graphite-400 mb-1.5">
                Pratinjau Tampilan Divisi
              </label>
              <select
                value={previewRoleId || ''}
                onChange={(e) => setPreviewRoleId(e.target.value || null)}
                className="w-full rounded-md border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-2.5 py-1.5 text-xs text-graphite-800 dark:text-graphite-100 focus:outline-none focus:ring-2 focus:ring-petrol-600/30 focus:border-petrol-600"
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

        <div className="p-4 border-t border-graphite-200 dark:border-graphite-800 space-y-3">
          <div className="text-xs space-y-0.5">
            <div className="font-semibold text-graphite-900 dark:text-graphite-100 truncate">
              {profile?.displayName || firebaseUser.displayName}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400 truncate">
              {effectiveRole?.name || 'Manajer'} · {effectiveRole?.division || 'Eksekutif'}
            </div>
            {todayAttendance ? (
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono-tabular">
                Absen masuk: {todayAttendance.checkInTime} · Sesi {todayAttendance.loginSessions}x
              </div>
            ) : isManager ? (
              <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
                Bebas wajib absen (Manajer)
              </div>
            ) : null}
          </div>
          <button
            type="button"
            onClick={logout}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Akun
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 lg:static lg:h-16 px-3.5 sm:px-6 border-b border-graphite-200 dark:border-graphite-800 bg-white/95 dark:bg-graphite-900/95 lg:bg-white lg:dark:bg-graphite-900 backdrop-blur-md lg:backdrop-blur-none flex items-center justify-between gap-3">
          {/* Mobile Header Left: Brand on Dashboard, Thumb Back-to-Menu on Subviews */}
          <div className="flex lg:hidden items-center gap-2.5 min-w-0">
            {activeTab === 'dashboard' ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-petrol-700 dark:bg-petrol-600 flex items-center justify-center text-white shrink-0">
                  <Globe2 className="w-4 h-4" />
                </div>
                <span className="text-sm font-bold tracking-tight text-graphite-900 dark:text-graphite-100 truncate">
                  LPK NusaGlobal
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => navigateTo('dashboard')}
                  className="inline-flex items-center gap-1 rounded-xl bg-petrol-50 dark:bg-petrol-950/60 border border-petrol-200/70 dark:border-petrol-800/60 px-2.5 min-h-[40px] text-xs font-semibold text-petrol-800 dark:text-petrol-300 active:scale-[0.97] transition-transform shrink-0"
                  aria-label="Kembali ke menu utama"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Menu</span>
                </button>
                <h1 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100 truncate">
                  {activeTitle}
                </h1>
              </div>
            )}
          </div>

          {/* Desktop Header Left */}
          <div className="hidden lg:flex items-center gap-2 text-sm truncate">
            <span className="text-graphite-500 dark:text-graphite-400">Portal Internal</span>
            <span className="text-graphite-400">/</span>
            <h1 className="font-semibold text-graphite-900 dark:text-graphite-100 truncate">
              {activeTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={toggleTheme}
              className="min-h-[40px] min-w-[40px] lg:min-h-0 lg:min-w-0 p-2 rounded-xl lg:rounded-lg border border-graphite-200 dark:border-graphite-800 text-graphite-600 dark:text-graphite-300 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors flex items-center justify-center"
              aria-label="Ganti mode terang atau gelap"
              title={theme === 'dark' ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 pb-24 lg:pb-6 max-w-[1440px] w-full mx-auto">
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

          {activeTab === 'team' && (
            <StaffSponsorsView sponsors={sponsors} candidates={candidates} />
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

          {activeTab === 'settings' && <SettingsView />}

          {activeTab === 'logs' && <ActivityLogsView logs={logs} />}
        </main>
      </div>

      {/* Mobile Fixed Bottom Thumb Navigation Bar (No Sidebar on Mobile) */}
      <nav
        aria-label="Navigasi utama ponsel"
        className="fixed bottom-0 inset-x-0 z-40 lg:hidden border-t border-graphite-200 dark:border-graphite-800 bg-white/95 dark:bg-graphite-900/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="flex items-stretch justify-around h-[60px] px-1.5 max-w-lg mx-auto">
          {mobileQuickTabs.map((item) => {
            const active = activeTab === item.id && !mobileMenuSheetOpen;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-transform active:scale-[0.95] ${
                  active
                    ? 'text-petrol-700 dark:text-petrol-300 font-semibold'
                    : 'text-graphite-500 dark:text-graphite-400 font-medium'
                }`}
              >
                <span
                  className={`flex items-center justify-center w-9 h-7 rounded-xl transition-colors ${
                    active ? 'bg-petrol-50 dark:bg-petrol-950/70' : ''
                  }`}
                >
                  {item.mobileIcon}
                </span>
                <span className="text-[10px] leading-tight tracking-tight truncate max-w-[68px]">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuSheetOpen(true)}
            className={`flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-transform active:scale-[0.95] ${
              mobileMenuSheetOpen || isMoreTabActive
                ? 'text-petrol-700 dark:text-petrol-300 font-semibold'
                : 'text-graphite-500 dark:text-graphite-400 font-medium'
            }`}
            aria-label="Buka semua menu dan akun"
          >
            <span
              className={`flex items-center justify-center w-9 h-7 rounded-xl transition-colors ${
                mobileMenuSheetOpen || isMoreTabActive ? 'bg-petrol-50 dark:bg-petrol-950/70' : ''
              }`}
            >
              <Ellipsis className="w-5 h-5" />
            </span>
            <span className="text-[10px] leading-tight tracking-tight">Lainnya</span>
          </button>
        </div>
      </nav>

      {/* Mobile Thumb-Friendly Bottom Sheet for All Modules, Role Preview & Account */}
      {mobileMenuSheetOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex items-end bg-graphite-950/55 backdrop-blur-xs"
          onClick={() => setMobileMenuSheetOpen(false)}
        >
          <div
            className="w-full max-h-[82vh] rounded-t-3xl border-t border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 shadow-md flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-3 pb-2 flex justify-center">
              <div className="w-10 h-1.5 rounded-sm bg-graphite-300 dark:bg-graphite-700" />
            </div>

            <div className="px-5 pb-3 border-b border-graphite-200 dark:border-graphite-800 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-graphite-900 dark:text-graphite-100">
                  Semua Menu & Akun
                </h2>
                <p className="text-[11px] text-graphite-500 dark:text-graphite-400">
                  {profile?.displayName || firebaseUser.displayName} · {effectiveRole?.name || 'Manajer'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuSheetOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-graphite-500 hover:bg-graphite-100 dark:hover:bg-graphite-800"
                aria-label="Tutup menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                {navItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`min-h-[60px] rounded-2xl border p-3 flex items-center gap-3 text-left transition-transform active:scale-[0.97] ${
                        active
                          ? 'border-petrol-500 bg-petrol-50 dark:bg-petrol-950/60 text-petrol-800 dark:text-petrol-300'
                          : 'border-graphite-200 dark:border-graphite-800 bg-graphite-50/70 dark:bg-graphite-800/40 text-graphite-800 dark:text-graphite-100'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-petrol-700 text-white dark:bg-petrol-600'
                            : 'bg-white dark:bg-graphite-900 border border-graphite-200 dark:border-graphite-700 text-petrol-700 dark:text-petrol-400'
                        }`}
                      >
                        {item.mobileIcon}
                      </div>
                      <span className="text-xs font-semibold leading-snug line-clamp-2">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {isManager && roles.length > 0 && (
                <div className="rounded-2xl border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-3.5">
                  <label className="block text-xs font-semibold text-graphite-600 dark:text-graphite-300 mb-2">
                    Pratinjau Tampilan Divisi
                  </label>
                  <select
                    value={previewRoleId || ''}
                    onChange={(e) => {
                      setPreviewRoleId(e.target.value || null);
                      setMobileMenuSheetOpen(false);
                    }}
                    className="w-full min-h-[44px] rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 text-xs text-graphite-900 dark:text-graphite-100"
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

              <button
                type="button"
                onClick={logout}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 px-4 py-3 text-xs font-semibold text-red-700 dark:text-red-300 active:scale-[0.98] transition-transform"
              >
                <LogOut className="w-4 h-4" />
                Keluar Akun
              </button>
            </div>
          </div>
        </div>
      )}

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

import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Briefcase,
  ChevronRight,
  Clock,
  Database,
  FileSpreadsheet,
  FileText,
  LogOut,
  Megaphone,
  Plane,
  Settings,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { logAndFormatFirestoreError, OperationType } from '../../lib/firebase';
import { formatCompactIDR, formatIDR } from '../../lib/formatters';
import { seedSampleLPKData } from '../../lib/sampleData';
import {
  MEMBERSHIP_STATUS_LABELS,
  Permission,
  STAGE_LABELS,
  type ActivityLog,
  type Candidate,
  type FinancialTransaction,
  type Invoice,
  type MarketingCampaign,
  type Sponsor,
} from '../../types/lpk';
import {
  CampaignConversionChart,
  CashflowBarChart,
  CountryDistributionChart,
  StagePipelineChart,
} from '../charts/PerformanceCharts';

interface DashboardViewProps {
  candidates: Candidate[];
  sponsors?: Sponsor[];
  invoices: Invoice[];
  transactions: FinancialTransaction[];
  campaigns: MarketingCampaign[];
  logs: ActivityLog[];
  loading: boolean;
  onNavigate: (tab: string) => void;
  onExportCandidatesExcel: () => void;
  onExportFinanceExcel: () => void;
  onExportFinancePDF: () => void;
}

interface LauncherTile {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  iconBg: string;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  candidates,
  sponsors = [],
  invoices,
  transactions,
  campaigns,
  logs,
  loading,
  onNavigate,
  onExportCandidatesExcel,
  onExportFinanceExcel,
  onExportFinancePDF,
}) => {
  const {
    firebaseUser,
    profile,
    roles,
    effectiveRole,
    isManager,
    previewRoleId,
    setPreviewRoleId,
    hasPermission,
    logUserAction,
    todayAttendance,
    logout,
  } = useAuth();
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  const roleId = effectiveRole?.id || 'manajer';
  const effectiveIsManager = isManager && !previewRoleId;
  const showFinance = hasPermission(Permission.MANAGE_FINANCE) || hasPermission(Permission.MANAGE_INVOICES);
  const showCandidates =
    hasPermission(Permission.MANAGE_CANDIDATES) ||
    hasPermission(Permission.MANAGE_HR) ||
    hasPermission(Permission.MANAGE_OPERATIONS) ||
    hasPermission(Permission.MANAGE_MARKETING);
  const showMarketing = hasPermission(Permission.MANAGE_MARKETING);

  const metrics = useMemo(() => {
    const totalCandidates = candidates.length;
    const activeCandidates = candidates.filter(
      (c) => (c.membershipStatus || 'aktif') === 'aktif' && c.stage !== 'batal'
    ).length;
    const departedCount = candidates.filter((c) => c.stage === 'berangkat').length;
    const hrReadyCount = candidates.filter((c) => c.medicalStatus === 'fit').length;
    const visaProcessCount = candidates.filter((c) => c.stage === 'proses_visa').length;
    const pendingAdminCount = candidates.filter(
      (c) => (c.adminVerificationStatus || 'menunggu') === 'menunggu'
    ).length;
    const passedAdminCount = candidates.filter(
      (c) => c.adminVerificationStatus === 'lolos'
    ).length;
    const mdOrInactiveCount = candidates.filter((c) => {
      const ms = c.membershipStatus || 'aktif';
      return ms === 'md' || ms === 'nonaktif';
    }).length;

    const totalIncome = transactions
      .filter((t) => t.type === 'pemasukan')
      .reduce((sum, t) => sum + t.amount, 0);
    const totalExpense = transactions
      .filter((t) => t.type === 'pengeluaran')
      .reduce((sum, t) => sum + t.amount, 0);
    const netBalance = totalIncome - totalExpense;
    const totalReceivable = invoices
      .filter((i) => i.status !== 'batal')
      .reduce((sum, i) => sum + Math.max(0, i.amount - i.paidAmount), 0);
    const unpaidInvoicesCount = invoices.filter(
      (i) => i.status === 'belum_lunas' || i.status === 'sebagian'
    ).length;

    const totalLeads = campaigns.reduce((sum, c) => sum + c.leadsCount, 0);
    const totalConverted = campaigns.reduce((sum, c) => sum + c.convertedCount, 0);
    const conversionRate = totalLeads > 0 ? ((totalConverted / totalLeads) * 100).toFixed(1) : '0.0';

    return {
      totalCandidates,
      activeCandidates,
      departedCount,
      hrReadyCount,
      visaProcessCount,
      pendingAdminCount,
      passedAdminCount,
      mdOrInactiveCount,
      totalIncome,
      totalExpense,
      netBalance,
      totalReceivable,
      unpaidInvoicesCount,
      totalLeads,
      totalConverted,
      conversionRate,
    };
  }, [candidates, invoices, transactions, campaigns]);

  const roleKpiCards = useMemo(() => {
    if (roleId === 'keuangan') {
      return [
        {
          title: 'Total Pemasukan Kas',
          value: formatCompactIDR(metrics.totalIncome),
          subtitle: formatIDR(metrics.totalIncome),
          icon: <ArrowUpRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        },
        {
          title: 'Pengeluaran Operasional',
          value: formatCompactIDR(metrics.totalExpense),
          subtitle: formatIDR(metrics.totalExpense),
          icon: <ArrowDownRight className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        },
        {
          title: 'Saldo / Surplus Bersih',
          value: formatCompactIDR(metrics.netBalance),
          subtitle: formatIDR(metrics.netBalance),
          icon: <Wallet className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />,
        },
        {
          title: 'Piutang Tagihan Peserta',
          value: formatCompactIDR(metrics.totalReceivable),
          subtitle: `${metrics.unpaidInvoicesCount} invoice belum lunas`,
          icon: <FileText className="w-4 h-4 text-graphite-600 dark:text-graphite-300" />,
        },
      ];
    }
    if (roleId === 'marketing') {
      return [
        {
          title: 'Total Prospek (Leads)',
          value: String(metrics.totalLeads),
          subtitle: `${campaigns.length} kampanye tercatat`,
          icon: <TrendingUp className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />,
        },
        {
          title: 'Peserta Terkonversi',
          value: String(metrics.totalConverted),
          subtitle: 'Dari seluruh kanal rekrutmen',
          icon: <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        },
        {
          title: 'Rasio Konversi',
          value: `${metrics.conversionRate}%`,
          subtitle: 'Efektivitas kampanye',
          icon: <ArrowUpRight className="w-4 h-4 text-petrol-600 dark:text-petrol-400" />,
        },
        {
          title: 'Total Pendaftar Aktif',
          value: String(metrics.activeCandidates),
          subtitle: 'Peserta dalam proses LPK',
          icon: <Users className="w-4 h-4 text-graphite-600 dark:text-graphite-300" />,
        },
      ];
    }
    if (roleId === 'administrasi') {
      return [
        {
          title: 'Total Peserta Terdaftar',
          value: String(metrics.totalCandidates),
          subtitle: `${metrics.activeCandidates} aktif · ${metrics.mdOrInactiveCount} MD/nonaktif`,
          icon: <Users className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />,
        },
        {
          title: 'Menunggu Validasi Admin',
          value: String(metrics.pendingAdminCount),
          subtitle: 'Perlu cek MCU & validasi dokumen',
          icon: <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        },
        {
          title: 'Lolos Verifikasi Pendaftaran',
          value: String(metrics.passedAdminCount),
          subtitle: 'MCU & berkas divalidasi Admin',
          icon: <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        },
        {
          title: 'Sponsor Referal Aktif',
          value: String(sponsors.filter((s) => s.status === 'aktif').length),
          subtitle: `${new Set(candidates.map((c) => c.targetCountry)).size} negara tujuan terdaftar`,
          icon: <Plane className="w-4 h-4 text-petrol-600 dark:text-petrol-400" />,
        },
      ];
    }
    if (roleId === 'hr') {
      return [
        {
          title: 'Kandidat Tahap Seleksi HR',
          value: String(candidates.filter((c) => c.stage === 'seleksi_hr').length),
          subtitle: 'Menunggu wawancara / tes',
          icon: <Users className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />,
        },
        {
          title: 'Peserta Dalam Pelatihan',
          value: String(candidates.filter((c) => c.stage === 'pelatihan').length),
          subtitle: 'Bahasa & kompetensi kerja',
          icon: <TrendingUp className="w-4 h-4 text-petrol-600 dark:text-petrol-400" />,
        },
        {
          title: 'Medical Check-Up Fit',
          value: String(metrics.hrReadyCount),
          subtitle: 'Memenuhi syarat kesehatan',
          icon: <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        },
        {
          title: 'Rata-Rata Skor HR',
          value:
            candidates.length > 0
              ? (candidates.reduce((s, c) => s + c.hrScore, 0) / candidates.length).toFixed(1)
              : '0.0',
          subtitle: 'Skala penilaian 0 - 100',
          icon: <FileText className="w-4 h-4 text-graphite-600 dark:text-graphite-300" />,
        },
      ];
    }
    if (roleId === 'operasional') {
      return [
        {
          title: 'Proses Visa & Paspor',
          value: String(metrics.visaProcessCount),
          subtitle: 'Pengurusan dokumen imigrasi',
          icon: <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        },
        {
          title: 'Sudah Berangkat',
          value: String(metrics.departedCount),
          subtitle: 'Tenaga kerja ditempatkan',
          icon: <Plane className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        },
        {
          title: 'Siap Pemberangkatan (Pelatihan)',
          value: String(candidates.filter((c) => c.stage === 'pelatihan').length),
          subtitle: 'Kandidat mendekati jadwal terbang',
          icon: <UserCheck className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />,
        },
        {
          title: 'Total Negara Penempatan',
          value: String(new Set(candidates.map((c) => c.targetCountry)).size),
          subtitle: 'Jepang, Korea, Taiwan, Jerman, dll',
          icon: <Users className="w-4 h-4 text-petrol-600 dark:text-petrol-400" />,
        },
      ];
    }

    return [
      {
        title: 'Total Peserta Aktif',
        value: String(metrics.activeCandidates),
        subtitle: `${metrics.departedCount} berangkat · ${metrics.mdOrInactiveCount} MD/nonaktif · ${metrics.pendingAdminCount} cek admin`,
        icon: <Users className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />,
      },
      {
        title: 'Pemasukan Real-Time',
        value: formatCompactIDR(metrics.totalIncome),
        subtitle: `Surplus bersih ${formatCompactIDR(metrics.netBalance)}`,
        icon: <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      },
      {
        title: 'Piutang Tagihan Peserta',
        value: formatCompactIDR(metrics.totalReceivable),
        subtitle: `${metrics.unpaidInvoicesCount} invoice menunggu pelunasan`,
        icon: <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      },
      {
        title: 'Konversi Rekrutmen',
        value: `${metrics.conversionRate}%`,
        subtitle: `${metrics.totalConverted} dari ${metrics.totalLeads} leads marketing`,
        icon: <TrendingUp className="w-4 h-4 text-petrol-600 dark:text-petrol-400" />,
      },
    ];
  }, [roleId, metrics, campaigns.length, candidates, sponsors]);

  const mobileLauncherTiles = useMemo<LauncherTile[]>(() => {
    const tiles: LauncherTile[] = [];

    if (
      hasPermission(Permission.MANAGE_CANDIDATES) ||
      hasPermission(Permission.MANAGE_HR) ||
      hasPermission(Permission.MANAGE_OPERATIONS) ||
      hasPermission(Permission.MANAGE_INVOICES)
    ) {
      tiles.push({
        id: 'candidates',
        title: 'Peserta & Dokumen',
        subtitle: `${metrics.totalCandidates} peserta terdaftar`,
        icon: <Users className="w-7 h-7" />,
        iconBg: 'bg-petrol-50 dark:bg-petrol-950/70 text-petrol-700 dark:text-petrol-300 border border-petrol-200/80 dark:border-petrol-800/70',
      });
    }

    if (
      effectiveIsManager ||
      hasPermission(Permission.MANAGE_SPONSORS) ||
      hasPermission(Permission.MANAGE_CANDIDATES) ||
      hasPermission(Permission.MANAGE_MARKETING)
    ) {
      tiles.push({
        id: 'team',
        title: effectiveIsManager ? 'Staf, Karyawan & Sponsor' : 'Sponsor & Referal',
        subtitle: effectiveIsManager
          ? `${sponsors.length} mitra sponsor`
          : `${sponsors.filter((s) => s.status === 'aktif').length} sponsor aktif`,
        icon: effectiveIsManager ? <Briefcase className="w-7 h-7" /> : <UserCheck className="w-7 h-7" />,
        iconBg: 'bg-petrol-50 dark:bg-petrol-950/70 text-petrol-700 dark:text-petrol-300 border border-petrol-200/80 dark:border-petrol-800/70',
      });
    }

    if (hasPermission(Permission.MANAGE_FINANCE) || hasPermission(Permission.MANAGE_INVOICES)) {
      tiles.push({
        id: 'finance',
        title: 'Keuangan & Invoice',
        subtitle: `${metrics.unpaidInvoicesCount} tagihan aktif`,
        icon: <Wallet className="w-7 h-7" />,
        iconBg: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60',
      });
    }

    if (hasPermission(Permission.MANAGE_MARKETING)) {
      tiles.push({
        id: 'marketing',
        title: 'Marketing & Leads',
        subtitle: `${campaigns.length} kampanye`,
        icon: <Megaphone className="w-7 h-7" />,
        iconBg: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60',
      });
    }

    tiles.push({
      id: 'attendance',
      title: 'Absensi & Sesi',
      subtitle: todayAttendance
        ? `Masuk ${todayAttendance.checkInTime}`
        : isManager
          ? 'Kebijakan Manajer'
          : 'Kehadiran harian',
      icon: <Clock className="w-7 h-7" />,
      iconBg: 'bg-graphite-100 dark:bg-graphite-800 text-graphite-800 dark:text-graphite-200 border border-graphite-200 dark:border-graphite-700',
    });

    if (
      effectiveIsManager ||
      hasPermission(Permission.MANAGE_ROLES) ||
      hasPermission(Permission.MANAGE_BACKUP)
    ) {
      tiles.push({
        id: 'settings',
        title: 'Pengaturan',
        subtitle: 'Role & Hybrid Backup',
        icon: <Settings className="w-7 h-7" />,
        iconBg: 'bg-graphite-100 dark:bg-graphite-800 text-graphite-800 dark:text-graphite-200 border border-graphite-200 dark:border-graphite-700',
      });
    }

    if (hasPermission(Permission.VIEW_ACTIVITY_LOGS)) {
      tiles.push({
        id: 'logs',
        title: 'Log Aktivitas',
        subtitle: `${logs.length} riwayat audit`,
        icon: <Activity className="w-7 h-7" />,
        iconBg: 'bg-graphite-100 dark:bg-graphite-800 text-graphite-800 dark:text-graphite-200 border border-graphite-200 dark:border-graphite-700',
      });
    }

    return tiles;
  }, [
    hasPermission,
    effectiveIsManager,
    metrics.totalCandidates,
    metrics.unpaidInvoicesCount,
    sponsors,
    campaigns.length,
    todayAttendance,
    isManager,
    logs.length,
  ]);

  const handleSeedSample = async () => {
    if (!firebaseUser || seeding) return;
    setSeeding(true);
    setSeedError(null);
    try {
      await seedSampleLPKData(firebaseUser.uid);
      await logUserAction(
        'SEED_SAMPLE_DATA',
        'Sistem',
        'Memuat data contoh awal peserta, sponsor, invoice, transaksi, dan kampanye LPK.'
      );
    } catch (error) {
      setSeedError(logAndFormatFirestoreError(error, OperationType.WRITE, 'sample_seed'));
    } finally {
      setSeeding(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 rounded-2xl lg:rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-100/70 dark:bg-graphite-900"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-2xl lg:rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-100/70 dark:bg-graphite-900" />
          <div className="h-72 rounded-2xl lg:rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-100/70 dark:bg-graphite-900" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {seedError && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {seedError}
        </div>
      )}

      {/* ===================================================================== */}
      {/* SMARTPHONE THUMB-FRIENDLY DASHBOARD (< lg) — Large Icon Launcher      */}
      {/* ===================================================================== */}
      <div className="lg:hidden space-y-5">
        {/* Compact Identity & Account Strip */}
        <div className="rounded-2xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-graphite-500 dark:text-graphite-400 truncate">
                {effectiveRole?.name || 'Manajer'} · {effectiveRole?.division || 'Eksekutif'}
              </div>
              <h2 className="mt-0.5 text-base font-bold text-graphite-900 dark:text-graphite-100 truncate">
                Halo, {profile?.displayName || firebaseUser?.displayName || 'Staf LPK'}
              </h2>
              {todayAttendance ? (
                <div className="mt-0.5 text-[11px] font-mono-tabular text-emerald-700 dark:text-emerald-400">
                  Hadir {todayAttendance.checkInTime} · Sesi {todayAttendance.loginSessions}x
                </div>
              ) : isManager ? (
                <div className="mt-0.5 text-[11px] text-graphite-500 dark:text-graphite-400">
                  {previewRoleId ? 'Mode Pratinjau Manajer' : 'Akses Penuh Manajer'}
                </div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={logout}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 active:scale-[0.97] transition-transform shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>

          {isManager && roles.length > 0 && (
            <div className="pt-2.5 border-t border-graphite-100 dark:border-graphite-800">
              <label className="block text-[11px] font-medium text-graphite-500 dark:text-graphite-400 mb-1.5">
                Pratinjau Tampilan Divisi
              </label>
              <select
                value={previewRoleId || ''}
                onChange={(e) => setPreviewRoleId(e.target.value || null)}
                className="w-full min-h-[44px] rounded-xl border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs text-graphite-900 dark:text-graphite-100"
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

        {/* 2x2 Quick KPI Snapshot */}
        <div className="grid grid-cols-2 gap-3">
          {roleKpiCards.map((card) => (
            <div
              key={card.title}
              className="rounded-2xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-3.5 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] font-medium text-graphite-500 dark:text-graphite-400 leading-tight line-clamp-1">
                  {card.title}
                </span>
                <span className="shrink-0">{card.icon}</span>
              </div>
              <div className="mt-2">
                <div className="text-xl font-bold font-mono-tabular text-graphite-900 dark:text-graphite-100 tracking-tight truncate">
                  {card.value}
                </div>
                <div className="mt-0.5 text-[11px] text-graphite-500 dark:text-graphite-400 truncate font-mono-tabular">
                  {card.subtitle}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* HERO: Large Icon Thumb-Friendly Launcher Grid */}
        <section aria-label="Menu utama aplikasi">
          <div className="flex items-baseline justify-between mb-3 px-0.5">
            <h3 className="text-sm font-bold text-graphite-900 dark:text-graphite-100">
              Menu Utama
            </h3>
            <span className="text-[11px] text-graphite-500 dark:text-graphite-400">
              Ketuk ikon untuk membuka
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {mobileLauncherTiles.map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => onNavigate(tile.id)}
                className="min-h-[126px] rounded-2xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 flex flex-col justify-between text-left shadow-xs active:scale-[0.97] active:bg-graphite-50 dark:active:bg-graphite-800/70 transition-all"
              >
                <div className="flex items-start justify-between w-full gap-2">
                  <div
                    className={`w-13 h-13 rounded-2xl flex items-center justify-center shrink-0 ${tile.iconBg}`}
                  >
                    {tile.icon}
                  </div>
                  <ChevronRight className="w-4 h-4 text-graphite-400 dark:text-graphite-500 mt-1 shrink-0" />
                </div>

                <div className="mt-3 min-w-0 w-full">
                  <div className="text-sm font-bold text-graphite-900 dark:text-graphite-100 leading-snug line-clamp-2">
                    {tile.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-graphite-500 dark:text-graphite-400 truncate font-mono-tabular">
                    {tile.subtitle}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Thumb-Friendly Quick Actions (Seed / Reports) */}
        {((isManager && candidates.length === 0) ||
          (hasPermission(Permission.EXPORT_REPORTS) && (showCandidates || showFinance))) && (
          <div className="grid grid-cols-2 gap-2.5">
            {isManager && candidates.length === 0 && (
              <button
                type="button"
                onClick={handleSeedSample}
                disabled={seeding}
                className="col-span-2 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 disabled:opacity-60 px-4 py-2.5 text-xs font-semibold text-white active:scale-[0.98] transition-transform"
              >
                <Database className="w-4 h-4" />
                {seeding ? 'Memuat Data...' : 'Muat Data Contoh LPK'}
              </button>
            )}
            {hasPermission(Permission.EXPORT_REPORTS) && showCandidates && (
              <button
                type="button"
                onClick={onExportCandidatesExcel}
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 active:scale-[0.98] transition-transform"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Excel Peserta
              </button>
            )}
            {hasPermission(Permission.EXPORT_REPORTS) && showFinance && (
              <>
                <button
                  type="button"
                  onClick={onExportFinanceExcel}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 active:scale-[0.98] transition-transform"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Excel Keuangan
                </button>
                <button
                  type="button"
                  onClick={onExportFinancePDF}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 active:scale-[0.98] transition-transform"
                >
                  <FileText className="w-4 h-4 text-red-600 dark:text-red-400" />
                  PDF Keuangan
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* DESKTOP DASHBOARD HEADER & KPIs (lg+)                                 */}
      {/* ===================================================================== */}
      <div className="hidden lg:block space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-graphite-500 dark:text-graphite-400">
              <span>Divisi {effectiveRole?.division || 'Eksekutif'}</span>
              <span aria-hidden="true">·</span>
              <span>Peran: {effectiveRole?.name || 'Manajer'}</span>
              {todayAttendance && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() => onNavigate('attendance')}
                    className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline font-mono-tabular"
                  >
                    Hadir {todayAttendance.checkInTime} (Sesi {todayAttendance.loginSessions}x)
                  </button>
                </>
              )}
              {previewRoleId && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-petrol-700 dark:text-petrol-400">Mode Pratinjau Manajer</span>
                </>
              )}
            </div>
            <h2 className="mt-1 text-lg font-bold text-graphite-900 dark:text-graphite-100">
              Ringkasan Kinerja & Statistik Real-Time
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isManager && candidates.length === 0 && (
              <button
                type="button"
                onClick={handleSeedSample}
                disabled={seeding}
                className="inline-flex items-center gap-2 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                {seeding ? 'Memuat Data...' : 'Muat Data Contoh LPK'}
              </button>
            )}
            {hasPermission(Permission.EXPORT_REPORTS) && showCandidates && (
              <button
                type="button"
                onClick={onExportCandidatesExcel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Excel Peserta
              </button>
            )}
            {effectiveIsManager && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('team')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-petrol-200 dark:border-petrol-800 bg-petrol-50/70 dark:bg-petrol-950/40 px-3 py-2 text-xs font-medium text-petrol-800 dark:text-petrol-300 hover:bg-petrol-100/70 dark:hover:bg-petrol-900/50 transition-colors whitespace-nowrap"
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  Staf & Sponsor
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors whitespace-nowrap"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Pengaturan
                </button>
              </>
            )}
            {hasPermission(Permission.EXPORT_REPORTS) && showFinance && (
              <>
                <button
                  type="button"
                  onClick={onExportFinanceExcel}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Excel Keuangan
                </button>
                <button
                  type="button"
                  onClick={onExportFinancePDF}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                  PDF Keuangan
                </button>
              </>
            )}
          </div>
        </div>

        {/* Role-Adaptive KPI Summary Widgets (Desktop) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {roleKpiCards.map((card) => (
            <KpiCard
              key={card.title}
              title={card.title}
              value={card.value}
              subtitle={card.subtitle}
              icon={card.icon}
            />
          ))}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SHARED CHARTS & QUICK LISTS (Both Desktop & Scrollable Below Mobile)  */}
      {/* ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {showFinance && <CashflowBarChart transactions={transactions} />}
        {showCandidates && <StagePipelineChart candidates={candidates} />}
        {showCandidates && <CountryDistributionChart candidates={candidates} />}
        {showMarketing && <CampaignConversionChart campaigns={campaigns} />}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {showCandidates && (
          <div className="lg:col-span-7 rounded-2xl lg:rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-graphite-200 dark:border-graphite-800">
              <div>
                <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
                  Peserta LPK Terbaru
                </h3>
                <p className="text-xs text-graphite-500 dark:text-graphite-400">
                  Pembaruan status pendaftaran dan penempatan terkini
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('candidates')}
                className="min-h-[36px] px-2 text-xs font-semibold text-petrol-700 dark:text-petrol-400 hover:underline whitespace-nowrap"
              >
                Kelola Semua
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-graphite-50 dark:bg-graphite-800/60 text-graphite-500 dark:text-graphite-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">No. Reg</th>
                    <th className="px-4 py-2.5 font-medium">Nama Peserta</th>
                    <th className="px-4 py-2.5 font-medium">Negara</th>
                    <th className="px-4 py-2.5 font-medium">Tahap</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-graphite-200 dark:divide-graphite-800">
                  {candidates.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-graphite-500 dark:text-graphite-400">
                        Belum ada data peserta. Ketuk menu Peserta untuk mendaftarkan kandidat pertama.
                      </td>
                    </tr>
                  ) : (
                    candidates.slice(0, 5).map((c) => (
                      <tr key={c.id} className="hover:bg-graphite-50 dark:hover:bg-graphite-800/40">
                        <td className="px-4 py-3 font-mono-tabular text-graphite-600 dark:text-graphite-300 whitespace-nowrap">
                          {c.registrationNo}
                        </td>
                        <td className="px-4 py-3 font-medium text-graphite-900 dark:text-graphite-100">
                          <div>{c.fullName}</div>
                          <div className="text-[11px] font-normal text-graphite-500 dark:text-graphite-400">
                            {MEMBERSHIP_STATUS_LABELS[c.membershipStatus || 'aktif']}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-graphite-600 dark:text-graphite-300 whitespace-nowrap">
                          {c.targetCountry}
                        </td>
                        <td className="px-4 py-3 text-graphite-700 dark:text-graphite-200 whitespace-nowrap">
                          {STAGE_LABELS[c.stage]}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div
          className={`${
            showCandidates ? 'lg:col-span-5' : 'lg:col-span-12'
          } rounded-2xl lg:rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 overflow-hidden`}
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-graphite-200 dark:border-graphite-800">
            <div>
              <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
                {hasPermission(Permission.VIEW_ACTIVITY_LOGS)
                  ? 'Log Aktivitas Terkini'
                  : 'Ringkasan Hak Akses Divisi'}
              </h3>
              <p className="text-xs text-graphite-500 dark:text-graphite-400">
                {hasPermission(Permission.VIEW_ACTIVITY_LOGS)
                  ? 'Audit tindakan staf di seluruh modul'
                  : 'Izin operasional yang aktif untuk peran Anda'}
              </p>
            </div>
            {hasPermission(Permission.VIEW_ACTIVITY_LOGS) && (
              <button
                type="button"
                onClick={() => onNavigate('logs')}
                className="min-h-[36px] px-2 text-xs font-semibold text-petrol-700 dark:text-petrol-400 hover:underline whitespace-nowrap"
              >
                Lihat Log
              </button>
            )}
          </div>

          {hasPermission(Permission.VIEW_ACTIVITY_LOGS) ? (
            <div className="divide-y divide-graphite-200 dark:divide-graphite-800">
              {logs.length === 0 ? (
                <div className="p-6 text-center text-xs text-graphite-500 dark:text-graphite-400">
                  Belum ada aktivitas tercatat.
                </div>
              ) : (
                logs.slice(0, 5).map((log) => (
                  <div key={log.id} className="px-5 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-graphite-900 dark:text-graphite-100">
                        {log.actorName}
                      </span>
                      <span className="text-graphite-500 dark:text-graphite-400">{log.module}</span>
                    </div>
                    <p className="mt-0.5 text-graphite-600 dark:text-graphite-300 line-clamp-1">
                      {log.details}
                    </p>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="p-5 space-y-2 text-xs text-graphite-600 dark:text-graphite-300">
              <p>{effectiveRole?.description}</p>
              <div className="pt-2 border-t border-graphite-200 dark:border-graphite-800">
                <span className="font-semibold text-graphite-800 dark:text-graphite-200">
                  Izin Aktif ({effectiveRole?.permissions.length || 0}):
                </span>{' '}
                <span>{effectiveRole?.permissions.join(' · ')}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const KpiCard: React.FC<{
  title: string;
  value: string;
  subtitle: string;
  icon: React.ReactNode;
}> = ({ title, value, subtitle, icon }) => (
  <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5 flex flex-col justify-between">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-graphite-500 dark:text-graphite-400">{title}</span>
      <div className="p-1.5 rounded-lg bg-graphite-100 dark:bg-graphite-800">{icon}</div>
    </div>
    <div className="mt-3">
      <div className="text-2xl font-bold font-mono-tabular text-graphite-900 dark:text-graphite-100 tracking-tight">
        {value}
      </div>
      <div className="mt-1 text-xs text-graphite-500 dark:text-graphite-400 truncate font-mono-tabular">
        {subtitle}
      </div>
    </div>
  </div>
);

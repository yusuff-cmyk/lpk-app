import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Database,
  FileSpreadsheet,
  FileText,
  Plane,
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
  const { firebaseUser, effectiveRole, isManager, previewRoleId, hasPermission, logUserAction, todayAttendance } = useAuth();
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  const roleId = effectiveRole?.id || 'manajer';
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
    const unpaidInvoicesCount = invoices.filter((i) => i.status === 'belum_lunas' || i.status === 'sebagian').length;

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
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          <div className="h-72 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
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
      {/* Role Header Summary */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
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
                <span className="font-semibold text-blue-700 dark:text-blue-400">Mode Pratinjau Manajer</span>
              </>
            )}
          </div>
          <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
            Ringkasan Kinerja & Statistik Real-Time
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManager && candidates.length === 0 && (
            <button
              type="button"
              onClick={handleSeedSample}
              disabled={seeding}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              {seeding ? 'Memuat Data...' : 'Muat Data Contoh LPK'}
            </button>
          )}
          {hasPermission(Permission.EXPORT_REPORTS) && showCandidates && (
            <button
              type="button"
              onClick={onExportCandidatesExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Excel Peserta
            </button>
          )}
          {hasPermission(Permission.EXPORT_REPORTS) && showFinance && (
            <>
              <button
                type="button"
                onClick={onExportFinanceExcel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Excel Keuangan
              </button>
              <button
                type="button"
                onClick={onExportFinancePDF}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                PDF Keuangan
              </button>
            </>
          )}
        </div>
      </div>

      {/* Role-Adaptive KPI Summary Widgets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {roleId === 'keuangan' ? (
          <>
            <KpiCard
              title="Total Pemasukan Kas"
              value={formatCompactIDR(metrics.totalIncome)}
              subtitle={formatIDR(metrics.totalIncome)}
              icon={<ArrowUpRight className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            />
            <KpiCard
              title="Pengeluaran Operasional"
              value={formatCompactIDR(metrics.totalExpense)}
              subtitle={formatIDR(metrics.totalExpense)}
              icon={<ArrowDownRight className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
            />
            <KpiCard
              title="Saldo / Surplus Bersih"
              value={formatCompactIDR(metrics.netBalance)}
              subtitle={formatIDR(metrics.netBalance)}
              icon={<Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
            />
            <KpiCard
              title="Piutang Tagihan Peserta"
              value={formatCompactIDR(metrics.totalReceivable)}
              subtitle={`${metrics.unpaidInvoicesCount} invoice belum lunas`}
              icon={<FileText className="w-4 h-4 text-slate-600 dark:text-slate-300" />}
            />
          </>
        ) : roleId === 'marketing' ? (
          <>
            <KpiCard
              title="Total Prospek (Leads)"
              value={String(metrics.totalLeads)}
              subtitle={`${campaigns.length} kampanye tercatat`}
              icon={<TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
            />
            <KpiCard
              title="Peserta Terkonversi"
              value={String(metrics.totalConverted)}
              subtitle="Dari seluruh kanal rekrutmen"
              icon={<UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            />
            <KpiCard
              title="Rasio Konversi"
              value={`${metrics.conversionRate}%`}
              subtitle="Efektivitas kampanye"
              icon={<ArrowUpRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
            />
            <KpiCard
              title="Total Pendaftar Aktif"
              value={String(metrics.activeCandidates)}
              subtitle="Peserta dalam proses LPK"
              icon={<Users className="w-4 h-4 text-slate-600 dark:text-slate-300" />}
            />
          </>
        ) : roleId === 'administrasi' ? (
          <>
            <KpiCard
              title="Total Peserta Terdaftar"
              value={String(metrics.totalCandidates)}
              subtitle={`${metrics.activeCandidates} aktif · ${metrics.mdOrInactiveCount} MD/nonaktif`}
              icon={<Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
            />
            <KpiCard
              title="Menunggu Validasi Admin"
              value={String(metrics.pendingAdminCount)}
              subtitle="Perlu cek MCU & validasi dokumen"
              icon={<FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
            />
            <KpiCard
              title="Lolos Verifikasi Pendaftaran"
              value={String(metrics.passedAdminCount)}
              subtitle="MCU & berkas divalidasi Admin"
              icon={<UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            />
            <KpiCard
              title="Sponsor Referal Aktif"
              value={String(sponsors.filter((s) => s.status === 'aktif').length)}
              subtitle={`${new Set(candidates.map((c) => c.targetCountry)).size} negara tujuan terdaftar`}
              icon={<Plane className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
            />
          </>
        ) : roleId === 'hr' ? (
          <>
            <KpiCard
              title="Kandidat Tahap Seleksi HR"
              value={String(candidates.filter((c) => c.stage === 'seleksi_hr').length)}
              subtitle="Menunggu wawancara / tes"
              icon={<Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
            />
            <KpiCard
              title="Peserta Dalam Pelatihan"
              value={String(candidates.filter((c) => c.stage === 'pelatihan').length)}
              subtitle="Bahasa & kompetensi kerja"
              icon={<TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
            />
            <KpiCard
              title="Medical Check-Up Fit"
              value={String(metrics.hrReadyCount)}
              subtitle="Memenuhi syarat kesehatan"
              icon={<UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            />
            <KpiCard
              title="Rata-Rata Skor HR"
              value={
                candidates.length > 0
                  ? (candidates.reduce((s, c) => s + c.hrScore, 0) / candidates.length).toFixed(1)
                  : '0.0'
              }
              subtitle="Skala penilaian 0 - 100"
              icon={<FileText className="w-4 h-4 text-slate-600 dark:text-slate-300" />}
            />
          </>
        ) : roleId === 'operasional' ? (
          <>
            <KpiCard
              title="Proses Visa & Paspor"
              value={String(metrics.visaProcessCount)}
              subtitle="Pengurusan dokumen imigrasi"
              icon={<FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
            />
            <KpiCard
              title="Sudah Berangkat"
              value={String(metrics.departedCount)}
              subtitle="Tenaga kerja ditempatkan"
              icon={<Plane className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            />
            <KpiCard
              title="Siap Pemberangkatan (Pelatihan)"
              value={String(candidates.filter((c) => c.stage === 'pelatihan').length)}
              subtitle="Kandidat mendekati jadwal terbang"
              icon={<UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
            />
            <KpiCard
              title="Total Negara Penempatan"
              value={String(new Set(candidates.map((c) => c.targetCountry)).size)}
              subtitle="Jepang, Korea, Taiwan, Jerman, dll"
              icon={<Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
            />
          </>
        ) : (
          /* Manajer & Custom Roles Overview */
          <>
            <KpiCard
              title="Total Peserta Aktif"
              value={String(metrics.activeCandidates)}
              subtitle={`${metrics.departedCount} berangkat · ${metrics.mdOrInactiveCount} MD/nonaktif · ${metrics.pendingAdminCount} cek admin`}
              icon={<Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
            />
            <KpiCard
              title="Pemasukan Real-Time"
              value={formatCompactIDR(metrics.totalIncome)}
              subtitle={`Surplus bersih ${formatCompactIDR(metrics.netBalance)}`}
              icon={<Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            />
            <KpiCard
              title="Piutang Tagihan Peserta"
              value={formatCompactIDR(metrics.totalReceivable)}
              subtitle={`${metrics.unpaidInvoicesCount} invoice menunggu pelunasan`}
              icon={<FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
            />
            <KpiCard
              title="Konversi Rekrutmen"
              value={`${metrics.conversionRate}%`}
              subtitle={`${metrics.totalConverted} dari ${metrics.totalLeads} leads marketing`}
              icon={<TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />}
            />
          </>
        )}
      </div>

      {/* Real-time Performance Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {showFinance && <CashflowBarChart transactions={transactions} />}
        {showCandidates && <StagePipelineChart candidates={candidates} />}
        {showCandidates && <CountryDistributionChart candidates={candidates} />}
        {showMarketing && <CampaignConversionChart campaigns={campaigns} />}
      </div>

      {/* Quick Action Table: Recent Candidates or Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {showCandidates && (
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Peserta LPK Terbaru
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pembaruan status pendaftaran dan penempatan terkini
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('candidates')}
                className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Kelola Semua
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">No. Reg</th>
                    <th className="px-4 py-2.5 font-medium">Nama Peserta</th>
                    <th className="px-4 py-2.5 font-medium">Negara</th>
                    <th className="px-4 py-2.5 font-medium">Tahap</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {candidates.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                        Belum ada data peserta. Klik tab Peserta untuk mendaftarkan kandidat pertama.
                      </td>
                    </tr>
                  ) : (
                    candidates.slice(0, 5).map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono-tabular text-slate-600 dark:text-slate-300">
                          {c.registrationNo}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                          <div>{c.fullName}</div>
                          <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            {MEMBERSHIP_STATUS_LABELS[c.membershipStatus || 'aktif']}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{c.targetCountry}</td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-200">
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

        <div className={`${showCandidates ? 'lg:col-span-5' : 'lg:col-span-12'} rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden`}>
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {hasPermission(Permission.VIEW_ACTIVITY_LOGS) ? 'Log Aktivitas Terkini' : 'Ringkasan Hak Akses Divisi'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {hasPermission(Permission.VIEW_ACTIVITY_LOGS)
                  ? 'Audit tindakan staf di seluruh modul'
                  : 'Izin operasional yang aktif untuk peran Anda'}
              </p>
            </div>
            {hasPermission(Permission.VIEW_ACTIVITY_LOGS) && (
              <button
                type="button"
                onClick={() => onNavigate('logs')}
                className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                Lihat Log
              </button>
            )}
          </div>

          {hasPermission(Permission.VIEW_ACTIVITY_LOGS) ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {logs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Belum ada aktivitas tercatat.
                </div>
              ) : (
                logs.slice(0, 5).map((log) => (
                  <div key={log.id} className="px-5 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {log.actorName}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">{log.module}</span>
                    </div>
                    <p className="mt-0.5 text-slate-600 dark:text-slate-300 line-clamp-1">{log.details}</p>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="p-5 space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <p>{effectiveRole?.description}</p>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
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
  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{title}</span>
      <div className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800">{icon}</div>
    </div>
    <div className="mt-3">
      <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100 tracking-tight">
        {value}
      </div>
      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate font-mono-tabular">
        {subtitle}
      </div>
    </div>
  </div>
);

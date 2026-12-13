import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Edit3,
  FileSpreadsheet,
  Plus,
  Search,
  Trash2,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { exportSponsorsExcel } from '../../lib/exportUtils';
import { db, logAndFormatFirestoreError, OperationType } from '../../lib/firebase';
import { formatCompactIDR, formatIDR } from '../../lib/formatters';
import {
  FIELD_LIMITS,
  Permission,
  SPONSOR_CATEGORIES,
  type Candidate,
  type Sponsor,
  type SponsorCategory,
} from '../../types/lpk';

interface SponsorsViewProps {
  sponsors: Sponsor[];
  candidates: Candidate[];
}

export const SponsorsView: React.FC<SponsorsViewProps> = ({ sponsors, candidates }) => {
  const { firebaseUser, isManager, previewRoleId, hasPermission, logUserAction } = useAuth();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Sponsor | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveIsManager = isManager && !previewRoleId;
  const canEdit =
    effectiveIsManager ||
    hasPermission(Permission.MANAGE_SPONSORS) ||
    hasPermission(Permission.MANAGE_CANDIDATES) ||
    hasPermission(Permission.MANAGE_MARKETING);
  const canExport = hasPermission(Permission.EXPORT_REPORTS);

  const [form, setForm] = useState({
    sponsorCode: '',
    fullName: '',
    phone: '',
    email: '',
    category: 'Perorangan' as SponsorCategory,
    bankInfo: '',
    commissionRate: 1500000,
    status: 'aktif' as 'aktif' | 'nonaktif',
    notes: '',
  });

  const sponsorStats = useMemo(() => {
    const map = new Map<string, { total: number; departed: number }>();
    for (const c of candidates) {
      if (!c.sponsorId) continue;
      const cur = map.get(c.sponsorId) || { total: 0, departed: 0 };
      cur.total += 1;
      if (c.stage === 'berangkat') cur.departed += 1;
      map.set(c.sponsorId, cur);
    }
    return map;
  }, [candidates]);

  const kpi = useMemo(() => {
    const activeSponsors = sponsors.filter((s) => s.status === 'aktif').length;
    const totalReferred = candidates.filter((c) => !!c.sponsorId).length;
    let estimatedCommission = 0;
    let topSponsorName = '-';
    let topCount = 0;

    for (const s of sponsors) {
      const count = sponsorStats.get(s.id)?.total || 0;
      estimatedCommission += count * s.commissionRate;
      if (count > topCount) {
        topCount = count;
        topSponsorName = `${s.fullName} (${count})`;
      }
    }

    return {
      activeSponsors,
      totalReferred,
      estimatedCommission,
      topSponsorName,
    };
  }, [sponsors, candidates, sponsorStats]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sponsors.filter((s) => {
      if (categoryFilter !== 'ALL' && s.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.sponsorCode.toLowerCase().includes(q) ||
        s.phone.includes(q)
      );
    });
  }, [sponsors, search, categoryFilter]);

  const openCreate = () => {
    const nextNum = String(sponsors.length + 1).padStart(3, '0');
    setEditing(null);
    setErrorMsg(null);
    setForm({
      sponsorCode: `SPN-${nextNum}`,
      fullName: '',
      phone: '',
      email: '',
      category: 'Perorangan',
      bankInfo: '',
      commissionRate: 1500000,
      status: 'aktif',
      notes: '',
    });
    setModalOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEdit = (s: Sponsor) => {
    setEditing(s);
    setErrorMsg(null);
    setForm({
      sponsorCode: s.sponsorCode,
      fullName: s.fullName,
      phone: s.phone,
      email: s.email,
      category: s.category,
      bankInfo: s.bankInfo,
      commissionRate: s.commissionRate,
      status: s.status,
      notes: s.notes,
    });
    setModalOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || saving) return;
    setErrorMsg(null);

    if (!FIELD_LIMITS.SPN_CODE_REGEX.test(form.sponsorCode.trim())) {
      setErrorMsg('Format Kode Sponsor harus SPN-NNN (contoh: SPN-001).');
      return;
    }
    if (form.fullName.trim().length < 2) {
      setErrorMsg('Nama Sponsor minimal 2 karakter.');
      return;
    }
    if (form.phone.trim().length < 8) {
      setErrorMsg('Nomor telepon Sponsor minimal 8 digit.');
      return;
    }

    setSaving(true);
    try {
      if (!editing) {
        const id = `spn_${Date.now()}`;
        await setDoc(doc(db, 'sponsors', id), {
          sponsorCode: form.sponsorCode.trim().slice(0, 24),
          fullName: form.fullName.trim().slice(0, FIELD_LIMITS.CANDIDATE_NAME_MAX),
          phone: form.phone.trim().slice(0, FIELD_LIMITS.PHONE_MAX),
          email: form.email.trim().slice(0, FIELD_LIMITS.EMAIL_MAX),
          category: form.category,
          bankInfo: form.bankInfo.trim().slice(0, 120),
          commissionRate: Math.max(0, Number(form.commissionRate) || 0),
          status: form.status,
          notes: form.notes.trim().slice(0, 300),
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logUserAction(
          'CREATE_SPONSOR',
          'Sponsor',
          `Menambahkan Sponsor baru ${form.fullName.trim()} (${form.sponsorCode}).`,
          id
        );
      } else {
        await updateDoc(doc(db, 'sponsors', editing.id), {
          fullName: form.fullName.trim().slice(0, FIELD_LIMITS.CANDIDATE_NAME_MAX),
          phone: form.phone.trim().slice(0, FIELD_LIMITS.PHONE_MAX),
          email: form.email.trim().slice(0, FIELD_LIMITS.EMAIL_MAX),
          category: form.category,
          bankInfo: form.bankInfo.trim().slice(0, 120),
          commissionRate: Math.max(0, Number(form.commissionRate) || 0),
          status: form.status,
          notes: form.notes.trim().slice(0, 300),
          updatedAt: serverTimestamp(),
        });
        await logUserAction(
          'UPDATE_SPONSOR',
          'Sponsor',
          `Memperbarui data Sponsor ${form.fullName.trim()} (${editing.sponsorCode}).`,
          editing.id
        );
      }
      setModalOpen(false);
    } catch (error) {
      setErrorMsg(
        logAndFormatFirestoreError(
          error,
          editing ? OperationType.UPDATE : OperationType.CREATE,
          'sponsors'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s: Sponsor) => {
    if (!effectiveIsManager) return;
    try {
      await deleteDoc(doc(db, 'sponsors', s.id));
      await logUserAction('DELETE_SPONSOR', 'Sponsor', `Menghapus Sponsor ${s.fullName} (${s.sponsorCode}).`, s.id);
    } catch (error) {
      logAndFormatFirestoreError(error, OperationType.DELETE, `sponsors/${s.id}`);
    }
  };

  if (modalOpen) {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-5 flex items-start gap-3">
          <button
            type="button"
            onClick={() => {
              setModalOpen(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs font-semibold text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-700 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali
          </button>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-graphite-900 dark:text-graphite-100 text-balance">
              {editing ? `Edit Sponsor: ${editing.sponsorCode}` : 'Tambah Sponsor Referal Baru'}
            </h2>
            <p className="text-xs text-graphite-500 dark:text-graphite-400">
              Kelola data sponsor perekomendasi, rekening komisi, dan status kemitraan
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-3.5 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={handleSave}
          className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs"
        >
          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              Kode Sponsor *
            </label>
            <input
              type="text"
              required
              disabled={!!editing}
              value={form.sponsorCode}
              onChange={(e) => setForm({ ...form, sponsorCode: e.target.value })}
              placeholder="SPN-001"
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 font-mono-tabular disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              Nama Lengkap Sponsor *
            </label>
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.CANDIDATE_NAME_MAX}
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2"
            />
          </div>

          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              No. Telepon / WA *
            </label>
            <input
              type="text"
              required
              maxLength={FIELD_LIMITS.PHONE_MAX}
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 font-mono-tabular"
            />
          </div>

          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              Email
            </label>
            <input
              type="email"
              maxLength={FIELD_LIMITS.EMAIL_MAX}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2"
            />
          </div>

          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              Kategori Sponsor
            </label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value as SponsorCategory })}
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2"
            >
              {SPONSOR_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              Komisi per Peserta (IDR)
            </label>
            <input
              type="number"
              min={0}
              value={form.commissionRate}
              onChange={(e) => setForm({ ...form, commissionRate: Number(e.target.value) })}
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 font-mono-tabular"
            />
          </div>

          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              Info Rekening Komisi
            </label>
            <input
              type="text"
              maxLength={120}
              value={form.bankInfo}
              onChange={(e) => setForm({ ...form, bankInfo: e.target.value })}
              placeholder="BCA 12345678 a.n ..."
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2"
            />
          </div>

          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              Status
            </label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as 'aktif' | 'nonaktif' })}
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2"
            >
              <option value="aktif">Aktif</option>
              <option value="nonaktif">Nonaktif</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              Catatan
            </label>
            <textarea
              rows={3}
              maxLength={300}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2"
            />
          </div>

          <div className="sm:col-span-2 flex justify-end gap-2 pt-4 border-t border-graphite-200 dark:border-graphite-800">
            <button
              type="button"
              onClick={() => {
                setModalOpen(false);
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
              {saving ? 'Menyimpan...' : 'Simpan Sponsor'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-graphite-500 dark:text-graphite-400">Sponsor Aktif</span>
            <UserCheck className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-tabular text-graphite-900 dark:text-graphite-100">
            {kpi.activeSponsors}
          </div>
          <div className="mt-1 text-xs text-graphite-500 dark:text-graphite-400">Dari {sponsors.length} sponsor terdaftar</div>
        </div>

        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-graphite-500 dark:text-graphite-400">Peserta Tereferensi</span>
            <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-tabular text-graphite-900 dark:text-graphite-100">
            {kpi.totalReferred}
          </div>
          <div className="mt-1 text-xs text-graphite-500 dark:text-graphite-400">Terhubung ke Sponsor resmi</div>
        </div>

        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-graphite-500 dark:text-graphite-400">Estimasi Komisi Referal</span>
            <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-bold font-mono-tabular text-graphite-900 dark:text-graphite-100">
            {formatCompactIDR(kpi.estimatedCommission)}
          </div>
          <div className="mt-1 text-xs text-graphite-500 dark:text-graphite-400 font-mono-tabular">{formatIDR(kpi.estimatedCommission)}</div>
        </div>

        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-graphite-500 dark:text-graphite-400">Top Sponsor</span>
            <Award className="w-4 h-4 text-petrol-600 dark:text-petrol-400" />
          </div>
          <div className="mt-2 text-sm font-bold text-graphite-900 dark:text-graphite-100 truncate">
            {kpi.topSponsorName}
          </div>
          <div className="mt-1 text-xs text-graphite-500 dark:text-graphite-400">Kontribusi peserta terbanyak</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-graphite-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode atau nama sponsor..."
              className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 pl-9 pr-3 py-2 text-xs text-graphite-900 dark:text-graphite-100 focus:outline-none focus:ring-2 focus:ring-petrol-600/30 focus:border-petrol-600"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs text-graphite-800 dark:text-graphite-100"
          >
            <option value="ALL">Semua Kategori</option>
            {SPONSOR_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canExport && (
            <button
              type="button"
              onClick={() => {
                exportSponsorsExcel(filtered, candidates);
                logUserAction('EXPORT_EXCEL', 'Sponsor', `Mengekspor ${filtered.length} data sponsor ke Excel.`).catch(() => {});
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Ekspor Excel
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Sponsor
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-graphite-50 dark:bg-graphite-800/60 text-graphite-500 dark:text-graphite-400 border-b border-graphite-200 dark:border-graphite-800">
              <tr>
                <th className="px-4 py-3 font-medium">Kode</th>
                <th className="px-4 py-3 font-medium">Nama Sponsor & Kontak</th>
                <th className="px-4 py-3 font-medium">Kategori & Rekening</th>
                <th className="px-4 py-3 font-medium text-right">Komisi / Peserta</th>
                <th className="px-4 py-3 font-medium text-right">Peserta Direferensikan</th>
                <th className="px-4 py-3 font-medium text-right">Estimasi Komisi</th>
                <th className="px-4 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-graphite-200 dark:divide-graphite-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-graphite-500 dark:text-graphite-400">
                    Belum ada data Sponsor terdaftar. Tambahkan Sponsor sebelum mendaftarkan peserta baru.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => {
                  const st = sponsorStats.get(s.id) || { total: 0, departed: 0 };
                  return (
                    <tr key={s.id} className="hover:bg-graphite-50 dark:hover:bg-graphite-800/40">
                      <td className="px-4 py-3 font-mono-tabular font-semibold text-graphite-700 dark:text-graphite-200 whitespace-nowrap">
                        {s.sponsorCode}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                          {s.fullName} ·{' '}
                          <span className={s.status === 'aktif' ? 'text-emerald-600 dark:text-emerald-400' : 'text-graphite-400'}>
                            {s.status === 'aktif' ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </div>
                        <div className="text-graphite-500 dark:text-graphite-400 font-mono-tabular">
                          {s.phone} {s.email ? `· ${s.email}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-graphite-800 dark:text-graphite-200">{s.category}</div>
                        <div className="text-graphite-500 dark:text-graphite-400">{s.bankInfo || 'Rekening belum diisi'}</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular">
                        {formatIDR(s.commissionRate)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular">
                        <span className="font-semibold text-graphite-900 dark:text-graphite-100">{st.total} peserta</span>
                        <div className="text-graphite-500 dark:text-graphite-400">{st.departed} berangkat</div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-petrol-700 dark:text-petrol-400">
                        {formatIDR(st.total * s.commissionRate)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(s)}
                              className="p-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 text-graphite-600 dark:text-graphite-300 hover:bg-graphite-100 dark:hover:bg-graphite-800"
                              title="Edit Sponsor"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {effectiveIsManager && (
                            <button
                              type="button"
                              onClick={() => handleDelete(s)}
                              className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                              title="Hapus Sponsor"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};

import React, { useState } from 'react';
import { Edit3, Plus, Trash2, X } from 'lucide-react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { db, logAndFormatFirestoreError, OperationType } from '../../lib/firebase';
import { formatIDR } from '../../lib/formatters';
import { FIELD_LIMITS, TARGET_COUNTRIES, type MarketingCampaign } from '../../types/lpk';
import { CampaignConversionChart } from '../charts/PerformanceCharts';

interface MarketingViewProps {
  campaigns: MarketingCampaign[];
}

export const MarketingView: React.FC<MarketingViewProps> = ({ campaigns }) => {
  const { firebaseUser, isManager, previewRoleId, logUserAction } = useAuth();
  const effectiveIsManager = isManager && !previewRoleId;

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MarketingCampaign | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    channel: 'TikTok & Instagram Ads',
    targetCountry: 'Jepang',
    budget: 5000000,
    leadsCount: 0,
    convertedCount: 0,
    status: 'aktif' as 'aktif' | 'selesai' | 'draft',
  });

  const openCreate = () => {
    setEditing(null);
    setErrorMsg(null);
    setForm({
      title: '',
      channel: 'TikTok & Instagram Ads',
      targetCountry: 'Jepang',
      budget: 5000000,
      leadsCount: 0,
      convertedCount: 0,
      status: 'aktif',
    });
    setModalOpen(true);
  };

  const openEdit = (c: MarketingCampaign) => {
    setEditing(c);
    setErrorMsg(null);
    setForm({
      title: c.title,
      channel: c.channel,
      targetCountry: c.targetCountry,
      budget: c.budget,
      leadsCount: c.leadsCount,
      convertedCount: c.convertedCount,
      status: c.status,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || saving) return;
    setErrorMsg(null);
    if (form.title.trim().length < 2) {
      setErrorMsg('Judul kampanye minimal 2 karakter.');
      return;
    }
    if (form.channel.trim().length < 2) {
      setErrorMsg('Kanal marketing minimal 2 karakter.');
      return;
    }
    setSaving(true);
    try {
      if (!editing) {
        const id = `camp_${Date.now()}`;
        await setDoc(doc(db, 'campaigns', id), {
          title: form.title.trim().slice(0, FIELD_LIMITS.CAMPAIGN_TITLE_MAX),
          channel: form.channel.trim().slice(0, 60),
          targetCountry: form.targetCountry,
          budget: Math.max(0, Number(form.budget) || 0),
          leadsCount: Math.max(0, Number(form.leadsCount) || 0),
          convertedCount: Math.max(0, Number(form.convertedCount) || 0),
          status: form.status,
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await logUserAction('CREATE_CAMPAIGN', 'Marketing', `Menambah kampanye rekrutmen "${form.title}".`, id);
      } else {
        await updateDoc(doc(db, 'campaigns', editing.id), {
          title: form.title.trim().slice(0, FIELD_LIMITS.CAMPAIGN_TITLE_MAX),
          channel: form.channel.trim().slice(0, 60),
          targetCountry: form.targetCountry,
          budget: Math.max(0, Number(form.budget) || 0),
          leadsCount: Math.max(0, Number(form.leadsCount) || 0),
          convertedCount: Math.max(0, Number(form.convertedCount) || 0),
          status: form.status,
          updatedAt: serverTimestamp(),
        });
        await logUserAction('UPDATE_CAMPAIGN', 'Marketing', `Memperbarui kampanye "${form.title}".`, editing.id);
      }
      setModalOpen(false);
    } catch (error) {
      setErrorMsg(
        logAndFormatFirestoreError(
          error,
          editing ? OperationType.UPDATE : OperationType.CREATE,
          'campaigns'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: MarketingCampaign) => {
    if (!effectiveIsManager) return;
    try {
      await deleteDoc(doc(db, 'campaigns', c.id));
      await logUserAction('DELETE_CAMPAIGN', 'Marketing', `Menghapus kampanye "${c.title}".`, c.id);
    } catch (error) {
      logAndFormatFirestoreError(error, OperationType.DELETE, `campaigns/${c.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Kampanye Rekrutmen & Prospek Negara Tujuan
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pantau efektivitas saluran pemasaran dan tingkat konversi peserta
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Tambah Kampanye
        </button>
      </div>

      <CampaignConversionChart campaigns={campaigns} />

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-medium">Nama Kampanye</th>
                <th className="px-4 py-3 font-medium">Kanal & Negara</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Anggaran</th>
                <th className="px-4 py-3 font-medium text-right">Leads</th>
                <th className="px-4 py-3 font-medium text-right">Terkonversi</th>
                <th className="px-4 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {campaigns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                    Belum ada kampanye rekrutmen. Klik Tambah Kampanye untuk memulai.
                  </td>
                </tr>
              ) : (
                campaigns.map((camp) => (
                  <tr key={camp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">{camp.title}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {camp.channel} · {camp.targetCountry}
                    </td>
                    <td className="px-4 py-3 capitalize font-medium">
                      <span
                        className={
                          camp.status === 'aktif'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : camp.status === 'selesai'
                            ? 'text-slate-600 dark:text-slate-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }
                      >
                        {camp.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular">{formatIDR(camp.budget)}</td>
                    <td className="px-4 py-3 text-right font-mono-tabular">{camp.leadsCount}</td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-semibold">{camp.convertedCount}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(camp)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {effectiveIsManager && (
                          <button
                            type="button"
                            onClick={() => handleDelete(camp)}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editing ? 'Edit Kampanye' : 'Kampanye Rekrutmen Baru'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            {errorMsg && (
              <div className="mt-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-2.5 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}
            <form onSubmit={handleSave} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Judul Kampanye *</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.CAMPAIGN_TITLE_MAX}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Kanal</label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={form.channel}
                    onChange={(e) => setForm({ ...form, channel: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Negara Target</label>
                  <select
                    value={form.targetCountry}
                    onChange={(e) => setForm({ ...form, targetCountry: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                  >
                    {TARGET_COUNTRIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Anggaran (IDR)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.budget}
                    onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Leads</label>
                  <input
                    type="number"
                    min={0}
                    value={form.leadsCount}
                    onChange={(e) => setForm({ ...form, leadsCount: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Terkonversi</label>
                  <input
                    type="number"
                    min={0}
                    value={form.convertedCount}
                    onChange={(e) => setForm({ ...form, convertedCount: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as 'aktif' | 'selesai' | 'draft' })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                >
                  <option value="aktif">Aktif</option>
                  <option value="draft">Draft</option>
                  <option value="selesai">Selesai</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 font-medium">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 py-2 font-semibold text-white">
                  {saving ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

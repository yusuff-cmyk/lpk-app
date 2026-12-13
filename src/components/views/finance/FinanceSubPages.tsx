import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { ReceiptAnalysisResult } from '../../../lib/aiFinanceClient';
import { formatIDR } from '../../../lib/formatters';
import {
  DEFAULT_CASHFLOW_CATEGORIES,
  FIELD_LIMITS,
  getExpenseSubCategories,
  type Candidate,
  type CashflowCategory,
  type CashflowCategoryType,
  type Invoice,
  type UserProfile,
} from '../../../types/lpk';

/* ---------------- 1. Create Invoice Page ---------------- */
export interface InvoiceFormState {
  invoiceNo: string;
  candidateId: string;
  title: string;
  amount: number;
  dueDate: string;
}

interface CreateInvoicePageProps {
  invForm: InvoiceFormState;
  setInvForm: React.Dispatch<React.SetStateAction<InvoiceFormState>>;
  candidates: Candidate[];
  saving: boolean;
  errorMsg: string | null;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const CreateInvoicePage: React.FC<CreateInvoicePageProps> = ({
  invForm,
  setInvForm,
  candidates,
  saving,
  errorMsg,
  onCancel,
  onSubmit,
}) => (
  <div className="max-w-2xl mx-auto space-y-5">
    <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-5 flex items-start gap-3">
      <button
        type="button"
        onClick={onCancel}
        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs font-semibold text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-700 shrink-0"
      >
        <ArrowLeft className="w-4 h-4" />
        Kembali
      </button>
      <div>
        <h2 className="text-base sm:text-lg font-bold text-graphite-900 dark:text-graphite-100 text-balance">
          Buat Invoice Tagihan Peserta
        </h2>
        <p className="text-xs text-graphite-500 dark:text-graphite-400">
          Terbitkan tagihan pelatihan atau penempatan resmi untuk peserta LPK
        </p>
      </div>
    </div>

    {errorMsg && (
      <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-3.5 text-xs text-red-700 dark:text-red-300">
        {errorMsg}
      </div>
    )}

    <form
      onSubmit={onSubmit}
      className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-6 space-y-4 text-xs"
    >
      <div>
        <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
          No. Invoice *
        </label>
        <input
          type="text"
          required
          value={invForm.invoiceNo}
          onChange={(e) => setInvForm({ ...invForm, invoiceNo: e.target.value })}
          className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 font-mono-tabular text-graphite-900 dark:text-graphite-100"
        />
      </div>

      <div>
        <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
          Pilih Peserta *
        </label>
        <select
          required
          value={invForm.candidateId}
          onChange={(e) => setInvForm({ ...invForm, candidateId: e.target.value })}
          className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
        >
          {candidates.length === 0 && <option value="">Belum ada peserta terdaftar</option>}
          {candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.registrationNo} — {c.fullName} ({c.targetCountry})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
          Keterangan Tagihan *
        </label>
        <input
          type="text"
          required
          maxLength={FIELD_LIMITS.INVOICE_TITLE_MAX}
          value={invForm.title}
          onChange={(e) => setInvForm({ ...invForm, title: e.target.value })}
          className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
            Nominal (IDR) *
          </label>
          <input
            type="number"
            required
            min={1000}
            value={invForm.amount === 0 ? '' : invForm.amount}
            onChange={(e) => {
              const val = e.target.value === '' ? 0 : Number(e.target.value);
              setInvForm({ ...invForm, amount: Number.isFinite(val) ? val : 0 });
            }}
            className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 font-mono-tabular text-graphite-900 dark:text-graphite-100"
          />
        </div>
        <div>
          <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
            Jatuh Tempo *
          </label>
          <input
            type="date"
            required
            value={invForm.dueDate}
            onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })}
            className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 font-mono-tabular text-graphite-900 dark:text-graphite-100"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-4 border-t border-graphite-200 dark:border-graphite-800">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-lg border border-graphite-200 dark:border-graphite-700 px-4 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={saving || candidates.length === 0}
          className="min-h-[44px] rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-50 px-5 py-2 font-semibold text-white"
        >
          {saving ? 'Menyimpan...' : 'Terbitkan Invoice'}
        </button>
      </div>
    </form>
  </div>
);

/* ---------------- 2. Record Payment Page ---------------- */
interface RecordPaymentPageProps {
  payInvoice: Invoice;
  payAmount: number;
  setPayAmount: React.Dispatch<React.SetStateAction<number>>;
  payMethod: string;
  setPayMethod: React.Dispatch<React.SetStateAction<string>>;
  saving: boolean;
  errorMsg: string | null;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const RecordPaymentPage: React.FC<RecordPaymentPageProps> = ({
  payInvoice,
  payAmount,
  setPayAmount,
  payMethod,
  setPayMethod,
  saving,
  errorMsg,
  onCancel,
  onSubmit,
}) => {
  const remaining = Math.max(0, payInvoice.amount - payInvoice.paidAmount);

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-5 flex items-start gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs font-semibold text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-700 shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali
        </button>
        <div>
          <h2 className="text-base sm:text-lg font-bold text-graphite-900 dark:text-graphite-100 text-balance">
            Catat Pembayaran {payInvoice.invoiceNo}
          </h2>
          <p className="text-xs text-graphite-600 dark:text-graphite-300">
            Peserta: <strong>{payInvoice.candidateName}</strong> · Sisa tagihan:{' '}
            <span className="font-mono-tabular font-semibold">{formatIDR(remaining)}</span>
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-3.5 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      <form
        onSubmit={onSubmit}
        className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-6 space-y-4 text-xs"
      >
        <div>
          <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
            Nominal Pembayaran (IDR) *
          </label>
          <input
            type="number"
            required
            min={1}
            max={Math.max(1, remaining)}
            value={payAmount === 0 ? '' : payAmount}
            onChange={(e) => {
              const val = e.target.value === '' ? 0 : Number(e.target.value);
              setPayAmount(Number.isFinite(val) ? val : 0);
            }}
            className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 font-mono-tabular text-graphite-900 dark:text-graphite-100"
          />
        </div>

        <div>
          <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
            Metode Pembayaran
          </label>
          <select
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value)}
            className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
          >
            <option value="Transfer Bank">Transfer Bank</option>
            <option value="Virtual Account">Virtual Account</option>
            <option value="Tunai">Tunai</option>
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t border-graphite-200 dark:border-graphite-800">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-lg border border-graphite-200 dark:border-graphite-700 px-4 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-5 py-2 font-semibold text-white"
          >
            {saving ? 'Memproses...' : 'Simpan Pembayaran'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ---------------- 3. Create Transaction + AI Receipt Scanner Page ---------------- */
export interface TransactionFormState {
  type: 'pemasukan' | 'pengeluaran';
  category: string;
  subCategory: string;
  recipientStaffIds: string[];
  description: string;
  amount: number;
  date: string;
  division: string;
}

interface CreateTransactionPageProps {
  txForm: TransactionFormState;
  setTxForm: React.Dispatch<React.SetStateAction<TransactionFormState>>;
  categoriesByType: { pemasukan: string[]; pengeluaran: string[] };
  activeCategoryOptions: string[];
  staffUsers: UserProfile[];
  staffLoading?: boolean;
  aiExtraNote: string;
  setAiExtraNote: React.Dispatch<React.SetStateAction<string>>;
  aiAutoSubmit: boolean;
  setAiAutoSubmit: React.Dispatch<React.SetStateAction<boolean>>;
  aiAnalyzing: boolean;
  aiPreviewUrl: string | null;
  aiResult: ReceiptAnalysisResult | null;
  aiError: string | null;
  cameraOpen: boolean;
  setCameraOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setCameraFacing: React.Dispatch<React.SetStateAction<'environment' | 'user'>>;
  cameraActive: boolean;
  cameraError: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  catInlineOpen: boolean;
  setCatInlineOpen: React.Dispatch<React.SetStateAction<boolean>>;
  catFormType: CashflowCategoryType;
  setCatFormType: React.Dispatch<React.SetStateAction<CashflowCategoryType>>;
  catFormName: string;
  setCatFormName: React.Dispatch<React.SetStateAction<string>>;
  catSaving: boolean;
  catError: string | null;
  setCatError: React.Dispatch<React.SetStateAction<string | null>>;
  saving: boolean;
  errorMsg: string | null;
  onRunReceiptAIAnalysis: (source: File | string) => Promise<void>;
  onCaptureCameraPhoto: () => Promise<void>;
  onSaveNewCategory: (applyToTxForm: boolean) => Promise<void>;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const CreateTransactionPage: React.FC<CreateTransactionPageProps> = ({
  txForm,
  setTxForm,
  categoriesByType,
  activeCategoryOptions,
  staffUsers,
  staffLoading = false,
  aiExtraNote,
  setAiExtraNote,
  aiAutoSubmit,
  setAiAutoSubmit,
  aiAnalyzing,
  aiPreviewUrl,
  aiResult,
  aiError,
  cameraOpen,
  setCameraOpen,
  setCameraFacing,
  cameraActive,
  cameraError,
  videoRef,
  fileInputRef,
  catInlineOpen,
  setCatInlineOpen,
  catFormType,
  setCatFormType,
  catFormName,
  setCatFormName,
  catSaving,
  catError,
  setCatError,
  saving,
  errorMsg,
  onRunReceiptAIAnalysis,
  onCaptureCameraPhoto,
  onSaveNewCategory,
  onCancel,
  onSubmit,
}) => {
  const [staffDropdownOpen, setStaffDropdownOpen] = useState(false);
  const [staffSearch, setStaffSearch] = useState('');
  const staffDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!staffDropdownOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (staffDropdownRef.current && !staffDropdownRef.current.contains(event.target as Node)) {
        setStaffDropdownOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setStaffDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [staffDropdownOpen]);

  const subCategoryOptions = useMemo(
    () => (txForm.type === 'pengeluaran' && txForm.category.trim() ? getExpenseSubCategories(txForm.category) : []),
    [txForm.type, txForm.category]
  );

  const filteredStaff = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    const eligible = staffUsers.filter((u) => u.status !== 'suspended');
    const source = eligible.length > 0 ? eligible : staffUsers;
    if (!q) return source;
    return source.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.division.toLowerCase().includes(q) ||
        u.roleId.toLowerCase().includes(q)
    );
  }, [staffUsers, staffSearch]);

  const selectedStaffList = useMemo(
    () => staffUsers.filter((u) => txForm.recipientStaffIds.includes(u.uid)),
    [staffUsers, txForm.recipientStaffIds]
  );

  const toggleStaffRecipient = (uid: string) => {
    setTxForm((prev) => {
      const exists = prev.recipientStaffIds.includes(uid);
      if (exists) {
        return {
          ...prev,
          recipientStaffIds: prev.recipientStaffIds.filter((id) => id !== uid),
        };
      }
      if (prev.recipientStaffIds.length >= FIELD_LIMITS.TX_RECIPIENT_MAX) {
        return prev;
      }
      return {
        ...prev,
        recipientStaffIds: [...prev.recipientStaffIds, uid],
      };
    });
  };

  const isSalaryCategory = txForm.category.toLowerCase().includes('gaji');

  const staffSummaryLabel = useMemo(() => {
    if (selectedStaffList.length === 0) {
      return 'Pilih karyawan / staf (opsional — boleh tanpa pilihan)';
    }
    if (selectedStaffList.length <= 2) {
      return selectedStaffList.map((u) => u.displayName).join(', ');
    }
    return `${selectedStaffList.length} staf dipilih (${selectedStaffList[0].displayName}, ${selectedStaffList[1].displayName}, +${selectedStaffList.length - 2})`;
  }, [selectedStaffList]);

  return (
  <div className="max-w-3xl mx-auto space-y-5">
    <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-5 flex items-start gap-3">
      <button
        type="button"
        onClick={onCancel}
        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs font-semibold text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-700 shrink-0"
      >
        <ArrowLeft className="w-4 h-4" />
        Kembali
      </button>
      <div>
        <h2 className="text-base sm:text-lg font-bold text-graphite-900 dark:text-graphite-100 text-balance">
          Catat Transaksi Kas Real-Time
        </h2>
        <p className="text-xs text-graphite-500 dark:text-graphite-400">
          Potret nota/kwitansi agar AI mengisi formulir otomatis, atau ketik detail transaksi manual
        </p>
      </div>
    </div>

    {/* AI Nota / Kwitansi / Catatan Keuangan Panel */}
    <div className="rounded-xl border border-petrol-200 dark:border-petrol-900/50 bg-petrol-50/60 dark:bg-petrol-950/25 p-4 space-y-3 text-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 font-semibold text-graphite-900 dark:text-graphite-100">
          <ScanLine className="w-4 h-4 text-petrol-700 dark:text-petrol-400 shrink-0" />
          <span>Baca Nota / Kwitansi / Catatan Keuangan dengan AI</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={aiAnalyzing}
            onClick={() => setCameraOpen((v) => !v)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-graphite-900 dark:bg-graphite-100 text-white dark:text-graphite-900 px-3 py-1.5 font-semibold hover:opacity-90 disabled:opacity-50"
          >
            <Camera className="w-3.5 h-3.5" />
            {cameraOpen ? 'Tutup Kamera' : 'Potret Kamera'}
          </button>
          <button
            type="button"
            disabled={aiAnalyzing}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-1.5 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            Unggah Foto / PDF
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) {
                onRunReceiptAIAnalysis(file);
              }
            }}
          />
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <input
          type="text"
          value={aiExtraNote}
          onChange={(e) => setAiExtraNote(e.target.value)}
          placeholder="Konteks tambahan untuk AI (opsional, misal: Nota konsumsi rapat HR)"
          className="flex-1 min-h-[40px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-1.5 text-graphite-900 dark:text-graphite-100 placeholder:text-graphite-400"
        />
        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-graphite-700 dark:text-graphite-300 cursor-pointer shrink-0">
          <input
            type="checkbox"
            checked={aiAutoSubmit}
            onChange={(e) => setAiAutoSubmit(e.target.checked)}
            className="rounded border-graphite-300 dark:border-graphite-600 text-petrol-700 accent-petrol-700 focus:ring-petrol-600"
          />
          Simpan otomatis setelah analisa
        </label>
      </div>

      {cameraOpen && (
        <div className="space-y-2.5 pt-1">
          {cameraError ? (
            <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/40 p-2.5 text-amber-800 dark:text-amber-300">
              {cameraError}
            </div>
          ) : (
            <div className="relative rounded-lg overflow-hidden bg-graphite-950 border border-graphite-800">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full max-h-72 object-cover"
              />
              <div className="p-2.5 bg-graphite-900/90 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCameraFacing((f) => (f === 'environment' ? 'user' : 'environment'))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-graphite-700 px-3 py-2 text-graphite-200 hover:bg-graphite-800"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Ganti Kamera
                </button>
                <button
                  type="button"
                  disabled={!cameraActive || aiAnalyzing}
                  onClick={onCaptureCameraPhoto}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 disabled:opacity-50 px-4 py-2 font-semibold text-white"
                >
                  <Camera className="w-3.5 h-3.5" />
                  Ambil Foto & Analisa AI
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {aiAnalyzing && (
        <div className="flex items-center gap-2 rounded-lg border border-petrol-200 dark:border-petrol-800 bg-white dark:bg-graphite-900 px-3 py-2.5 text-petrol-700 dark:text-petrol-300 font-medium">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>AI sedang membaca nota, kwitansi, dan nominal transaksi...</span>
        </div>
      )}

      {aiError && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-2.5 text-red-700 dark:text-red-300">
          {aiError}
        </div>
      )}

      {aiResult && !aiAnalyzing && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-white dark:bg-graphite-900 p-3 flex items-start gap-3">
          {aiPreviewUrl && aiPreviewUrl.startsWith('data:image/') && (
            <img
              src={aiPreviewUrl}
              alt="Pratinjau Nota"
              className="w-16 h-16 rounded-md object-cover border border-graphite-200 dark:border-graphite-700 shrink-0"
            />
          )}
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Formulir terisi dari analisa AI (Keyakinan: {aiResult.confidence})
              </span>
              {aiPreviewUrl && (
                <button
                  type="button"
                  onClick={() => onRunReceiptAIAnalysis(aiPreviewUrl)}
                  className="text-[11px] font-medium text-petrol-700 dark:text-petrol-400 hover:underline shrink-0"
                >
                  Analisa Ulang
                </button>
              )}
            </div>
            <div className="text-[11px] text-graphite-600 dark:text-graphite-300">
              Pihak/Toko: <strong>{aiResult.merchantOrParty}</strong> · No. Nota:{' '}
              <span className="font-mono-tabular">{aiResult.receiptNumber}</span>
            </div>
            {aiResult.analysisSummary && (
              <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
                {aiResult.analysisSummary}
              </div>
            )}
          </div>
        </div>
      )}
    </div>

    {errorMsg && (
      <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-3.5 text-xs text-red-700 dark:text-red-300">
        {errorMsg}
      </div>
    )}

    <form
      onSubmit={onSubmit}
      className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-6 space-y-4 text-xs"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
            Jenis Arus Kas
          </label>
          <select
            value={txForm.type}
            onChange={(e) => {
              const nextType = e.target.value as 'pemasukan' | 'pengeluaran';
              const nextList = categoriesByType[nextType] || [];
              const keepsCurrent = nextList.some(
                (c) => c.toLowerCase() === txForm.category.trim().toLowerCase()
              );
              setTxForm({
                ...txForm,
                type: nextType,
                category: keepsCurrent ? txForm.category : nextList[0] || '',
                subCategory: nextType === 'pengeluaran' ? txForm.subCategory : '',
                recipientStaffIds: nextType === 'pengeluaran' ? txForm.recipientStaffIds : [],
              });
              setCatFormType(nextType);
            }}
            className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
          >
            <option value="pengeluaran">Pengeluaran</option>
            <option value="pemasukan">Pemasukan</option>
          </select>
        </div>

        <div>
          <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
            Tanggal *
          </label>
          <input
            type="date"
            required
            value={txForm.date}
            onChange={(e) => setTxForm({ ...txForm, date: e.target.value })}
            className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 font-mono-tabular text-graphite-900 dark:text-graphite-100"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
            Kategori *
          </label>
          <div className="flex items-center gap-1.5">
            <select
              required
              value={txForm.category}
              onChange={(e) => {
                const nextCategory = e.target.value;
                const nextSubOptions = getExpenseSubCategories(nextCategory);
                const keepSub = nextSubOptions.includes(txForm.subCategory);
                setTxForm({
                  ...txForm,
                  category: nextCategory,
                  subCategory: keepSub ? txForm.subCategory : '',
                });
              }}
              className="flex-1 min-w-0 min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
            >
              {activeCategoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setCatFormType(txForm.type);
                setCatFormName('');
                setCatError(null);
                setCatInlineOpen((v) => !v);
              }}
              title="Tambah kategori pemasukan atau pengeluaran"
              aria-label="Tambah kategori arus kas baru"
              className={`shrink-0 inline-flex items-center justify-center w-[42px] h-[42px] rounded-lg border transition-colors ${
                catInlineOpen
                  ? 'border-petrol-700 bg-petrol-700 text-white'
                  : 'border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-700'
              }`}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div>
          <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
            Divisi Terkait *
          </label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={60}
            value={txForm.division}
            onChange={(e) => setTxForm({ ...txForm, division: e.target.value })}
            className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
          />
        </div>
      </div>

      {catInlineOpen && (
        <div className="rounded-lg border border-petrol-200 dark:border-petrol-900/60 bg-graphite-50 dark:bg-graphite-800/70 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-graphite-900 dark:text-graphite-100">
              Tambah Kategori Arus Kas
            </span>
            <button
              type="button"
              onClick={() => setCatInlineOpen(false)}
              className="text-graphite-400 hover:text-graphite-700 dark:hover:text-graphite-200"
              aria-label="Tutup form tambah kategori"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {catError && (
            <div className="rounded-md border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-2.5 py-1.5 text-[11px] text-red-700 dark:text-red-300">
              {catError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <select
              value={catFormType}
              onChange={(e) => setCatFormType(e.target.value as CashflowCategoryType)}
              className="sm:col-span-4 min-h-[40px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-2.5 py-1.5 text-graphite-900 dark:text-graphite-100"
            >
              <option value="pengeluaran">Pengeluaran</option>
              <option value="pemasukan">Pemasukan</option>
            </select>
            <input
              type="text"
              maxLength={60}
              value={catFormName}
              onChange={(e) => setCatFormName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onSaveNewCategory(true);
                }
              }}
              placeholder="Nama kategori baru (misal: Biaya Notaris)"
              className="sm:col-span-5 min-h-[40px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-2.5 py-1.5 text-graphite-900 dark:text-graphite-100"
            />
            <button
              type="button"
              disabled={catSaving}
              onClick={() => onSaveNewCategory(true)}
              className="sm:col-span-3 min-h-[40px] rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-50 px-3 py-1.5 font-semibold text-white whitespace-nowrap"
            >
              {catSaving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </div>
      )}

      {txForm.type === 'pengeluaran' && txForm.category.trim().length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-graphite-200/80 dark:border-graphite-800/80">
          <div>
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              Sub-Kategori Pengeluaran <span className="text-graphite-400 font-normal">(Opsional)</span>
            </label>
            <select
              value={txForm.subCategory}
              onChange={(e) => setTxForm({ ...txForm, subCategory: e.target.value })}
              className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
            >
              <option value="">-- Tanpa Sub-Kategori (Opsional) --</option>
              {subCategoryOptions.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-graphite-500 dark:text-graphite-400">
              Menyesuaikan kategori {txForm.category}. Boleh dibiarkan kosong.
            </p>
          </div>

          <div ref={staffDropdownRef}>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block font-medium text-graphite-700 dark:text-graphite-300">
                {isSalaryCategory
                  ? 'Arahkan Gaji ke Karyawan & Staf'
                  : 'Arahkan ke Karyawan & Staf'}{' '}
                <span className="text-graphite-400 font-normal">(Opsional)</span>
              </label>
              {txForm.recipientStaffIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTxForm((prev) => ({ ...prev, recipientStaffIds: [] }))}
                  className="text-[11px] font-medium text-petrol-700 dark:text-petrol-400 hover:underline shrink-0"
                >
                  Kosongkan ({txForm.recipientStaffIds.length})
                </button>
              )}
            </div>

            <button
              type="button"
              aria-expanded={staffDropdownOpen}
              onClick={() => setStaffDropdownOpen((v) => !v)}
              className={`w-full min-h-[42px] rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                staffDropdownOpen
                  ? 'border-petrol-600 ring-2 ring-petrol-600/20 bg-white dark:bg-graphite-900'
                  : 'border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 hover:bg-graphite-100/70 dark:hover:bg-graphite-800'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Users className="w-3.5 h-3.5 text-petrol-700 dark:text-petrol-400 shrink-0" />
                <span
                  className={`truncate ${
                    selectedStaffList.length > 0
                      ? 'font-medium text-graphite-900 dark:text-graphite-100'
                      : 'text-graphite-500 dark:text-graphite-400'
                  }`}
                >
                  {staffSummaryLabel}
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-graphite-400 shrink-0 transition-transform ${
                  staffDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {staffDropdownOpen && (
              <div className="mt-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 overflow-hidden">
                <div className="p-2 border-b border-graphite-200 dark:border-graphite-800 space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-graphite-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={staffSearch}
                      onChange={(e) => setStaffSearch(e.target.value)}
                      placeholder="Cari nama karyawan atau divisi..."
                      className="w-full min-h-[36px] rounded-md border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 pl-8 pr-2.5 py-1 text-xs text-graphite-900 dark:text-graphite-100 placeholder:text-graphite-400"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-graphite-500 dark:text-graphite-400 px-0.5">
                    <span>
                      {txForm.recipientStaffIds.length} dari {staffUsers.length} staf dipilih
                    </span>
                    <div className="flex items-center gap-2.5">
                      {filteredStaff.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextIds = filteredStaff
                              .map((u) => u.uid)
                              .slice(0, FIELD_LIMITS.TX_RECIPIENT_MAX);
                            setTxForm((prev) => ({ ...prev, recipientStaffIds: nextIds }));
                          }}
                          className="font-medium text-petrol-700 dark:text-petrol-400 hover:underline"
                        >
                          Pilih Semua
                        </button>
                      )}
                      {txForm.recipientStaffIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setTxForm((prev) => ({ ...prev, recipientStaffIds: [] }))}
                          className="font-medium text-graphite-600 dark:text-graphite-300 hover:underline"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-graphite-100 dark:divide-graphite-800/70">
                  {staffLoading ? (
                    <div className="px-3 py-4 text-center text-graphite-500 dark:text-graphite-400">
                      Memuat daftar karyawan & staf...
                    </div>
                  ) : filteredStaff.length === 0 ? (
                    <div className="px-3 py-4 text-center text-graphite-500 dark:text-graphite-400">
                      Tidak ada nama staf yang cocok. Pencatatan tetap bisa disimpan tanpa pilihan.
                    </div>
                  ) : (
                    filteredStaff.map((u) => {
                      const checked = txForm.recipientStaffIds.includes(u.uid);
                      return (
                        <label
                          key={u.uid}
                          className={`min-h-[42px] px-3 py-2 flex items-center justify-between gap-2.5 cursor-pointer transition-colors ${
                            checked
                              ? 'bg-petrol-50/70 dark:bg-petrol-950/35'
                              : 'hover:bg-graphite-50 dark:hover:bg-graphite-800/50'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStaffRecipient(u.uid)}
                              className="w-4 h-4 rounded border-graphite-300 dark:border-graphite-600 accent-petrol-700 shrink-0"
                            />
                            <span className="min-w-0">
                              <span className="block font-medium text-graphite-900 dark:text-graphite-100 truncate">
                                {u.displayName}
                              </span>
                              <span className="block text-[11px] text-graphite-500 dark:text-graphite-400 truncate">
                                {u.division}
                                {u.status !== 'active' ? ` · ${u.status}` : ''}
                              </span>
                            </span>
                          </span>
                          {checked && (
                            <Check className="w-3.5 h-3.5 text-petrol-700 dark:text-petrol-400 shrink-0" />
                          )}
                        </label>
                      );
                    })
                  )}
                </div>

                <div className="px-3 py-2 border-t border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/50 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setStaffDropdownOpen(false)}
                    className="min-h-[34px] rounded-md px-3 py-1 text-[11px] font-semibold text-petrol-700 dark:text-petrol-300 hover:bg-petrol-100/60 dark:hover:bg-petrol-950/50"
                  >
                    Selesai Memilih
                  </button>
                </div>
              </div>
            )}

            <p className="mt-1 text-[11px] text-graphite-500 dark:text-graphite-400">
              Checklist bersifat opsional — transaksi tetap dapat disimpan tanpa mencentang staf mana pun.
            </p>
          </div>
        </div>
      )}

      <div>
        <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
          Nominal (IDR) *
        </label>
        <input
          type="number"
          required
          min={1}
          max={5000000000}
          step={1}
          value={txForm.amount === 0 ? '' : txForm.amount}
          onChange={(e) => {
            const val = e.target.value === '' ? 0 : Number(e.target.value);
            setTxForm({ ...txForm, amount: Number.isFinite(val) ? val : 0 });
          }}
          placeholder="Contoh: 150000"
          className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 font-mono-tabular text-graphite-900 dark:text-graphite-100"
        />
      </div>

      <div>
        <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
          Keterangan *
        </label>
        <textarea
          rows={3}
          required
          minLength={2}
          maxLength={FIELD_LIMITS.TX_DESC_MAX}
          value={txForm.description}
          onChange={(e) => setTxForm({ ...txForm, description: e.target.value })}
          placeholder="Contoh: Pembelian ATK & fotokopi berkas peserta di Toko Abadi"
          className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
        />
      </div>

      <div className="flex justify-end gap-2 pt-4 border-t border-graphite-200 dark:border-graphite-800">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-lg border border-graphite-200 dark:border-graphite-700 px-4 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={saving || aiAnalyzing}
          className="min-h-[44px] rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-50 px-5 py-2 font-semibold text-white"
        >
          {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
        </button>
      </div>
    </form>
  </div>
  );
};

/* ---------------- 4. Manage Cashflow Categories Page ---------------- */
interface ManageCashflowCategoriesPageProps {
  catFormType: CashflowCategoryType;
  setCatFormType: React.Dispatch<React.SetStateAction<CashflowCategoryType>>;
  catFormName: string;
  setCatFormName: React.Dispatch<React.SetStateAction<string>>;
  catSaving: boolean;
  catError: string | null;
  customCategories: CashflowCategory[];
  onSaveCategory: (applyToTxForm: boolean) => Promise<void>;
  onDeleteCategory: (cat: CashflowCategory) => Promise<void>;
  onBack: () => void;
}

export const ManageCashflowCategoriesPage: React.FC<ManageCashflowCategoriesPageProps> = ({
  catFormType,
  setCatFormType,
  catFormName,
  setCatFormName,
  catSaving,
  catError,
  customCategories,
  onSaveCategory,
  onDeleteCategory,
  onBack,
}) => (
  <div className="max-w-3xl mx-auto space-y-5">
    <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-5 flex items-start gap-3">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs font-semibold text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-700 shrink-0"
      >
        <ArrowLeft className="w-4 h-4" />
        Kembali
      </button>
      <div>
        <h2 className="text-base sm:text-lg font-bold text-graphite-900 dark:text-graphite-100 text-balance">
          Kategori Pemasukan & Pengeluaran Kas
        </h2>
        <p className="text-xs text-graphite-500 dark:text-graphite-400">
          Kelola daftar kategori cashflow yang digunakan Divisi Keuangan
        </p>
      </div>
    </div>

    {catError && (
      <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-3.5 text-xs text-red-700 dark:text-red-300">
        {catError}
      </div>
    )}

    <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-6 space-y-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSaveCategory(false);
        }}
        className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs"
      >
        <select
          value={catFormType}
          onChange={(e) => setCatFormType(e.target.value as CashflowCategoryType)}
          className="sm:col-span-4 min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
        >
          <option value="pengeluaran">Pengeluaran</option>
          <option value="pemasukan">Pemasukan</option>
        </select>
        <input
          type="text"
          required
          minLength={2}
          maxLength={60}
          value={catFormName}
          onChange={(e) => setCatFormName(e.target.value)}
          placeholder="Nama kategori baru..."
          className="sm:col-span-5 min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
        />
        <button
          type="submit"
          disabled={catSaving}
          className="sm:col-span-3 min-h-[42px] inline-flex items-center justify-center gap-1 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-50 px-3 py-2 font-semibold text-white whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {catSaving ? 'Menyimpan...' : 'Tambah'}
        </button>
      </form>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        {(['pemasukan', 'pengeluaran'] as const).map((typeKey) => {
          const customForType = customCategories.filter((c) => c.type === typeKey);
          const defaultsForType = DEFAULT_CASHFLOW_CATEGORIES[typeKey];
          return (
            <div
              key={typeKey}
              className="rounded-lg border border-graphite-200 dark:border-graphite-800 bg-graphite-50/70 dark:bg-graphite-800/40 p-4 space-y-2"
            >
              <div
                className={`font-semibold ${
                  typeKey === 'pemasukan'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {typeKey === 'pemasukan' ? 'Kategori Pemasukan' : 'Kategori Pengeluaran'}
              </div>
              <ul className="space-y-1.5">
                {defaultsForType.map((name) => (
                  <li
                    key={name}
                    className="flex items-center justify-between text-graphite-600 dark:text-graphite-300"
                  >
                    <span className="truncate">{name}</span>
                    <span className="text-[10px] text-graphite-400 shrink-0">Bawaan</span>
                  </li>
                ))}
                {customForType.map((cat) => (
                  <li
                    key={cat.id}
                    className="flex items-center justify-between gap-2 text-graphite-900 dark:text-graphite-100 font-medium"
                  >
                    <span className="truncate">{cat.name}</span>
                    <button
                      type="button"
                      onClick={() => onDeleteCategory(cat)}
                      className="p-1.5 rounded text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                      title="Hapus kategori kustom"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  </div>
);

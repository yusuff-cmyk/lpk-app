import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import {
  analyzeReceiptWithAI,
  prepareReceiptImageDataUrl,
  type ReceiptAnalysisResult,
} from '../../lib/aiFinanceClient';
import { db, logAndFormatFirestoreError, OperationType } from '../../lib/firebase';
import {
  exportFinanceExcel,
  exportFinancePDF,
  exportSingleInvoicePDF,
} from '../../lib/exportUtils';
import { formatIDR, todayISO } from '../../lib/formatters';
import {
  DEFAULT_CASHFLOW_CATEGORIES,
  FIELD_LIMITS,
  INVOICE_STATUS_LABELS,
  Permission,
  type Candidate,
  type CashflowCategory,
  type CashflowCategoryType,
  type FinancialTransaction,
  type Invoice,
  type InvoiceStatus,
} from '../../types/lpk';
import { CashflowBarChart } from '../charts/PerformanceCharts';

interface FinanceViewProps {
  candidates: Candidate[];
  invoices: Invoice[];
  transactions: FinancialTransaction[];
}

export const FinanceView: React.FC<FinanceViewProps> = ({
  candidates,
  invoices,
  transactions,
}) => {
  const { firebaseUser, profile, effectiveRole, isManager, previewRoleId, hasPermission, logUserAction } = useAuth();
  const [subTab, setSubTab] = useState<'invoices' | 'ledger'>('invoices');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const canManageInvoices = hasPermission(Permission.MANAGE_INVOICES);
  const canManageFinance = hasPermission(Permission.MANAGE_FINANCE);
  const canExport = hasPermission(Permission.EXPORT_REPORTS);
  const effectiveIsManager = isManager && !previewRoleId;

  // Invoice Modal
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [invForm, setInvForm] = useState({
    invoiceNo: '',
    candidateId: '',
    title: '',
    amount: 10000000,
    dueDate: todayISO(),
  });

  // Payment Modal
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState('Transfer Bank');

  // Transaction Modal + AI Nota/Kwitansi Scanner
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txForm, setTxForm] = useState({
    type: 'pengeluaran' as 'pemasukan' | 'pengeluaran',
    category: 'Operasional Kantor',
    description: '',
    amount: 1000000,
    date: todayISO(),
    division: 'Keuangan & Akuntansi',
  });

  const [aiExtraNote, setAiExtraNote] = useState('');
  const [aiAutoSubmit, setAiAutoSubmit] = useState(false);
  const [aiAnalyzing, setAiAnalyzing] = useState(false);
  const [aiPreviewUrl, setAiPreviewUrl] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<ReceiptAnalysisResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  // Live Camera inside Transaction Modal
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pageNotice, setPageNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Cashflow Categories (Pemasukan & Pengeluaran)
  const [customCategories, setCustomCategories] = useState<CashflowCategory[]>([]);
  const [catInlineOpen, setCatInlineOpen] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catFormType, setCatFormType] = useState<CashflowCategoryType>('pengeluaran');
  const [catFormName, setCatFormName] = useState('');
  const [catSaving, setCatSaving] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseUser || (!canManageFinance && !canManageInvoices)) {
      setCustomCategories([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'cashflowCategories'), orderBy('createdAt', 'asc'), limit(150)),
      (snap) => {
        setCustomCategories(
          snap.docs.map((d) => ({ ...(d.data() as Omit<CashflowCategory, 'id'>), id: d.id }))
        );
      },
      (err) => {
        setPageNotice({
          type: 'error',
          text: logAndFormatFirestoreError(err, OperationType.LIST, 'cashflowCategories'),
        });
      }
    );
    return unsub;
  }, [firebaseUser, canManageFinance, canManageInvoices]);

  const categoriesByType = useMemo(() => {
    const mergeUnique = (defaults: string[], custom: CashflowCategory[]) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const name of [...defaults, ...custom.map((c) => c.name)]) {
        const key = name.trim().toLowerCase();
        if (key && !seen.has(key)) {
          seen.add(key);
          out.push(name.trim());
        }
      }
      return out;
    };
    return {
      pemasukan: mergeUnique(
        DEFAULT_CASHFLOW_CATEGORIES.pemasukan,
        customCategories.filter((c) => c.type === 'pemasukan')
      ),
      pengeluaran: mergeUnique(
        DEFAULT_CASHFLOW_CATEGORIES.pengeluaran,
        customCategories.filter((c) => c.type === 'pengeluaran')
      ),
    };
  }, [customCategories]);

  const activeCategoryOptions = useMemo(() => {
    const base = categoriesByType[txForm.type] || [];
    const current = txForm.category.trim();
    if (current && !base.some((item) => item.toLowerCase() === current.toLowerCase())) {
      return [current, ...base];
    }
    return base;
  }, [categoriesByType, txForm.type, txForm.category]);

  const stopReceiptCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startReceiptCamera = useCallback(async () => {
    setCameraError(null);
    stopReceiptCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Browser tidak mendukung kamera langsung. Gunakan tombol Unggah / Foto HP.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: cameraFacing,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraError(
        'Izin kamera ditolak atau perangkat kamera tidak terhubung. Anda tetap bisa mengunggah foto nota/kwitansi dari file.'
      );
    }
  }, [cameraFacing, stopReceiptCamera]);

  useEffect(() => {
    if (!txModalOpen || !cameraOpen) {
      stopReceiptCamera();
      return;
    }
    startReceiptCamera();
    return () => {
      stopReceiptCamera();
    };
  }, [txModalOpen, cameraOpen, startReceiptCamera, stopReceiptCamera]);

  const summary = useMemo(() => {
    const totalIncome = transactions
      .filter((t) => t.type === 'pemasukan')
      .reduce((acc, t) => acc + t.amount, 0);
    const totalExpense = transactions
      .filter((t) => t.type === 'pengeluaran')
      .reduce((acc, t) => acc + t.amount, 0);
    const totalReceivable = invoices
      .filter((i) => i.status !== 'batal')
      .reduce((acc, i) => acc + Math.max(0, i.amount - i.paidAmount), 0);
    return {
      totalIncome,
      totalExpense,
      netCashflow: totalIncome - totalExpense,
      totalReceivable,
    };
  }, [invoices, transactions]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'ALL' && inv.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inv.invoiceNo.toLowerCase().includes(q) ||
        inv.candidateName.toLowerCase().includes(q) ||
        inv.title.toLowerCase().includes(q)
      );
    });
  }, [invoices, search, statusFilter]);

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (!q) return true;
      return (
        tx.description.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.division.toLowerCase().includes(q)
      );
    });
  }, [transactions, search]);

  const openCreateInvoice = () => {
    const year = new Date().getFullYear();
    const num = String(invoices.length + 1).padStart(3, '0');
    setErrorMsg(null);
    setInvForm({
      invoiceNo: `INV-${year}-${num}`,
      candidateId: candidates[0]?.id || '',
      title: 'Pembayaran Biaya Pelatihan & Penempatan',
      amount: 15000000,
      dueDate: todayISO(),
    });
    setInvModalOpen(true);
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || saving) return;
    setErrorMsg(null);

    if (!FIELD_LIMITS.INV_NO_REGEX.test(invForm.invoiceNo.trim())) {
      setErrorMsg('Format No. Invoice harus INV-YYYY-NNN (contoh: INV-2026-001).');
      return;
    }
    const candidate = candidates.find((c) => c.id === invForm.candidateId);
    if (!candidate) {
      setErrorMsg('Pilih peserta LPK yang valid terlebih dahulu.');
      return;
    }
    if (!Number.isFinite(invForm.amount) || invForm.amount <= 0) {
      setErrorMsg('Nominal tagihan harus lebih besar dari Rp 0.');
      return;
    }

      setSaving(true);
    try {
      const invId = `inv_${Date.now()}`;
      await setDoc(doc(db, 'invoices', invId), {
        invoiceNo: invForm.invoiceNo.trim().slice(0, 24),
        candidateId: candidate.id,
        candidateName: candidate.fullName.slice(0, FIELD_LIMITS.CANDIDATE_NAME_MAX),
        targetCountry: candidate.targetCountry,
        title: invForm.title.trim().slice(0, FIELD_LIMITS.INVOICE_TITLE_MAX),
        amount: Number(invForm.amount),
        paidAmount: 0,
        status: 'belum_lunas',
        dueDate: invForm.dueDate,
        paymentMethod: 'Belum Dibayar',
        paidAt: '',
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      logUserAction(
        'CREATE_INVOICE',
        'Keuangan',
        `Membuat invoice ${invForm.invoiceNo} untuk ${candidate.fullName} senilai ${formatIDR(invForm.amount)}.`,
        invId
      ).catch(() => {});
      setInvModalOpen(false);
    } catch (error) {
      setErrorMsg(logAndFormatFirestoreError(error, OperationType.CREATE, 'invoices'));
    } finally {
      setSaving(false);
    }
  };

  const openPaymentModal = (inv: Invoice) => {
    const remaining = Math.max(0, inv.amount - inv.paidAmount);
    setErrorMsg(null);
    setPayInvoice(inv);
    setPayAmount(remaining);
    setPayMethod('Transfer Bank');
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !payInvoice || saving) return;
    setErrorMsg(null);

    const remaining = Math.max(0, payInvoice.amount - payInvoice.paidAmount);
    if (!Number.isFinite(payAmount) || payAmount <= 0 || payAmount > remaining) {
      setErrorMsg(`Nominal pembayaran harus antara Rp 1 dan ${formatIDR(remaining)}.`);
      return;
    }

    setSaving(true);
    try {
      const batch = writeBatch(db);
      const newPaidAmount = payInvoice.paidAmount + payAmount;
      const newStatus: InvoiceStatus = newPaidAmount >= payInvoice.amount ? 'lunas' : 'sebagian';
      const paidDate = todayISO();

      batch.update(doc(db, 'invoices', payInvoice.id), {
        paidAmount: newPaidAmount,
        status: newStatus,
        paymentMethod: payMethod,
        paidAt: paidDate,
        updatedAt: serverTimestamp(),
      });

      batch.update(doc(db, 'candidates', payInvoice.candidateId), {
        paidAmount: increment(payAmount),
        updatedAt: serverTimestamp(),
      });

      const txId = `tx_${Date.now()}`;
      batch.set(doc(db, 'transactions', txId), {
        type: 'pemasukan',
        category: 'Pembayaran Peserta',
        description: `Pembayaran ${payInvoice.invoiceNo} — ${payInvoice.candidateName}`.slice(0, FIELD_LIMITS.TX_DESC_MAX),
        amount: payAmount,
        date: paidDate,
        referenceId: payInvoice.id,
        division: 'Keuangan & Akuntansi',
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      logUserAction(
        'RECORD_PAYMENT',
        'Keuangan',
        `Mencatat pembayaran ${formatIDR(payAmount)} untuk ${payInvoice.invoiceNo} (${payInvoice.candidateName}) via ${payMethod}.`,
        payInvoice.id
      ).catch(() => {});

      setPayInvoice(null);
    } catch (error) {
      setErrorMsg(
        logAndFormatFirestoreError(error, OperationType.WRITE, `invoices/${payInvoice.id}`)
      );
    } finally {
      setSaving(false);
    }
  };

  const openTransactionModal = (startWithCamera = false) => {
    setErrorMsg(null);
    setAiError(null);
    setAiResult(null);
    setAiPreviewUrl(null);
    setAiExtraNote('');
    setCameraError(null);
    setCameraOpen(startWithCamera);
    setCatInlineOpen(false);
    setCatError(null);
    setCatFormType('pengeluaran');
    setCatFormName('');
    setTxForm({
      type: 'pengeluaran',
      category: categoriesByType.pengeluaran[0] || 'Operasional Kantor',
      description: '',
      amount: 0,
      date: todayISO(),
      division: effectiveRole?.division || 'Keuangan & Akuntansi',
    });
    setTxModalOpen(true);
  };

  const handleSaveNewCategory = async (applyToTxForm: boolean) => {
    if (!firebaseUser || catSaving) return;
    setCatError(null);
    const trimmedName = catFormName.trim().replace(/\s+/g, ' ');
    if (trimmedName.length < 2 || trimmedName.length > 60) {
      setCatError('Nama kategori harus antara 2 sampai 60 karakter.');
      return;
    }

    const existingList = categoriesByType[catFormType];
    const duplicate = existingList.find((c) => c.toLowerCase() === trimmedName.toLowerCase());
    if (duplicate) {
      if (applyToTxForm) {
        setTxForm((prev) => ({
          ...prev,
          type: catFormType,
          category: duplicate,
        }));
        setCatInlineOpen(false);
        setCatFormName('');
      } else {
        setCatError(`Kategori "${duplicate}" sudah tersedia untuk ${catFormType === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran'}.`);
      }
      return;
    }

    setCatSaving(true);
    try {
      const safeSlug = trimmedName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40) || 'kategori';
      const catId = `cat_${catFormType === 'pemasukan' ? 'in' : 'out'}_${safeSlug}_${Date.now().toString(36)}`;
      await setDoc(doc(db, 'cashflowCategories', catId), {
        name: trimmedName,
        type: catFormType,
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });

      logUserAction(
        'CREATE_CASHFLOW_CATEGORY',
        'Keuangan',
        `Menambah kategori arus kas ${catFormType}: "${trimmedName}".`,
        catId
      ).catch(() => {});

      setCatFormName('');
      if (applyToTxForm) {
        setTxForm((prev) => ({
          ...prev,
          type: catFormType,
          category: trimmedName,
        }));
        setCatInlineOpen(false);
      }
    } catch (error) {
      setCatError(logAndFormatFirestoreError(error, OperationType.CREATE, 'cashflowCategories'));
    } finally {
      setCatSaving(false);
    }
  };

  const handleDeleteCustomCategory = async (cat: CashflowCategory) => {
    if (!canManageFinance && !effectiveIsManager) return;
    setCatError(null);
    try {
      await deleteDoc(doc(db, 'cashflowCategories', cat.id));
      logUserAction(
        'DELETE_CASHFLOW_CATEGORY',
        'Keuangan',
        `Menghapus kategori kustom ${cat.type}: "${cat.name}".`,
        cat.id
      ).catch(() => {});
    } catch (error) {
      setCatError(logAndFormatFirestoreError(error, OperationType.DELETE, `cashflowCategories/${cat.id}`));
    }
  };

  const persistTransaction = async (payload: typeof txForm, usedAi = false) => {
    if (!firebaseUser || saving) return false;
    setErrorMsg(null);

    const trimmedCat = payload.category.trim();
    const trimmedDiv = payload.division.trim();
    const trimmedDesc = payload.description.trim();
    const numericAmount = Math.round(Number(payload.amount));

    if (trimmedCat.length < 2) {
      setErrorMsg('Kategori transaksi minimal 2 karakter.');
      return false;
    }
    if (trimmedDiv.length < 2) {
      setErrorMsg('Divisi terkait minimal 2 karakter.');
      return false;
    }
    if (!payload.date || payload.date.length < 8) {
      setErrorMsg('Tanggal transaksi wajib diisi.');
      return false;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 5000000000) {
      setErrorMsg('Nominal transaksi harus berupa angka lebih dari Rp 0 (maks. Rp 5 Miliar).');
      return false;
    }
    if (trimmedDesc.length < 2) {
      setErrorMsg('Keterangan transaksi wajib diisi (minimal 2 karakter).');
      return false;
    }

    setSaving(true);
    try {
      const txId = `tx_${Date.now()}`;
      await setDoc(doc(db, 'transactions', txId), {
        type: payload.type,
        category: trimmedCat.slice(0, 60),
        description: trimmedDesc.slice(0, FIELD_LIMITS.TX_DESC_MAX),
        amount: numericAmount,
        date: payload.date,
        referenceId: '',
        division: trimmedDiv.slice(0, 60),
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      logUserAction(
        usedAi ? 'CREATE_TRANSACTION_AI' : 'CREATE_TRANSACTION',
        'Keuangan',
        `Mencatat ${payload.type} (${trimmedCat})${usedAi ? ' via Scan AI Nota' : ''}: ${trimmedDesc} senilai ${formatIDR(numericAmount)}.`,
        txId
      ).catch(() => {});

      setPageNotice({
        type: 'success',
        text: `${usedAi ? 'Hasil analisa AI berhasil diinput ke buku kas: ' : 'Transaksi kas tersimpan: '}${trimmedDesc} (${formatIDR(numericAmount)}).`,
      });
      setTxModalOpen(false);
      setCameraOpen(false);
      return true;
    } catch (error) {
      setErrorMsg(logAndFormatFirestoreError(error, OperationType.CREATE, 'transactions'));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistTransaction(txForm, Boolean(aiResult));
  };

  const runReceiptAIAnalysis = async (source: File | string) => {
    if (aiAnalyzing) return;
    setAiError(null);
    setErrorMsg(null);
    setAiAnalyzing(true);
    try {
      const preparedDataUrl = await prepareReceiptImageDataUrl(source);
      setAiPreviewUrl(preparedDataUrl);
      setCameraOpen(false);

      const parsed = await analyzeReceiptWithAI({
        imageDataUrl: preparedDataUrl,
        extraNote: aiExtraNote.trim() || undefined,
        userName: profile?.displayName || firebaseUser?.displayName || undefined,
        userRole: effectiveRole?.name || undefined,
        userDivision: effectiveRole?.division || 'Keuangan & Akuntansi',
        defaultDate: todayISO(),
      });

      setAiResult(parsed);
      const nextForm = {
        type: parsed.type,
        category: parsed.category || 'Operasional Kantor',
        description: parsed.description || '',
        amount: parsed.amount > 0 ? parsed.amount : 0,
        date: parsed.date || todayISO(),
        division: parsed.division || effectiveRole?.division || 'Keuangan & Akuntansi',
      };
      setTxForm(nextForm);

      if (aiAutoSubmit && nextForm.amount > 0 && nextForm.description.trim().length >= 2) {
        await persistTransaction(nextForm, true);
      } else if (nextForm.amount <= 0) {
        setAiError(
          'AI berhasil membaca nota, namun nominal total tidak terbaca jelas. Silakan lengkapi nominal secara manual lalu simpan.'
        );
      }
    } catch (error) {
      setAiError(error instanceof Error ? error.message : 'Gagal menganalisa foto nota dengan AI.');
    } finally {
      setAiAnalyzing(false);
    }
  };

  const handleCaptureCameraPhoto = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Kamera belum siap. Tunggu gambar tampil lalu coba lagi.');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const snapshot = canvas.toDataURL('image/jpeg', 0.9);
    await runReceiptAIAnalysis(snapshot);
  };

  const handleDeleteTransaction = async (tx: FinancialTransaction) => {
    if (!effectiveIsManager) return;
    try {
      await deleteDoc(doc(db, 'transactions', tx.id));
      logUserAction(
        'DELETE_TRANSACTION',
        'Keuangan',
        `Menghapus transaksi ${tx.type} "${tx.description}" senilai ${formatIDR(tx.amount)}.`,
        tx.id
      ).catch(() => {});
    } catch (error) {
      setPageNotice({
        type: 'error',
        text: logAndFormatFirestoreError(error, OperationType.DELETE, `transactions/${tx.id}`),
      });
    }
  };

  return (
    <div className="space-y-6">
      {pageNotice && (
        <div
          className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs ${
            pageNotice.type === 'error'
              ? 'border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
              : 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <span>{pageNotice.text}</span>
          <button
            type="button"
            onClick={() => setPageNotice(null)}
            className="font-semibold hover:underline shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Real-time Financial KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Pemasukan</div>
          <div className="mt-2 text-xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
            {formatIDR(summary.totalIncome)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Pengeluaran</div>
          <div className="mt-2 text-xl font-bold font-mono-tabular text-amber-700 dark:text-amber-400">
            {formatIDR(summary.totalExpense)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Saldo Kas Bersih</div>
          <div className="mt-2 text-xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
            {formatIDR(summary.netCashflow)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Piutang Tagihan Peserta</div>
          <div className="mt-2 text-xl font-bold font-mono-tabular text-blue-700 dark:text-blue-400">
            {formatIDR(summary.totalReceivable)}
          </div>
        </div>
      </div>

      {/* Sub-navigation & Export Actions */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setSubTab('invoices')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'invoices'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Invoicing & Tagihan ({invoices.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('ledger')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'ledger'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Arus Kas & Laporan ({transactions.length})
            </button>
          </div>

          <div className="relative min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari invoice, peserta, atau kas..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          {subTab === 'invoices' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100"
            >
              <option value="ALL">Semua Status</option>
              <option value="belum_lunas">Belum Lunas</option>
              <option value="sebagian">Dibayar Sebagian</option>
              <option value="lunas">Lunas</option>
              <option value="batal">Dibatalkan</option>
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canExport && (
            <>
              <button
                type="button"
                onClick={() => {
                  exportFinanceExcel(invoices, transactions);
                  logUserAction('EXPORT_EXCEL', 'Keuangan', 'Mengekspor laporan keuangan lengkap ke Excel.').catch(() => {});
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Ekspor Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  exportFinancePDF(invoices, transactions);
                  logUserAction('EXPORT_PDF', 'Keuangan', 'Mengekspor laporan keuangan lengkap ke PDF.').catch(() => {});
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                Ekspor PDF
              </button>
            </>
          )}

          {subTab === 'invoices' && canManageInvoices && (
            <button
              type="button"
              onClick={openCreateInvoice}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Buat Invoice
            </button>
          )}

          {subTab === 'ledger' && canManageFinance && (
            <>
              <button
                type="button"
                onClick={() => {
                  setCatError(null);
                  setCatFormName('');
                  setCatFormType('pengeluaran');
                  setCatModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Kategori Kas
              </button>
              <button
                type="button"
                onClick={() => openTransactionModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600/30 bg-blue-600/10 hover:bg-blue-600/15 dark:border-blue-400/30 dark:bg-blue-500/15 px-3.5 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Potret / Scan Nota (AI)
              </button>
              <button
                type="button"
                onClick={() => openTransactionModal(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Catat Transaksi Kas
              </button>
            </>
          )}
        </div>
      </div>

      {subTab === 'invoices' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-medium">No. Invoice</th>
                  <th className="px-4 py-3 font-medium">Peserta & Tagihan</th>
                  <th className="px-4 py-3 font-medium">Jatuh Tempo</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Nominal</th>
                  <th className="px-4 py-3 font-medium text-right">Terbayar</th>
                  <th className="px-4 py-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                      Belum ada invoice tagihan peserta.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => {
                    const remaining = Math.max(0, inv.amount - inv.paidAmount);
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono-tabular font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {inv.invoiceNo}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {inv.candidateName} · {inv.targetCountry}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400">{inv.title}</div>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular text-slate-600 dark:text-slate-300">
                          {inv.dueDate}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          <span
                            className={
                              inv.status === 'lunas'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : inv.status === 'sebagian'
                                ? 'text-blue-700 dark:text-blue-400'
                                : inv.status === 'batal'
                                ? 'text-slate-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {INVOICE_STATUS_LABELS[inv.status]}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                          {formatIDR(inv.amount)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatIDR(inv.paidAmount)}
                          </div>
                          {remaining > 0 && (
                            <div className="text-slate-500 dark:text-slate-400">
                              Sisa {formatIDR(remaining)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {canManageInvoices && inv.status !== 'lunas' && inv.status !== 'batal' && (
                              <button
                                type="button"
                                onClick={() => openPaymentModal(inv)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1.5 text-xs font-medium text-white"
                              >
                                <CreditCard className="w-3 h-3" />
                                Bayar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => exportSingleInvoicePDF(inv)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Cetak Invoice PDF"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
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
      ) : (
        <div className="space-y-6">
          <CashflowBarChart transactions={transactions} />
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3 font-medium">Tanggal</th>
                    <th className="px-4 py-3 font-medium">Jenis</th>
                    <th className="px-4 py-3 font-medium">Kategori & Divisi</th>
                    <th className="px-4 py-3 font-medium">Keterangan</th>
                    <th className="px-4 py-3 font-medium text-right">Nominal</th>
                    {effectiveIsManager && <th className="px-4 py-3 font-medium text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500 dark:text-slate-400">
                        Belum ada transaksi arus kas tercatat.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono-tabular text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {tx.date}
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          <span
                            className={
                              tx.type === 'pemasukan'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {tx.type === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800 dark:text-slate-200">{tx.category}</div>
                          <div className="text-slate-500 dark:text-slate-400">{tx.division}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{tx.description}</td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                          {tx.type === 'pemasukan' ? '+' : '-'} {formatIDR(tx.amount)}
                        </td>
                        {effectiveIsManager && (
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => handleDeleteTransaction(tx)}
                              className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                              title="Hapus Transaksi"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Create Invoice Modal */}
      {invModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Buat Invoice Peserta
              </h3>
              <button type="button" onClick={() => setInvModalOpen(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-2.5 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleCreateInvoice} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">No. Invoice *</label>
                <input
                  type="text"
                  required
                  value={invForm.invoiceNo}
                  onChange={(e) => setInvForm({ ...invForm, invoiceNo: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Pilih Peserta *</label>
                <select
                  required
                  value={invForm.candidateId}
                  onChange={(e) => setInvForm({ ...invForm, candidateId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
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
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Keterangan Tagihan *</label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.INVOICE_TITLE_MAX}
                  value={invForm.title}
                  onChange={(e) => setInvForm({ ...invForm, title: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Nominal (IDR) *</label>
                  <input
                    type="number"
                    required
                    min={1000}
                    value={invForm.amount === 0 ? '' : invForm.amount}
                    onChange={(e) => {
                      const val = e.target.value === '' ? 0 : Number(e.target.value);
                      setInvForm({ ...invForm, amount: Number.isFinite(val) ? val : 0 });
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Jatuh Tempo *</label>
                  <input
                    type="date"
                    required
                    value={invForm.dueDate}
                    onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setInvModalOpen(false)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                  Batal
                </button>
                <button type="submit" disabled={saving || candidates.length === 0} className="rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 py-2 font-semibold text-white">
                  {saving ? 'Menyimpan...' : 'Terbitkan Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      {payInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Catat Pembayaran {payInvoice.invoiceNo}
              </h3>
              <button type="button" onClick={() => setPayInvoice(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
              Peserta: <strong>{payInvoice.candidateName}</strong> · Sisa tagihan:{' '}
              <span className="font-mono-tabular font-semibold">
                {formatIDR(Math.max(0, payInvoice.amount - payInvoice.paidAmount))}
              </span>
            </p>

            {errorMsg && (
              <div className="mt-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-2.5 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleRecordPayment} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Nominal Pembayaran (IDR) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={Math.max(1, payInvoice.amount - payInvoice.paidAmount)}
                  value={payAmount === 0 ? '' : payAmount}
                  onChange={(e) => {
                    const val = e.target.value === '' ? 0 : Number(e.target.value);
                    setPayAmount(Number.isFinite(val) ? val : 0);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Metode Pembayaran</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  <option value="Transfer Bank">Transfer Bank</option>
                  <option value="Virtual Account">Virtual Account</option>
                  <option value="Tunai">Tunai</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setPayInvoice(null)} className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                  Batal
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 py-2 font-semibold text-white">
                  {saving ? 'Memproses...' : 'Simpan Pembayaran'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transaction Modal with AI Receipt Scanner */}
      {txModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Catat Transaksi Kas Real-Time
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Potret nota/kwitansi agar AI mengisi formulir otomatis, atau ketik manual
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCameraOpen(false);
                  setTxModalOpen(false);
                }}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* AI Nota / Kwitansi / Catatan Keuangan Panel */}
            <div className="mt-4 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/60 dark:bg-blue-950/20 p-3.5 space-y-3 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                  <Sparkles className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                  <span>Baca Nota / Kwitansi / Catatan Keuangan dengan AI</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={aiAnalyzing}
                    onClick={() => setCameraOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-1.5 font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {cameraOpen ? 'Tutup Kamera' : 'Potret Kamera'}
                  </button>
                  <button
                    type="button"
                    disabled={aiAnalyzing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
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
                        runReceiptAIAnalysis(file);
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
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                />
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={aiAutoSubmit}
                    onChange={(e) => setAiAutoSubmit(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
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
                    <div className="relative rounded-lg overflow-hidden bg-slate-950 border border-slate-800">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full max-h-60 object-cover"
                      />
                      <div className="p-2.5 bg-slate-900/90 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setCameraFacing((f) => (f === 'environment' ? 'user' : 'environment'))
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-slate-200 hover:bg-slate-800"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Ganti Kamera
                        </button>
                        <button
                          type="button"
                          disabled={!cameraActive || aiAnalyzing}
                          onClick={handleCaptureCameraPhoto}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-3.5 py-1.5 font-semibold text-white"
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
                <div className="flex items-center gap-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 px-3 py-2.5 text-blue-700 dark:text-blue-300 font-medium">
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
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-white dark:bg-slate-900 p-3 flex items-start gap-3">
                  {aiPreviewUrl && aiPreviewUrl.startsWith('data:image/') && (
                    <img
                      src={aiPreviewUrl}
                      alt="Pratinjau Nota"
                      className="w-16 h-16 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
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
                          onClick={() => runReceiptAIAnalysis(aiPreviewUrl)}
                          className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline shrink-0"
                        >
                          Analisa Ulang
                        </button>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      Pihak/Toko: <strong>{aiResult.merchantOrParty}</strong> · No. Nota:{' '}
                      <span className="font-mono-tabular">{aiResult.receiptNumber}</span>
                    </div>
                    {aiResult.analysisSummary && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {aiResult.analysisSummary}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="mt-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-2.5 text-xs text-red-700 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleCreateTransaction} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Jenis Arus Kas</label>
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
                      });
                      setCatFormType(nextType);
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                  >
                    <option value="pengeluaran">Pengeluaran</option>
                    <option value="pemasukan">Pemasukan</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Tanggal *</label>
                  <input
                    type="date"
                    required
                    value={txForm.date}
                    onChange={(e) => setTxForm({ ...txForm, date: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono-tabular text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Kategori *</label>
                  <div className="flex items-center gap-1.5">
                    <select
                      required
                      value={txForm.category}
                      onChange={(e) => setTxForm({ ...txForm, category: e.target.value })}
                      className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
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
                      className={`shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors ${
                        catInlineOpen
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Divisi Terkait *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={txForm.division}
                    onChange={(e) => setTxForm({ ...txForm, division: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              {catInlineOpen && (
                <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-slate-50 dark:bg-slate-800/70 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      Tambah Kategori Arus Kas
                    </span>
                    <button
                      type="button"
                      onClick={() => setCatInlineOpen(false)}
                      className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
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
                      className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-900 dark:text-slate-100"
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
                          handleSaveNewCategory(true);
                        }
                      }}
                      placeholder="Nama kategori baru (misal: Biaya Notaris)"
                      className="sm:col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      disabled={catSaving}
                      onClick={() => handleSaveNewCategory(true)}
                      className="sm:col-span-3 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-3 py-1.5 font-semibold text-white whitespace-nowrap"
                    >
                      {catSaving ? 'Menyimpan...' : 'Simpan'}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Nominal (IDR) *</label>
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
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono-tabular text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Keterangan *</label>
                <textarea
                  rows={2}
                  required
                  minLength={2}
                  maxLength={FIELD_LIMITS.TX_DESC_MAX}
                  value={txForm.description}
                  onChange={(e) => setTxForm({ ...txForm, description: e.target.value })}
                  placeholder="Contoh: Pembelian ATK & fotokopi berkas peserta di Toko Abadi"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setCameraOpen(false);
                    setCatInlineOpen(false);
                    setTxModalOpen(false);
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || aiAnalyzing}
                  className="rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 py-2 font-semibold text-white"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Cashflow Categories Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Kategori Pemasukan & Pengeluaran Kas
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Kelola daftar kategori cashflow yang digunakan Divisi Keuangan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {catError && (
              <div className="mt-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 p-2.5 text-xs text-red-700 dark:text-red-300">
                {catError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSaveNewCategory(false);
              }}
              className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs"
            >
              <select
                value={catFormType}
                onChange={(e) => setCatFormType(e.target.value as CashflowCategoryType)}
                className="sm:col-span-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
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
                className="sm:col-span-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={catSaving}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-3 py-2 font-semibold text-white whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {catSaving ? 'Menyimpan...' : 'Tambah'}
              </button>
            </form>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {(['pemasukan', 'pengeluaran'] as const).map((typeKey) => {
                const customForType = customCategories.filter((c) => c.type === typeKey);
                const defaultsForType = DEFAULT_CASHFLOW_CATEGORIES[typeKey];
                return (
                  <div
                    key={typeKey}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2"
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
                          className="flex items-center justify-between text-slate-600 dark:text-slate-300"
                        >
                          <span className="truncate">{name}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">Bawaan</span>
                        </li>
                      ))}
                      {customForType.map((cat) => (
                        <li
                          key={cat.id}
                          className="flex items-center justify-between gap-2 text-slate-900 dark:text-slate-100 font-medium"
                        >
                          <span className="truncate">{cat.name}</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomCategory(cat)}
                            className="p-1 rounded text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0"
                            title="Hapus kategori kustom"
                          >
                            <Trash2 className="w-3 h-3" />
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
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  FileSpreadsheet,
  FileText,
  Plus,
  Printer,
  ScanLine,
  Search,
  Trash2,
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
  type UserProfile,
} from '../../types/lpk';
import { CashflowBarChart } from '../charts/PerformanceCharts';
import {
  CreateInvoicePage,
  CreateTransactionPage,
  ManageCashflowCategoriesPage,
  RecordPaymentPage,
  type InvoiceFormState,
  type TransactionFormState,
} from './finance/FinanceSubPages';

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

  // Invoice Page
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [invForm, setInvForm] = useState<InvoiceFormState>({
    invoiceNo: '',
    candidateId: '',
    title: '',
    amount: 10000000,
    dueDate: todayISO(),
  });

  // Payment Page
  const [payInvoice, setPayInvoice] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState('Transfer Bank');

  // Transaction Page + AI Nota/Kwitansi Scanner
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txForm, setTxForm] = useState<TransactionFormState>({
    type: 'pengeluaran',
    category: 'Operasional Kantor',
    subCategory: '',
    recipientStaffIds: [],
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

  // Staff & Karyawan directory for optional expense allocation
  const [staffUsers, setStaffUsers] = useState<UserProfile[]>([]);
  const [staffLoading, setStaffLoading] = useState(false);

  useEffect(() => {
    if (!firebaseUser || (!canManageFinance && !effectiveIsManager)) {
      setStaffUsers([]);
      setStaffLoading(false);
      return;
    }
    setStaffLoading(true);
    const unsub = onSnapshot(
      query(collection(db, 'users'), limit(150)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as UserProfile);
        list.sort((a, b) => {
          if (a.status === 'active' && b.status !== 'active') return -1;
          if (a.status !== 'active' && b.status === 'active') return 1;
          return (a.displayName || '').localeCompare(b.displayName || '');
        });
        setStaffUsers(list);
        setStaffLoading(false);
      },
      () => {
        // Non-blocking: expense form remains fully usable even without staff directory
        setStaffLoading(false);
      }
    );
    return unsub;
  }, [firebaseUser, canManageFinance, effectiveIsManager]);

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
        (tx.subCategory || '').toLowerCase().includes(q) ||
        (tx.recipientStaffNames || []).some((n) => n.toLowerCase().includes(q)) ||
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
      subCategory: '',
      recipientStaffIds: [],
      description: '',
      amount: 0,
      date: todayISO(),
      division: effectiveRole?.division || 'Keuangan & Akuntansi',
    });
    setTxModalOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
          subCategory: '',
          recipientStaffIds: catFormType === 'pengeluaran' ? prev.recipientStaffIds : [],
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
          subCategory: '',
          recipientStaffIds: catFormType === 'pengeluaran' ? prev.recipientStaffIds : [],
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

    const cleanSubCategory =
      payload.type === 'pengeluaran'
        ? payload.subCategory.trim().slice(0, FIELD_LIMITS.TX_SUBCAT_MAX)
        : '';
    const cleanRecipientIds =
      payload.type === 'pengeluaran'
        ? Array.from(new Set(payload.recipientStaffIds))
            .filter((id) => typeof id === 'string' && id.trim().length > 0)
            .slice(0, FIELD_LIMITS.TX_RECIPIENT_MAX)
        : [];
    const cleanRecipientNames = cleanRecipientIds.map((uid) => {
      const matched = staffUsers.find((u) => u.uid === uid);
      return (matched?.displayName || uid).trim().slice(0, 100);
    });

    setSaving(true);
    try {
      const txId = `tx_${Date.now()}`;
      await setDoc(doc(db, 'transactions', txId), {
        type: payload.type,
        category: trimmedCat.slice(0, 60),
        ...(cleanSubCategory ? { subCategory: cleanSubCategory } : {}),
        ...(cleanRecipientIds.length > 0
          ? {
              recipientStaffIds: cleanRecipientIds,
              recipientStaffNames: cleanRecipientNames,
            }
          : {}),
        description: trimmedDesc.slice(0, FIELD_LIMITS.TX_DESC_MAX),
        amount: numericAmount,
        date: payload.date,
        referenceId: '',
        division: trimmedDiv.slice(0, 60),
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const subLabel = cleanSubCategory ? ` / ${cleanSubCategory}` : '';
      const staffLabel =
        cleanRecipientNames.length > 0 ? ` → ${cleanRecipientNames.join(', ')}` : '';
      logUserAction(
        usedAi ? 'CREATE_TRANSACTION_AI' : 'CREATE_TRANSACTION',
        'Keuangan',
        `Mencatat ${payload.type} (${trimmedCat}${subLabel})${usedAi ? ' via Scan AI Nota' : ''}: ${trimmedDesc} senilai ${formatIDR(numericAmount)}${staffLabel}.`.slice(
          0,
          295
        ),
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
      const nextForm: TransactionFormState = {
        type: parsed.type,
        category: parsed.category || 'Operasional Kantor',
        subCategory: '',
        recipientStaffIds: [],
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

  if (invModalOpen) {
    return (
      <CreateInvoicePage
        invForm={invForm}
        setInvForm={setInvForm}
        candidates={candidates}
        saving={saving}
        errorMsg={errorMsg}
        onCancel={() => {
          setInvModalOpen(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSubmit={handleCreateInvoice}
      />
    );
  }

  if (payInvoice) {
    return (
      <RecordPaymentPage
        payInvoice={payInvoice}
        payAmount={payAmount}
        setPayAmount={setPayAmount}
        payMethod={payMethod}
        setPayMethod={setPayMethod}
        saving={saving}
        errorMsg={errorMsg}
        onCancel={() => {
          setPayInvoice(null);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSubmit={handleRecordPayment}
      />
    );
  }

  if (txModalOpen) {
    return (
      <CreateTransactionPage
        txForm={txForm}
        setTxForm={setTxForm}
        categoriesByType={categoriesByType}
        activeCategoryOptions={activeCategoryOptions}
        staffUsers={staffUsers}
        staffLoading={staffLoading}
        aiExtraNote={aiExtraNote}
        setAiExtraNote={setAiExtraNote}
        aiAutoSubmit={aiAutoSubmit}
        setAiAutoSubmit={setAiAutoSubmit}
        aiAnalyzing={aiAnalyzing}
        aiPreviewUrl={aiPreviewUrl}
        aiResult={aiResult}
        aiError={aiError}
        cameraOpen={cameraOpen}
        setCameraOpen={setCameraOpen}
        setCameraFacing={setCameraFacing}
        cameraActive={cameraActive}
        cameraError={cameraError}
        videoRef={videoRef}
        fileInputRef={fileInputRef}
        catInlineOpen={catInlineOpen}
        setCatInlineOpen={setCatInlineOpen}
        catFormType={catFormType}
        setCatFormType={setCatFormType}
        catFormName={catFormName}
        setCatFormName={setCatFormName}
        catSaving={catSaving}
        catError={catError}
        setCatError={setCatError}
        saving={saving}
        errorMsg={errorMsg}
        onRunReceiptAIAnalysis={runReceiptAIAnalysis}
        onCaptureCameraPhoto={handleCaptureCameraPhoto}
        onSaveNewCategory={handleSaveNewCategory}
        onCancel={() => {
          setCameraOpen(false);
          setCatInlineOpen(false);
          setTxModalOpen(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onSubmit={handleCreateTransaction}
      />
    );
  }

  if (catModalOpen) {
    return (
      <ManageCashflowCategoriesPage
        catFormType={catFormType}
        setCatFormType={setCatFormType}
        catFormName={catFormName}
        setCatFormName={setCatFormName}
        catSaving={catSaving}
        catError={catError}
        customCategories={customCategories}
        onSaveCategory={handleSaveNewCategory}
        onDeleteCategory={handleDeleteCustomCategory}
        onBack={() => {
          setCatModalOpen(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />
    );
  }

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
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
          <div className="text-xs font-medium text-graphite-500 dark:text-graphite-400">Total Pemasukan</div>
          <div className="mt-2 text-xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
            {formatIDR(summary.totalIncome)}
          </div>
        </div>
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
          <div className="text-xs font-medium text-graphite-500 dark:text-graphite-400">Total Pengeluaran</div>
          <div className="mt-2 text-xl font-bold font-mono-tabular text-amber-700 dark:text-amber-400">
            {formatIDR(summary.totalExpense)}
          </div>
        </div>
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
          <div className="text-xs font-medium text-graphite-500 dark:text-graphite-400">Saldo Kas Bersih</div>
          <div className="mt-2 text-xl font-bold font-mono-tabular text-graphite-900 dark:text-graphite-100">
            {formatIDR(summary.netCashflow)}
          </div>
        </div>
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
          <div className="text-xs font-medium text-graphite-500 dark:text-graphite-400">Piutang Tagihan Peserta</div>
          <div className="mt-2 text-xl font-bold font-mono-tabular text-petrol-700 dark:text-petrol-400">
            {formatIDR(summary.totalReceivable)}
          </div>
        </div>
      </div>

      {/* Sub-navigation & Export Actions */}
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-graphite-100 dark:bg-graphite-800">
            <button
              type="button"
              onClick={() => setSubTab('invoices')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'invoices'
                  ? 'bg-white dark:bg-graphite-900 text-graphite-900 dark:text-graphite-100 shadow-xs'
                  : 'text-graphite-600 dark:text-graphite-400 hover:text-graphite-900 dark:hover:text-graphite-100'
              }`}
            >
              Invoicing & Tagihan ({invoices.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('ledger')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === 'ledger'
                  ? 'bg-white dark:bg-graphite-900 text-graphite-900 dark:text-graphite-100 shadow-xs'
                  : 'text-graphite-600 dark:text-graphite-400 hover:text-graphite-900 dark:hover:text-graphite-100'
              }`}
            >
              Arus Kas & Laporan ({transactions.length})
            </button>
          </div>

          <div className="relative min-w-[200px]">
            <Search className="w-4 h-4 text-graphite-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari invoice, peserta, atau kas..."
              className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 pl-9 pr-3 py-1.5 text-xs text-graphite-900 dark:text-graphite-100 focus:outline-none focus:ring-2 focus:ring-petrol-600"
            />
          </div>

          {subTab === 'invoices' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-1.5 text-xs text-graphite-800 dark:text-graphite-100"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 whitespace-nowrap"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 whitespace-nowrap"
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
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
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-petrol-700 dark:text-petrol-400" />
                Kategori Kas
              </button>
              <button
                type="button"
                onClick={() => openTransactionModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-petrol-600/30 bg-petrol-600/10 hover:bg-petrol-600/15 dark:border-petrol-400/30 dark:bg-petrol-500/15 px-3.5 py-2 text-xs font-semibold text-petrol-700 dark:text-petrol-300 whitespace-nowrap"
              >
                <ScanLine className="w-3.5 h-3.5" />
                Potret / Scan Nota (AI)
              </button>
              <button
                type="button"
                onClick={() => openTransactionModal(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Catat Transaksi Kas
              </button>
            </>
          )}
        </div>
      </div>

      {subTab === 'invoices' ? (
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-graphite-50 dark:bg-graphite-800/60 text-graphite-500 dark:text-graphite-400 border-b border-graphite-200 dark:border-graphite-800">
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
              <tbody className="divide-y divide-graphite-200 dark:divide-graphite-800">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-graphite-500 dark:text-graphite-400">
                      Belum ada invoice tagihan peserta.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => {
                    const remaining = Math.max(0, inv.amount - inv.paidAmount);
                    return (
                      <tr key={inv.id} className="hover:bg-graphite-50 dark:hover:bg-graphite-800/40">
                        <td className="px-4 py-3 font-mono-tabular font-semibold text-graphite-800 dark:text-graphite-200 whitespace-nowrap">
                          {inv.invoiceNo}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                            {inv.candidateName} · {inv.targetCountry}
                          </div>
                          <div className="text-graphite-500 dark:text-graphite-400">{inv.title}</div>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular text-graphite-600 dark:text-graphite-300">
                          {inv.dueDate}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          <span
                            className={
                              inv.status === 'lunas'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : inv.status === 'sebagian'
                                ? 'text-petrol-700 dark:text-petrol-400'
                                : inv.status === 'batal'
                                ? 'text-graphite-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {INVOICE_STATUS_LABELS[inv.status]}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-medium text-graphite-900 dark:text-graphite-100">
                          {formatIDR(inv.amount)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular">
                          <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                            {formatIDR(inv.paidAmount)}
                          </div>
                          {remaining > 0 && (
                            <div className="text-graphite-500 dark:text-graphite-400">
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
                              className="p-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 text-graphite-600 dark:text-graphite-300 hover:bg-graphite-100 dark:hover:bg-graphite-800"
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
          <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-graphite-50 dark:bg-graphite-800/60 text-graphite-500 dark:text-graphite-400 border-b border-graphite-200 dark:border-graphite-800">
                  <tr>
                    <th className="px-4 py-3 font-medium">Tanggal</th>
                    <th className="px-4 py-3 font-medium">Jenis</th>
                    <th className="px-4 py-3 font-medium">Kategori & Divisi</th>
                    <th className="px-4 py-3 font-medium">Keterangan</th>
                    <th className="px-4 py-3 font-medium text-right">Nominal</th>
                    {effectiveIsManager && <th className="px-4 py-3 font-medium text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-graphite-200 dark:divide-graphite-800">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-graphite-500 dark:text-graphite-400">
                        Belum ada transaksi arus kas tercatat.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-graphite-50 dark:hover:bg-graphite-800/40">
                        <td className="px-4 py-3 font-mono-tabular text-graphite-600 dark:text-graphite-300 whitespace-nowrap">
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
                          <div className="font-medium text-graphite-800 dark:text-graphite-200">
                            {tx.category}
                            {tx.subCategory ? (
                              <span className="font-normal text-graphite-500 dark:text-graphite-400">
                                {' '}
                                · {tx.subCategory}
                              </span>
                            ) : null}
                          </div>
                          <div className="text-graphite-500 dark:text-graphite-400">{tx.division}</div>
                        </td>
                        <td className="px-4 py-3 text-graphite-700 dark:text-graphite-300">
                          <div>{tx.description}</div>
                          {tx.recipientStaffNames && tx.recipientStaffNames.length > 0 && (
                            <div className="mt-0.5 text-[11px] font-medium text-petrol-700 dark:text-petrol-400">
                              Diarahkan ke: {tx.recipientStaffNames.join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-graphite-900 dark:text-graphite-100 whitespace-nowrap">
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
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Plus,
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
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import {
  analyzeKtpWithAI,
  prepareKtpPayload,
  type KtpAnalysisResult,
} from '../../lib/aiCandidateClient';
import { exportCandidatesExcel, exportCandidatesPDF } from '../../lib/exportUtils';
import { db, logAndFormatFirestoreError, OperationType } from '../../lib/firebase';
import { formatIDR, todayISO } from '../../lib/formatters';
import {
  ADMIN_VERIFICATION_LABELS,
  ADMIN_VERIFICATION_STATUSES,
  CANDIDATE_STAGES,
  FIELD_LIMITS,
  FINAL_MCU_LABELS,
  MEDICAL_LABELS,
  MEMBERSHIP_STATUS_LABELS,
  MEMBERSHIP_STATUSES,
  Permission,
  REQUIREMENT_STATUS_LABELS,
  STAGE_LABELS,
  TARGET_COUNTRIES,
  type AdminVerificationStatus,
  type Candidate,
  type CandidateDocType,
  type CandidateDocument,
  type CandidateStage,
  type MembershipStatus,
  type PendingScannedDoc,
  type Sponsor,
} from '../../types/lpk';
import {
  DocumentScannerModal,
  type ScannerSourceMode,
  type WebcamDetectedParticipantData,
} from '../DocumentScannerModal';
import { PaginationBar } from '../PaginationBar';
import {
  CandidateRegistrationFlow,
  type CandidateFormState,
} from './candidates/CandidateRegistrationFlow';
import {
  CandidateDocumentsPage,
  CandidatePreviewPage,
  CandidateValidationPage,
  type ValidationFormState,
} from './candidates/CandidateSubPages';

interface CandidatesViewProps {
  candidates: Candidate[];
  sponsors: Sponsor[];
}

export const CandidatesView: React.FC<CandidatesViewProps> = ({ candidates, sponsors }) => {
  const { firebaseUser, profile, isManager, previewRoleId, hasPermission, logUserAction } = useAuth();
  const [search, setSearch] = useState('');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [sponsorFilter, setSponsorFilter] = useState<string>('ALL');
  const [membershipFilter, setMembershipFilter] = useState<string>('ALL');
  const [verificationFilter, setVerificationFilter] = useState<string>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [regStep, setRegStep] = useState<1 | 2 | 3 | 4>(1);
  const [editing, setEditing] = useState<Candidate | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Quick Admin Validation & Membership Status Page
  const [validationTarget, setValidationTarget] = useState<Candidate | null>(null);
  const [valSaving, setValSaving] = useState(false);
  const [valError, setValError] = useState<string | null>(null);
  const [valForm, setValForm] = useState<ValidationFormState>({
    sponsorId: '',
    membershipStatus: 'aktif',
    medicalStatus: 'belum',
    adminMcuChecked: false,
    adminDocsValidated: false,
    adminVerificationStatus: 'menunggu',
    adminVerificationNotes: '',
    bnspStatus: 'belum',
    bnspCertificateNo: '',
    psychoTestStatus: 'belum',
    psychoTestScore: 0,
    finalMcuStatus: 'belum',
    finalMcuDate: '',
    finalMcuClinic: '',
  });

  // Quick-add sponsor inside registration modal
  const [quickSponsorOpen, setQuickSponsorOpen] = useState(false);
  const [quickSponsorName, setQuickSponsorName] = useState('');
  const [quickSponsorPhone, setQuickSponsorPhone] = useState('');
  const [quickSponsorSaving, setQuickSponsorSaving] = useState(false);

  // Document Scanner, Webcam, AI KTP & Drawer
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<ScannerSourceMode>('webcam');
  const [scannerDefaultDocType, setScannerDefaultDocType] = useState<CandidateDocType>('KTP');
  const [scannerAutoAnalyzeKtp, setScannerAutoAnalyzeKtp] = useState(false);
  const [scannerTargetCandidate, setScannerTargetCandidate] = useState<Candidate | null>(null);
  const [webcamNotice, setWebcamNotice] = useState<string | null>(null);
  const [ktpAnalyzing, setKtpAnalyzing] = useState(false);
  const [ktpAiError, setKtpAiError] = useState<string | null>(null);
  const [ktpAiResult, setKtpAiResult] = useState<KtpAnalysisResult | null>(null);
  const [ktpPreviewUrl, setKtpPreviewUrl] = useState<string | null>(null);
  const [ktpAppendDetailsToNotes, setKtpAppendDetailsToNotes] = useState(true);
  const [pendingDocs, setPendingDocs] = useState<PendingScannedDoc[]>([]);
  const [docsDrawerCandidate, setDocsDrawerCandidate] = useState<Candidate | null>(null);
  const [previewCandidate, setPreviewCandidate] = useState<Candidate | null>(null);
  const [candidateDocs, setCandidateDocs] = useState<CandidateDocument[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState<string | null>(null);

  // Table pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const canCreate = hasPermission(Permission.MANAGE_CANDIDATES);
  const canEditAdmin = hasPermission(Permission.MANAGE_CANDIDATES);
  const canEditHR = hasPermission(Permission.MANAGE_HR);
  const canEditOps = hasPermission(Permission.MANAGE_OPERATIONS);
  const canExport = hasPermission(Permission.EXPORT_REPORTS);
  const effectiveIsManager = isManager && !previewRoleId;
  const canReadDocs = effectiveIsManager || canEditAdmin || canEditHR || canEditOps;

  const activeSponsors = useMemo(
    () => sponsors.filter((s) => s.status === 'aktif'),
    [sponsors]
  );

  const [form, setForm] = useState<CandidateFormState>({
    registrationNo: '',
    fullName: '',
    nik: '',
    phone: '',
    email: '',
    targetCountry: 'Jepang',
    jobSector: '',
    marketingSource: 'Instagram Ads',
    sponsorId: '',
    membershipStatus: 'aktif',
    adminMcuChecked: false,
    adminDocsValidated: false,
    adminVerificationStatus: 'menunggu',
    adminVerificationNotes: '',
    bnspStatus: 'belum',
    bnspCertificateNo: '',
    psychoTestStatus: 'belum',
    psychoTestScore: 0,
    finalMcuStatus: 'belum',
    finalMcuDate: '',
    finalMcuClinic: '',
    stage: 'terdaftar',
    hrScore: 0,
    medicalStatus: 'belum',
    passportNo: '',
    departureDate: '',
    packageFee: 25000000,
    notes: '',
  });

  const livePreviewCandidate = useMemo(
    () =>
      previewCandidate
        ? candidates.find((c) => c.id === previewCandidate.id) || previewCandidate
        : null,
    [candidates, previewCandidate]
  );

  const liveDocsDrawerCandidate = useMemo(
    () =>
      docsDrawerCandidate
        ? candidates.find((c) => c.id === docsDrawerCandidate.id) || docsDrawerCandidate
        : null,
    [candidates, docsDrawerCandidate]
  );

  const activeDocsTargetId = liveDocsDrawerCandidate?.id || livePreviewCandidate?.id || null;

  // Subscribe to selected candidate's scanned documents (for Drawer or Full Preview)
  useEffect(() => {
    if (!activeDocsTargetId || !canReadDocs) {
      setCandidateDocs([]);
      setDocsLoading(false);
      return;
    }
    setDocsLoading(true);
    setDocsError(null);
    const docsRef = query(
      collection(db, 'candidates', activeDocsTargetId, 'documents'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const unsub = onSnapshot(
      docsRef,
      (snap) => {
        setCandidateDocs(
          snap.docs.map((d) => ({ ...(d.data() as Omit<CandidateDocument, 'id'>), id: d.id }))
        );
        setDocsLoading(false);
      },
      (err) => {
        setDocsLoading(false);
        setDocsError(
          logAndFormatFirestoreError(
            err,
            OperationType.LIST,
            `candidates/${activeDocsTargetId}/documents`
          )
        );
      }
    );
    return unsub;
  }, [activeDocsTargetId, canReadDocs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return candidates.filter((c) => {
      if (countryFilter !== 'ALL' && c.targetCountry !== countryFilter) return false;
      if (stageFilter !== 'ALL' && c.stage !== stageFilter) return false;
      if (sponsorFilter !== 'ALL' && c.sponsorId !== sponsorFilter) return false;
      const memStatus = c.membershipStatus || 'aktif';
      if (membershipFilter !== 'ALL' && memStatus !== membershipFilter) return false;
      const verStatus = c.adminVerificationStatus || 'menunggu';
      if (verificationFilter !== 'ALL' && verStatus !== verificationFilter) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.registrationNo.toLowerCase().includes(q) ||
        c.nik.includes(q) ||
        (c.sponsorName || '').toLowerCase().includes(q) ||
        c.jobSector.toLowerCase().includes(q)
      );
    });
  }, [candidates, search, countryFilter, stageFilter, sponsorFilter, membershipFilter, verificationFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, countryFilter, stageFilter, sponsorFilter, membershipFilter, verificationFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedCandidates = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, safePage, pageSize]);

  const summaryStats = useMemo(() => {
    const activeCount = candidates.filter((c) => (c.membershipStatus || 'aktif') === 'aktif').length;
    const pendingValidation = candidates.filter(
      (c) => (c.adminVerificationStatus || 'menunggu') === 'menunggu'
    ).length;
    const passedValidation = candidates.filter(
      (c) => c.adminVerificationStatus === 'lolos'
    ).length;
    const mdInactiveCount = candidates.filter((c) => {
      const st = c.membershipStatus || 'aktif';
      return st === 'md' || st === 'nonaktif' || st === 'cuti';
    }).length;
    const bnspPsychoReadyCount = candidates.filter(
      (c) => c.bnspStatus === 'lulus' && c.psychoTestStatus === 'lulus'
    ).length;
    const finalMcuFitCount = candidates.filter(
      (c) => c.finalMcuStatus === 'fit_lengkap'
    ).length;
    return {
      activeCount,
      pendingValidation,
      passedValidation,
      mdInactiveCount,
      bnspPsychoReadyCount,
      finalMcuFitCount,
    };
  }, [candidates]);

  const openCreateModal = () => {
    const nextNum = String(candidates.length + 1).padStart(3, '0');
    const year = new Date().getFullYear();
    setEditing(null);
    setRegStep(1);
    setFormError(null);
    setWebcamNotice(null);
    setKtpAnalyzing(false);
    setKtpAiError(null);
    setKtpAiResult(null);
    setKtpPreviewUrl(null);
    setPendingDocs([]);
    setQuickSponsorOpen(false);
    setPreviewCandidate(null);
    setValidationTarget(null);
    setDocsDrawerCandidate(null);
    setForm({
      registrationNo: `LPK-${year}-${nextNum}`,
      fullName: '',
      nik: '',
      phone: '',
      email: '',
      targetCountry: 'Jepang',
      jobSector: 'Manufaktur',
      marketingSource: 'Instagram Ads',
      sponsorId: activeSponsors[0]?.id || '',
      membershipStatus: 'aktif',
      adminMcuChecked: false,
      adminDocsValidated: false,
      adminVerificationStatus: 'menunggu',
      adminVerificationNotes: '',
      bnspStatus: 'belum',
      bnspCertificateNo: '',
      psychoTestStatus: 'belum',
      psychoTestScore: 0,
      finalMcuStatus: 'belum',
      finalMcuDate: '',
      finalMcuClinic: '',
      stage: 'terdaftar',
      hrScore: 0,
      medicalStatus: 'belum',
      passportNo: '',
      departureDate: '',
      packageFee: 25000000,
      notes: '',
    });
    setModalOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditModal = (c: Candidate) => {
    setEditing(c);
    setRegStep(1);
    setFormError(null);
    setWebcamNotice(null);
    setKtpAnalyzing(false);
    setKtpAiError(null);
    setKtpAiResult(null);
    setKtpPreviewUrl(null);
    setPendingDocs([]);
    setQuickSponsorOpen(false);
    setPreviewCandidate(null);
    setValidationTarget(null);
    setDocsDrawerCandidate(null);
    setForm({
      registrationNo: c.registrationNo,
      fullName: c.fullName,
      nik: c.nik,
      phone: c.phone,
      email: c.email,
      targetCountry: c.targetCountry,
      jobSector: c.jobSector,
      marketingSource: c.marketingSource,
      sponsorId: c.sponsorId || activeSponsors[0]?.id || '',
      membershipStatus: c.membershipStatus || 'aktif',
      adminMcuChecked: Boolean(c.adminMcuChecked),
      adminDocsValidated: Boolean(c.adminDocsValidated),
      adminVerificationStatus: c.adminVerificationStatus || 'menunggu',
      adminVerificationNotes: c.adminVerificationNotes || '',
      bnspStatus: c.bnspStatus || 'belum',
      bnspCertificateNo: c.bnspCertificateNo || '',
      psychoTestStatus: c.psychoTestStatus || 'belum',
      psychoTestScore: Number(c.psychoTestScore) || 0,
      finalMcuStatus: c.finalMcuStatus || 'belum',
      finalMcuDate: c.finalMcuDate || '',
      finalMcuClinic: c.finalMcuClinic || '',
      stage: c.stage,
      hrScore: c.hrScore,
      medicalStatus: c.medicalStatus,
      passportNo: c.passportNo,
      departureDate: c.departureDate,
      packageFee: c.packageFee,
      notes: c.notes,
    });
    setModalOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openValidationModal = (c: Candidate) => {
    setModalOpen(false);
    setPreviewCandidate(null);
    setDocsDrawerCandidate(null);
    setValidationTarget(c);
    setValError(null);
    const validExistingSponsor =
      c.sponsorId && sponsors.some((s) => s.id === c.sponsorId) ? c.sponsorId : '';
    setValForm({
      sponsorId: validExistingSponsor || activeSponsors[0]?.id || sponsors[0]?.id || '',
      membershipStatus: c.membershipStatus || 'aktif',
      medicalStatus: c.medicalStatus,
      adminMcuChecked: Boolean(c.adminMcuChecked),
      adminDocsValidated: Boolean(c.adminDocsValidated),
      adminVerificationStatus: c.adminVerificationStatus || 'menunggu',
      adminVerificationNotes: c.adminVerificationNotes || '',
      bnspStatus: c.bnspStatus || 'belum',
      bnspCertificateNo: c.bnspCertificateNo || '',
      psychoTestStatus: c.psychoTestStatus || 'belum',
      psychoTestScore: Number(c.psychoTestScore) || 0,
      finalMcuStatus: c.finalMcuStatus || 'belum',
      finalMcuDate: c.finalMcuDate || '',
      finalMcuClinic: c.finalMcuClinic || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickCreateSponsor = async () => {
    if (!firebaseUser || quickSponsorSaving) return;
    if (quickSponsorName.trim().length < 2 || quickSponsorPhone.trim().length < 8) {
      setFormError('Nama Sponsor minimal 2 karakter dan No. HP minimal 8 digit.');
      return;
    }
    setQuickSponsorSaving(true);
    setFormError(null);
    try {
      const spnId = `spn_${Date.now()}`;
      const code = `SPN-${String(sponsors.length + 1).padStart(3, '0')}`;
      await setDoc(doc(db, 'sponsors', spnId), {
        sponsorCode: code,
        fullName: quickSponsorName.trim().slice(0, FIELD_LIMITS.CANDIDATE_NAME_MAX),
        phone: quickSponsorPhone.trim().slice(0, FIELD_LIMITS.PHONE_MAX),
        email: '',
        category: 'Perorangan',
        bankInfo: '',
        commissionRate: 1500000,
        status: 'aktif',
        notes: 'Ditambahkan cepat saat registrasi peserta.',
        createdBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setForm((prev) => ({ ...prev, sponsorId: spnId }));
      setQuickSponsorName('');
      setQuickSponsorPhone('');
      setQuickSponsorOpen(false);
      await logUserAction('CREATE_SPONSOR', 'Sponsor', `Menambahkan Sponsor ${quickSponsorName.trim()} (${code}).`, spnId);
    } catch (error) {
      setFormError(logAndFormatFirestoreError(error, OperationType.CREATE, 'sponsors'));
    } finally {
      setQuickSponsorSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || saving) return;
    setFormError(null);

    if (!FIELD_LIMITS.REG_NO_REGEX.test(form.registrationNo.trim())) {
      setRegStep(1);
      setFormError('Format No. Registrasi harus LPK-YYYY-NNN (contoh: LPK-2026-001).');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (form.fullName.trim().length < 2) {
      setRegStep(1);
      setFormError('Nama lengkap peserta minimal 2 karakter.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!FIELD_LIMITS.NIK_REGEX.test(form.nik.trim())) {
      setRegStep(1);
      setFormError('NIK harus terdiri dari tepat 16 digit angka.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (form.phone.trim().length < 8) {
      setRegStep(1);
      setFormError('Nomor telepon minimal 8 digit.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const selectedSponsor = sponsors.find((s) => s.id === form.sponsorId);
    if (!selectedSponsor) {
      setRegStep(1);
      setFormError('Setiap peserta wajib memiliki Sponsor perekomendasi. Pilih atau tambahkan Sponsor terlebih dahulu.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (form.jobSector.trim().length < 2) {
      setRegStep(2);
      setFormError('Sektor pekerjaan wajib diisi (minimal 2 karakter).');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (!editing && pendingDocs.length === 0) {
      setRegStep(3);
      setFormError('Peserta wajib melampirkan minimal 1 hasil Scan Dokumen pendukung (KTP/KK/Ijazah) saat mendaftar.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (
      (effectiveIsManager || canEditAdmin || !editing) &&
      form.adminVerificationStatus === 'lolos' &&
      (!form.adminMcuChecked || !form.adminDocsValidated)
    ) {
      setRegStep(4);
      setFormError(
        'Untuk menyatakan peserta Lolos Verifikasi Pendaftaran, Admin wajib mencentang pengecekan hasil MCU dan validasi manual dokumen.'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (
      (effectiveIsManager || canEditAdmin || !editing) &&
      form.adminVerificationStatus === 'lolos' &&
      (form.bnspStatus === 'belum' ||
        form.bnspStatus === 'tidak_lulus' ||
        form.psychoTestStatus === 'belum' ||
        form.psychoTestStatus === 'tidak_lulus')
    ) {
      setRegStep(4);
      setFormError(
        'Untuk menyatakan Lolos Verifikasi Pendaftaran, lengkapi syarat tambahan Sertifikasi BNSP dan Psiko Test (status minimal Sedang Diproses atau Terpenuhi / Lulus).'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (
      (effectiveIsManager || canEditAdmin || !editing) &&
      form.adminVerificationStatus === 'ditolak' &&
      form.adminVerificationNotes.trim().length < 3
    ) {
      setRegStep(4);
      setFormError('Mohon isi catatan alasan penolakan verifikasi pendaftaran (minimal 3 karakter).');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const verifierName = (profile?.displayName || firebaseUser.email || 'Admin LPK').slice(0, 100);
    const verifiedByVal =
      form.adminVerificationStatus === 'menunggu'
        ? ''
        : editing &&
            editing.adminVerificationStatus === form.adminVerificationStatus &&
            editing.adminVerifiedBy
          ? editing.adminVerifiedBy
          : verifierName;
    const verifiedAtVal =
      form.adminVerificationStatus === 'menunggu'
        ? ''
        : editing &&
            editing.adminVerificationStatus === form.adminVerificationStatus &&
            editing.adminVerifiedAt
          ? editing.adminVerifiedAt
          : todayISO();
    const resolvedStage: CandidateStage =
      (effectiveIsManager || canEditAdmin || !editing) &&
      form.adminVerificationStatus === 'lolos' &&
      form.stage === 'terdaftar'
        ? 'verifikasi_admin'
        : form.stage;

    if (resolvedStage === 'berangkat' && form.finalMcuStatus !== 'fit_lengkap') {
      setRegStep(4);
      setFormError(
        'Validasi Tahap Akhir: Untuk memindahkan peserta ke tahap "Berangkat", hasil MCU Lengkap wajib berstatus "Fit Lengkap (Siap Berangkat)".'
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const sanitizedPsychoScore = Math.min(100, Math.max(0, Number(form.psychoTestScore) || 0));

    setSaving(true);
    try {
      if (!editing) {
        const docId = `cand_${Date.now()}`;
        const batch = writeBatch(db);

        batch.set(doc(db, 'candidates', docId), {
          registrationNo: form.registrationNo.trim().slice(0, 24),
          fullName: form.fullName.trim().slice(0, FIELD_LIMITS.CANDIDATE_NAME_MAX),
          nik: form.nik.trim(),
          phone: form.phone.trim().slice(0, FIELD_LIMITS.PHONE_MAX),
          email: form.email.trim().slice(0, FIELD_LIMITS.EMAIL_MAX),
          targetCountry: form.targetCountry,
          jobSector: form.jobSector.trim().slice(0, 80) || 'Umum',
          marketingSource: form.marketingSource.trim().slice(0, 60) || 'Walk-In',
          sponsorId: selectedSponsor.id,
          sponsorCode: selectedSponsor.sponsorCode,
          sponsorName: selectedSponsor.fullName.slice(0, FIELD_LIMITS.CANDIDATE_NAME_MAX),
          documentsCount: pendingDocs.length,
          membershipStatus: form.membershipStatus,
          adminMcuChecked: form.adminMcuChecked,
          adminDocsValidated: form.adminDocsValidated,
          adminVerificationStatus: form.adminVerificationStatus,
          adminVerificationNotes: form.adminVerificationNotes.trim().slice(0, 300),
          adminVerifiedBy: verifiedByVal,
          adminVerifiedAt: verifiedAtVal,
          bnspStatus: form.bnspStatus,
          bnspCertificateNo: form.bnspCertificateNo.trim().slice(0, 80),
          psychoTestStatus: form.psychoTestStatus,
          psychoTestScore: sanitizedPsychoScore,
          finalMcuStatus: form.finalMcuStatus,
          finalMcuDate: form.finalMcuDate.trim().slice(0, 20),
          finalMcuClinic: form.finalMcuClinic.trim().slice(0, 100),
          stage: resolvedStage,
          hrScore: Number(form.hrScore) || 0,
          medicalStatus: form.medicalStatus,
          passportNo: form.passportNo.trim().slice(0, 30),
          departureDate: form.departureDate.trim().slice(0, 20),
          packageFee: Math.max(0, Number(form.packageFee) || 0),
          paidAmount: 0,
          notes: form.notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX),
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        for (const pDoc of pendingDocs) {
          const subDocId = pDoc.tempId.replace(/[^a-zA-Z0-9_\-]/g, '_');
          batch.set(doc(db, 'candidates', docId, 'documents', subDocId), {
            docType: pDoc.docType,
            fileName: pDoc.fileName,
            mimeType: pDoc.mimeType,
            dataUrl: pDoc.dataUrl,
            fileSizeBytes: pDoc.fileSizeBytes,
            verified: form.adminDocsValidated,
            uploadedBy: firebaseUser.uid,
            createdAt: serverTimestamp(),
          });
        }

        await batch.commit();

        await logUserAction(
          'CREATE_CANDIDATE',
          'Pendaftaran',
          `Mendaftarkan ${form.fullName.trim()} (${form.registrationNo}), Validasi: ${ADMIN_VERIFICATION_LABELS[form.adminVerificationStatus]}, BNSP: ${REQUIREMENT_STATUS_LABELS[form.bnspStatus]}, Psiko Test: ${REQUIREMENT_STATUS_LABELS[form.psychoTestStatus]}, Sponsor: ${selectedSponsor.fullName}.`,
          docId
        );
      } else {
        const ref = doc(db, 'candidates', editing.id);
        if (effectiveIsManager) {
          await updateDoc(ref, {
            fullName: form.fullName.trim().slice(0, FIELD_LIMITS.CANDIDATE_NAME_MAX),
            nik: form.nik.trim(),
            phone: form.phone.trim().slice(0, FIELD_LIMITS.PHONE_MAX),
            email: form.email.trim().slice(0, FIELD_LIMITS.EMAIL_MAX),
            targetCountry: form.targetCountry,
            jobSector: form.jobSector.trim().slice(0, 80),
            marketingSource: form.marketingSource.trim().slice(0, 60),
            sponsorId: selectedSponsor.id,
            sponsorCode: selectedSponsor.sponsorCode,
            sponsorName: selectedSponsor.fullName.slice(0, FIELD_LIMITS.CANDIDATE_NAME_MAX),
            documentsCount: editing.documentsCount ?? 0,
            membershipStatus: form.membershipStatus,
            adminMcuChecked: form.adminMcuChecked,
            adminDocsValidated: form.adminDocsValidated,
            adminVerificationStatus: form.adminVerificationStatus,
            adminVerificationNotes: form.adminVerificationNotes.trim().slice(0, 300),
            adminVerifiedBy: verifiedByVal,
            adminVerifiedAt: verifiedAtVal,
            bnspStatus: form.bnspStatus,
            bnspCertificateNo: form.bnspCertificateNo.trim().slice(0, 80),
            psychoTestStatus: form.psychoTestStatus,
            psychoTestScore: sanitizedPsychoScore,
            finalMcuStatus: form.finalMcuStatus,
            finalMcuDate: form.finalMcuDate.trim().slice(0, 20),
            finalMcuClinic: form.finalMcuClinic.trim().slice(0, 100),
            stage: resolvedStage,
            hrScore: Math.min(100, Math.max(0, Number(form.hrScore) || 0)),
            medicalStatus: form.medicalStatus,
            passportNo: form.passportNo.trim().slice(0, 30),
            departureDate: form.departureDate.trim().slice(0, 20),
            packageFee: Math.max(0, Number(form.packageFee) || 0),
            ...(typeof editing.paidAmount !== 'number' ? { paidAmount: 0 } : {}),
            notes: form.notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX),
            updatedAt: serverTimestamp(),
          });
        } else if (canEditAdmin) {
          await updateDoc(ref, {
            fullName: form.fullName.trim().slice(0, FIELD_LIMITS.CANDIDATE_NAME_MAX),
            nik: form.nik.trim(),
            phone: form.phone.trim().slice(0, FIELD_LIMITS.PHONE_MAX),
            email: form.email.trim().slice(0, FIELD_LIMITS.EMAIL_MAX),
            targetCountry: form.targetCountry,
            jobSector: form.jobSector.trim().slice(0, 80),
            marketingSource: form.marketingSource.trim().slice(0, 60),
            sponsorId: selectedSponsor.id,
            sponsorCode: selectedSponsor.sponsorCode,
            sponsorName: selectedSponsor.fullName.slice(0, FIELD_LIMITS.CANDIDATE_NAME_MAX),
            documentsCount: editing.documentsCount ?? 0,
            membershipStatus: form.membershipStatus,
            adminMcuChecked: form.adminMcuChecked,
            adminDocsValidated: form.adminDocsValidated,
            adminVerificationStatus: form.adminVerificationStatus,
            adminVerificationNotes: form.adminVerificationNotes.trim().slice(0, 300),
            adminVerifiedBy: verifiedByVal,
            adminVerifiedAt: verifiedAtVal,
            bnspStatus: form.bnspStatus,
            bnspCertificateNo: form.bnspCertificateNo.trim().slice(0, 80),
            psychoTestStatus: form.psychoTestStatus,
            psychoTestScore: sanitizedPsychoScore,
            finalMcuStatus: form.finalMcuStatus,
            finalMcuDate: form.finalMcuDate.trim().slice(0, 20),
            finalMcuClinic: form.finalMcuClinic.trim().slice(0, 100),
            medicalStatus: form.medicalStatus,
            stage: resolvedStage,
            packageFee: Math.max(0, Number(form.packageFee) || 0),
            notes: form.notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX),
            updatedAt: serverTimestamp(),
          });
        } else if (canEditHR) {
          await updateDoc(ref, {
            stage: form.stage,
            hrScore: Math.min(100, Math.max(0, Number(form.hrScore) || 0)),
            medicalStatus: form.medicalStatus,
            bnspStatus: form.bnspStatus,
            bnspCertificateNo: form.bnspCertificateNo.trim().slice(0, 80),
            psychoTestStatus: form.psychoTestStatus,
            psychoTestScore: sanitizedPsychoScore,
            finalMcuStatus: form.finalMcuStatus,
            finalMcuDate: form.finalMcuDate.trim().slice(0, 20),
            finalMcuClinic: form.finalMcuClinic.trim().slice(0, 100),
            documentsCount: editing.documentsCount ?? 0,
            notes: form.notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX),
            updatedAt: serverTimestamp(),
          });
        } else if (canEditOps) {
          await updateDoc(ref, {
            stage: form.stage,
            passportNo: form.passportNo.trim().slice(0, 30),
            departureDate: form.departureDate.trim().slice(0, 20),
            finalMcuStatus: form.finalMcuStatus,
            finalMcuDate: form.finalMcuDate.trim().slice(0, 20),
            finalMcuClinic: form.finalMcuClinic.trim().slice(0, 100),
            documentsCount: editing.documentsCount ?? 0,
            notes: form.notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX),
            updatedAt: serverTimestamp(),
          });
        }

        await logUserAction(
          'UPDATE_CANDIDATE',
          'Pendaftaran',
          `Memperbarui data peserta ${form.fullName} (${editing.registrationNo}) — Tahap: ${STAGE_LABELS[resolvedStage]}, MCU Akhir: ${FINAL_MCU_LABELS[form.finalMcuStatus]}.`,
          editing.id
        );
      }

      setModalOpen(false);
    } catch (error) {
      setFormError(
        logAndFormatFirestoreError(
          error,
          editing ? OperationType.UPDATE : OperationType.CREATE,
          'candidates'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveValidation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !validationTarget || valSaving) return;
    setValError(null);

    const isTargetTerminal =
      !effectiveIsManager &&
      (validationTarget.stage === 'berangkat' || validationTarget.stage === 'batal');

    if (
      !isTargetTerminal &&
      valForm.adminVerificationStatus === 'lolos' &&
      (!valForm.adminMcuChecked || !valForm.adminDocsValidated)
    ) {
      setValError(
        'Untuk menyatakan peserta Lolos Verifikasi Pendaftaran, centang pengecekan hasil MCU dan validasi dokumen manual terlebih dahulu.'
      );
      return;
    }

    if (
      !isTargetTerminal &&
      valForm.adminVerificationStatus === 'lolos' &&
      (valForm.bnspStatus === 'belum' ||
        valForm.bnspStatus === 'tidak_lulus' ||
        valForm.psychoTestStatus === 'belum' ||
        valForm.psychoTestStatus === 'tidak_lulus')
    ) {
      setValError(
        'Untuk menyatakan Lolos Verifikasi Pendaftaran, lengkapi syarat tambahan Sertifikasi BNSP dan Psiko Test (minimal Sedang Diproses atau Terpenuhi / Lulus).'
      );
      return;
    }

    if (
      !isTargetTerminal &&
      valForm.adminVerificationStatus === 'ditolak' &&
      valForm.adminVerificationNotes.trim().length < 3
    ) {
      setValError('Mohon tuliskan catatan alasan penolakan verifikasi pendaftaran (minimal 3 karakter).');
      return;
    }

    const buildLegacyBackfill = (
      batch: ReturnType<typeof writeBatch>,
      cand: Candidate,
      preferredSponsorId: string | undefined,
      actorUid: string,
      includeManagerFields: boolean
    ): Record<string, unknown> => {
      const backfill: Record<string, unknown> = {};
      const existingValidSponsor = sponsors.find((s) => s.id === cand.sponsorId);
      const preferredSponsor = preferredSponsorId
        ? sponsors.find((s) => s.id === preferredSponsorId)
        : undefined;
      let resolvedSponsor = preferredSponsor || existingValidSponsor || activeSponsors[0] || sponsors[0];

      if (!resolvedSponsor) {
        const defaultSponsorId = 'spn_internal_01';
        const defaultSponsor: Sponsor = {
          id: defaultSponsorId,
          sponsorCode: 'SPN-000',
          fullName: 'Internal LPK NusaGlobal',
          phone: '081100000000',
          email: '',
          category: 'Internal Staf',
          bankInfo: '-',
          commissionRate: 0,
          status: 'aktif',
          notes: 'Sponsor default sistem untuk data peserta awal.',
          createdBy: actorUid,
        };
        batch.set(doc(db, 'sponsors', defaultSponsorId), {
          sponsorCode: defaultSponsor.sponsorCode,
          fullName: defaultSponsor.fullName,
          phone: defaultSponsor.phone,
          email: defaultSponsor.email,
          category: defaultSponsor.category,
          bankInfo: defaultSponsor.bankInfo,
          commissionRate: defaultSponsor.commissionRate,
          status: defaultSponsor.status,
          notes: defaultSponsor.notes,
          createdBy: actorUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        resolvedSponsor = defaultSponsor;
      }

      if (
        !cand.sponsorId ||
        !existingValidSponsor ||
        !cand.sponsorCode ||
        !cand.sponsorName ||
        (preferredSponsor && preferredSponsor.id !== cand.sponsorId)
      ) {
        backfill.sponsorId = resolvedSponsor.id;
        backfill.sponsorCode = resolvedSponsor.sponsorCode;
        backfill.sponsorName = resolvedSponsor.fullName.slice(0, FIELD_LIMITS.CANDIDATE_NAME_MAX);
      }

      if (typeof cand.documentsCount !== 'number') {
        backfill.documentsCount = 0;
      }
      if (typeof cand.email !== 'string') {
        backfill.email = '';
      }
      if (typeof cand.marketingSource !== 'string' || cand.marketingSource.trim().length < 2) {
        backfill.marketingSource = 'Walk-In';
      }
      if (typeof cand.notes !== 'string') {
        backfill.notes = '';
      }

      if (includeManagerFields) {
        if (typeof cand.passportNo !== 'string') backfill.passportNo = '';
        if (typeof cand.departureDate !== 'string') backfill.departureDate = '';
        if (typeof cand.hrScore !== 'number') backfill.hrScore = 0;
        if (typeof cand.packageFee !== 'number') backfill.packageFee = 0;
        if (typeof cand.paidAmount !== 'number') backfill.paidAmount = 0;
        if (typeof cand.jobSector !== 'string' || cand.jobSector.trim().length < 2) {
          backfill.jobSector = 'Umum';
        }
        if (typeof cand.phone !== 'string' || cand.phone.trim().length < 8) {
          backfill.phone = '0800000000';
        }
      }

      return backfill;
    };

    setValSaving(true);
    try {
      const ref = doc(db, 'candidates', validationTarget.id);
      const batch = writeBatch(db);
      const legacyBackfill = buildLegacyBackfill(
        batch,
        validationTarget,
        valForm.sponsorId,
        firebaseUser.uid,
        effectiveIsManager
      );

      if (isTargetTerminal) {
        batch.update(ref, {
          ...(effectiveIsManager ? legacyBackfill : {}),
          membershipStatus: valForm.membershipStatus,
          notes: (validationTarget.notes || '').slice(0, FIELD_LIMITS.NOTES_MAX),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        await logUserAction(
          'UPDATE_MEMBERSHIP_STATUS',
          'Pendaftaran',
          `Mengubah status kepesertaan ${validationTarget.fullName} (${validationTarget.registrationNo}) menjadi ${MEMBERSHIP_STATUS_LABELS[valForm.membershipStatus]}.`,
          validationTarget.id
        );
      } else {
        const verifierName = (profile?.displayName || firebaseUser.email || 'Admin LPK').slice(0, 100);
        const verifiedByVal =
          valForm.adminVerificationStatus === 'menunggu' ? '' : verifierName;
        const verifiedAtVal =
          valForm.adminVerificationStatus === 'menunggu' ? '' : todayISO();
        const nextStage: CandidateStage =
          valForm.adminVerificationStatus === 'lolos' && validationTarget.stage === 'terdaftar'
            ? 'verifikasi_admin'
            : validationTarget.stage;
        const sanitizedPsychoScore = Math.min(100, Math.max(0, Number(valForm.psychoTestScore) || 0));

        batch.update(ref, {
          ...legacyBackfill,
          membershipStatus: valForm.membershipStatus,
          medicalStatus: valForm.medicalStatus,
          adminMcuChecked: valForm.adminMcuChecked,
          adminDocsValidated: valForm.adminDocsValidated,
          adminVerificationStatus: valForm.adminVerificationStatus,
          adminVerificationNotes: valForm.adminVerificationNotes.trim().slice(0, 300),
          adminVerifiedBy: verifiedByVal,
          adminVerifiedAt: verifiedAtVal,
          bnspStatus: valForm.bnspStatus,
          bnspCertificateNo: valForm.bnspCertificateNo.trim().slice(0, 80),
          psychoTestStatus: valForm.psychoTestStatus,
          psychoTestScore: sanitizedPsychoScore,
          finalMcuStatus: valForm.finalMcuStatus,
          finalMcuDate: valForm.finalMcuDate.trim().slice(0, 20),
          finalMcuClinic: valForm.finalMcuClinic.trim().slice(0, 100),
          stage: nextStage,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        await logUserAction(
          'ADMIN_VALIDATE_CANDIDATE',
          'Pendaftaran',
          `Validasi ${validationTarget.fullName} (${validationTarget.registrationNo}): ${ADMIN_VERIFICATION_LABELS[valForm.adminVerificationStatus]} | BNSP: ${REQUIREMENT_STATUS_LABELS[valForm.bnspStatus]} | Psiko Test: ${REQUIREMENT_STATUS_LABELS[valForm.psychoTestStatus]} | MCU Akhir: ${FINAL_MCU_LABELS[valForm.finalMcuStatus]}.`,
          validationTarget.id
        );
      }

      setValidationTarget(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      setValError(
        logAndFormatFirestoreError(error, OperationType.UPDATE, `candidates/${validationTarget.id}`)
      );
    } finally {
      setValSaving(false);
    }
  };

  const ensureCandidateSponsorForDocs = (
    batch: ReturnType<typeof writeBatch>,
    cand: Candidate
  ): Record<string, unknown> => {
    const patch: Record<string, unknown> = {};
    const hasValidSponsor =
      Boolean(cand.sponsorId) &&
      sponsors.some((s) => s.id === cand.sponsorId) &&
      Boolean(cand.sponsorCode) &&
      Boolean(cand.sponsorName);

    if (!hasValidSponsor && (effectiveIsManager || canEditAdmin)) {
      let resolved = sponsors.find((s) => s.id === cand.sponsorId) || activeSponsors[0] || sponsors[0];
      if (!resolved && firebaseUser) {
        const defaultSponsorId = 'spn_internal_01';
        resolved = {
          id: defaultSponsorId,
          sponsorCode: 'SPN-000',
          fullName: 'Internal LPK NusaGlobal',
          phone: '081100000000',
          email: '',
          category: 'Internal Staf',
          bankInfo: '-',
          commissionRate: 0,
          status: 'aktif',
          notes: 'Sponsor default sistem untuk data peserta awal.',
          createdBy: firebaseUser.uid,
        };
        batch.set(doc(db, 'sponsors', defaultSponsorId), {
          sponsorCode: resolved.sponsorCode,
          fullName: resolved.fullName,
          phone: resolved.phone,
          email: resolved.email,
          category: resolved.category,
          bankInfo: resolved.bankInfo,
          commissionRate: resolved.commissionRate,
          status: resolved.status,
          notes: resolved.notes,
          createdBy: firebaseUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (resolved) {
        patch.sponsorId = resolved.id;
        patch.sponsorCode = resolved.sponsorCode;
        patch.sponsorName = resolved.fullName.slice(0, FIELD_LIMITS.CANDIDATE_NAME_MAX);
      }
    }

    if (effectiveIsManager) {
      if (typeof cand.email !== 'string') patch.email = '';
      if (typeof cand.marketingSource !== 'string' || cand.marketingSource.trim().length < 2) {
        patch.marketingSource = 'Walk-In';
      }
      if (typeof cand.notes !== 'string') patch.notes = '';
      if (typeof cand.passportNo !== 'string') patch.passportNo = '';
      if (typeof cand.departureDate !== 'string') patch.departureDate = '';
      if (typeof cand.hrScore !== 'number') patch.hrScore = 0;
      if (typeof cand.packageFee !== 'number') patch.packageFee = 0;
      if (typeof cand.paidAmount !== 'number') patch.paidAmount = 0;
      if (typeof cand.jobSector !== 'string' || cand.jobSector.trim().length < 2) {
        patch.jobSector = 'Umum';
      }
      if (typeof cand.phone !== 'string' || cand.phone.trim().length < 8) {
        patch.phone = '0800000000';
      }
    }

    return patch;
  };

  const handleAttachDocToExisting = async (scanned: PendingScannedDoc) => {
    if (!firebaseUser || !scannerTargetCandidate) return;
    setDocsError(null);
    try {
      const batch = writeBatch(db);
      const subDocId = scanned.tempId.replace(/[^a-zA-Z0-9_\-]/g, '_');
      batch.set(doc(db, 'candidates', scannerTargetCandidate.id, 'documents', subDocId), {
        docType: scanned.docType,
        fileName: scanned.fileName,
        mimeType: scanned.mimeType,
        dataUrl: scanned.dataUrl,
        fileSizeBytes: scanned.fileSizeBytes,
        verified: false,
        uploadedBy: firebaseUser.uid,
        createdAt: serverTimestamp(),
      });
      const sponsorPatch = ensureCandidateSponsorForDocs(batch, scannerTargetCandidate);
      batch.update(doc(db, 'candidates', scannerTargetCandidate.id), {
        ...sponsorPatch,
        documentsCount:
          typeof scannerTargetCandidate.documentsCount === 'number'
            ? increment(1)
            : candidateDocs.length + 1,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      await logUserAction(
        'UPLOAD_DOCUMENT',
        'Pendaftaran',
        `Melampirkan scan dokumen ${scanned.docType} untuk ${scannerTargetCandidate.fullName}.`,
        scannerTargetCandidate.id
      );
    } catch (error) {
      setDocsError(
        logAndFormatFirestoreError(
          error,
          OperationType.CREATE,
          `candidates/${scannerTargetCandidate.id}/documents`
        )
      );
    }
  };

  const handleToggleVerifyDoc = async (cand: Candidate, docItem: CandidateDocument) => {
    setDocsError(null);
    try {
      await updateDoc(doc(db, 'candidates', cand.id, 'documents', docItem.id), {
        verified: !docItem.verified,
      });
      await logUserAction(
        'VERIFY_DOCUMENT',
        'Pendaftaran',
        `${!docItem.verified ? 'Memverifikasi' : 'Membatalkan verifikasi'} dokumen ${docItem.docType} milik ${cand.fullName}.`,
        cand.id
      );
    } catch (error) {
      setDocsError(
        logAndFormatFirestoreError(
          error,
          OperationType.UPDATE,
          `candidates/${cand.id}/documents/${docItem.id}`
        )
      );
    }
  };

  const handleDeleteDoc = async (cand: Candidate, docItem: CandidateDocument) => {
    setDocsError(null);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'candidates', cand.id, 'documents', docItem.id));
      const sponsorPatch = ensureCandidateSponsorForDocs(batch, cand);
      batch.update(doc(db, 'candidates', cand.id), {
        ...sponsorPatch,
        documentsCount: Math.max(0, candidateDocs.length - 1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      setDocsError(
        logAndFormatFirestoreError(
          error,
          OperationType.DELETE,
          `candidates/${cand.id}/documents/${docItem.id}`
        )
      );
    }
  };

  const handleDelete = async (c: Candidate) => {
    if (!effectiveIsManager) return;
    try {
      await deleteDoc(doc(db, 'candidates', c.id));
      await logUserAction(
        'DELETE_CANDIDATE',
        'Pendaftaran',
        `Menghapus data peserta ${c.fullName} (${c.registrationNo}).`,
        c.id
      );
    } catch (error) {
      logAndFormatFirestoreError(error, OperationType.DELETE, `candidates/${c.id}`);
    }
  };

  const isTerminalLocked = !effectiveIsManager && !!editing && (editing.stage === 'berangkat' || editing.stage === 'batal');

  const applyKtpResultToForm = (result: KtpAnalysisResult, includeDetailsInNotes: boolean) => {
    const canEditIdentity = !editing || effectiveIsManager || canEditAdmin;
    const ttl = [result.birthPlace, result.birthDate].filter(Boolean).join(', ');
    const ktpSummaryParts = [
      ttl ? `TTL: ${ttl}` : '',
      result.gender ? `JK: ${result.gender}` : '',
      result.address ? `Alamat KTP: ${result.address}` : '',
    ].filter(Boolean);
    const ktpBlock = ktpSummaryParts.length > 0 ? `[Data KTP] ${ktpSummaryParts.join(' | ')}` : '';

    setForm((prev) => {
      let nextNotes = prev.notes;
      if (includeDetailsInNotes && ktpBlock) {
        const cleanedLines = prev.notes
          .split('\n')
          .filter((line) => !line.trim().startsWith('[Data KTP]'))
          .join('\n')
          .trim();
        nextNotes = (cleanedLines ? `${cleanedLines}\n${ktpBlock}` : ktpBlock).slice(
          0,
          FIELD_LIMITS.NOTES_MAX
        );
      }

      return {
        ...prev,
        nik: canEditIdentity && result.nik ? result.nik : prev.nik,
        fullName: canEditIdentity && result.fullName ? result.fullName : prev.fullName,
        notes: nextNotes,
      };
    });
  };

  const handleAnalyzeKtpSource = async (source: File | PendingScannedDoc) => {
    setKtpAnalyzing(true);
    setKtpAiError(null);
    setWebcamNotice(null);

    try {
      let dataUrl: string;
      if (source instanceof File) {
        const prepared = await prepareKtpPayload(source);
        dataUrl = prepared.dataUrl;
        setKtpPreviewUrl(prepared.mimeType.startsWith('image/') ? prepared.dataUrl : null);

        if (!editing && prepared.fileSizeBytes <= FIELD_LIMITS.DOC_MAX_BYTES) {
          const uploadedDoc: PendingScannedDoc = {
            tempId: `doc_ktp_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            docType: 'KTP',
            fileName: prepared.fileName,
            mimeType: prepared.mimeType,
            dataUrl: prepared.dataUrl,
            fileSizeBytes: prepared.fileSizeBytes,
          };
          setPendingDocs((prev) => {
            const withoutOldKtp = prev.filter((d) => d.docType !== 'KTP');
            return [uploadedDoc, ...withoutOldKtp];
          });
        }
      } else {
        dataUrl = source.dataUrl;
        setKtpPreviewUrl(source.mimeType.startsWith('image/') ? source.dataUrl : null);
      }

      const result = await analyzeKtpWithAI(dataUrl);
      setKtpAiResult(result);

      if (!result.isValidKtp && !result.nik && !result.fullName) {
        setKtpAiError(
          result.notes ||
            'Dokumen tidak terbaca sebagai KTP Indonesia. Pastikan pencahayaan terang dan seluruh tulisan KTP terlihat jelas.'
        );
        return;
      }

      applyKtpResultToForm(result, ktpAppendDetailsToNotes);

      const filledParts: string[] = [];
      if (result.fullName) filledParts.push(`Nama "${result.fullName}"`);
      if (result.nik) filledParts.push(`NIK ${result.nik}`);
      setWebcamNotice(
        filledParts.length > 0
          ? `AI berhasil membaca KTP dan mengisi ${filledParts.join(' & ')}${!editing ? ' serta melampirkan KTP ke Langkah 3' : ''}.`
          : 'AI berhasil membaca dokumen KTP. Periksa ringkasan KTP dan lengkapi kolom yang masih kosong.'
      );
    } catch (error) {
      setKtpAiError(error instanceof Error ? error.message : 'Gagal menganalisa KTP dengan AI.');
    } finally {
      setKtpAnalyzing(false);
    }
  };

  const scannerModalElement = (
    <DocumentScannerModal
      isOpen={scannerOpen}
      onClose={() => setScannerOpen(false)}
      initialMode={scannerMode}
      defaultDocType={scannerDefaultDocType}
      autoAnalyzeKtp={scannerAutoAnalyzeKtp}
      onAnalyzeKtp={
        modalOpen && (!editing || effectiveIsManager || canEditAdmin)
          ? (docItem) => {
              void handleAnalyzeKtpSource(docItem);
            }
          : undefined
      }
      onDetectedParticipantData={(detected: WebcamDetectedParticipantData) => {
        const matchedSponsor = detected.sponsorCode
          ? sponsors.find((s) => s.sponsorCode.toUpperCase() === detected.sponsorCode)
          : undefined;
        setForm((prev) => ({
          ...prev,
          nik: detected.nik || prev.nik,
          fullName: detected.fullName || prev.fullName,
          phone: detected.phone || prev.phone,
          sponsorId: matchedSponsor ? matchedSponsor.id : prev.sponsorId,
        }));
        const updatedParts: string[] = [];
        if (detected.nik) updatedParts.push(`NIK ${detected.nik}`);
        if (detected.fullName) updatedParts.push(`Nama ${detected.fullName}`);
        if (matchedSponsor) updatedParts.push(`Sponsor ${matchedSponsor.sponsorCode}`);
        setWebcamNotice(
          updatedParts.length > 0
            ? `Data peserta berhasil diisi dari webcam: ${updatedParts.join(', ')}.`
            : `Kode terbaca dari webcam: ${detected.raw}`
        );
      }}
      onAttach={(scanned) => {
        if (scannerTargetCandidate) {
          handleAttachDocToExisting(scanned);
        } else {
          setPendingDocs((prev) => {
            if (scanned.docType === 'KTP' && scannerAutoAnalyzeKtp) {
              const withoutOldKtp = prev.filter((d) => d.docType !== 'KTP');
              return [scanned, ...withoutOldKtp];
            }
            return [...prev, scanned];
          });
        }
      }}
    />
  );

  if (liveDocsDrawerCandidate) {
    return (
      <>
        <CandidateDocumentsPage
          candidate={liveDocsDrawerCandidate}
          candidateDocs={candidateDocs}
          docsLoading={docsLoading}
          docsError={docsError}
          canUpload={effectiveIsManager || canEditAdmin || canEditHR || canEditOps}
          canVerify={effectiveIsManager || canEditAdmin || canEditHR}
          canDelete={effectiveIsManager || canEditAdmin}
          onOpenScanner={(mode, docType) => {
            setScannerTargetCandidate(liveDocsDrawerCandidate);
            setScannerMode(mode);
            setScannerDefaultDocType(docType);
            setScannerAutoAnalyzeKtp(false);
            setScannerOpen(true);
          }}
          onToggleVerifyDoc={handleToggleVerifyDoc}
          onDeleteDoc={handleDeleteDoc}
          onBack={() => {
            setDocsDrawerCandidate(null);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
        {scannerModalElement}
      </>
    );
  }

  if (modalOpen) {
    return (
      <>
        <CandidateRegistrationFlow
          editing={editing}
          regStep={regStep}
          setRegStep={setRegStep}
          form={form}
          setForm={setForm}
          sponsors={sponsors}
          pendingDocs={pendingDocs}
          setPendingDocs={setPendingDocs}
          quickSponsorOpen={quickSponsorOpen}
          setQuickSponsorOpen={setQuickSponsorOpen}
          quickSponsorName={quickSponsorName}
          setQuickSponsorName={setQuickSponsorName}
          quickSponsorPhone={quickSponsorPhone}
          setQuickSponsorPhone={setQuickSponsorPhone}
          quickSponsorSaving={quickSponsorSaving}
          onQuickCreateSponsor={handleQuickCreateSponsor}
          effectiveIsManager={effectiveIsManager}
          canEditAdmin={canEditAdmin}
          canEditHR={canEditHR}
          canEditOps={canEditOps}
          isTerminalLocked={isTerminalLocked}
          saving={saving}
          formError={formError}
          webcamNotice={webcamNotice}
          onOpenScanner={(mode, docType) => {
            setScannerTargetCandidate(null);
            setScannerMode(mode);
            setScannerDefaultDocType(docType);
            setScannerAutoAnalyzeKtp(false);
            setScannerOpen(true);
          }}
          onOpenKtpScanner={(mode) => {
            setScannerTargetCandidate(null);
            setScannerMode(mode);
            setScannerDefaultDocType('KTP');
            setScannerAutoAnalyzeKtp(true);
            setScannerOpen(true);
          }}
          onUploadKtpForAI={handleAnalyzeKtpSource}
          onReapplyKtpResult={() => {
            if (ktpAiResult) {
              applyKtpResultToForm(ktpAiResult, ktpAppendDetailsToNotes);
              setWebcamNotice('Hasil pembacaan KTP AI diterapkan ulang ke formulir identitas.');
            }
          }}
          onClearKtpResult={() => {
            setKtpAiResult(null);
            setKtpAiError(null);
            setKtpPreviewUrl(null);
          }}
          ktpAnalyzing={ktpAnalyzing}
          ktpAiError={ktpAiError}
          ktpAiResult={ktpAiResult}
          ktpPreviewUrl={ktpPreviewUrl}
          ktpAppendDetailsToNotes={ktpAppendDetailsToNotes}
          setKtpAppendDetailsToNotes={setKtpAppendDetailsToNotes}
          onOpenExistingDocs={(cand) => {
            setDocsDrawerCandidate(cand);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onCancel={() => {
            setModalOpen(false);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSubmit={handleSave}
        />
        {scannerModalElement}
      </>
    );
  }

  if (validationTarget) {
    return (
      <>
        <CandidateValidationPage
          target={validationTarget}
          sponsors={sponsors}
          valForm={valForm}
          setValForm={setValForm}
          effectiveIsManager={effectiveIsManager}
          valSaving={valSaving}
          valError={valError}
          onOpenDocs={(cand) => {
            setDocsDrawerCandidate(cand);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onCancel={() => {
            setValidationTarget(null);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSubmit={handleSaveValidation}
        />
        {scannerModalElement}
      </>
    );
  }

  if (livePreviewCandidate) {
    return (
      <>
        <CandidatePreviewPage
          candidate={livePreviewCandidate}
          candidateDocs={candidateDocs}
          docsLoading={docsLoading}
          docsError={docsError}
          canReadDocs={canReadDocs}
          canValidate={canEditAdmin || effectiveIsManager}
          canEdit={canEditAdmin || canEditHR || canEditOps || effectiveIsManager}
          onBack={() => {
            setPreviewCandidate(null);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenValidation={(cand) => openValidationModal(cand)}
          onOpenEdit={(cand) => openEditModal(cand)}
          onOpenDocs={(cand) => {
            setDocsDrawerCandidate(cand);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
        {scannerModalElement}
      </>
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact Registration & Membership Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 px-4 py-3">
          <div className="text-[11px] font-medium text-graphite-500 dark:text-graphite-400">Kepesertaan Aktif</div>
          <div className="mt-1 text-xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
            {summaryStats.activeCount}
          </div>
          <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
            Dari {candidates.length} peserta · {summaryStats.mdInactiveCount} MD/nonaktif
          </div>
        </div>
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 px-4 py-3">
          <div className="text-[11px] font-medium text-graphite-500 dark:text-graphite-400">Lolos Validasi Admin</div>
          <div className="mt-1 text-xl font-bold font-mono-tabular text-petrol-700 dark:text-petrol-400">
            {summaryStats.passedValidation}
          </div>
          <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
            {summaryStats.pendingValidation} menunggu cek berkas & MCU
          </div>
        </div>
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 px-4 py-3">
          <div className="text-[11px] font-medium text-graphite-500 dark:text-graphite-400">BNSP & Psiko Test Lulus</div>
          <div className="mt-1 text-xl font-bold font-mono-tabular text-petrol-700 dark:text-petrol-400">
            {summaryStats.bnspPsychoReadyCount}
          </div>
          <div className="text-[11px] text-graphite-500 dark:text-graphite-400">Syarat tambahan terpenuhi</div>
        </div>
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 px-4 py-3">
          <div className="text-[11px] font-medium text-graphite-500 dark:text-graphite-400">MCU Lengkap (Tahap Akhir)</div>
          <div className="mt-1 text-xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
            {summaryStats.finalMcuFitCount}
          </div>
          <div className="text-[11px] text-graphite-500 dark:text-graphite-400">Fit lengkap siap berangkat</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-graphite-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NIK, No. Reg, Sponsor..."
              className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 pl-9 pr-3 py-2 text-xs text-graphite-900 dark:text-graphite-100 placeholder:text-graphite-400 focus:outline-none focus:ring-2 focus:ring-petrol-600"
            />
          </div>

          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs text-graphite-800 dark:text-graphite-100"
          >
            <option value="ALL">Semua Negara</option>
            {TARGET_COUNTRIES.map((country) => (
              <option key={country} value={country}>{country}</option>
            ))}
          </select>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs text-graphite-800 dark:text-graphite-100"
          >
            <option value="ALL">Semua Tahap</option>
            {CANDIDATE_STAGES.map((st) => (
              <option key={st} value={st}>{STAGE_LABELS[st]}</option>
            ))}
          </select>

          <select
            value={membershipFilter}
            onChange={(e) => setMembershipFilter(e.target.value)}
            className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs text-graphite-800 dark:text-graphite-100"
          >
            <option value="ALL">Semua Status Kepesertaan</option>
            {MEMBERSHIP_STATUSES.map((ms) => (
              <option key={ms} value={ms}>{MEMBERSHIP_STATUS_LABELS[ms]}</option>
            ))}
          </select>

          <select
            value={verificationFilter}
            onChange={(e) => setVerificationFilter(e.target.value)}
            className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs text-graphite-800 dark:text-graphite-100"
          >
            <option value="ALL">Semua Validasi Admin</option>
            {ADMIN_VERIFICATION_STATUSES.map((vs) => (
              <option key={vs} value={vs}>{ADMIN_VERIFICATION_LABELS[vs]}</option>
            ))}
          </select>

          <select
            value={sponsorFilter}
            onChange={(e) => setSponsorFilter(e.target.value)}
            className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs text-graphite-800 dark:text-graphite-100"
          >
            <option value="ALL">Semua Sponsor</option>
            {sponsors.map((s) => (
              <option key={s.id} value={s.id}>{s.sponsorCode} — {s.fullName}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canExport && (
            <>
              <button
                type="button"
                onClick={() => {
                  exportCandidatesExcel(filtered);
                  logUserAction('EXPORT_EXCEL', 'Laporan', `Mengekspor ${filtered.length} data peserta ke Excel.`).catch(() => {});
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Ekspor Excel
              </button>
              <button
                type="button"
                onClick={() => {
                  exportCandidatesPDF(filtered);
                  logUserAction('EXPORT_PDF', 'Laporan', `Mengekspor ${filtered.length} data peserta ke PDF.`).catch(() => {});
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                Ekspor PDF
              </button>
            </>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Registrasi Peserta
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
                <th className="px-4 py-3 font-medium">No. Reg & Status</th>
                <th className="px-4 py-3 font-medium">Peserta & Kontak</th>
                <th className="px-4 py-3 font-medium">Sponsor (Referal)</th>
                <th className="px-4 py-3 font-medium">Penempatan & Tahap</th>
                <th className="px-4 py-3 font-medium">Validasi, Syarat & MCU</th>
                <th className="px-4 py-3 font-medium">Berkas Scan</th>
                <th className="px-4 py-3 font-medium text-right">Pembayaran</th>
                <th className="px-4 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-graphite-200 dark:divide-graphite-800">
              {paginatedCandidates.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-graphite-500 dark:text-graphite-400">
                    Tidak ada peserta yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                paginatedCandidates.map((c) => {
                  const memStatus: MembershipStatus = c.membershipStatus || 'aktif';
                  const verStatus: AdminVerificationStatus = c.adminVerificationStatus || 'menunggu';
                  const memColor =
                    memStatus === 'aktif'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : memStatus === 'md'
                        ? 'text-red-700 dark:text-red-400'
                        : memStatus === 'nonaktif'
                          ? 'text-graphite-500 dark:text-graphite-400'
                          : memStatus === 'cuti'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-petrol-700 dark:text-petrol-400';
                  const verColor =
                    verStatus === 'lolos'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : verStatus === 'ditolak'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400';

                  return (
                    <tr key={c.id} className="hover:bg-graphite-50 dark:hover:bg-graphite-800/40">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono-tabular font-medium text-graphite-700 dark:text-graphite-200">
                          {c.registrationNo}
                        </div>
                        <div className={`text-[11px] font-semibold mt-0.5 ${memColor}`}>
                          {MEMBERSHIP_STATUS_LABELS[memStatus]}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-graphite-900 dark:text-graphite-100">{c.fullName}</div>
                        <div className="text-graphite-500 dark:text-graphite-400 font-mono-tabular">
                          NIK {c.nik} · {c.phone}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-graphite-800 dark:text-graphite-200">
                          {c.sponsorName || 'Belum ditetapkan'}
                        </div>
                        <div className="font-mono-tabular text-graphite-500 dark:text-graphite-400">
                          {c.sponsorCode || '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-graphite-800 dark:text-graphite-200">
                          {c.targetCountry} · {c.jobSector}
                        </div>
                        <div className="text-petrol-700 dark:text-petrol-400 font-medium">
                          {STAGE_LABELS[c.stage]}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className={`font-semibold ${verColor}`}>
                          {ADMIN_VERIFICATION_LABELS[verStatus]}
                        </div>
                        <div className="text-[11px] text-graphite-500 dark:text-graphite-400 font-mono-tabular mt-0.5">
                          BNSP: {REQUIREMENT_STATUS_LABELS[c.bnspStatus || 'belum']} · Psiko: {REQUIREMENT_STATUS_LABELS[c.psychoTestStatus || 'belum']}
                        </div>
                        <div className="text-[11px] text-graphite-500 dark:text-graphite-400 font-mono-tabular">
                          MCU Awal: {MEDICAL_LABELS[c.medicalStatus]} · MCU Akhir: {FINAL_MCU_LABELS[c.finalMcuStatus || 'belum']}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setDocsDrawerCandidate(c);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-2.5 py-1.5 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-petrol-700 dark:text-petrol-400" />
                          <span className="font-mono-tabular">{c.documentsCount ?? 0} Dokumen</span>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular">
                        <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                          {formatIDR(c.paidAmount)}
                        </div>
                        <div className="text-graphite-500 dark:text-graphite-400">
                          dari {formatIDR(c.packageFee)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPreviewCandidate(c);
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="p-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
                            title="Lihat Preview Peserta Lengkap"
                            aria-label={`Lihat preview ${c.fullName}`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {(canEditAdmin || effectiveIsManager) && (
                            <button
                              type="button"
                              onClick={() => openValidationModal(c)}
                              className="p-1.5 rounded-lg border border-petrol-200 dark:border-petrol-900/50 text-petrol-700 dark:text-petrol-400 hover:bg-petrol-50 dark:hover:bg-petrol-950/40"
                              title="Validasi Admin & Status Kepesertaan"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {(canEditAdmin || canEditHR || canEditOps || effectiveIsManager) && (
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              className="p-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 text-graphite-600 dark:text-graphite-300 hover:bg-graphite-100 dark:hover:bg-graphite-800"
                              title="Perbarui Data Peserta"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {effectiveIsManager && (
                            <button
                              type="button"
                              onClick={() => handleDelete(c)}
                              className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                              title="Hapus Peserta"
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

        <PaginationBar
          currentPage={safePage}
          totalItems={filtered.length}
          pageSize={pageSize}
          itemLabel="peserta"
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setCurrentPage(1);
          }}
        />
      </div>
      {scannerModalElement}
    </div>
  );
};

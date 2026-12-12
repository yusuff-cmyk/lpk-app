import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Plus,
  Printer,
  QrCode,
  ScanLine,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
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
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { exportCandidatesExcel, exportCandidatesPDF } from '../../lib/exportUtils';
import { db, logAndFormatFirestoreError, OperationType } from '../../lib/firebase';
import { formatIDR, todayISO } from '../../lib/formatters';
import {
  ADMIN_VERIFICATION_LABELS,
  ADMIN_VERIFICATION_STATUSES,
  CANDIDATE_STAGES,
  FIELD_LIMITS,
  MEDICAL_LABELS,
  MEMBERSHIP_STATUS_LABELS,
  MEMBERSHIP_STATUSES,
  Permission,
  STAGE_LABELS,
  TARGET_COUNTRIES,
  type AdminVerificationStatus,
  type Candidate,
  type CandidateDocType,
  type CandidateDocument,
  type CandidateStage,
  type MedicalStatus,
  type MembershipStatus,
  type PendingScannedDoc,
  type Sponsor,
  type TargetCountry,
} from '../../types/lpk';
import {
  DocumentScannerModal,
  type ScannerSourceMode,
  type WebcamDetectedParticipantData,
} from '../DocumentScannerModal';
import { PaginationBar } from '../PaginationBar';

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
  const [editing, setEditing] = useState<Candidate | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Quick Admin Validation & Membership Status Modal
  const [validationTarget, setValidationTarget] = useState<Candidate | null>(null);
  const [valSaving, setValSaving] = useState(false);
  const [valError, setValError] = useState<string | null>(null);
  const [valForm, setValForm] = useState({
    membershipStatus: 'aktif' as MembershipStatus,
    medicalStatus: 'belum' as MedicalStatus,
    adminMcuChecked: false,
    adminDocsValidated: false,
    adminVerificationStatus: 'menunggu' as AdminVerificationStatus,
    adminVerificationNotes: '',
  });

  // Quick-add sponsor inside registration modal
  const [quickSponsorOpen, setQuickSponsorOpen] = useState(false);
  const [quickSponsorName, setQuickSponsorName] = useState('');
  const [quickSponsorPhone, setQuickSponsorPhone] = useState('');
  const [quickSponsorSaving, setQuickSponsorSaving] = useState(false);

  // Document Scanner, Webcam & Drawer
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerMode, setScannerMode] = useState<ScannerSourceMode>('webcam');
  const [scannerDefaultDocType, setScannerDefaultDocType] = useState<CandidateDocType>('KTP');
  const [scannerTargetCandidate, setScannerTargetCandidate] = useState<Candidate | null>(null);
  const [webcamNotice, setWebcamNotice] = useState<string | null>(null);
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

  const [form, setForm] = useState({
    registrationNo: '',
    fullName: '',
    nik: '',
    phone: '',
    email: '',
    targetCountry: 'Jepang' as TargetCountry,
    jobSector: '',
    marketingSource: 'Instagram Ads',
    sponsorId: '',
    membershipStatus: 'aktif' as MembershipStatus,
    adminMcuChecked: false,
    adminDocsValidated: false,
    adminVerificationStatus: 'menunggu' as AdminVerificationStatus,
    adminVerificationNotes: '',
    stage: 'terdaftar' as CandidateStage,
    hrScore: 0,
    medicalStatus: 'belum' as MedicalStatus,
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
    return { activeCount, pendingValidation, passedValidation, mdInactiveCount };
  }, [candidates]);

  const openCreateModal = () => {
    const nextNum = String(candidates.length + 1).padStart(3, '0');
    const year = new Date().getFullYear();
    setEditing(null);
    setFormError(null);
    setWebcamNotice(null);
    setPendingDocs([]);
    setQuickSponsorOpen(false);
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
      stage: 'terdaftar',
      hrScore: 0,
      medicalStatus: 'belum',
      passportNo: '',
      departureDate: '',
      packageFee: 25000000,
      notes: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (c: Candidate) => {
    setEditing(c);
    setFormError(null);
    setPendingDocs([]);
    setQuickSponsorOpen(false);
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
      stage: c.stage,
      hrScore: c.hrScore,
      medicalStatus: c.medicalStatus,
      passportNo: c.passportNo,
      departureDate: c.departureDate,
      packageFee: c.packageFee,
      notes: c.notes,
    });
    setModalOpen(true);
  };

  const openValidationModal = (c: Candidate) => {
    setValidationTarget(c);
    setValError(null);
    setValForm({
      membershipStatus: c.membershipStatus || 'aktif',
      medicalStatus: c.medicalStatus,
      adminMcuChecked: Boolean(c.adminMcuChecked),
      adminDocsValidated: Boolean(c.adminDocsValidated),
      adminVerificationStatus: c.adminVerificationStatus || 'menunggu',
      adminVerificationNotes: c.adminVerificationNotes || '',
    });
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
      setFormError('Format No. Registrasi harus LPK-YYYY-NNN (contoh: LPK-2026-001).');
      return;
    }
    if (form.fullName.trim().length < 2) {
      setFormError('Nama lengkap peserta minimal 2 karakter.');
      return;
    }
    if (!FIELD_LIMITS.NIK_REGEX.test(form.nik.trim())) {
      setFormError('NIK harus terdiri dari tepat 16 digit angka.');
      return;
    }
    if (form.phone.trim().length < 8) {
      setFormError('Nomor telepon minimal 8 digit.');
      return;
    }

    const selectedSponsor = sponsors.find((s) => s.id === form.sponsorId);
    if (!selectedSponsor) {
      setFormError('Setiap peserta wajib memiliki Sponsor perekomendasi. Pilih atau tambahkan Sponsor terlebih dahulu.');
      return;
    }

    if (!editing && pendingDocs.length === 0) {
      setFormError('Peserta wajib melampirkan minimal 1 hasil Scan Dokumen pendukung (KTP/KK/Ijazah) saat mendaftar.');
      return;
    }

    if (
      (effectiveIsManager || canEditAdmin || !editing) &&
      form.adminVerificationStatus === 'lolos' &&
      (!form.adminMcuChecked || !form.adminDocsValidated)
    ) {
      setFormError(
        'Untuk menyatakan peserta Lolos Verifikasi Pendaftaran, Admin wajib mencentang pengecekan hasil MCU dan validasi manual dokumen.'
      );
      return;
    }

    if (
      (effectiveIsManager || canEditAdmin || !editing) &&
      form.adminVerificationStatus === 'ditolak' &&
      form.adminVerificationNotes.trim().length < 3
    ) {
      setFormError('Mohon isi catatan alasan penolakan verifikasi pendaftaran (minimal 3 karakter).');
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
          `Mendaftarkan ${form.fullName.trim()} (${form.registrationNo}), Status: ${MEMBERSHIP_STATUS_LABELS[form.membershipStatus]}, Validasi: ${ADMIN_VERIFICATION_LABELS[form.adminVerificationStatus]}, Sponsor: ${selectedSponsor.fullName}.`,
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
            stage: resolvedStage,
            hrScore: Math.min(100, Math.max(0, Number(form.hrScore) || 0)),
            medicalStatus: form.medicalStatus,
            passportNo: form.passportNo.trim().slice(0, 30),
            departureDate: form.departureDate.trim().slice(0, 20),
            packageFee: Math.max(0, Number(form.packageFee) || 0),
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
            documentsCount: editing.documentsCount ?? 0,
            notes: form.notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX),
            updatedAt: serverTimestamp(),
          });
        } else if (canEditOps) {
          await updateDoc(ref, {
            stage: form.stage,
            passportNo: form.passportNo.trim().slice(0, 30),
            departureDate: form.departureDate.trim().slice(0, 20),
            documentsCount: editing.documentsCount ?? 0,
            notes: form.notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX),
            updatedAt: serverTimestamp(),
          });
        }

        await logUserAction(
          'UPDATE_CANDIDATE',
          'Pendaftaran',
          `Memperbarui data peserta ${form.fullName} (${editing.registrationNo}) — Kepesertaan: ${MEMBERSHIP_STATUS_LABELS[form.membershipStatus]}, Tahap: ${STAGE_LABELS[resolvedStage]}.`,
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
      valForm.adminVerificationStatus === 'ditolak' &&
      valForm.adminVerificationNotes.trim().length < 3
    ) {
      setValError('Mohon tuliskan catatan alasan penolakan verifikasi pendaftaran (minimal 3 karakter).');
      return;
    }

    setValSaving(true);
    try {
      const ref = doc(db, 'candidates', validationTarget.id);
      if (isTargetTerminal) {
        await updateDoc(ref, {
          membershipStatus: valForm.membershipStatus,
          notes: validationTarget.notes || '',
          updatedAt: serverTimestamp(),
        });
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

        await updateDoc(ref, {
          membershipStatus: valForm.membershipStatus,
          medicalStatus: valForm.medicalStatus,
          adminMcuChecked: valForm.adminMcuChecked,
          adminDocsValidated: valForm.adminDocsValidated,
          adminVerificationStatus: valForm.adminVerificationStatus,
          adminVerificationNotes: valForm.adminVerificationNotes.trim().slice(0, 300),
          adminVerifiedBy: verifiedByVal,
          adminVerifiedAt: verifiedAtVal,
          stage: nextStage,
          updatedAt: serverTimestamp(),
        });

        await logUserAction(
          'ADMIN_VALIDATE_CANDIDATE',
          'Pendaftaran',
          `Validasi Admin ${validationTarget.fullName} (${validationTarget.registrationNo}): ${ADMIN_VERIFICATION_LABELS[valForm.adminVerificationStatus]} | Kepesertaan: ${MEMBERSHIP_STATUS_LABELS[valForm.membershipStatus]}.`,
          validationTarget.id
        );
      }

      setValidationTarget(null);
    } catch (error) {
      setValError(
        logAndFormatFirestoreError(error, OperationType.UPDATE, `candidates/${validationTarget.id}`)
      );
    } finally {
      setValSaving(false);
    }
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
      batch.update(doc(db, 'candidates', scannerTargetCandidate.id), {
        documentsCount: increment(1),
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
      batch.update(doc(db, 'candidates', cand.id), {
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

  return (
    <div className="space-y-5">
      {/* Compact Registration & Membership Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Kepesertaan Aktif</div>
          <div className="mt-1 text-xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
            {summaryStats.activeCount}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Dari {candidates.length} peserta</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Menunggu Validasi Admin</div>
          <div className="mt-1 text-xl font-bold font-mono-tabular text-amber-700 dark:text-amber-400">
            {summaryStats.pendingValidation}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Perlu cek MCU & dokumen</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Lolos Verifikasi Pendaftaran</div>
          <div className="mt-1 text-xl font-bold font-mono-tabular text-blue-700 dark:text-blue-400">
            {summaryStats.passedValidation}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">MCU & dokumen tervalidasi</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">MD / Nonaktif / Cuti</div>
          <div className="mt-1 text-xl font-bold font-mono-tabular text-red-700 dark:text-red-400">
            {summaryStats.mdInactiveCount}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Mengundurkan diri / nonaktif</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, NIK, No. Reg, Sponsor..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">Semua Negara</option>
            {TARGET_COUNTRIES.map((country) => (
              <option key={country} value={country}>{country}</option>
            ))}
          </select>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">Semua Tahap</option>
            {CANDIDATE_STAGES.map((st) => (
              <option key={st} value={st}>{STAGE_LABELS[st]}</option>
            ))}
          </select>

          <select
            value={membershipFilter}
            onChange={(e) => setMembershipFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">Semua Status Kepesertaan</option>
            {MEMBERSHIP_STATUSES.map((ms) => (
              <option key={ms} value={ms}>{MEMBERSHIP_STATUS_LABELS[ms]}</option>
            ))}
          </select>

          <select
            value={verificationFilter}
            onChange={(e) => setVerificationFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="ALL">Semua Validasi Admin</option>
            {ADMIN_VERIFICATION_STATUSES.map((vs) => (
              <option key={vs} value={vs}>{ADMIN_VERIFICATION_LABELS[vs]}</option>
            ))}
          </select>

          <select
            value={sponsorFilter}
            onChange={(e) => setSponsorFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Registrasi Peserta
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-4 py-3 font-medium">No. Reg & Status</th>
                <th className="px-4 py-3 font-medium">Peserta & Kontak</th>
                <th className="px-4 py-3 font-medium">Sponsor (Referal)</th>
                <th className="px-4 py-3 font-medium">Penempatan & Tahap</th>
                <th className="px-4 py-3 font-medium">Validasi Admin & MCU</th>
                <th className="px-4 py-3 font-medium">Berkas Scan</th>
                <th className="px-4 py-3 font-medium text-right">Pembayaran</th>
                <th className="px-4 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {paginatedCandidates.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-slate-500 dark:text-slate-400">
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
                          ? 'text-slate-500 dark:text-slate-400'
                          : memStatus === 'cuti'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-blue-700 dark:text-blue-400';
                  const verColor =
                    verStatus === 'lolos'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : verStatus === 'ditolak'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400';

                  return (
                    <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono-tabular font-medium text-slate-700 dark:text-slate-200">
                          {c.registrationNo}
                        </div>
                        <div className={`text-[11px] font-semibold mt-0.5 ${memColor}`}>
                          {MEMBERSHIP_STATUS_LABELS[memStatus]}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">{c.fullName}</div>
                        <div className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                          NIK {c.nik} · {c.phone}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {c.sponsorName || 'Belum ditetapkan'}
                        </div>
                        <div className="font-mono-tabular text-slate-500 dark:text-slate-400">
                          {c.sponsorCode || '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {c.targetCountry} · {c.jobSector}
                        </div>
                        <div className="text-blue-700 dark:text-blue-400 font-medium">
                          {STAGE_LABELS[c.stage]}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className={`font-semibold ${verColor}`}>
                          {ADMIN_VERIFICATION_LABELS[verStatus]}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular mt-0.5">
                          MCU: {MEDICAL_LABELS[c.medicalStatus]} ({c.adminMcuChecked ? 'Dicek' : 'Belum'}) · Dok: {c.adminDocsValidated ? 'Valid' : 'Belum'}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setDocsDrawerCandidate(c)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <FolderOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span className="font-mono-tabular">{c.documentsCount ?? 0} Dokumen</span>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-tabular">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatIDR(c.paidAmount)}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          dari {formatIDR(c.packageFee)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewCandidate(c)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Lihat Preview Peserta Lengkap"
                            aria-label={`Lihat preview ${c.fullName}`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {(canEditAdmin || effectiveIsManager) && (
                            <button
                              type="button"
                              onClick={() => openValidationModal(c)}
                              className="p-1.5 rounded-lg border border-blue-200 dark:border-blue-900/50 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                              title="Validasi Admin & Status Kepesertaan"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {(canEditAdmin || canEditHR || canEditOps || effectiveIsManager) && (
                            <button
                              type="button"
                              onClick={() => openEditModal(c)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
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

      {/* Full Candidate Preview Modal */}
      {livePreviewCandidate && (() => {
        const memStatus: MembershipStatus = livePreviewCandidate.membershipStatus || 'aktif';
        const verStatus: AdminVerificationStatus = livePreviewCandidate.adminVerificationStatus || 'menunggu';
        const remainingFee = Math.max(0, livePreviewCandidate.packageFee - livePreviewCandidate.paidAmount);
        const paidPct =
          livePreviewCandidate.packageFee > 0
            ? Math.min(100, Math.round((livePreviewCandidate.paidAmount / livePreviewCandidate.packageFee) * 100))
            : 0;
        const memColor =
          memStatus === 'aktif'
            ? 'text-emerald-700 dark:text-emerald-400'
            : memStatus === 'md'
              ? 'text-red-700 dark:text-red-400'
              : memStatus === 'nonaktif'
                ? 'text-slate-500 dark:text-slate-400'
                : memStatus === 'cuti'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-blue-700 dark:text-blue-400';
        const verColor =
          verStatus === 'lolos'
            ? 'text-emerald-700 dark:text-emerald-400'
            : verStatus === 'ditolak'
              ? 'text-red-700 dark:text-red-400'
              : 'text-amber-700 dark:text-amber-400';

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
            <div className="w-full max-w-3xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl my-8 max-h-[92vh] overflow-y-auto">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono-tabular font-semibold text-blue-700 dark:text-blue-400">
                      {livePreviewCandidate.registrationNo}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className={`font-semibold ${memColor}`}>
                      {MEMBERSHIP_STATUS_LABELS[memStatus]}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="font-medium text-slate-600 dark:text-slate-300">
                      {STAGE_LABELS[livePreviewCandidate.stage]}
                    </span>
                  </div>
                  <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                    {livePreviewCandidate.fullName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Penempatan {livePreviewCandidate.targetCountry} — Sektor {livePreviewCandidate.jobSector}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {(canEditAdmin || effectiveIsManager) && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = livePreviewCandidate;
                        setPreviewCandidate(null);
                        openValidationModal(target);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-900/50 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      Validasi Admin
                    </button>
                  )}
                  {(canEditAdmin || canEditHR || canEditOps || effectiveIsManager) && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = livePreviewCandidate;
                        setPreviewCandidate(null);
                        openEditModal(target);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Data
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewCandidate(null)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    aria-label="Tutup preview peserta"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {/* Identitas & Kontak */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2.5">
                  <h4 className="font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-2">
                    Identitas & Kontak Peserta
                  </h4>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-3">
                    <div className="text-slate-500 dark:text-slate-400">NIK (16 Digit)</div>
                    <div className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100 text-right">
                      {livePreviewCandidate.nik}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">No. HP / WhatsApp</div>
                    <div className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100 text-right">
                      {livePreviewCandidate.phone}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Email</div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 text-right break-all">
                      {livePreviewCandidate.email || '-'}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Sumber Rekrutmen</div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 text-right">
                      {livePreviewCandidate.marketingSource || '-'}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Sponsor (Referal)</div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 text-right">
                      {livePreviewCandidate.sponsorName || 'Belum ditetapkan'}{' '}
                      <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                        ({livePreviewCandidate.sponsorCode || '-'})
                      </span>
                    </div>
                  </div>
                </div>

                {/* Penempatan, HR & Operasional */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2.5">
                  <h4 className="font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-2">
                    Penempatan, Seleksi HR & Operasional
                  </h4>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-3">
                    <div className="text-slate-500 dark:text-slate-400">Negara & Sektor</div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 text-right">
                      {livePreviewCandidate.targetCountry} · {livePreviewCandidate.jobSector}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Tahap Proses</div>
                    <div className="font-semibold text-blue-700 dark:text-blue-400 text-right">
                      {STAGE_LABELS[livePreviewCandidate.stage]}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Skor Seleksi HR</div>
                    <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 text-right">
                      {livePreviewCandidate.hrScore} / 100
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Status MCU</div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 text-right">
                      {MEDICAL_LABELS[livePreviewCandidate.medicalStatus]}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">No. Paspor</div>
                    <div className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100 text-right">
                      {livePreviewCandidate.passportNo || '-'}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Est. Keberangkatan</div>
                    <div className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100 text-right">
                      {livePreviewCandidate.departureDate || '-'}
                    </div>
                  </div>
                </div>

                {/* Validasi Admin & Kepesertaan */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2.5">
                  <h4 className="font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-2">
                    Validasi Admin & Kepesertaan
                  </h4>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-3">
                    <div className="text-slate-500 dark:text-slate-400">Keputusan Admin</div>
                    <div className={`font-semibold text-right ${verColor}`}>
                      {ADMIN_VERIFICATION_LABELS[verStatus]}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Status Kepesertaan</div>
                    <div className={`font-semibold text-right ${memColor}`}>
                      {MEMBERSHIP_STATUS_LABELS[memStatus]}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Cek Hasil MCU</div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 text-right">
                      {livePreviewCandidate.adminMcuChecked ? 'Sudah Dicek' : 'Belum Dicek'}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Validasi Dokumen</div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 text-right">
                      {livePreviewCandidate.adminDocsValidated ? 'Valid' : 'Belum Divalidasi'}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Diverifikasi Oleh</div>
                    <div className="font-medium text-slate-900 dark:text-slate-100 text-right">
                      {livePreviewCandidate.adminVerifiedBy
                        ? `${livePreviewCandidate.adminVerifiedBy}${livePreviewCandidate.adminVerifiedAt ? ` (${livePreviewCandidate.adminVerifiedAt})` : ''}`
                        : '-'}
                    </div>
                  </div>
                  {livePreviewCandidate.adminVerificationNotes && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">Catatan Validasi: </span>
                      {livePreviewCandidate.adminVerificationNotes}
                    </div>
                  )}
                </div>

                {/* Ringkasan Keuangan */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2.5">
                  <h4 className="font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-200 dark:border-slate-800 pb-2">
                    Ringkasan Biaya & Pembayaran
                  </h4>
                  <div className="grid grid-cols-2 gap-y-2 gap-x-3">
                    <div className="text-slate-500 dark:text-slate-400">Biaya Paket</div>
                    <div className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100 text-right">
                      {formatIDR(livePreviewCandidate.packageFee)}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Sudah Dibayar</div>
                    <div className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400 text-right">
                      {formatIDR(livePreviewCandidate.paidAmount)}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">Sisa Tagihan</div>
                    <div className="font-mono-tabular font-semibold text-amber-700 dark:text-amber-400 text-right">
                      {formatIDR(remainingFee)}
                    </div>
                  </div>
                  <div className="pt-1">
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      <span>Progres Pelunasan</span>
                      <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                        {paidPct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all"
                        style={{ width: `${paidPct}%` }}
                      />
                    </div>
                  </div>
                  {livePreviewCandidate.notes && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">Catatan Divisi: </span>
                      {livePreviewCandidate.notes}
                    </div>
                  )}
                </div>
              </div>

              {/* Lampiran Dokumen Hasil Scan */}
              <div className="mt-5 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-semibold text-slate-900 dark:text-slate-100">
                      Lampiran Dokumen Hasil Scan ({livePreviewCandidate.documentsCount ?? 0})
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Pratinjau dokumen pendukung yang terlampir pada profil peserta
                    </p>
                  </div>
                  {canReadDocs && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = livePreviewCandidate;
                        setPreviewCandidate(null);
                        setDocsDrawerCandidate(target);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-medium text-blue-700 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Kelola / Tambah Scan
                    </button>
                  )}
                </div>

                {!canReadDocs ? (
                  <div className="py-4 text-center text-slate-500 dark:text-slate-400">
                    Divisi Anda tidak memiliki akses melihat lampiran dokumen scan peserta.
                  </div>
                ) : docsLoading ? (
                  <div className="py-6 text-center text-slate-500 dark:text-slate-400">
                    Memuat lampiran dokumen peserta...
                  </div>
                ) : docsError ? (
                  <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-2.5 text-red-700 dark:text-red-300">
                    {docsError}
                  </div>
                ) : candidateDocs.length === 0 ? (
                  <div className="py-6 text-center text-slate-500 dark:text-slate-400">
                    Belum ada dokumen hasil scan yang dilampirkan untuk peserta ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {candidateDocs.map((docItem) => (
                      <div
                        key={docItem.id}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-2.5 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {docItem.docType}
                            </span>
                            <span
                              className={`text-[11px] font-medium shrink-0 ${
                                docItem.verified
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {docItem.verified ? 'Valid' : 'Belum Verif'}
                            </span>
                          </div>
                          {docItem.mimeType.startsWith('image/') ? (
                            <img
                              src={docItem.dataUrl}
                              alt={docItem.docType}
                              className="w-full h-28 object-contain rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                            />
                          ) : (
                            <div className="h-28 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-slate-500 p-2">
                              <FileText className="w-6 h-6 mb-1 text-red-500" />
                              <span className="truncate max-w-full text-[11px]">{docItem.fileName}</span>
                            </div>
                          )}
                        </div>
                        <a
                          href={docItem.dataUrl}
                          download={docItem.fileName}
                          className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Download className="w-3 h-3" />
                          Unduh Berkas
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Create / Edit Candidate Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editing ? `Edit Peserta: ${editing.registrationNo}` : 'Registrasi Peserta Baru LPK'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isTerminalLocked && (
              <div className="mt-4 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs text-amber-800 dark:text-amber-300">
                Peserta sudah berstatus akhir ({STAGE_LABELS[editing!.stage]}). Untuk memperbarui Status Kepesertaan LPK (misal Selesai / MD / Nonaktif), gunakan tombol Validasi Admin & Status Kepesertaan pada tabel, atau hubungi Manajer untuk mengubah tahap akhir.
              </div>
            )}

            {formError && (
              <div className="mt-4 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            {webcamNotice && (
              <div className="mt-4 rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                {webcamNotice}
              </div>
            )}

            {!editing && (
              <div className="mt-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {pendingDocs.find((d) => d.docType === 'Foto') ? (
                    <img
                      src={pendingDocs.find((d) => d.docType === 'Foto')!.dataUrl}
                      alt="Pas Foto Peserta"
                      className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 shrink-0">
                      <Camera className="w-5 h-5" />
                    </div>
                  )}
                  <div className="text-xs">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Koneksi Webcam Real-Time (Data & Pas Foto Peserta)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Ambil pas foto langsung atau pindai QR/Barcode data NIK & Sponsor lewat webcam
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setScannerTargetCandidate(null);
                      setScannerMode('webcam');
                      setScannerDefaultDocType('Foto');
                      setScannerOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-3 py-1.5 font-semibold hover:opacity-90 whitespace-nowrap"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Ambil Foto Webcam
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScannerTargetCandidate(null);
                      setScannerMode('webcam');
                      setScannerDefaultDocType('KTP');
                      setScannerOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Scan Data Webcam
                  </button>
                </div>
              </div>
            )}

            <form onSubmit={handleSave} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  No. Registrasi *
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editing}
                  value={form.registrationNo}
                  onChange={(e) => setForm({ ...form, registrationNo: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 disabled:opacity-60 font-mono-tabular"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  maxLength={FIELD_LIMITS.CANDIDATE_NAME_MAX}
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
              </div>

              {/* Mandatory Sponsor Selection + Quick Add */}
              <div className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-semibold text-slate-800 dark:text-slate-200">
                    Sponsor Perekomendasi (Wajib) *
                  </label>
                  {(effectiveIsManager || canEditAdmin) && (
                    <button
                      type="button"
                      onClick={() => setQuickSponsorOpen((v) => !v)}
                      className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-semibold hover:underline"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {quickSponsorOpen ? 'Tutup Form Cepat' : '+ Tambah Sponsor Baru'}
                    </button>
                  )}
                </div>

                <select
                  required
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  value={form.sponsorId}
                  onChange={(e) => setForm({ ...form, sponsorId: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                >
                  <option value="">-- Pilih Sponsor --</option>
                  {sponsors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sponsorCode} — {s.fullName} ({s.category})
                    </option>
                  ))}
                </select>

                {quickSponsorOpen && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                    <input
                      type="text"
                      value={quickSponsorName}
                      onChange={(e) => setQuickSponsorName(e.target.value)}
                      placeholder="Nama Sponsor..."
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={quickSponsorPhone}
                      onChange={(e) => setQuickSponsorPhone(e.target.value)}
                      placeholder="No. HP/WA Sponsor..."
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono-tabular"
                    />
                    <button
                      type="button"
                      disabled={quickSponsorSaving}
                      onClick={handleQuickCreateSponsor}
                      className="rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold px-3 py-1.5 hover:opacity-90 disabled:opacity-50"
                    >
                      {quickSponsorSaving ? 'Menyimpan...' : 'Simpan & Pilih'}
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  NIK (16 Digit) *
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  maxLength={16}
                  value={form.nik}
                  onChange={(e) => setForm({ ...form, nik: e.target.value.replace(/\D/g, '') })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 font-mono-tabular disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  No. Telepon / WhatsApp *
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  maxLength={FIELD_LIMITS.PHONE_MAX}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 font-mono-tabular disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email Peserta
                </label>
                <input
                  type="email"
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  maxLength={FIELD_LIMITS.EMAIL_MAX}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Negara Tujuan Penempatan
                </label>
                <select
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  value={form.targetCountry}
                  onChange={(e) => setForm({ ...form, targetCountry: e.target.value as TargetCountry })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                >
                  {TARGET_COUNTRIES.map((country) => (
                    <option key={country} value={country}>{country}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Sektor Pekerjaan
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  maxLength={80}
                  value={form.jobSector}
                  onChange={(e) => setForm({ ...form, jobSector: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Sumber Pendaftaran (Marketing)
                </label>
                <input
                  type="text"
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  maxLength={60}
                  value={form.marketingSource}
                  onChange={(e) => setForm({ ...form, marketingSource: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tahap Penyaluran
                </label>
                <select
                  value={form.stage}
                  onChange={(e) => setForm({ ...form, stage: e.target.value as CandidateStage })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  {CANDIDATE_STAGES.map((st) => (
                    <option key={st} value={st}>{STAGE_LABELS[st]}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Biaya Paket Penempatan (IDR)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  value={form.packageFee}
                  onChange={(e) => setForm({ ...form, packageFee: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 font-mono-tabular disabled:opacity-60"
                />
              </div>

              {(effectiveIsManager || canEditHR || canEditAdmin || !editing) && (
                <>
                  {(effectiveIsManager || canEditHR || !editing) && (
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Skor Seleksi HR (0–100)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={form.hrScore}
                        onChange={(e) => setForm({ ...form, hrScore: Number(e.target.value) })}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 font-mono-tabular"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Status Medical Check-Up (MCU)
                    </label>
                    <select
                      value={form.medicalStatus}
                      onChange={(e) => setForm({ ...form, medicalStatus: e.target.value as MedicalStatus })}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                    >
                      <option value="belum">Belum MCU</option>
                      <option value="fit">Fit / Lulus</option>
                      <option value="perlu_tindak_lanjut">Perlu Tindak Lanjut</option>
                    </select>
                  </div>
                </>
              )}

              {(effectiveIsManager || canEditOps || !editing) && (
                <>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Nomor Paspor (Operasional)
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={form.passportNo}
                      onChange={(e) => setForm({ ...form, passportNo: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Jadwal Keberangkatan
                    </label>
                    <input
                      type="date"
                      value={form.departureDate}
                      onChange={(e) => setForm({ ...form, departureDate: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100 font-mono-tabular"
                    />
                  </div>
                </>
              )}

              {/* Scan Dokumen Pendukung saat Registrasi */}
              {!editing && (
                <div className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        Scan & Lampiran Dokumen Pendukung (Wajib minimal 1) *
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Lampirkan KTP, KK, Ijazah, atau Paspor melalui Printer/Scanner, Webcam, atau unggah file
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setScannerTargetCandidate(null);
                          setScannerMode('printer');
                          setScannerDefaultDocType('KTP');
                          setScannerOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 px-3 py-1.5 font-semibold text-white whitespace-nowrap"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Printer / Scanner
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setScannerTargetCandidate(null);
                          setScannerMode('webcam');
                          setScannerDefaultDocType('KTP');
                          setScannerOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        Webcam
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setScannerTargetCandidate(null);
                          setScannerMode('upload');
                          setScannerDefaultDocType('KTP');
                          setScannerOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        File
                      </button>
                    </div>
                  </div>

                  {pendingDocs.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {pendingDocs.map((d) => (
                        <div
                          key={d.tempId}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {d.mimeType.startsWith('image/') ? (
                              <img
                                src={d.dataUrl}
                                alt={d.docType}
                                className="w-10 h-10 rounded object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                                <FileText className="w-4 h-4 text-slate-500" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {d.docType}
                              </div>
                              <div className="text-[11px] font-mono-tabular text-slate-500">
                                {Math.round(d.fileSizeBytes / 1024)} KB
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingDocs((prev) => prev.filter((item) => item.tempId !== d.tempId))
                            }
                            className="p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded"
                            title="Hapus lampiran"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Panel Validasi Admin & Status Kepesertaan */}
              {(effectiveIsManager || canEditAdmin || !editing) && (
                <div className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                      <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                      <span>Validasi Admin Pendaftaran & Status Kepesertaan LPK</span>
                    </div>
                    {editing?.adminVerifiedBy && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                        Diverifikasi oleh {editing.adminVerifiedBy} ({editing.adminVerifiedAt || '-'})
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Status Kepesertaan LPK *
                      </label>
                      <select
                        value={form.membershipStatus}
                        onChange={(e) =>
                          setForm({ ...form, membershipStatus: e.target.value as MembershipStatus })
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-slate-100"
                      >
                        {MEMBERSHIP_STATUSES.map((ms) => (
                          <option key={ms} value={ms}>{MEMBERSHIP_STATUS_LABELS[ms]}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Keputusan Verifikasi Pendaftaran
                      </label>
                      <select
                        value={form.adminVerificationStatus}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            adminVerificationStatus: e.target.value as AdminVerificationStatus,
                          })
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-slate-100"
                      >
                        {ADMIN_VERIFICATION_STATUSES.map((vs) => (
                          <option key={vs} value={vs}>{ADMIN_VERIFICATION_LABELS[vs]}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.adminMcuChecked}
                        onChange={(e) => setForm({ ...form, adminMcuChecked: e.target.checked })}
                        className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
                      />
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          Cek Hasil MCU Oleh Admin
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Hasil MCU saat ini: {MEDICAL_LABELS[form.medicalStatus]}
                        </div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.adminDocsValidated}
                        onChange={(e) => setForm({ ...form, adminDocsValidated: e.target.checked })}
                        className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
                      />
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          Validasi Dokumen Manual
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {editing
                            ? `${editing.documentsCount ?? 0} dokumen terlampir`
                            : `${pendingDocs.length} dokumen baru siap diunggah`}
                        </div>
                      </div>
                    </label>
                  </div>

                  {form.adminVerificationStatus === 'lolos' && form.medicalStatus !== 'fit' && (
                    <div className="flex items-center gap-2 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Perhatian: Status MCU peserta masih &quot;{MEDICAL_LABELS[form.medicalStatus]}&quot;. Pastikan hasil pemeriksaan kesehatan sudah layak sebelum meloloskan verifikasi.
                      </span>
                    </div>
                  )}

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Catatan Validasi Admin (Hasil Cek MCU / Dokumen)
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={form.adminVerificationNotes}
                      onChange={(e) => setForm({ ...form, adminVerificationNotes: e.target.value })}
                      placeholder="Contoh: KTP, KK, Ijazah asli sesuai; surat MCU Fit terlampir."
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Catatan Divisi
                </label>
                <textarea
                  rows={2}
                  maxLength={FIELD_LIMITS.NOTES_MAX}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="sm:col-span-2 flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || isTerminalLocked}
                  className="rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 py-2 font-semibold text-white"
                >
                  {saving ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Daftarkan Peserta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dedicated Quick Admin Validation & Membership Status Modal */}
      {validationTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Validasi Admin & Status Kepesertaan
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                  {validationTarget.registrationNo} · {validationTarget.fullName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setValidationTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {valError && (
              <div className="mt-4 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
                {valError}
              </div>
            )}

            <form onSubmit={handleSaveValidation} className="mt-4 space-y-4 text-xs">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    Sponsor: {validationTarget.sponsorName || '-'} ({validationTarget.sponsorCode || '-'})
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Tahap saat ini: {STAGE_LABELS[validationTarget.stage]} · {validationTarget.documentsCount ?? 0} dokumen terlampir
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDocsDrawerCandidate(validationTarget)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-medium text-blue-700 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Cek Berkas
                </button>
              </div>

              <div>
                <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1">
                  Status Kepesertaan LPK *
                </label>
                <select
                  value={valForm.membershipStatus}
                  onChange={(e) =>
                    setValForm({ ...valForm, membershipStatus: e.target.value as MembershipStatus })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  {MEMBERSHIP_STATUSES.map((ms) => (
                    <option key={ms} value={ms}>{MEMBERSHIP_STATUS_LABELS[ms]}</option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Tandai MD (Mengundurkan Diri), Nonaktif, Cuti, atau Selesai sesuai kondisi kepesertaan.
                </p>
              </div>

              {(!effectiveIsManager &&
                (validationTarget.stage === 'berangkat' || validationTarget.stage === 'batal')) ? (
                <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/40 p-3 text-amber-800 dark:text-amber-300">
                  Peserta berstatus tahap akhir ({STAGE_LABELS[validationTarget.stage]}). Anda tetap dapat memperbarui Status Kepesertaan LPK di atas.
                </div>
              ) : (
                <>
                  <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      Checklist Validasi Pendaftaran Admin
                    </div>

                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Hasil Medical Check-Up (MCU)
                      </label>
                      <select
                        value={valForm.medicalStatus}
                        onChange={(e) =>
                          setValForm({ ...valForm, medicalStatus: e.target.value as MedicalStatus })
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                      >
                        <option value="belum">Belum MCU</option>
                        <option value="fit">Fit / Lulus</option>
                        <option value="perlu_tindak_lanjut">Perlu Tindak Lanjut</option>
                      </select>
                    </div>

                    <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={valForm.adminMcuChecked}
                        onChange={(e) =>
                          setValForm({ ...valForm, adminMcuChecked: e.target.checked })
                        }
                        className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
                      />
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          Hasil MCU telah diperiksa & dicocokkan oleh Admin
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Pastikan surat keterangan sehat klinik/lab sesuai ketentuan negara penempatan.
                        </div>
                      </div>
                    </label>

                    <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={valForm.adminDocsValidated}
                        onChange={(e) =>
                          setValForm({ ...valForm, adminDocsValidated: e.target.checked })
                        }
                        className="mt-0.5 rounded border-slate-300 dark:border-slate-600 text-blue-700 focus:ring-blue-600"
                      />
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          Dokumen pendukung divalidasi manual oleh Admin
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          KTP, KK, Ijazah, dan identitas Sponsor telah diperiksa keaslian serta kejelasannya.
                        </div>
                      </div>
                    </label>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                      Keputusan Verifikasi Pendaftaran *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {ADMIN_VERIFICATION_STATUSES.map((vs) => {
                        const selected = valForm.adminVerificationStatus === vs;
                        const activeStyle =
                          vs === 'lolos'
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold'
                            : vs === 'ditolak'
                              ? 'border-red-600 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-semibold'
                              : 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-semibold';
                        return (
                          <button
                            key={vs}
                            type="button"
                            onClick={() =>
                              setValForm({ ...valForm, adminVerificationStatus: vs })
                            }
                            className={`rounded-lg border px-2.5 py-2 text-center transition-colors ${
                              selected
                                ? activeStyle
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                            }`}
                          >
                            {vs === 'menunggu'
                              ? 'Menunggu'
                              : vs === 'lolos'
                                ? 'Lolos Verifikasi'
                                : 'Tidak Lolos'}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Catatan Validasi Admin
                    </label>
                    <textarea
                      rows={2}
                      maxLength={300}
                      value={valForm.adminVerificationNotes}
                      onChange={(e) =>
                        setValForm({ ...valForm, adminVerificationNotes: e.target.value })
                      }
                      placeholder="Tuliskan catatan hasil cek MCU, kelengkapan dokumen, atau alasan penolakan..."
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setValidationTarget(null)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={valSaving}
                  className="rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 px-4 py-2 font-semibold text-white"
                >
                  {valSaving ? 'Menyimpan...' : 'Simpan Validasi & Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Candidate Documents Drawer Modal */}
      {docsDrawerCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Dokumen Peserta: {docsDrawerCandidate.fullName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                  {docsDrawerCandidate.registrationNo} · Sponsor: {docsDrawerCandidate.sponsorName || '-'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(effectiveIsManager || canEditAdmin || canEditHR || canEditOps) && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setScannerTargetCandidate(docsDrawerCandidate);
                        setScannerMode('webcam');
                        setScannerDefaultDocType('Foto');
                        setScannerOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Foto Webcam
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScannerTargetCandidate(docsDrawerCandidate);
                        setScannerMode('printer');
                        setScannerDefaultDocType('KTP');
                        setScannerOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <ScanLine className="w-3.5 h-3.5" />
                      Scan Printer / Dokumen
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setDocsDrawerCandidate(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="mt-4">
              {docsError && (
                <div className="mb-3 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-2.5 text-xs text-red-700 dark:text-red-300">
                  {docsError}
                </div>
              )}
              {docsLoading ? (
                <div className="py-10 text-center text-xs text-slate-500">Memuat berkas scan...</div>
              ) : candidateDocs.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  Belum ada dokumen hasil scan untuk peserta ini. Klik Tambah Scan untuk melampirkan dokumen.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {candidateDocs.map((docItem) => (
                    <div
                      key={docItem.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs mb-2">
                          <span className="font-bold text-slate-900 dark:text-slate-100">{docItem.docType}</span>
                          <span
                            className={`font-medium ${
                              docItem.verified
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {docItem.verified ? 'Terverifikasi' : 'Belum Diverifikasi'}
                          </span>
                        </div>
                        {docItem.mimeType.startsWith('image/') ? (
                          <img
                            src={docItem.dataUrl}
                            alt={docItem.docType}
                            className="w-full h-40 object-contain rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                          />
                        ) : (
                          <div className="h-40 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-xs text-slate-500 p-3">
                            <FileText className="w-8 h-8 mb-1 text-red-500" />
                            <span className="truncate max-w-full">{docItem.fileName}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
                        <a
                          href={docItem.dataUrl}
                          download={docItem.fileName}
                          className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-medium hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Unduh
                        </a>
                        <div className="flex items-center gap-1.5">
                          {(effectiveIsManager || canEditAdmin || canEditHR) && (
                            <button
                              type="button"
                              onClick={() => handleToggleVerifyDoc(docsDrawerCandidate, docItem)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium hover:bg-white dark:hover:bg-slate-900"
                            >
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              {docItem.verified ? 'Batal Verif' : 'Verifikasi'}
                            </button>
                          )}
                          {(effectiveIsManager || canEditAdmin) && (
                            <button
                              type="button"
                              onClick={() => handleDeleteDoc(docsDrawerCandidate, docItem)}
                              className="p-1 rounded-md text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                              title="Hapus dokumen"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Document Scanner, Printer/MFP & Webcam Modal */}
      <DocumentScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        initialMode={scannerMode}
        defaultDocType={scannerDefaultDocType}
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
            setPendingDocs((prev) => [...prev, scanned]);
          }
        }}
      />
    </div>
  );
};

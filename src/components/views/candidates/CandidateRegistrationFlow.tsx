import React, { useRef } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderOpen,
  Loader2,
  Printer,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ADMIN_VERIFICATION_LABELS,
  ADMIN_VERIFICATION_STATUSES,
  CANDIDATE_STAGES,
  FIELD_LIMITS,
  FINAL_MCU_LABELS,
  FINAL_MCU_STATUSES,
  MEDICAL_LABELS,
  MEMBERSHIP_STATUS_LABELS,
  MEMBERSHIP_STATUSES,
  REQUIREMENT_STATUS_LABELS,
  REQUIREMENT_STATUSES,
  STAGE_LABELS,
  TARGET_COUNTRIES,
  type AdminVerificationStatus,
  type Candidate,
  type CandidateDocType,
  type CandidateStage,
  type FinalMcuStatus,
  type MedicalStatus,
  type MembershipStatus,
  type PendingScannedDoc,
  type RequirementCheckStatus,
  type Sponsor,
  type TargetCountry,
} from '../../../types/lpk';
import type { KtpAnalysisResult } from '../../../lib/aiCandidateClient';
import type { ScannerSourceMode } from '../../DocumentScannerModal';

export interface CandidateFormState {
  registrationNo: string;
  fullName: string;
  nik: string;
  phone: string;
  email: string;
  targetCountry: TargetCountry;
  jobSector: string;
  marketingSource: string;
  sponsorId: string;
  membershipStatus: MembershipStatus;
  adminMcuChecked: boolean;
  adminDocsValidated: boolean;
  adminVerificationStatus: AdminVerificationStatus;
  adminVerificationNotes: string;
  bnspStatus: RequirementCheckStatus;
  bnspCertificateNo: string;
  psychoTestStatus: RequirementCheckStatus;
  psychoTestScore: number;
  finalMcuStatus: FinalMcuStatus;
  finalMcuDate: string;
  finalMcuClinic: string;
  stage: CandidateStage;
  hrScore: number;
  medicalStatus: MedicalStatus;
  passportNo: string;
  departureDate: string;
  packageFee: number;
  notes: string;
}

interface CandidateRegistrationFlowProps {
  editing: Candidate | null;
  regStep: 1 | 2 | 3 | 4;
  setRegStep: React.Dispatch<React.SetStateAction<1 | 2 | 3 | 4>>;
  form: CandidateFormState;
  setForm: React.Dispatch<React.SetStateAction<CandidateFormState>>;
  sponsors: Sponsor[];
  pendingDocs: PendingScannedDoc[];
  setPendingDocs: React.Dispatch<React.SetStateAction<PendingScannedDoc[]>>;
  quickSponsorOpen: boolean;
  setQuickSponsorOpen: React.Dispatch<React.SetStateAction<boolean>>;
  quickSponsorName: string;
  setQuickSponsorName: React.Dispatch<React.SetStateAction<string>>;
  quickSponsorPhone: string;
  setQuickSponsorPhone: React.Dispatch<React.SetStateAction<string>>;
  quickSponsorSaving: boolean;
  onQuickCreateSponsor: () => void;
  effectiveIsManager: boolean;
  canEditAdmin: boolean;
  canEditHR: boolean;
  canEditOps: boolean;
  isTerminalLocked: boolean;
  saving: boolean;
  formError: string | null;
  webcamNotice: string | null;
  onOpenScanner: (mode: ScannerSourceMode, defaultDocType: CandidateDocType) => void;
  onOpenKtpScanner: (mode: ScannerSourceMode) => void;
  onUploadKtpForAI: (file: File) => Promise<void>;
  onReapplyKtpResult: () => void;
  onClearKtpResult: () => void;
  ktpAnalyzing: boolean;
  ktpAiError: string | null;
  ktpAiResult: KtpAnalysisResult | null;
  ktpPreviewUrl: string | null;
  ktpAppendDetailsToNotes: boolean;
  setKtpAppendDetailsToNotes: React.Dispatch<React.SetStateAction<boolean>>;
  onOpenExistingDocs?: (c: Candidate) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

const STEPS: Array<{ id: 1 | 2 | 3 | 4; title: string; subtitle: string }> = [
  { id: 1, title: 'Identitas & Sponsor', subtitle: 'Data pribadi & referal' },
  { id: 2, title: 'Penempatan & Biaya', subtitle: 'Negara, HR & paspor' },
  { id: 3, title: 'Scan Dokumen', subtitle: 'KTP, KK, Ijazah & Foto' },
  { id: 4, title: 'Validasi & Syarat', subtitle: 'BNSP, Psiko Test & MCU' },
];

export const CandidateRegistrationFlow: React.FC<CandidateRegistrationFlowProps> = ({
  editing,
  regStep,
  setRegStep,
  form,
  setForm,
  sponsors,
  pendingDocs,
  setPendingDocs,
  quickSponsorOpen,
  setQuickSponsorOpen,
  quickSponsorName,
  setQuickSponsorName,
  quickSponsorPhone,
  setQuickSponsorPhone,
  quickSponsorSaving,
  onQuickCreateSponsor,
  effectiveIsManager,
  canEditAdmin,
  canEditHR,
  canEditOps,
  isTerminalLocked,
  saving,
  formError,
  webcamNotice,
  onOpenScanner,
  onOpenKtpScanner,
  onUploadKtpForAI,
  onReapplyKtpResult,
  onClearKtpResult,
  ktpAnalyzing,
  ktpAiError,
  ktpAiResult,
  ktpPreviewUrl,
  ktpAppendDetailsToNotes,
  setKtpAppendDetailsToNotes,
  onOpenExistingDocs,
  onCancel,
  onSubmit,
}) => {
  const ktpFileInputRef = useRef<HTMLInputElement | null>(null);
  const canEditIdentityFields = !editing || effectiveIsManager || canEditAdmin;

  const goToStep = (next: 1 | 2 | 3 | 4) => {
    setRegStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Top Breadcrumb & Title */}
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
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
              {editing ? `Edit Peserta: ${editing.fullName}` : 'Alur Registrasi Peserta Baru LPK'}
            </h2>
            <p className="text-xs text-graphite-500 dark:text-graphite-400">
              {editing
                ? `No. Registrasi ${editing.registrationNo} · Perbarui tahapan, dokumen, atau validasi`
                : 'Ikuti 4 langkah terstruktur di bawah ini agar data peserta, dokumen scan, dan syarat LPK lengkap'}
            </p>
          </div>
        </div>

        <div className="text-xs font-mono-tabular text-petrol-700 dark:text-petrol-400 font-semibold self-end sm:self-center">
          Langkah {regStep} / 4
        </div>
      </div>

      {/* 4-Step Flow Navigator */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {STEPS.map((step) => {
          const isActive = regStep === step.id;
          const isCompleted = regStep > step.id;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => goToStep(step.id)}
              className={`min-h-[56px] rounded-xl border p-3 text-left transition-colors flex items-start gap-2.5 ${
                isActive
                  ? 'border-petrol-700 bg-petrol-50/80 dark:border-petrol-500 dark:bg-petrol-950/40'
                  : isCompleted
                    ? 'border-emerald-200 dark:border-emerald-900/50 bg-white dark:bg-graphite-900 hover:bg-graphite-50 dark:hover:bg-graphite-800'
                    : 'border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 hover:bg-graphite-50 dark:hover:bg-graphite-800'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-md text-xs font-bold font-mono-tabular flex items-center justify-center shrink-0 mt-0.5 ${
                  isActive
                    ? 'bg-petrol-700 text-white dark:bg-petrol-500'
                    : isCompleted
                      ? 'bg-emerald-600 text-white'
                      : 'bg-graphite-100 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-300'
                }`}
              >
                {isCompleted ? <CheckCircle2 className="w-3.5 h-3.5" /> : step.id}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-graphite-900 dark:text-graphite-100 truncate">
                  {step.title}
                </div>
                <div className="text-[11px] text-graphite-500 dark:text-graphite-400 truncate">
                  {step.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Notices */}
      {isTerminalLocked && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 text-xs text-amber-800 dark:text-amber-300">
          Peserta sudah berstatus akhir ({STAGE_LABELS[editing!.stage]}). Untuk memperbarui Status Kepesertaan LPK (misal Selesai / MD / Nonaktif), gunakan menu Validasi Admin atau hubungi Manajer untuk mengubah tahap akhir.
        </div>
      )}

      {formError && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{formError}</span>
        </div>
      )}

      {webcamNotice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 text-xs text-emerald-700 dark:text-emerald-300">
          {webcamNotice}
        </div>
      )}

      {/* Main Registration Form Page */}
      <form
        onSubmit={onSubmit}
        className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-6 space-y-6 text-xs"
      >
        {/* STEP 1: IDENTITAS & SPONSOR */}
        {regStep === 1 && (
          <div className="space-y-5">
            <div className="border-b border-graphite-200 dark:border-graphite-800 pb-3">
              <h3 className="text-sm font-bold text-graphite-900 dark:text-graphite-100">
                Langkah 1 — Data Identitas Peserta & Sponsor Referal
              </h3>
              <p className="text-[11px] text-graphite-500 dark:text-graphite-400 mt-0.5">
                Isi data identitas resmi sesuai KTP (manual atau otomatis via AI Scan/Foto/Unggah KTP) dan tetapkan Sponsor peserta.
              </p>
            </div>

            {/* AI KTP Auto-Fill Studio */}
            {canEditIdentityFields && (
              <div className="rounded-xl border border-petrol-200 dark:border-petrol-900/60 bg-petrol-50/50 dark:bg-petrol-950/25 p-4 space-y-3">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-petrol-700 dark:bg-petrol-600 text-white flex items-center justify-center shrink-0">
                      <ScanLine className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-bold text-graphite-900 dark:text-graphite-100">
                        Isi Otomatis Form Identitas dari KTP (Bantuan AI)
                      </div>
                      <p className="text-[11px] text-graphite-600 dark:text-graphite-300 mt-0.5">
                        Unggah foto/PDF, pindai dari Printer/Scanner, atau potret KTP peserta. AI akan membaca NIK, Nama Lengkap, dan rincian KTP ke formulir{!editing ? ' sekaligus melampirkan KTP ke Langkah 3' : ''}.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={ktpAnalyzing}
                      onClick={() => onOpenKtpScanner('webcam')}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-50 px-3.5 py-2 font-semibold text-white whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Foto KTP (Kamera)
                    </button>
                    <button
                      type="button"
                      disabled={ktpAnalyzing}
                      onClick={() => onOpenKtpScanner('printer')}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Scan KTP (Scanner)
                    </button>
                    <button
                      type="button"
                      disabled={ktpAnalyzing}
                      onClick={() => ktpFileInputRef.current?.click()}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Unggah KTP
                    </button>
                    <input
                      ref={ktpFileInputRef}
                      type="file"
                      accept="image/*,application/pdf"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) {
                          void onUploadKtpForAI(file);
                        }
                      }}
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-[11px] text-graphite-700 dark:text-graphite-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ktpAppendDetailsToNotes}
                    onChange={(e) => setKtpAppendDetailsToNotes(e.target.checked)}
                    className="rounded border-graphite-300 dark:border-graphite-600 accent-petrol-700"
                  />
                  <span>Sertakan TTL, Jenis Kelamin &amp; Alamat KTP ke Catatan Divisi secara otomatis</span>
                </label>

                {ktpAnalyzing && (
                  <div className="rounded-lg border border-petrol-200 dark:border-petrol-800 bg-white dark:bg-graphite-900 px-3.5 py-2.5 flex items-center gap-2.5 text-petrol-800 dark:text-petrol-300 font-medium">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>AI sedang menganalisa dokumen KTP dan mengisi kolom identitas peserta...</span>
                  </div>
                )}

                {ktpAiError && (
                  <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-red-700 dark:text-red-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{ktpAiError}</span>
                  </div>
                )}

                {ktpAiResult && (
                  <div className="rounded-xl border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-graphite-200 dark:border-graphite-800 pb-2.5">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="font-semibold text-graphite-900 dark:text-graphite-100">
                          Hasil Pembacaan AI KTP
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                            ktpAiResult.confidence === 'tinggi'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : ktpAiResult.confidence === 'sedang'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                                : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                          }`}
                        >
                          Keyakinan {ktpAiResult.confidence}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={onReapplyKtpResult}
                          className="inline-flex items-center gap-1 rounded-md border border-graphite-200 dark:border-graphite-700 px-2.5 py-1 text-[11px] font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Terapkan Ulang
                        </button>
                        <button
                          type="button"
                          onClick={onClearKtpResult}
                          className="p-1 text-graphite-400 hover:text-graphite-700 dark:hover:text-graphite-200"
                          title="Tutup ringkasan KTP AI"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3">
                      {ktpPreviewUrl && (
                        <img
                          src={ktpPreviewUrl}
                          alt="Pratinjau KTP Peserta"
                          className="w-full sm:w-40 h-24 object-cover rounded-lg border border-graphite-200 dark:border-graphite-700 shrink-0"
                        />
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 flex-1 text-[11px]">
                        <div>
                          <span className="text-graphite-500 dark:text-graphite-400">NIK: </span>
                          <span className="font-semibold font-mono-tabular text-graphite-900 dark:text-graphite-100">
                            {ktpAiResult.nik || '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-graphite-500 dark:text-graphite-400">Nama: </span>
                          <span className="font-semibold text-graphite-900 dark:text-graphite-100">
                            {ktpAiResult.fullName || '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-graphite-500 dark:text-graphite-400">TTL: </span>
                          <span className="text-graphite-800 dark:text-graphite-200">
                            {[ktpAiResult.birthPlace, ktpAiResult.birthDate].filter(Boolean).join(', ') || '-'}
                          </span>
                        </div>
                        <div>
                          <span className="text-graphite-500 dark:text-graphite-400">Jenis Kelamin: </span>
                          <span className="text-graphite-800 dark:text-graphite-200">
                            {ktpAiResult.gender || '-'}
                          </span>
                        </div>
                        <div className="sm:col-span-2">
                          <span className="text-graphite-500 dark:text-graphite-400">Alamat KTP: </span>
                          <span className="text-graphite-800 dark:text-graphite-200">
                            {ktpAiResult.address || '-'}
                          </span>
                        </div>
                        {(ktpAiResult.religion || ktpAiResult.maritalStatus || ktpAiResult.occupation) && (
                          <div className="sm:col-span-2 text-graphite-500 dark:text-graphite-400">
                            {[ktpAiResult.religion, ktpAiResult.maritalStatus, ktpAiResult.occupation]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        )}
                      </div>
                    </div>

                    {ktpAiResult.notes && (
                      <div className="text-[11px] text-graphite-600 dark:text-graphite-300 border-t border-graphite-100 dark:border-graphite-800 pt-2">
                        Catatan AI: {ktpAiResult.notes}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {!editing && (
              <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {pendingDocs.find((d) => d.docType === 'Foto') ? (
                    <img
                      src={pendingDocs.find((d) => d.docType === 'Foto')!.dataUrl}
                      alt="Pas Foto Peserta"
                      className="w-12 h-12 rounded-lg object-cover border border-graphite-200 dark:border-graphite-700 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-white dark:bg-graphite-900 border border-graphite-200 dark:border-graphite-700 flex items-center justify-center text-graphite-400 shrink-0">
                      <Camera className="w-5 h-5" />
                    </div>
                  )}
                  <div>
                    <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                      Pas Foto &amp; Scan QR Kartu Peserta (Webcam)
                    </div>
                    <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
                      Ambil pas foto langsung atau pindai QR/Barcode NIK &amp; Sponsor lewat webcam
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenScanner('webcam', 'Foto')}
                    className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg bg-graphite-900 dark:bg-graphite-100 text-white dark:text-graphite-900 px-3 py-2 font-semibold hover:opacity-90 whitespace-nowrap"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Ambil Pas Foto
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenScanner('webcam', 'KTP')}
                    className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5 text-petrol-700 dark:text-petrol-400" />
                    Scan QR Data
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                  No. Registrasi *
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editing}
                  value={form.registrationNo}
                  onChange={(e) => setForm({ ...form, registrationNo: e.target.value })}
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 disabled:opacity-60 font-mono-tabular"
                />
              </div>

              <div>
                <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                  Nama Lengkap (Sesuai KTP) *
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  maxLength={FIELD_LIMITS.CANDIDATE_NAME_MAX}
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Nama lengkap peserta..."
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                  NIK (16 Digit) *
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  maxLength={16}
                  value={form.nik}
                  onChange={(e) => setForm({ ...form, nik: e.target.value.replace(/\D/g, '') })}
                  placeholder="16 digit angka NIK"
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 font-mono-tabular disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                  No. Telepon / WhatsApp *
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  maxLength={FIELD_LIMITS.PHONE_MAX}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="08xxxxxxxxxx"
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 font-mono-tabular disabled:opacity-60"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                  Email Peserta (Opsional)
                </label>
                <input
                  type="email"
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  maxLength={FIELD_LIMITS.EMAIL_MAX}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="peserta@email.com"
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 disabled:opacity-60"
                />
              </div>

              {/* Mandatory Sponsor Selection + Quick Add */}
              <div className="sm:col-span-2 rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-semibold text-graphite-800 dark:text-graphite-200">
                    Sponsor Perekomendasi (Wajib) *
                  </label>
                  {(effectiveIsManager || canEditAdmin) && (
                    <button
                      type="button"
                      onClick={() => setQuickSponsorOpen((v) => !v)}
                      className="inline-flex items-center gap-1 text-petrol-700 dark:text-petrol-400 font-semibold hover:underline"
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
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 text-graphite-900 dark:text-graphite-100 disabled:opacity-60"
                >
                  <option value="">-- Pilih Sponsor --</option>
                  {sponsors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sponsorCode} — {s.fullName} ({s.category})
                    </option>
                  ))}
                </select>

                {quickSponsorOpen && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2.5 border-t border-graphite-200 dark:border-graphite-700">
                    <input
                      type="text"
                      value={quickSponsorName}
                      onChange={(e) => setQuickSponsorName(e.target.value)}
                      placeholder="Nama Sponsor..."
                      className="min-h-[40px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-2.5 py-1.5"
                    />
                    <input
                      type="text"
                      value={quickSponsorPhone}
                      onChange={(e) => setQuickSponsorPhone(e.target.value)}
                      placeholder="No. HP/WA Sponsor..."
                      className="min-h-[40px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-2.5 py-1.5 font-mono-tabular"
                    />
                    <button
                      type="button"
                      disabled={quickSponsorSaving}
                      onClick={onQuickCreateSponsor}
                      className="min-h-[40px] rounded-lg bg-graphite-900 dark:bg-graphite-100 text-white dark:text-graphite-900 font-semibold px-3 py-1.5 hover:opacity-90 disabled:opacity-50"
                    >
                      {quickSponsorSaving ? 'Menyimpan...' : 'Simpan & Pilih'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: PENEMPATAN, BIAYA & TAHAP */}
        {regStep === 2 && (
          <div className="space-y-5">
            <div className="border-b border-graphite-200 dark:border-graphite-800 pb-3">
              <h3 className="text-sm font-bold text-graphite-900 dark:text-graphite-100">
                Langkah 2 — Program Penempatan, Biaya Paket & Tahap Proses
              </h3>
              <p className="text-[11px] text-graphite-500 dark:text-graphite-400 mt-0.5">
                Tentukan negara tujuan, sektor kerja, biaya paket pelatihan, skor HR, serta info paspor/keberangkatan.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                  Negara Tujuan Penempatan
                </label>
                <select
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  value={form.targetCountry}
                  onChange={(e) => setForm({ ...form, targetCountry: e.target.value as TargetCountry })}
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 disabled:opacity-60"
                >
                  {TARGET_COUNTRIES.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                  Sektor Pekerjaan *
                </label>
                <input
                  type="text"
                  required
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  maxLength={80}
                  value={form.jobSector}
                  onChange={(e) => setForm({ ...form, jobSector: e.target.value })}
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                  Sumber Pendaftaran (Marketing)
                </label>
                <input
                  type="text"
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  maxLength={60}
                  value={form.marketingSource}
                  onChange={(e) => setForm({ ...form, marketingSource: e.target.value })}
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                  Tahap Penyaluran
                </label>
                <select
                  value={form.stage}
                  onChange={(e) => setForm({ ...form, stage: e.target.value as CandidateStage })}
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
                >
                  {CANDIDATE_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {STAGE_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                  Biaya Paket Penempatan (IDR)
                </label>
                <input
                  type="number"
                  min={0}
                  disabled={!!editing && !effectiveIsManager && !canEditAdmin}
                  value={form.packageFee}
                  onChange={(e) => setForm({ ...form, packageFee: Number(e.target.value) })}
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 font-mono-tabular disabled:opacity-60"
                />
              </div>

              {(effectiveIsManager || canEditHR || canEditAdmin || !editing) && (
                <div>
                  <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                    Status Medical Check-Up (MCU Awal)
                  </label>
                  <select
                    value={form.medicalStatus}
                    onChange={(e) => setForm({ ...form, medicalStatus: e.target.value as MedicalStatus })}
                    className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
                  >
                    <option value="belum">Belum MCU</option>
                    <option value="fit">Fit / Lulus</option>
                    <option value="perlu_tindak_lanjut">Perlu Tindak Lanjut</option>
                  </select>
                </div>
              )}

              {(effectiveIsManager || canEditHR || !editing) && (
                <div>
                  <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                    Skor Seleksi HR (0–100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.hrScore}
                    onChange={(e) => setForm({ ...form, hrScore: Number(e.target.value) })}
                    className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 font-mono-tabular"
                  />
                </div>
              )}

              {(effectiveIsManager || canEditOps || !editing) && (
                <>
                  <div>
                    <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                      Nomor Paspor (Operasional)
                    </label>
                    <input
                      type="text"
                      maxLength={30}
                      value={form.passportNo}
                      onChange={(e) => setForm({ ...form, passportNo: e.target.value })}
                      className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                      Jadwal Keberangkatan
                    </label>
                    <input
                      type="date"
                      value={form.departureDate}
                      onChange={(e) => setForm({ ...form, departureDate: e.target.value })}
                      className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 font-mono-tabular"
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* STEP 3: SCAN & LAMPIRAN DOKUMEN */}
        {regStep === 3 && (
          <div className="space-y-5">
            <div className="border-b border-graphite-200 dark:border-graphite-800 pb-3">
              <h3 className="text-sm font-bold text-graphite-900 dark:text-graphite-100">
                Langkah 3 — Scan & Lampiran Dokumen Pendukung
              </h3>
              <p className="text-[11px] text-graphite-500 dark:text-graphite-400 mt-0.5">
                {editing
                  ? 'Kelola dokumen hasil scan peserta (KTP, KK, Ijazah, Paspor, atau Pas Foto).'
                  : 'Wajib melampirkan minimal 1 hasil Scan Dokumen pendukung (KTP/KK/Ijazah) saat mendaftar.'}
              </p>
            </div>

            {!editing ? (
              <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                      Tambah Lampiran Scan Dokumen ({pendingDocs.length} terlampir) *
                    </div>
                    <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
                      Pilih sumber perangkat untuk memindai atau mengunggah berkas peserta
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenScanner('printer', 'KTP')}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 px-3.5 py-2 font-semibold text-white whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Printer / Scanner
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenScanner('webcam', 'KTP')}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 whitespace-nowrap"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Webcam
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenScanner('upload', 'KTP')}
                      className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Unggah File
                    </button>
                  </div>
                </div>

                {pendingDocs.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-graphite-300 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-8 text-center text-graphite-500 dark:text-graphite-400">
                    <ScanLine className="w-7 h-7 mx-auto mb-2 text-graphite-400" />
                    <div className="font-medium text-graphite-700 dark:text-graphite-200">
                      Belum ada dokumen hasil scan dilampirkan
                    </div>
                    <div className="text-[11px] mt-1">
                      Klik salah satu tombol di atas untuk memindai KTP, KK, Ijazah, atau Pas Foto peserta.
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {pendingDocs.map((d) => (
                      <div
                        key={d.tempId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-2.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {d.mimeType.startsWith('image/') ? (
                            <img
                              src={d.dataUrl}
                              alt={d.docType}
                              className="w-12 h-12 rounded object-cover border border-graphite-200 dark:border-graphite-700 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded bg-graphite-100 dark:bg-graphite-800 flex items-center justify-center shrink-0">
                              <FileText className="w-5 h-5 text-graphite-500" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-graphite-900 dark:text-graphite-100 truncate">
                              {d.docType}
                            </div>
                            <div className="text-[11px] font-mono-tabular text-graphite-500">
                              {Math.round(d.fileSizeBytes / 1024)} KB · {d.fileName}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingDocs((prev) => prev.filter((item) => item.tempId !== d.tempId))
                          }
                          className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                          title="Hapus lampiran"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                    Dokumen Terlampir Saat Ini: {editing.documentsCount ?? 0} Berkas
                  </div>
                  <p className="text-[11px] text-graphite-500 dark:text-graphite-400 mt-1">
                    Penambahan, verifikasi manual, atau penghapusan berkas hasil scan tersimpan langsung di halaman Kelola Dokumen Peserta.
                  </p>
                </div>
                {onOpenExistingDocs && (
                  <button
                    type="button"
                    onClick={() => onOpenExistingDocs(editing)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 px-4 py-2 font-semibold text-white whitespace-nowrap shrink-0"
                  >
                    <FolderOpen className="w-4 h-4" />
                    Buka Halaman Dokumen Peserta
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 4: VALIDASI ADMIN, SYARAT TAMBAHAN & MCU LENGKAP */}
        {regStep === 4 && (
          <div className="space-y-5">
            <div className="border-b border-graphite-200 dark:border-graphite-800 pb-3">
              <h3 className="text-sm font-bold text-graphite-900 dark:text-graphite-100">
                Langkah 4 — Validasi Admin, Syarat Tambahan & MCU Lengkap
              </h3>
              <p className="text-[11px] text-graphite-500 dark:text-graphite-400 mt-0.5">
                Lengkapi syarat BNSP/Sertifikasi, hasil Psiko Test, validasi pendaftaran Admin, dan MCU Lengkap tahap akhir.
              </p>
            </div>

            {(effectiveIsManager || canEditAdmin || !editing) && (
              <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-graphite-900 dark:text-graphite-100">
                    <ShieldCheck className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />
                    <span>Validasi Admin Pendaftaran & Status Kepesertaan LPK</span>
                  </div>
                  {editing?.adminVerifiedBy && (
                    <span className="text-[11px] text-graphite-500 dark:text-graphite-400 font-mono-tabular">
                      Diverifikasi oleh {editing.adminVerifiedBy} ({editing.adminVerifiedAt || '-'})
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                      Status Kepesertaan LPK *
                    </label>
                    <select
                      value={form.membershipStatus}
                      onChange={(e) =>
                        setForm({ ...form, membershipStatus: e.target.value as MembershipStatus })
                      }
                      className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 text-graphite-900 dark:text-graphite-100"
                    >
                      {MEMBERSHIP_STATUSES.map((ms) => (
                        <option key={ms} value={ms}>
                          {MEMBERSHIP_STATUS_LABELS[ms]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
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
                      className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 text-graphite-900 dark:text-graphite-100"
                    >
                      {ADMIN_VERIFICATION_STATUSES.map((vs) => (
                        <option key={vs} value={vs}>
                          {ADMIN_VERIFICATION_LABELS[vs]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex items-start gap-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.adminMcuChecked}
                      onChange={(e) => setForm({ ...form, adminMcuChecked: e.target.checked })}
                      className="mt-0.5 rounded border-graphite-300 dark:border-graphite-600 text-petrol-700 accent-petrol-700 focus:ring-petrol-600"
                    />
                    <div>
                      <div className="font-medium text-graphite-900 dark:text-graphite-100">
                        Cek Hasil MCU Oleh Admin
                      </div>
                      <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
                        Hasil MCU Awal: {MEDICAL_LABELS[form.medicalStatus]}
                      </div>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.adminDocsValidated}
                      onChange={(e) => setForm({ ...form, adminDocsValidated: e.target.checked })}
                      className="mt-0.5 rounded border-graphite-300 dark:border-graphite-600 text-petrol-700 accent-petrol-700 focus:ring-petrol-600"
                    />
                    <div>
                      <div className="font-medium text-graphite-900 dark:text-graphite-100">
                        Validasi Dokumen Manual
                      </div>
                      <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
                        {editing
                          ? `${editing.documentsCount ?? 0} dokumen terlampir`
                          : `${pendingDocs.length} dokumen baru siap diunggah`}
                      </div>
                    </div>
                  </label>
                </div>

                {/* Syarat Tambahan: BNSP & Psiko Test */}
                <div className="pt-2 border-t border-graphite-200 dark:border-graphite-800 space-y-3">
                  <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                    Syarat Tambahan Pendaftaran (BNSP / Sertifikasi & Psiko Test)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-3 space-y-2">
                      <label className="block font-medium text-graphite-800 dark:text-graphite-200">
                        Sertifikasi BNSP / Keahlian
                      </label>
                      <select
                        value={form.bnspStatus}
                        onChange={(e) =>
                          setForm({ ...form, bnspStatus: e.target.value as RequirementCheckStatus })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-2.5 py-1.5 text-graphite-900 dark:text-graphite-100"
                      >
                        {REQUIREMENT_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {REQUIREMENT_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        maxLength={80}
                        value={form.bnspCertificateNo}
                        onChange={(e) => setForm({ ...form, bnspCertificateNo: e.target.value })}
                        placeholder="No. / Bidang Sertifikat BNSP (opsional)"
                        className="w-full min-h-[38px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-2.5 py-1.5 text-graphite-900 dark:text-graphite-100"
                      />
                    </div>

                    <div className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 p-3 space-y-2">
                      <label className="block font-medium text-graphite-800 dark:text-graphite-200">
                        Hasil Psiko Test
                      </label>
                      <select
                        value={form.psychoTestStatus}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            psychoTestStatus: e.target.value as RequirementCheckStatus,
                          })
                        }
                        className="w-full min-h-[38px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-2.5 py-1.5 text-graphite-900 dark:text-graphite-100"
                      >
                        {REQUIREMENT_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {REQUIREMENT_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-graphite-500 dark:text-graphite-400 shrink-0">
                          Skor (0–100):
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={form.psychoTestScore}
                          onChange={(e) =>
                            setForm({ ...form, psychoTestScore: Number(e.target.value) })
                          }
                          className="w-full min-h-[38px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-2.5 py-1.5 text-graphite-900 dark:text-graphite-100 font-mono-tabular"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {form.adminVerificationStatus === 'lolos' && form.medicalStatus !== 'fit' && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Perhatian: Status MCU Awal peserta masih &quot;{MEDICAL_LABELS[form.medicalStatus]}&quot;. Pastikan hasil pemeriksaan kesehatan sudah layak sebelum meloloskan verifikasi.
                    </span>
                  </div>
                )}

                <div>
                  <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                    Catatan Validasi Admin
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={form.adminVerificationNotes}
                    onChange={(e) => setForm({ ...form, adminVerificationNotes: e.target.value })}
                    placeholder="Contoh: KTP, KK, Sertifikat BNSP & Psiko Test sesuai; MCU Fit terlampir."
                    className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 text-graphite-900 dark:text-graphite-100"
                  />
                </div>
              </div>
            )}

            {/* Validasi Tahap Akhir: MCU Lengkap */}
            {(effectiveIsManager || canEditOps || canEditHR || canEditAdmin || !editing) && (
              <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-graphite-900 dark:text-graphite-100">
                    <ClipboardCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    <span>Validasi Tahap Akhir — MCU Lengkap (Pra-Keberangkatan)</span>
                  </div>
                  <span className="text-[11px] text-graphite-500 dark:text-graphite-400">
                    Wajib &quot;Fit Lengkap&quot; untuk tahap Berangkat
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                      Status MCU Lengkap
                    </label>
                    <select
                      value={form.finalMcuStatus}
                      onChange={(e) =>
                        setForm({ ...form, finalMcuStatus: e.target.value as FinalMcuStatus })
                      }
                      className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 text-graphite-900 dark:text-graphite-100"
                    >
                      {FINAL_MCU_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {FINAL_MCU_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                      Tanggal MCU Lengkap
                    </label>
                    <input
                      type="date"
                      value={form.finalMcuDate}
                      onChange={(e) => setForm({ ...form, finalMcuDate: e.target.value })}
                      className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 text-graphite-900 dark:text-graphite-100 font-mono-tabular"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                      Klinik / RS Rujukan MCU
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={form.finalMcuClinic}
                      onChange={(e) => setForm({ ...form, finalMcuClinic: e.target.value })}
                      placeholder="Nama klinik / rumah sakit..."
                      className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-2 text-graphite-900 dark:text-graphite-100"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                Catatan Divisi
              </label>
              <textarea
                rows={3}
                maxLength={FIELD_LIMITS.NOTES_MAX}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Catatan tambahan terkait proses pelatihan atau penempatan..."
                className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
              />
            </div>
          </div>
        )}

        {/* Step Navigation & Action Footer */}
        <div className="pt-4 border-t border-graphite-200 dark:border-graphite-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {regStep > 1 ? (
              <button
                type="button"
                onClick={() => goToStep((regStep - 1) as 1 | 2 | 3 | 4)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-4 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
              >
                <ArrowLeft className="w-4 h-4" />
                Langkah Sebelumnya
              </button>
            ) : (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[44px] rounded-lg border border-graphite-200 dark:border-graphite-700 px-4 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
              >
                Batal
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {editing && (
              <button
                type="submit"
                disabled={saving || isTerminalLocked}
                className="min-h-[44px] rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 py-2 font-semibold text-white"
              >
                {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            )}

            {regStep < 4 ? (
              <button
                type="button"
                onClick={() => goToStep((regStep + 1) as 1 | 2 | 3 | 4)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 px-5 py-2 font-semibold text-white"
              >
                Lanjut ke Langkah {regStep + 1}
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              !editing && (
                <button
                  type="submit"
                  disabled={saving || isTerminalLocked}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-50 px-5 py-2 font-semibold text-white"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? 'Menyimpan...' : 'Daftarkan Peserta'}
                </button>
              )
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

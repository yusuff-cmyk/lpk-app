import React from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  FileText,
  FolderOpen,
  ScanLine,
  Trash2,
} from 'lucide-react';
import { formatIDR } from '../../../lib/formatters';
import {
  ADMIN_VERIFICATION_LABELS,
  ADMIN_VERIFICATION_STATUSES,
  FINAL_MCU_LABELS,
  FINAL_MCU_STATUSES,
  MEDICAL_LABELS,
  MEMBERSHIP_STATUS_LABELS,
  MEMBERSHIP_STATUSES,
  REQUIREMENT_STATUS_LABELS,
  REQUIREMENT_STATUSES,
  STAGE_LABELS,
  type AdminVerificationStatus,
  type Candidate,
  type CandidateDocType,
  type CandidateDocument,
  type FinalMcuStatus,
  type MedicalStatus,
  type MembershipStatus,
  type RequirementCheckStatus,
  type Sponsor,
} from '../../../types/lpk';
import type { ScannerSourceMode } from '../../DocumentScannerModal';

/* ---------------- 1. Full Candidate Preview Page ---------------- */
interface CandidatePreviewPageProps {
  candidate: Candidate;
  candidateDocs: CandidateDocument[];
  docsLoading: boolean;
  docsError: string | null;
  canReadDocs: boolean;
  canValidate: boolean;
  canEdit: boolean;
  onBack: () => void;
  onOpenValidation: (c: Candidate) => void;
  onOpenEdit: (c: Candidate) => void;
  onOpenDocs: (c: Candidate) => void;
}

export const CandidatePreviewPage: React.FC<CandidatePreviewPageProps> = ({
  candidate,
  candidateDocs,
  docsLoading,
  docsError,
  canReadDocs,
  canValidate,
  canEdit,
  onBack,
  onOpenValidation,
  onOpenEdit,
  onOpenDocs,
}) => {
  const memStatus: MembershipStatus = candidate.membershipStatus || 'aktif';
  const verStatus: AdminVerificationStatus = candidate.adminVerificationStatus || 'menunggu';
  const remainingFee = Math.max(0, candidate.packageFee - candidate.paidAmount);
  const paidPct =
    candidate.packageFee > 0
      ? Math.min(100, Math.round((candidate.paidAmount / candidate.packageFee) * 100))
      : 0;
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
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs font-semibold text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-700 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Kembali
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono-tabular font-semibold text-petrol-700 dark:text-petrol-400">
                {candidate.registrationNo}
              </span>
              <span className="text-graphite-400">·</span>
              <span className={`font-semibold ${memColor}`}>
                {MEMBERSHIP_STATUS_LABELS[memStatus]}
              </span>
              <span className="text-graphite-400">·</span>
              <span className="font-medium text-graphite-600 dark:text-graphite-300">
                {STAGE_LABELS[candidate.stage]}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-graphite-900 dark:text-graphite-100 text-balance">
              {candidate.fullName}
            </h2>
            <p className="text-xs text-graphite-500 dark:text-graphite-400">
              Penempatan {candidate.targetCountry} — Sektor {candidate.jobSector}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canValidate && (
            <button
              type="button"
              onClick={() => onOpenValidation(candidate)}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg border border-petrol-200 dark:border-petrol-900/50 px-3 py-2 text-xs font-medium text-petrol-700 dark:text-petrol-400 hover:bg-petrol-50 dark:hover:bg-petrol-950/40"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              Validasi Admin
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => onOpenEdit(candidate)}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit Data Peserta
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5 space-y-2.5">
          <h3 className="font-semibold text-graphite-900 dark:text-graphite-100 border-b border-graphite-200 dark:border-graphite-800 pb-2">
            Identitas & Kontak Peserta
          </h3>
          <div className="grid grid-cols-2 gap-y-2 gap-x-3">
            <div className="text-graphite-500 dark:text-graphite-400">NIK (16 Digit)</div>
            <div className="font-mono-tabular font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {candidate.nik}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">No. HP / WhatsApp</div>
            <div className="font-mono-tabular font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {candidate.phone}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Email</div>
            <div className="font-medium text-graphite-900 dark:text-graphite-100 text-right break-all">
              {candidate.email || '-'}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Sumber Rekrutmen</div>
            <div className="font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {candidate.marketingSource || '-'}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Sponsor (Referal)</div>
            <div className="font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {candidate.sponsorName || 'Belum ditetapkan'}{' '}
              <span className="font-mono-tabular text-graphite-500 dark:text-graphite-400">
                ({candidate.sponsorCode || '-'})
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5 space-y-2.5">
          <h3 className="font-semibold text-graphite-900 dark:text-graphite-100 border-b border-graphite-200 dark:border-graphite-800 pb-2">
            Penempatan, Seleksi HR & Operasional
          </h3>
          <div className="grid grid-cols-2 gap-y-2 gap-x-3">
            <div className="text-graphite-500 dark:text-graphite-400">Negara & Sektor</div>
            <div className="font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {candidate.targetCountry} · {candidate.jobSector}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Tahap Proses</div>
            <div className="font-semibold text-petrol-700 dark:text-petrol-400 text-right">
              {STAGE_LABELS[candidate.stage]}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Skor Seleksi HR</div>
            <div className="font-mono-tabular font-semibold text-graphite-900 dark:text-graphite-100 text-right">
              {candidate.hrScore} / 100
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Status MCU Awal</div>
            <div className="font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {MEDICAL_LABELS[candidate.medicalStatus]}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">No. Paspor</div>
            <div className="font-mono-tabular font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {candidate.passportNo || '-'}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Est. Keberangkatan</div>
            <div className="font-mono-tabular font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {candidate.departureDate || '-'}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5 space-y-2.5">
          <h3 className="font-semibold text-graphite-900 dark:text-graphite-100 border-b border-graphite-200 dark:border-graphite-800 pb-2">
            Validasi, Syarat Tambahan & MCU Lengkap
          </h3>
          <div className="grid grid-cols-2 gap-y-2 gap-x-3">
            <div className="text-graphite-500 dark:text-graphite-400">Keputusan Admin</div>
            <div className={`font-semibold text-right ${verColor}`}>
              {ADMIN_VERIFICATION_LABELS[verStatus]}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Status Kepesertaan</div>
            <div className={`font-semibold text-right ${memColor}`}>
              {MEMBERSHIP_STATUS_LABELS[memStatus]}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Cek MCU Awal & Dokumen</div>
            <div className="font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {candidate.adminMcuChecked ? 'MCU Dicek' : 'MCU Belum'} ·{' '}
              {candidate.adminDocsValidated ? 'Dok Valid' : 'Dok Belum'}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Sertifikasi BNSP</div>
            <div className="font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {REQUIREMENT_STATUS_LABELS[candidate.bnspStatus || 'belum']}
              {candidate.bnspCertificateNo ? ` (${candidate.bnspCertificateNo})` : ''}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Psiko Test</div>
            <div className="font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {REQUIREMENT_STATUS_LABELS[candidate.psychoTestStatus || 'belum']}
              {typeof candidate.psychoTestScore === 'number' && candidate.psychoTestScore > 0
                ? ` · Skor ${candidate.psychoTestScore}`
                : ''}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">MCU Lengkap (Tahap Akhir)</div>
            <div className="font-semibold text-graphite-900 dark:text-graphite-100 text-right">
              {FINAL_MCU_LABELS[candidate.finalMcuStatus || 'belum']}
            </div>
            {(candidate.finalMcuDate || candidate.finalMcuClinic) && (
              <>
                <div className="text-graphite-500 dark:text-graphite-400">Tgl & Klinik MCU Lengkap</div>
                <div className="font-medium text-graphite-900 dark:text-graphite-100 text-right">
                  {candidate.finalMcuDate || '-'} · {candidate.finalMcuClinic || '-'}
                </div>
              </>
            )}
            <div className="text-graphite-500 dark:text-graphite-400">Diverifikasi Oleh</div>
            <div className="font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {candidate.adminVerifiedBy
                ? `${candidate.adminVerifiedBy}${candidate.adminVerifiedAt ? ` (${candidate.adminVerifiedAt})` : ''}`
                : '-'}
            </div>
          </div>
          {candidate.adminVerificationNotes && (
            <div className="pt-2 border-t border-graphite-200 dark:border-graphite-800 text-[11px] text-graphite-600 dark:text-graphite-300">
              <span className="font-semibold">Catatan Validasi: </span>
              {candidate.adminVerificationNotes}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5 space-y-2.5">
          <h3 className="font-semibold text-graphite-900 dark:text-graphite-100 border-b border-graphite-200 dark:border-graphite-800 pb-2">
            Ringkasan Biaya & Pembayaran
          </h3>
          <div className="grid grid-cols-2 gap-y-2 gap-x-3">
            <div className="text-graphite-500 dark:text-graphite-400">Biaya Paket</div>
            <div className="font-mono-tabular font-medium text-graphite-900 dark:text-graphite-100 text-right">
              {formatIDR(candidate.packageFee)}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Sudah Dibayar</div>
            <div className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400 text-right">
              {formatIDR(candidate.paidAmount)}
            </div>
            <div className="text-graphite-500 dark:text-graphite-400">Sisa Tagihan</div>
            <div className="font-mono-tabular font-semibold text-amber-700 dark:text-amber-400 text-right">
              {formatIDR(remainingFee)}
            </div>
          </div>
          <div className="pt-1">
            <div className="flex items-center justify-between text-[11px] text-graphite-500 dark:text-graphite-400 mb-1">
              <span>Progres Pelunasan</span>
              <span className="font-mono-tabular font-semibold text-graphite-800 dark:text-graphite-200">
                {paidPct}%
              </span>
            </div>
            <div className="h-2 rounded-sm bg-graphite-200 dark:bg-graphite-700 overflow-hidden">
              <div
                className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all"
                style={{ width: `${paidPct}%` }}
              />
            </div>
          </div>
          {candidate.notes && (
            <div className="pt-2 border-t border-graphite-200 dark:border-graphite-800 text-[11px] text-graphite-600 dark:text-graphite-300">
              <span className="font-semibold">Catatan Divisi: </span>
              {candidate.notes}
            </div>
          )}
        </div>
      </div>

      {/* Lampiran Dokumen */}
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-graphite-900 dark:text-graphite-100">
              Lampiran Dokumen Hasil Scan ({candidate.documentsCount ?? 0})
            </h3>
            <p className="text-[11px] text-graphite-500 dark:text-graphite-400">
              Pratinjau dokumen pendukung yang terlampir pada profil peserta
            </p>
          </div>
          {canReadDocs && (
            <button
              type="button"
              onClick={() => onOpenDocs(candidate)}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 font-medium text-petrol-700 dark:text-petrol-400 hover:bg-graphite-100 dark:hover:bg-graphite-800"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Kelola / Tambah Scan
            </button>
          )}
        </div>

        {!canReadDocs ? (
          <div className="py-4 text-center text-graphite-500 dark:text-graphite-400">
            Divisi Anda tidak memiliki akses melihat lampiran dokumen scan peserta.
          </div>
        ) : docsLoading ? (
          <div className="py-6 text-center text-graphite-500 dark:text-graphite-400">
            Memuat lampiran dokumen peserta...
          </div>
        ) : docsError ? (
          <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-2.5 text-red-700 dark:text-red-300">
            {docsError}
          </div>
        ) : candidateDocs.length === 0 ? (
          <div className="py-6 text-center text-graphite-500 dark:text-graphite-400">
            Belum ada dokumen hasil scan yang dilampirkan untuk peserta ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {candidateDocs.map((docItem) => (
              <div
                key={docItem.id}
                className="rounded-lg border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-3 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-semibold text-graphite-900 dark:text-graphite-100 truncate">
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
                      className="w-full h-36 object-contain rounded bg-white dark:bg-graphite-950 border border-graphite-200 dark:border-graphite-800"
                    />
                  ) : (
                    <div className="h-36 rounded bg-white dark:bg-graphite-950 border border-graphite-200 dark:border-graphite-800 flex flex-col items-center justify-center text-graphite-500 p-2">
                      <FileText className="w-6 h-6 mb-1 text-red-500" />
                      <span className="truncate max-w-full text-[11px]">{docItem.fileName}</span>
                    </div>
                  )}
                </div>
                <a
                  href={docItem.dataUrl}
                  download={docItem.fileName}
                  className="inline-flex items-center justify-center gap-1 rounded-md border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-2 py-1.5 text-[11px] font-medium text-petrol-700 dark:text-petrol-400 hover:bg-graphite-100 dark:hover:bg-graphite-800"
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
  );
};

/* ---------------- 2. Quick Admin Validation Page ---------------- */
export interface ValidationFormState {
  sponsorId: string;
  membershipStatus: MembershipStatus;
  medicalStatus: MedicalStatus;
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
}

interface CandidateValidationPageProps {
  target: Candidate;
  sponsors: Sponsor[];
  valForm: ValidationFormState;
  setValForm: React.Dispatch<React.SetStateAction<ValidationFormState>>;
  effectiveIsManager: boolean;
  valSaving: boolean;
  valError: string | null;
  onOpenDocs: (c: Candidate) => void;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const CandidateValidationPage: React.FC<CandidateValidationPageProps> = ({
  target,
  sponsors,
  valForm,
  setValForm,
  effectiveIsManager,
  valSaving,
  valError,
  onOpenDocs,
  onCancel,
  onSubmit,
}) => {
  const isTerminal =
    !effectiveIsManager && (target.stage === 'berangkat' || target.stage === 'batal');
  const hasValidSponsor = Boolean(target.sponsorId && sponsors.some((s) => s.id === target.sponsorId));
  const selectedSponsor = sponsors.find((s) => s.id === valForm.sponsorId);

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
            Validasi Admin, Syarat & Status Kepesertaan
          </h2>
          <p className="text-xs text-graphite-500 dark:text-graphite-400 font-mono-tabular">
            {target.registrationNo} · {target.fullName}
          </p>
        </div>
      </div>

      {valError && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs text-red-700 dark:text-red-300">
          {valError}
        </div>
      )}

      <form
        onSubmit={onSubmit}
        className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-6 space-y-5 text-xs"
      >
        <div className="rounded-lg border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-graphite-800 dark:text-graphite-200">
                Sponsor:{' '}
                {selectedSponsor
                  ? `${selectedSponsor.fullName} (${selectedSponsor.sponsorCode})`
                  : target.sponsorName
                    ? `${target.sponsorName} (${target.sponsorCode || '-'})`
                    : 'Belum ditautkan (akan dilengkapi otomatis)'}
              </div>
              <div className="text-[11px] text-graphite-500 dark:text-graphite-400 mt-0.5">
                Tahap saat ini: {STAGE_LABELS[target.stage]} · {target.documentsCount ?? 0} dokumen terlampir
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenDocs(target)}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-1.5 font-medium text-petrol-700 dark:text-petrol-400 hover:bg-graphite-100 dark:hover:bg-graphite-800 shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Cek Berkas Peserta
            </button>
          </div>

          {!hasValidSponsor && !isTerminal && (
            <div className="pt-2.5 border-t border-graphite-200 dark:border-graphite-700 space-y-1.5">
              <label className="block font-medium text-amber-800 dark:text-amber-300">
                Tautkan Sponsor Peserta (Data lama belum memiliki Sponsor) *
              </label>
              {sponsors.length > 0 ? (
                <select
                  value={valForm.sponsorId}
                  onChange={(e) => setValForm({ ...valForm, sponsorId: e.target.value })}
                  className="w-full min-h-[40px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-1.5 text-graphite-900 dark:text-graphite-100"
                >
                  {sponsors.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.sponsorCode} — {s.fullName} ({s.category})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="text-[11px] text-graphite-600 dark:text-graphite-300">
                  Belum ada data Sponsor terdaftar; sistem akan menautkan otomatis ke Sponsor default{' '}
                  <strong>SPN-000 — Internal LPK NusaGlobal</strong> saat Anda menyimpan validasi.
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <label className="block font-semibold text-graphite-800 dark:text-graphite-200 mb-1">
            Status Kepesertaan LPK *
          </label>
          <select
            value={valForm.membershipStatus}
            onChange={(e) =>
              setValForm({ ...valForm, membershipStatus: e.target.value as MembershipStatus })
            }
            className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
          >
            {MEMBERSHIP_STATUSES.map((ms) => (
              <option key={ms} value={ms}>
                {MEMBERSHIP_STATUS_LABELS[ms]}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-graphite-500 dark:text-graphite-400">
            Tandai MD (Mengundurkan Diri), Nonaktif, Cuti, atau Selesai sesuai kondisi kepesertaan.
          </p>
        </div>

        {isTerminal ? (
          <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/40 p-3 text-amber-800 dark:text-amber-300">
            Peserta berstatus tahap akhir ({STAGE_LABELS[target.stage]}). Anda tetap dapat memperbarui Status Kepesertaan LPK di atas.
          </div>
        ) : (
          <>
            <div className="space-y-3 pt-2 border-t border-graphite-200 dark:border-graphite-800">
              <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                Checklist Validasi Pendaftaran Admin
              </div>

              <div>
                <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                  Hasil Medical Check-Up (MCU Awal)
                </label>
                <select
                  value={valForm.medicalStatus}
                  onChange={(e) =>
                    setValForm({ ...valForm, medicalStatus: e.target.value as MedicalStatus })
                  }
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
                >
                  <option value="belum">Belum MCU</option>
                  <option value="fit">Fit / Lulus</option>
                  <option value="perlu_tindak_lanjut">Perlu Tindak Lanjut</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-start gap-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800/50 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={valForm.adminMcuChecked}
                    onChange={(e) => setValForm({ ...valForm, adminMcuChecked: e.target.checked })}
                    className="mt-0.5 rounded border-graphite-300 dark:border-graphite-600 text-petrol-700 accent-petrol-700 focus:ring-petrol-600"
                  />
                  <div>
                    <div className="font-medium text-graphite-900 dark:text-graphite-100">
                      Hasil MCU diperiksa & dicocokkan Admin
                    </div>
                    <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
                      Surat keterangan sehat klinik sesuai ketentuan negara tujuan.
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800/50 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={valForm.adminDocsValidated}
                    onChange={(e) =>
                      setValForm({ ...valForm, adminDocsValidated: e.target.checked })
                    }
                    className="mt-0.5 rounded border-graphite-300 dark:border-graphite-600 text-petrol-700 accent-petrol-700 focus:ring-petrol-600"
                  />
                  <div>
                    <div className="font-medium text-graphite-900 dark:text-graphite-100">
                      Dokumen pendukung divalidasi manual
                    </div>
                    <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
                      KTP, KK, Ijazah, dan identitas Sponsor telah diperiksa keasliannya.
                    </div>
                  </div>
                </label>
              </div>
            </div>

            {/* Syarat Tambahan */}
            <div className="space-y-3 pt-2 border-t border-graphite-200 dark:border-graphite-800">
              <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                Syarat Tambahan (BNSP / Sertifikasi & Psiko Test)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                    Sertifikasi BNSP / Keahlian
                  </label>
                  <select
                    value={valForm.bnspStatus}
                    onChange={(e) =>
                      setValForm({ ...valForm, bnspStatus: e.target.value as RequirementCheckStatus })
                    }
                    className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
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
                    value={valForm.bnspCertificateNo}
                    onChange={(e) => setValForm({ ...valForm, bnspCertificateNo: e.target.value })}
                    placeholder="No. / Bidang Sertifikat BNSP"
                    className="mt-2 w-full min-h-[40px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
                  />
                </div>

                <div>
                  <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                    Status Psiko Test
                  </label>
                  <select
                    value={valForm.psychoTestStatus}
                    onChange={(e) =>
                      setValForm({
                        ...valForm,
                        psychoTestStatus: e.target.value as RequirementCheckStatus,
                      })
                    }
                    className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
                  >
                    {REQUIREMENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {REQUIREMENT_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={valForm.psychoTestScore}
                    onChange={(e) =>
                      setValForm({ ...valForm, psychoTestScore: Number(e.target.value) })
                    }
                    placeholder="Skor Psiko Test (0-100)"
                    className="mt-2 w-full min-h-[40px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 font-mono-tabular"
                  />
                </div>
              </div>
            </div>

            {/* MCU Lengkap Tahap Akhir */}
            <div className="space-y-3 pt-2 border-t border-graphite-200 dark:border-graphite-800">
              <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                Validasi Tahap Akhir: MCU Lengkap
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select
                  value={valForm.finalMcuStatus}
                  onChange={(e) =>
                    setValForm({ ...valForm, finalMcuStatus: e.target.value as FinalMcuStatus })
                  }
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
                >
                  {FINAL_MCU_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {FINAL_MCU_LABELS[st]}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={valForm.finalMcuDate}
                  onChange={(e) => setValForm({ ...valForm, finalMcuDate: e.target.value })}
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100 font-mono-tabular"
                />
                <input
                  type="text"
                  maxLength={100}
                  value={valForm.finalMcuClinic}
                  onChange={(e) => setValForm({ ...valForm, finalMcuClinic: e.target.value })}
                  placeholder="Nama Klinik / RS Rujukan"
                  className="w-full min-h-[42px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-graphite-800 dark:text-graphite-200 mb-1.5">
                Keputusan Verifikasi Pendaftaran *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {ADMIN_VERIFICATION_STATUSES.map((vs) => {
                  const selected = valForm.adminVerificationStatus === vs;
                  const activeStyle =
                    vs === 'lolos'
                      ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold'
                      : vs === 'ditolak'
                        ? 'border-red-600 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 font-semibold'
                        : 'border-petrol-700 bg-petrol-50 dark:bg-petrol-950/40 text-petrol-700 dark:text-petrol-300 font-semibold';
                  return (
                    <button
                      key={vs}
                      type="button"
                      onClick={() => setValForm({ ...valForm, adminVerificationStatus: vs })}
                      className={`min-h-[44px] rounded-lg border px-3 py-2 text-center transition-colors ${
                        selected
                          ? activeStyle
                          : 'border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 text-graphite-600 dark:text-graphite-300 hover:bg-graphite-50 dark:hover:bg-graphite-800'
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
              <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
                Catatan Validasi Admin
              </label>
              <textarea
                rows={3}
                maxLength={300}
                value={valForm.adminVerificationNotes}
                onChange={(e) =>
                  setValForm({ ...valForm, adminVerificationNotes: e.target.value })
                }
                placeholder="Tuliskan catatan hasil cek MCU, kelengkapan dokumen, atau alasan penolakan..."
                className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
              />
            </div>
          </>
        )}

        <div className="flex items-center justify-end gap-2 pt-4 border-t border-graphite-200 dark:border-graphite-800">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-lg border border-graphite-200 dark:border-graphite-700 px-4 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={valSaving}
            className="min-h-[44px] rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-50 px-5 py-2 font-semibold text-white"
          >
            {valSaving ? 'Menyimpan...' : 'Simpan Validasi & Status'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ---------------- 3. Candidate Documents Page ---------------- */
interface CandidateDocumentsPageProps {
  candidate: Candidate;
  candidateDocs: CandidateDocument[];
  docsLoading: boolean;
  docsError: string | null;
  canUpload: boolean;
  canVerify: boolean;
  canDelete: boolean;
  onOpenScanner: (mode: ScannerSourceMode, docType: CandidateDocType) => void;
  onToggleVerifyDoc: (c: Candidate, docItem: CandidateDocument) => void;
  onDeleteDoc: (c: Candidate, docItem: CandidateDocument) => void;
  onBack: () => void;
}

export const CandidateDocumentsPage: React.FC<CandidateDocumentsPageProps> = ({
  candidate,
  candidateDocs,
  docsLoading,
  docsError,
  canUpload,
  canVerify,
  canDelete,
  onOpenScanner,
  onToggleVerifyDoc,
  onDeleteDoc,
  onBack,
}) => {
  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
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
              Dokumen Peserta: {candidate.fullName}
            </h2>
            <p className="text-xs text-graphite-500 dark:text-graphite-400 font-mono-tabular">
              {candidate.registrationNo} · Sponsor: {candidate.sponsorName || '-'}
            </p>
          </div>
        </div>

        {canUpload && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenScanner('webcam', 'Foto')}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
            >
              <Camera className="w-3.5 h-3.5" />
              Foto Webcam
            </button>
            <button
              type="button"
              onClick={() => onOpenScanner('printer', 'KTP')}
              className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 px-3.5 py-2 text-xs font-semibold text-white"
            >
              <ScanLine className="w-3.5 h-3.5" />
              Scan Printer / Dokumen
            </button>
          </div>
        )}
      </div>

      {docsError && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-3.5 text-xs text-red-700 dark:text-red-300">
          {docsError}
        </div>
      )}

      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 sm:p-6">
        {docsLoading ? (
          <div className="py-12 text-center text-xs text-graphite-500">Memuat berkas scan...</div>
        ) : candidateDocs.length === 0 ? (
          <div className="py-12 text-center text-xs text-graphite-500 dark:text-graphite-400">
            Belum ada dokumen hasil scan untuk peserta ini. Klik Scan Printer / Dokumen di atas untuk melampirkan berkas.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {candidateDocs.map((docItem) => (
              <div
                key={docItem.id}
                className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-3 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between text-xs mb-2">
                    <span className="font-bold text-graphite-900 dark:text-graphite-100">
                      {docItem.docType}
                    </span>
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
                      className="w-full h-44 object-contain rounded-lg bg-white dark:bg-graphite-950 border border-graphite-200 dark:border-graphite-800"
                    />
                  ) : (
                    <div className="h-44 rounded-lg bg-white dark:bg-graphite-950 border border-graphite-200 dark:border-graphite-800 flex flex-col items-center justify-center text-xs text-graphite-500 p-3">
                      <FileText className="w-8 h-8 mb-1 text-red-500" />
                      <span className="truncate max-w-full">{docItem.fileName}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t border-graphite-200 dark:border-graphite-800">
                  <a
                    href={docItem.dataUrl}
                    download={docItem.fileName}
                    className="inline-flex items-center gap-1 text-petrol-700 dark:text-petrol-400 font-medium hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Unduh
                  </a>
                  <div className="flex items-center gap-1.5">
                    {canVerify && (
                      <button
                        type="button"
                        onClick={() => onToggleVerifyDoc(candidate, docItem)}
                        className="inline-flex items-center gap-1 rounded-md border border-graphite-200 dark:border-graphite-700 px-2.5 py-1.5 text-[11px] font-medium hover:bg-white dark:hover:bg-graphite-900"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        {docItem.verified ? 'Batal Verif' : 'Verifikasi'}
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => onDeleteDoc(candidate, docItem)}
                        className="p-1.5 rounded-md text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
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
  );
};

import type { Timestamp } from 'firebase/firestore';

export enum Permission {
  VIEW_DASHBOARD = 'view_dashboard',
  MANAGE_CANDIDATES = 'manage_candidates',
  MANAGE_SPONSORS = 'manage_sponsors',
  MANAGE_FINANCE = 'manage_finance',
  MANAGE_INVOICES = 'manage_invoices',
  MANAGE_HR = 'manage_hr',
  MANAGE_OPERATIONS = 'manage_operations',
  MANAGE_MARKETING = 'manage_marketing',
  MANAGE_ROLES = 'manage_roles',
  MANAGE_USERS = 'manage_users',
  VIEW_ACTIVITY_LOGS = 'view_activity_logs',
  EXPORT_REPORTS = 'export_reports',
  MANAGE_BACKUP = 'manage_backup',
}

export const PERMISSION_LABELS: Record<Permission, { label: string; description: string }> = {
  [Permission.VIEW_DASHBOARD]: {
    label: 'Lihat Dashboard',
    description: 'Akses ringkasan statistik dan grafik performa real-time',
  },
  [Permission.MANAGE_CANDIDATES]: {
    label: 'Registrasi & Scan Dokumen',
    description: 'Mendaftarkan peserta baru LPK, lampiran scan dokumen, dan verifikasi berkas',
  },
  [Permission.MANAGE_SPONSORS]: {
    label: 'Sponsor & Referal',
    description: 'Mengelola data Sponsor perekomendasi peserta dan perhitungan komisi',
  },
  [Permission.MANAGE_INVOICES]: {
    label: 'Invoicing & Pembayaran',
    description: 'Membuat tagihan peserta dan mencatat penerimaan pembayaran',
  },
  [Permission.MANAGE_FINANCE]: {
    label: 'Keuangan & Arus Kas',
    description: 'Mengelola pemasukan, pengeluaran, dan laporan keuangan real-time',
  },
  [Permission.MANAGE_HR]: {
    label: 'Seleksi HR & Pelatihan',
    description: 'Menilai wawancara, kompetensi, dan status medical check-up',
  },
  [Permission.MANAGE_OPERATIONS]: {
    label: 'Operasional & Keberangkatan',
    description: 'Mengelola paspor, visa kerja, dan jadwal keberangkatan',
  },
  [Permission.MANAGE_MARKETING]: {
    label: 'Marketing & Kampanye',
    description: 'Mengelola kampanye rekrutmen dan pelacakan prospek pendaftar',
  },
  [Permission.MANAGE_ROLES]: {
    label: 'Atur Role & Divisi',
    description: 'Menambah dan mengubah divisi beserta matriks izin akses',
  },
  [Permission.MANAGE_USERS]: {
    label: 'Manajemen Pengguna',
    description: 'Mengundang staf, menyetujui akun baru, dan mengatur akses',
  },
  [Permission.VIEW_ACTIVITY_LOGS]: {
    label: 'Audit Log Aktivitas',
    description: 'Memantau seluruh riwayat tindakan pengguna di sistem',
  },
  [Permission.EXPORT_REPORTS]: {
    label: 'Ekspor Excel & PDF',
    description: 'Mengunduh laporan keuangan dan rekapitulasi peserta',
  },
  [Permission.MANAGE_BACKUP]: {
    label: 'Hybrid Backup (Drive & Lokal)',
    description: 'Mencadangkan seluruh data ke Google Drive dan mengunduh file backup ke komputer lokal',
  },
};

export const TARGET_COUNTRIES = [
  'Jepang',
  'Korea Selatan',
  'Taiwan',
  'Singapura',
  'Jerman',
  'Australia',
  'Lainnya',
] as const;

export type TargetCountry = (typeof TARGET_COUNTRIES)[number];

export const CANDIDATE_STAGES = [
  'terdaftar',
  'verifikasi_admin',
  'seleksi_hr',
  'pelatihan',
  'proses_visa',
  'berangkat',
  'batal',
] as const;

export type CandidateStage = (typeof CANDIDATE_STAGES)[number];

export const STAGE_LABELS: Record<CandidateStage, string> = {
  terdaftar: 'Terdaftar',
  verifikasi_admin: 'Verifikasi Admin',
  seleksi_hr: 'Seleksi HR',
  pelatihan: 'Pelatihan Bahasa & Kerja',
  proses_visa: 'Proses Visa & Paspor',
  berangkat: 'Berangkat',
  batal: 'Dibatalkan',
};

export type MedicalStatus = 'belum' | 'fit' | 'perlu_tindak_lanjut';

export const MEDICAL_LABELS: Record<MedicalStatus, string> = {
  belum: 'Belum MCU',
  fit: 'Fit / Lulus',
  perlu_tindak_lanjut: 'Perlu Tindak Lanjut',
};

export const REQUIREMENT_STATUSES = ['belum', 'proses', 'lulus', 'tidak_lulus'] as const;
export type RequirementCheckStatus = (typeof REQUIREMENT_STATUSES)[number];

export const REQUIREMENT_STATUS_LABELS: Record<RequirementCheckStatus, string> = {
  belum: 'Belum Dilengkapi',
  proses: 'Sedang Diproses',
  lulus: 'Terpenuhi / Lulus',
  tidak_lulus: 'Tidak Lolos',
};

export const FINAL_MCU_STATUSES = ['belum', 'proses', 'fit_lengkap', 'perlu_tindak_lanjut', 'unfit'] as const;
export type FinalMcuStatus = (typeof FINAL_MCU_STATUSES)[number];

export const FINAL_MCU_LABELS: Record<FinalMcuStatus, string> = {
  belum: 'Belum MCU Lengkap',
  proses: 'Jadwal / Proses Klinik',
  fit_lengkap: 'Fit Lengkap (Siap Berangkat)',
  perlu_tindak_lanjut: 'Perlu Tindak Lanjut',
  unfit: 'Tidak Fit (Unfit)',
};

export const ADMIN_VERIFICATION_STATUSES = ['menunggu', 'lolos', 'ditolak'] as const;
export type AdminVerificationStatus = (typeof ADMIN_VERIFICATION_STATUSES)[number];

export const ADMIN_VERIFICATION_LABELS: Record<AdminVerificationStatus, string> = {
  menunggu: 'Menunggu Validasi Admin',
  lolos: 'Lolos Verifikasi',
  ditolak: 'Tidak Lolos / Ditolak',
};

export const MEMBERSHIP_STATUSES = ['aktif', 'md', 'nonaktif', 'cuti', 'selesai'] as const;
export type MembershipStatus = (typeof MEMBERSHIP_STATUSES)[number];

export const MEMBERSHIP_STATUS_LABELS: Record<MembershipStatus, string> = {
  aktif: 'Aktif',
  md: 'MD (Mengundurkan Diri)',
  nonaktif: 'Nonaktif',
  cuti: 'Cuti / Ditangguhkan',
  selesai: 'Selesai / Penempatan',
};

export type InvoiceStatus = 'belum_lunas' | 'sebagian' | 'lunas' | 'batal';

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  belum_lunas: 'Belum Lunas',
  sebagian: 'Dibayar Sebagian',
  lunas: 'Lunas',
  batal: 'Dibatalkan',
};

export const SPONSOR_CATEGORIES = [
  'Perorangan',
  'Alumni',
  'Mitra Daerah',
  'Internal Staf',
] as const;

export type SponsorCategory = (typeof SPONSOR_CATEGORIES)[number];

export const CANDIDATE_DOC_TYPES = [
  'KTP',
  'KK',
  'Ijazah',
  'Akta Kelahiran',
  'Paspor',
  'SKCK',
  'Sertifikat BNSP / Keahlian',
  'Hasil Psiko Test',
  'Hasil MCU Lengkap',
  'Foto',
  'Lainnya',
] as const;

export type CandidateDocType = (typeof CANDIDATE_DOC_TYPES)[number];

export interface RoleDefinition {
  id: string;
  name: string;
  division: string;
  description: string;
  permissions: Permission[];
  isSystem: boolean;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  roleId: string;
  division: string;
  status: 'active' | 'pending' | 'suspended';
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface StaffInvite {
  id?: string;
  email: string;
  displayName: string;
  roleId: string;
  division: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
}

export interface Sponsor {
  id: string;
  sponsorCode: string;
  fullName: string;
  phone: string;
  email: string;
  category: SponsorCategory;
  bankInfo: string;
  commissionRate: number;
  status: 'aktif' | 'nonaktif';
  notes: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface CandidateDocument {
  id: string;
  docType: CandidateDocType;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  fileSizeBytes: number;
  verified: boolean;
  uploadedBy: string;
  createdAt?: Timestamp | unknown;
}

export interface PendingScannedDoc {
  tempId: string;
  docType: CandidateDocType;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  fileSizeBytes: number;
}

export interface Candidate {
  id: string;
  registrationNo: string;
  fullName: string;
  nik: string;
  phone: string;
  email: string;
  targetCountry: TargetCountry;
  jobSector: string;
  marketingSource: string;
  sponsorId: string;
  sponsorCode: string;
  sponsorName: string;
  documentsCount: number;
  membershipStatus?: MembershipStatus;
  adminMcuChecked?: boolean;
  adminDocsValidated?: boolean;
  adminVerificationStatus?: AdminVerificationStatus;
  adminVerificationNotes?: string;
  adminVerifiedBy?: string;
  adminVerifiedAt?: string;
  bnspStatus?: RequirementCheckStatus;
  bnspCertificateNo?: string;
  psychoTestStatus?: RequirementCheckStatus;
  psychoTestScore?: number;
  finalMcuStatus?: FinalMcuStatus;
  finalMcuDate?: string;
  finalMcuClinic?: string;
  stage: CandidateStage;
  hrScore: number;
  medicalStatus: MedicalStatus;
  passportNo: string;
  departureDate: string;
  packageFee: number;
  paidAmount: number;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Invoice {
  id: string;
  invoiceNo: string;
  candidateId: string;
  candidateName: string;
  targetCountry: string;
  title: string;
  amount: number;
  paidAmount: number;
  status: InvoiceStatus;
  dueDate: string;
  paymentMethod: string;
  paidAt: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface FinancialTransaction {
  id: string;
  type: 'pemasukan' | 'pengeluaran';
  category: string;
  subCategory?: string;
  recipientStaffIds?: string[];
  recipientStaffNames?: string[];
  description: string;
  amount: number;
  date: string;
  referenceId: string;
  division: string;
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export type CashflowCategoryType = 'pemasukan' | 'pengeluaran';

export interface CashflowCategory {
  id: string;
  name: string;
  type: CashflowCategoryType;
  createdBy: string;
  createdAt?: Timestamp | unknown;
}

export const DEFAULT_CASHFLOW_CATEGORIES: Record<CashflowCategoryType, string[]> = {
  pemasukan: [
    'Pembayaran Peserta',
    'Pelunasan Visa & Paspor',
    'Pendapatan Pelatihan',
    'Biaya Pendaftaran',
    'Pendapatan Lainnya',
  ],
  pengeluaran: [
    'Operasional Kantor',
    'Komisi Sponsor',
    'Biaya Pelatihan & Pengajar',
    'Pengurusan Paspor & Visa',
    'Medical Check-Up (MCU)',
    'Biaya Pemasaran & Iklan',
    'Gaji & Tunjangan Staf',
    'Transportasi & Akomodasi',
    'Pengeluaran Lainnya',
  ],
};

export const DEFAULT_EXPENSE_SUBCATEGORIES: Record<string, string[]> = {
  'Operasional Kantor': [
    'Listrik, Air & Internet',
    'Sewa & Pemeliharaan Gedung',
    'ATK & Perlengkapan Kantor',
    'Konsumsi & Rapat Internal',
    'Pajak & Perizinan LPK',
    'Lainnya',
  ],
  'Komisi Sponsor': [
    'Komisi Pendaftaran Peserta',
    'Pencairan Komisi Keberangkatan',
    'Bonus Target Sponsor',
    'Lainnya',
  ],
  'Biaya Pelatihan & Pengajar': [
    'Honorarium Instruktur / Pengajar',
    'Modul, Buku & Alat Praktik',
    'Ujian Kompetensi & Sertifikasi BNSP',
    'Asesmen & Psiko Test Peserta',
    'Lainnya',
  ],
  'Pengurusan Paspor & Visa': [
    'Pembuatan / Perpanjangan Paspor',
    'Pengurusan Visa & Terjemahan Dokumen',
    'Legalisasi Dokumen & SKCK',
    'Asuransi & Perlindungan PMI',
    'Lainnya',
  ],
  'Medical Check-Up (MCU)': [
    'MCU Awal Pra-Pelatihan',
    'MCU Lengkap Tahap Akhir',
    'Vaksinasi & Pemeriksaan Tambahan',
    'Lainnya',
  ],
  'Biaya Pemasaran & Iklan': [
    'Iklan Digital (Meta / TikTok / Google)',
    'Spanduk, Brosur & Materi Cetak',
    'Sosialisasi & Rekrutmen Daerah',
    'Lainnya',
  ],
  'Gaji & Tunjangan Staf': [
    'Gaji Pokok Bulanan',
    'Tunjangan Transport & Makan',
    'Lembur & Insentif Kinerja',
    'THR / Bonus Tahunan',
    'BPJS Kesehatan & Ketenagakerjaan',
    'Lainnya',
  ],
  'Transportasi & Akomodasi': [
    'BBM, Tol & Parkir Operasional',
    'Tiket Perjalanan & Penginapan',
    'Antar-Jemput Bandara / Asrama',
    'Konsumsi Asrama Peserta',
    'Lainnya',
  ],
  'Pengeluaran Lainnya': [
    'Biaya Administrasi Bank',
    'Biaya Tak Terduga',
    'Keperluan Sosial & CSR',
    'Lainnya',
  ],
};

export const FALLBACK_EXPENSE_SUBCATEGORIES: string[] = [
  'Pembayaran Rutin',
  'Honorarium / Jasa',
  'Pembelian Perlengkapan',
  'Reimburse Operasional Staf',
  'Biaya Administrasi',
  'Lainnya',
];

export function getExpenseSubCategories(category: string): string[] {
  const normalized = category.trim().toLowerCase();
  const matchedKey = Object.keys(DEFAULT_EXPENSE_SUBCATEGORIES).find(
    (key) => key.toLowerCase() === normalized
  );
  return matchedKey ? DEFAULT_EXPENSE_SUBCATEGORIES[matchedKey] : FALLBACK_EXPENSE_SUBCATEGORIES;
}

export interface MarketingCampaign {
  id: string;
  title: string;
  channel: string;
  targetCountry: string;
  budget: number;
  leadsCount: number;
  convertedCount: number;
  status: 'aktif' | 'selesai' | 'draft';
  createdBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  actorDivision: string;
  action: string;
  module: string;
  targetId: string;
  details: string;
  createdAt?: Timestamp | unknown;
}

export interface EmployeeAttendance {
  id: string;
  uid: string;
  userName: string;
  userEmail: string;
  roleName: string;
  division: string;
  date: string;
  checkInTime: string;
  selfieDataUrl: string;
  notes: string;
  loginSessions: number;
  lastLoginAt: string;
  deviceInfo: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export const SYSTEM_ROLES_SEED: Omit<RoleDefinition, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'manajer',
    name: 'Manajer',
    division: 'Eksekutif & Manajemen',
    description: 'Kendali penuh atas seluruh divisi, manajemen RBAC, keuangan, dan log aktivitas.',
    permissions: Object.values(Permission),
    isSystem: true,
  },
  {
    id: 'administrasi',
    name: 'Administrasi',
    division: 'Administrasi Pendaftaran',
    description: 'Bertugas melakukan registrasi peserta baru LPK, scan dokumen, dan pendataan sponsor.',
    permissions: [
      Permission.VIEW_DASHBOARD,
      Permission.MANAGE_CANDIDATES,
      Permission.MANAGE_SPONSORS,
      Permission.EXPORT_REPORTS,
    ],
    isSystem: true,
  },
  {
    id: 'keuangan',
    name: 'Keuangan',
    division: 'Keuangan & Akuntansi',
    description: 'Mengelola pembayaran peserta, pembuatan invoice, dan laporan keuangan real-time.',
    permissions: [
      Permission.VIEW_DASHBOARD,
      Permission.MANAGE_INVOICES,
      Permission.MANAGE_FINANCE,
      Permission.MANAGE_SPONSORS,
      Permission.EXPORT_REPORTS,
    ],
    isSystem: true,
  },
  {
    id: 'marketing',
    name: 'Marketing',
    division: 'Pemasaran & Rekrutmen',
    description: 'Mengelola kampanye rekrutmen negara tujuan, sponsor, dan prospek pendaftar.',
    permissions: [
      Permission.VIEW_DASHBOARD,
      Permission.MANAGE_MARKETING,
      Permission.MANAGE_SPONSORS,
      Permission.EXPORT_REPORTS,
    ],
    isSystem: true,
  },
  {
    id: 'hr',
    name: 'HR',
    division: 'Human Resources & Pelatihan',
    description: 'Menangani seleksi kandidat, penilaian wawancara, medical check-up, dan pelatihan.',
    permissions: [
      Permission.VIEW_DASHBOARD,
      Permission.MANAGE_HR,
      Permission.EXPORT_REPORTS,
    ],
    isSystem: true,
  },
  {
    id: 'operasional',
    name: 'Operasional',
    division: 'Operasional Penempatan',
    description: 'Mengurus paspor, visa kerja, dan jadwal keberangkatan ke negara penempatan.',
    permissions: [
      Permission.VIEW_DASHBOARD,
      Permission.MANAGE_OPERATIONS,
      Permission.EXPORT_REPORTS,
    ],
    isSystem: true,
  },
];

export const FIELD_LIMITS = {
  ROLE_ID_MAX: 64,
  ROLE_NAME_MAX: 60,
  DIVISION_MAX: 60,
  ROLE_DESC_MAX: 240,
  CANDIDATE_NAME_MAX: 120,
  NIK_LENGTH: 16,
  PHONE_MAX: 24,
  EMAIL_MAX: 120,
  NOTES_MAX: 500,
  INVOICE_TITLE_MAX: 140,
  TX_DESC_MAX: 200,
  TX_SUBCAT_MAX: 80,
  TX_RECIPIENT_MAX: 30,
  CAMPAIGN_TITLE_MAX: 120,
  DOC_MAX_BYTES: 420000,
  SELFIE_MAX_BYTES: 250000,
  ATTENDANCE_NOTES_MAX: 200,
  REG_NO_REGEX: /^LPK-[0-9]{4}-[0-9]{3,6}$/,
  INV_NO_REGEX: /^INV-[0-9]{4}-[0-9]{3,6}$/,
  SPN_CODE_REGEX: /^SPN-[0-9]{3,6}$/,
  NIK_REGEX: /^[0-9]{16}$/,
  DATE_ISO_REGEX: /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/,
  SAFE_ID_REGEX: /^[a-z0-9_\-]+$/,
};

export const BOOTSTRAPPED_MANAGER_EMAIL = 'yusuf.jyuubi@gmail.com';

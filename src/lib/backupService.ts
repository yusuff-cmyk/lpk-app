import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db, logAndFormatFirestoreError, OperationType } from './firebase';
import { Permission } from '../types/lpk';

export type BackupModuleId =
  | 'candidates'
  | 'candidateDocuments'
  | 'sponsors'
  | 'invoices'
  | 'transactions'
  | 'cashflowCategories'
  | 'campaigns'
  | 'roles'
  | 'attendances'
  | 'activityLogs'
  | 'users';

export interface BackupModuleInfo {
  id: BackupModuleId;
  label: string;
  description: string;
  managerOnly?: boolean;
}

export const BACKUP_MODULES: BackupModuleInfo[] = [
  {
    id: 'candidates',
    label: 'Data Peserta LPK',
    description: 'Biodata, status verifikasi admin, seleksi HR, MCU, paspor & keberangkatan',
  },
  {
    id: 'candidateDocuments',
    label: 'Lampiran Scan Dokumen Peserta',
    description: 'Berkas KTP, KK, Ijazah, Paspor, dan foto hasil scan peserta',
  },
  {
    id: 'sponsors',
    label: 'Sponsor & Referal',
    description: 'Daftar sponsor perekomendasi dan tarif komisi referal',
  },
  {
    id: 'invoices',
    label: 'Invoice & Tagihan Peserta',
    description: 'Riwayat tagihan paket, metode bayar, dan status pelunasan',
  },
  {
    id: 'transactions',
    label: 'Transaksi Arus Kas',
    description: 'Seluruh catatan pemasukan dan pengeluaran keuangan',
  },
  {
    id: 'cashflowCategories',
    label: 'Kategori Arus Kas Kustom',
    description: 'Kategori pemasukan & pengeluaran tambahan divisi Keuangan',
  },
  {
    id: 'campaigns',
    label: 'Marketing & Kampanye',
    description: 'Data kampanye rekrutmen, anggaran, leads, dan konversi',
  },
  {
    id: 'roles',
    label: 'Konfigurasi Role & Divisi (RBAC)',
    description: 'Struktur divisi dan matriks hak akses peran staf',
  },
  {
    id: 'attendances',
    label: 'Absensi & Sesi Login Staf',
    description: 'Catatan check-in harian karyawan beserta verifikasi kehadiran',
  },
  {
    id: 'activityLogs',
    label: 'Audit Log Aktivitas',
    description: 'Riwayat tindakan pengguna untuk keperluan jejak audit',
  },
  {
    id: 'users',
    label: 'Daftar Akun Staf & Undangan',
    description: 'Profil staf internal terdaftar & undangan email (Khusus Manajer)',
    managerOnly: true,
  },
];

export interface HybridBackupPayload {
  schemaVersion: '1.0';
  appName: 'LPK NusaGlobal ERP';
  exportedAt: string;
  exportedBy: {
    uid: string;
    name: string;
    email: string;
    role: string;
    division: string;
  };
  modulesIncluded: BackupModuleId[];
  summary: Record<string, number>;
  collections: {
    candidates?: Record<string, unknown>[];
    candidateDocuments?: Record<string, Record<string, unknown>[]>;
    sponsors?: Record<string, unknown>[];
    invoices?: Record<string, unknown>[];
    transactions?: Record<string, unknown>[];
    cashflowCategories?: Record<string, unknown>[];
    campaigns?: Record<string, unknown>[];
    roles?: Record<string, unknown>[];
    attendances?: Record<string, unknown>[];
    activityLogs?: Record<string, unknown>[];
    users?: Record<string, unknown>[];
    staffInvites?: Record<string, unknown>[];
  };
}

export interface BuiltBackupResult {
  payload: HybridBackupPayload;
  jsonString: string;
  fileName: string;
  byteSize: number;
  totalRecords: number;
}

export function canAccessBackupModule(
  moduleId: BackupModuleId,
  isManager: boolean,
  hasPermission: (perm: Permission) => boolean
): boolean {
  if (moduleId === 'users') return isManager;
  if (isManager || hasPermission(Permission.MANAGE_BACKUP)) return true;

  switch (moduleId) {
    case 'roles':
      return true;
    case 'candidates':
      return (
        hasPermission(Permission.MANAGE_CANDIDATES) ||
        hasPermission(Permission.MANAGE_SPONSORS) ||
        hasPermission(Permission.MANAGE_HR) ||
        hasPermission(Permission.MANAGE_OPERATIONS) ||
        hasPermission(Permission.MANAGE_MARKETING) ||
        hasPermission(Permission.MANAGE_INVOICES)
      );
    case 'candidateDocuments':
      return (
        hasPermission(Permission.MANAGE_CANDIDATES) ||
        hasPermission(Permission.MANAGE_HR) ||
        hasPermission(Permission.MANAGE_OPERATIONS)
      );
    case 'sponsors':
      return (
        hasPermission(Permission.MANAGE_SPONSORS) ||
        hasPermission(Permission.MANAGE_CANDIDATES) ||
        hasPermission(Permission.MANAGE_MARKETING) ||
        hasPermission(Permission.MANAGE_FINANCE)
      );
    case 'invoices':
      return hasPermission(Permission.MANAGE_INVOICES) || hasPermission(Permission.MANAGE_FINANCE);
    case 'transactions':
      return hasPermission(Permission.MANAGE_FINANCE);
    case 'cashflowCategories':
      return hasPermission(Permission.MANAGE_FINANCE) || hasPermission(Permission.MANAGE_INVOICES);
    case 'campaigns':
      return hasPermission(Permission.MANAGE_MARKETING);
    case 'attendances':
      return hasPermission(Permission.MANAGE_HR);
    case 'activityLogs':
      return hasPermission(Permission.VIEW_ACTIVITY_LOGS);
    default:
      return false;
  }
}

function serializeFirestoreValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Date) return value.toISOString();
  if (
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (Array.isArray(value)) {
    return value.map((item) => serializeFirestoreValue(item));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = serializeFirestoreValue(v);
    }
    return out;
  }
  return value;
}

async function fetchCollectionDocs(collectionPath: string, maxDocs = 1000): Promise<Record<string, unknown>[]> {
  try {
    const snap = await getDocs(query(collection(db, collectionPath), limit(maxDocs)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(serializeFirestoreValue(d.data()) as Record<string, unknown>),
    }));
  } catch (error) {
    throw new Error(logAndFormatFirestoreError(error, OperationType.LIST, collectionPath));
  }
}

export function buildBackupFileName(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `backup-lpk-nusaglobal-${yyyy}-${mm}-${dd}-${hh}${min}.json`;
}

export async function buildHybridBackupSnapshot(params: {
  selectedModules: BackupModuleId[];
  exporter: HybridBackupPayload['exportedBy'];
  isManager: boolean;
  onProgress?: (statusText: string) => void;
}): Promise<BuiltBackupResult> {
  const { selectedModules, exporter, isManager, onProgress } = params;
  const collections: HybridBackupPayload['collections'] = {};
  const summary: Record<string, number> = {};
  const included: BackupModuleId[] = [];
  let totalRecords = 0;

  let candidateIdsForDocs: string[] = [];

  if (selectedModules.includes('candidates')) {
    onProgress?.('Mengambil data Peserta LPK...');
    const rows = await fetchCollectionDocs('candidates');
    collections.candidates = rows;
    summary.candidates = rows.length;
    totalRecords += rows.length;
    included.push('candidates');
    candidateIdsForDocs = rows.map((r) => String(r.id));
  }

  if (selectedModules.includes('candidateDocuments')) {
    onProgress?.('Mengambil lampiran scan dokumen peserta...');
    if (candidateIdsForDocs.length === 0) {
      const candidateRows = await fetchCollectionDocs('candidates');
      candidateIdsForDocs = candidateRows.map((r) => String(r.id));
    }

    const docsByCandidate: Record<string, Record<string, unknown>[]> = {};
    let docTotal = 0;
    const batchSize = 8;

    for (let i = 0; i < candidateIdsForDocs.length; i += batchSize) {
      const slice = candidateIdsForDocs.slice(i, i + batchSize);
      const results = await Promise.all(
        slice.map(async (cid) => {
          const docs = await fetchCollectionDocs(`candidates/${cid}/documents`, 100);
          return { cid, docs };
        })
      );
      for (const item of results) {
        if (item.docs.length > 0) {
          docsByCandidate[item.cid] = item.docs;
          docTotal += item.docs.length;
        }
      }
    }

    collections.candidateDocuments = docsByCandidate;
    summary.candidateDocuments = docTotal;
    totalRecords += docTotal;
    included.push('candidateDocuments');
  }

  const simpleModules: Array<{
    id: Exclude<BackupModuleId, 'candidates' | 'candidateDocuments' | 'users'>;
    collectionName: string;
    label: string;
  }> = [
    { id: 'sponsors', collectionName: 'sponsors', label: 'Sponsor & Referal' },
    { id: 'invoices', collectionName: 'invoices', label: 'Invoice & Pembayaran' },
    { id: 'transactions', collectionName: 'transactions', label: 'Transaksi Keuangan' },
    { id: 'cashflowCategories', collectionName: 'cashflowCategories', label: 'Kategori Arus Kas' },
    { id: 'campaigns', collectionName: 'campaigns', label: 'Kampanye Marketing' },
    { id: 'roles', collectionName: 'roles', label: 'Role & Divisi RBAC' },
    { id: 'attendances', collectionName: 'attendances', label: 'Absensi Karyawan' },
    { id: 'activityLogs', collectionName: 'activityLogs', label: 'Audit Log Aktivitas' },
  ];

  for (const mod of simpleModules) {
    if (!selectedModules.includes(mod.id)) continue;
    onProgress?.(`Mengambil data ${mod.label}...`);
    const rows = await fetchCollectionDocs(mod.collectionName);
    collections[mod.id] = rows;
    summary[mod.id] = rows.length;
    totalRecords += rows.length;
    included.push(mod.id);
  }

  if (selectedModules.includes('users') && isManager) {
    onProgress?.('Mengambil daftar akun staf & undangan...');
    const [usersRows, invitesRows] = await Promise.all([
      fetchCollectionDocs('users'),
      fetchCollectionDocs('staffInvites'),
    ]);
    collections.users = usersRows;
    collections.staffInvites = invitesRows;
    summary.users = usersRows.length;
    summary.staffInvites = invitesRows.length;
    totalRecords += usersRows.length + invitesRows.length;
    included.push('users');
  }

  const now = new Date();
  const payload: HybridBackupPayload = {
    schemaVersion: '1.0',
    appName: 'LPK NusaGlobal ERP',
    exportedAt: now.toISOString(),
    exportedBy: exporter,
    modulesIncluded: included,
    summary,
    collections,
  };

  onProgress?.('Menyusun file backup JSON...');
  const jsonString = JSON.stringify(payload, null, 2);
  const byteSize = new Blob([jsonString]).size;

  return {
    payload,
    jsonString,
    fileName: buildBackupFileName(now),
    byteSize,
    totalRecords,
  };
}

export function triggerLocalJsonDownload(fileName: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface BackupInspectionSummary {
  fileName: string;
  appName: string;
  schemaVersion: string;
  exportedAt: string;
  exportedByName: string;
  exportedByEmail: string;
  summary: Record<string, number>;
  totalRecords: number;
}

export function parseAndInspectBackupFile(fileName: string, rawText: string): BackupInspectionSummary {
  let parsed: Partial<HybridBackupPayload>;
  try {
    parsed = JSON.parse(rawText) as Partial<HybridBackupPayload>;
  } catch {
    throw new Error('File yang dipilih bukan format JSON backup yang valid.');
  }

  if (!parsed || parsed.appName !== 'LPK NusaGlobal ERP' || !parsed.collections) {
    throw new Error('Struktur file tidak dikenali sebagai backup resmi LPK NusaGlobal ERP.');
  }

  const summary: Record<string, number> = {};
  let totalRecords = 0;
  for (const [key, val] of Object.entries(parsed.collections)) {
    if (Array.isArray(val)) {
      summary[key] = val.length;
      totalRecords += val.length;
    } else if (val && typeof val === 'object') {
      const nestedCount = Object.values(val).reduce(
        (acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0),
        0
      );
      summary[key] = nestedCount;
      totalRecords += nestedCount;
    }
  }

  return {
    fileName,
    appName: parsed.appName,
    schemaVersion: parsed.schemaVersion || '1.0',
    exportedAt: parsed.exportedAt || '-',
    exportedByName: parsed.exportedBy?.name || '-',
    exportedByEmail: parsed.exportedBy?.email || '-',
    summary,
    totalRecords,
  };
}

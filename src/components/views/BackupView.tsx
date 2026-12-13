import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  CloudUpload,
  DatabaseBackup,
  Download,
  ExternalLink,
  FileCheck2,
  FolderOpen,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import {
  BACKUP_MODULES,
  buildHybridBackupSnapshot,
  canAccessBackupModule,
  formatFileSize,
  parseAndInspectBackupFile,
  triggerLocalJsonDownload,
  type BackupInspectionSummary,
  type BackupModuleId,
} from '../../lib/backupService';
import { formatTimestamp } from '../../lib/formatters';
import {
  clearDriveSession,
  connectGoogleDrive,
  deleteDriveBackup,
  downloadDriveBackup,
  DRIVE_BACKUP_FOLDER_NAME,
  findOrCreateBackupFolder,
  getDriveConnectionState,
  getInMemoryDriveToken,
  listDriveBackups,
  uploadBackupToDrive,
  type DriveBackupFile,
} from '../../lib/googleDriveBackup';

export const BackupView: React.FC = () => {
  const { firebaseUser, profile, activeRole, isManager, hasPermission, logUserAction } = useAuth();

  const availableModules = useMemo(
    () => BACKUP_MODULES.filter((m) => canAccessBackupModule(m.id, isManager, hasPermission)),
    [isManager, hasPermission]
  );

  const [selectedModules, setSelectedModules] = useState<BackupModuleId[]>(() =>
    BACKUP_MODULES.filter((m) => canAccessBackupModule(m.id, isManager, hasPermission)).map((m) => m.id)
  );

  // Sync selected modules if role/preview changes
  useEffect(() => {
    const allowedIds = availableModules.map((m) => m.id);
    setSelectedModules((prev) => {
      const kept = prev.filter((id) => allowedIds.includes(id));
      return kept.length > 0 ? kept : allowedIds;
    });
  }, [availableModules]);

  // Google Drive Connection State
  const [driveConnected, setDriveConnected] = useState<boolean>(() => getDriveConnectionState().connected);
  const [driveEmail, setDriveEmail] = useState<string | null>(() => getDriveConnectionState().email);
  const [driveFolderId, setDriveFolderId] = useState<string | null>(() => getDriveConnectionState().folderId);
  const [driveFiles, setDriveFiles] = useState<DriveBackupFile[]>([]);
  const [connectingDrive, setConnectingDrive] = useState(false);
  const [loadingDriveList, setLoadingDriveList] = useState(false);

  // Action & Feedback States
  const [runningAction, setRunningAction] = useState<'local' | 'drive' | null>(null);
  const [progressText, setProgressText] = useState<string>('');
  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Last Local Backup info in current session
  const [lastLocalBackup, setLastLocalBackup] = useState<{
    fileName: string;
    totalRecords: number;
    byteSize: number;
    at: string;
  } | null>(null);

  // Confirmation modal for destructive Drive delete
  const [deleteTarget, setDeleteTarget] = useState<DriveBackupFile | null>(null);
  const [deletingDriveFile, setDeletingDriveFile] = useState(false);

  // Local JSON Backup Inspector
  const inspectInputRef = useRef<HTMLInputElement | null>(null);
  const [inspectedBackup, setInspectedBackup] = useState<BackupInspectionSummary | null>(null);

  const refreshDriveFiles = useCallback(async (explicitToken?: string) => {
    const token = explicitToken || getInMemoryDriveToken();
    if (!token) {
      setDriveConnected(false);
      setDriveEmail(null);
      setDriveFolderId(null);
      setDriveFiles([]);
      return;
    }

    setLoadingDriveList(true);
    try {
      const folderId = await findOrCreateBackupFolder(token);
      setDriveFolderId(folderId);
      const files = await listDriveBackups(token, folderId);
      setDriveFiles(files);
      setDriveConnected(true);
    } catch (err) {
      const state = getDriveConnectionState();
      setDriveConnected(state.connected);
      if (!state.connected) {
        setDriveEmail(null);
        setDriveFolderId(null);
        setDriveFiles([]);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat daftar backup Google Drive.');
    } finally {
      setLoadingDriveList(false);
    }
  }, []);

  useEffect(() => {
    const state = getDriveConnectionState();
    setDriveConnected(state.connected);
    setDriveEmail(state.email);
    if (state.connected) {
      refreshDriveFiles();
    }
  }, [refreshDriveFiles]);

  const toggleModule = (id: BackupModuleId) => {
    setSelectedModules((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSelectAllModules = () => {
    if (selectedModules.length === availableModules.length) {
      setSelectedModules([availableModules[0]?.id || 'roles']);
    } else {
      setSelectedModules(availableModules.map((m) => m.id));
    }
  };

  const buildSnapshotForExport = async () => {
    if (!firebaseUser) {
      throw new Error('Sesi pengguna belum aktif.');
    }
    if (selectedModules.length === 0) {
      throw new Error('Pilih minimal 1 modul data untuk dibackup.');
    }

    return buildHybridBackupSnapshot({
      selectedModules,
      isManager,
      exporter: {
        uid: firebaseUser.uid,
        name: profile?.displayName || firebaseUser.displayName || 'Staf LPK',
        email: profile?.email || firebaseUser.email || '',
        role: activeRole?.name || (isManager ? 'Manajer' : profile?.roleId || 'Staf'),
        division: activeRole?.division || profile?.division || 'Internal LPK',
      },
      onProgress: (text) => setProgressText(text),
    });
  };

  const handleDownloadLocalBackup = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setRunningAction('local');
    setProgressText('Menyiapkan backup lokal...');

    try {
      const built = await buildSnapshotForExport();
      triggerLocalJsonDownload(built.fileName, built.jsonString);

      setLastLocalBackup({
        fileName: built.fileName,
        totalRecords: built.totalRecords,
        byteSize: built.byteSize,
        at: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      });

      setSuccessMsg(
        `Backup lokal berhasil diunduh: ${built.fileName} (${built.totalRecords} data, ${formatFileSize(built.byteSize)}).`
      );

      logUserAction(
        'CREATE_LOCAL_BACKUP',
        'Backup',
        `Mengunduh backup lokal ${built.fileName} (${built.totalRecords} rekaman, ${built.payload.modulesIncluded.length} modul).`,
        built.fileName
      ).catch(() => {});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membuat file backup lokal.');
    } finally {
      setRunningAction(null);
      setProgressText('');
    }
  };

  const handleConnectDrive = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setConnectingDrive(true);
    try {
      const { accessToken, email } = await connectGoogleDrive();
      setDriveConnected(true);
      setDriveEmail(email);
      await refreshDriveFiles(accessToken);
      setSuccessMsg(`Google Drive terhubung dengan akun ${email}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghubungkan Google Drive.');
    } finally {
      setConnectingDrive(false);
    }
  };

  const handleDisconnectDrive = () => {
    clearDriveSession();
    setDriveConnected(false);
    setDriveEmail(null);
    setDriveFolderId(null);
    setDriveFiles([]);
    setSuccessMsg('Koneksi Google Drive telah diputus dari sesi ini.');
  };

  const handleUploadDriveBackup = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const token = getInMemoryDriveToken();
    if (!token) {
      setDriveConnected(false);
      setErrorMsg('Google Drive belum terhubung atau sesi telah berakhir. Klik "Hubungkan Google Drive" terlebih dahulu.');
      return;
    }

    setRunningAction('drive');
    setProgressText('Menyusun snapshot data LPK...');

    try {
      const built = await buildSnapshotForExport();
      setProgressText('Mengunggah file backup ke Google Drive...');

      const folderId = driveFolderId || (await findOrCreateBackupFolder(token));
      setDriveFolderId(folderId);

      const description = `Backup LPK NusaGlobal (${built.totalRecords} data, ${built.payload.modulesIncluded.length} modul) oleh ${built.payload.exportedBy.name}`;
      const uploaded = await uploadBackupToDrive(
        token,
        folderId,
        built.fileName,
        built.jsonString,
        description
      );

      setDriveFiles((prev) => [uploaded, ...prev.filter((item) => item.id !== uploaded.id)]);
      setSuccessMsg(
        `Backup online berhasil disimpan ke Google Drive (${DRIVE_BACKUP_FOLDER_NAME}/${uploaded.name} · ${formatFileSize(uploaded.size)}).`
      );

      logUserAction(
        'UPLOAD_DRIVE_BACKUP',
        'Backup',
        `Mengunggah backup online ke Google Drive: ${uploaded.name} (${built.totalRecords} rekaman).`,
        uploaded.id
      ).catch(() => {});
    } catch (err) {
      const state = getDriveConnectionState();
      if (!state.connected) {
        setDriveConnected(false);
        setDriveEmail(null);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunggah backup ke Google Drive.');
    } finally {
      setRunningAction(null);
      setProgressText('');
    }
  };

  const handleDownloadFromDrive = async (file: DriveBackupFile) => {
    const token = getInMemoryDriveToken();
    if (!token) {
      setDriveConnected(false);
      setErrorMsg('Sesi Google Drive berakhir. Hubungkan kembali Google Drive Anda.');
      return;
    }

    setErrorMsg(null);
    setBusyFileId(file.id);
    try {
      const content = await downloadDriveBackup(token, file.id);
      triggerLocalJsonDownload(file.name, content);
      setSuccessMsg(`File ${file.name} berhasil diunduh dari Google Drive ke komputer Anda.`);

      logUserAction(
        'DOWNLOAD_DRIVE_BACKUP',
        'Backup',
        `Mengunduh file backup dari Google Drive ke komputer lokal: ${file.name}.`,
        file.id
      ).catch(() => {});
    } catch (err) {
      const state = getDriveConnectionState();
      if (!state.connected) setDriveConnected(false);
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunduh file dari Google Drive.');
    } finally {
      setBusyFileId(null);
    }
  };

  const handleConfirmDeleteDriveFile = async () => {
    if (!deleteTarget) return;
    const token = getInMemoryDriveToken();
    if (!token) {
      setDeleteTarget(null);
      setDriveConnected(false);
      setErrorMsg('Sesi Google Drive berakhir. Hubungkan kembali Google Drive untuk menghapus file.');
      return;
    }

    setDeletingDriveFile(true);
    setErrorMsg(null);
    try {
      await deleteDriveBackup(token, deleteTarget.id);
      setDriveFiles((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setSuccessMsg(`File backup "${deleteTarget.name}" telah dihapus dari Google Drive.`);

      logUserAction(
        'DELETE_DRIVE_BACKUP',
        'Backup',
        `Menghapus arsip backup Google Drive: ${deleteTarget.name}.`,
        deleteTarget.id
      ).catch(() => {});
      setDeleteTarget(null);
    } catch (err) {
      const state = getDriveConnectionState();
      if (!state.connected) setDriveConnected(false);
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menghapus file di Google Drive.');
    } finally {
      setDeletingDriveFile(false);
    }
  };

  const handleInspectLocalFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    try {
      const text = await file.text();
      const summary = parseAndInspectBackupFile(file.name, text);
      setInspectedBackup(summary);
    } catch (err) {
      setInspectedBackup(null);
      setErrorMsg(err instanceof Error ? err.message : 'Gagal membaca file backup JSON.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-graphite-500 dark:text-graphite-400">
              Backup Online (Google Drive)
            </span>
            {driveConnected ? (
              <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <CloudOff className="w-4 h-4 text-graphite-400" />
            )}
          </div>
          <div className="mt-2 text-base font-bold text-graphite-900 dark:text-graphite-100 truncate">
            {driveConnected ? 'Terhubung' : 'Belum Terhubung'}
          </div>
          <div className="mt-1 text-xs text-graphite-500 dark:text-graphite-400 truncate">
            {driveConnected ? driveEmail || 'Akun Google aktif' : 'Klik Hubungkan Google Drive di panel kanan'}
          </div>
        </div>

        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-graphite-500 dark:text-graphite-400">
              Arsip di Google Drive
            </span>
            <FolderOpen className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />
          </div>
          <div className="mt-2 text-base font-bold font-mono-tabular text-graphite-900 dark:text-graphite-100">
            {driveConnected ? `${driveFiles.length} File Backup` : '-'}
          </div>
          <div className="mt-1 text-xs text-graphite-500 dark:text-graphite-400 truncate">
            Folder: {DRIVE_BACKUP_FOLDER_NAME}
          </div>
        </div>

        <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-graphite-500 dark:text-graphite-400">
              Unduhan Backup Lokal
            </span>
            <HardDrive className="w-4 h-4 text-petrol-600 dark:text-petrol-400" />
          </div>
          <div className="mt-2 text-base font-bold text-graphite-900 dark:text-graphite-100 truncate">
            {lastLocalBackup ? `${lastLocalBackup.totalRecords} Data (${formatFileSize(lastLocalBackup.byteSize)})` : 'Siap Diunduh (.json)'}
          </div>
          <div className="mt-1 text-xs text-graphite-500 dark:text-graphite-400 truncate">
            {lastLocalBackup
              ? `Terakhir pukul ${lastLocalBackup.at} · ${lastLocalBackup.fileName}`
              : `${selectedModules.length} dari ${availableModules.length} modul dipilih`}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-semibold hover:underline shrink-0">
            Tutup
          </button>
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-800 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button type="button" onClick={() => setSuccessMsg(null)} className="font-semibold hover:underline shrink-0">
            Tutup
          </button>
        </div>
      )}

      {/* Main 2-Column Hybrid Backup Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Backup Builder & Local Download */}
        <div className="xl:col-span-5 space-y-6">
          <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-graphite-200 dark:border-graphite-800">
              <div>
                <h2 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100 flex items-center gap-2">
                  <DatabaseBackup className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />
                  Buat & Unduh Backup Data
                </h2>
                <p className="mt-1 text-xs text-graphite-500 dark:text-graphite-400">
                  Pilih modul data LPK untuk dicadangkan ke komputer lokal maupun Google Drive.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSelectAllModules}
                className="text-xs font-medium text-petrol-700 dark:text-petrol-400 hover:underline shrink-0"
              >
                {selectedModules.length === availableModules.length ? 'Minimal' : 'Pilih Semua'}
              </button>
            </div>

            <div className="mt-4 space-y-2 max-h-80 overflow-y-auto pr-1">
              {availableModules.map((mod) => {
                const checked = selectedModules.includes(mod.id);
                return (
                  <label
                    key={mod.id}
                    className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer transition-colors text-xs ${
                      checked
                        ? 'border-petrol-600 bg-petrol-50/70 dark:bg-petrol-950/30 dark:border-petrol-500'
                        : 'border-graphite-200 dark:border-graphite-800 hover:bg-graphite-50 dark:hover:bg-graphite-800/40'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleModule(mod.id)}
                      className="mt-0.5 rounded border-graphite-300 accent-petrol-700 text-petrol-700 focus:ring-petrol-600"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                        {mod.label}
                      </div>
                      <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
                        {mod.description}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            {runningAction && progressText && (
              <div className="mt-4 rounded-lg border border-petrol-200 dark:border-petrol-900/50 bg-petrol-50 dark:bg-petrol-950/40 px-3 py-2 text-xs text-petrol-800 dark:text-petrol-300 flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>{progressText}</span>
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-graphite-200 dark:border-graphite-800 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={runningAction !== null || selectedModules.length === 0}
                onClick={handleDownloadLocalBackup}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-graphite-300 dark:border-graphite-700 bg-white dark:bg-graphite-800 hover:bg-graphite-50 dark:hover:bg-graphite-700/70 disabled:opacity-50 px-3.5 py-2.5 text-xs font-semibold text-graphite-800 dark:text-graphite-100 transition-colors"
              >
                <Download className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />
                {runningAction === 'local' ? 'Memproses...' : 'Unduh Backup Lokal'}
              </button>

              <button
                type="button"
                disabled={runningAction !== null || selectedModules.length === 0 || !driveConnected}
                onClick={handleUploadDriveBackup}
                title={!driveConnected ? 'Hubungkan Google Drive terlebih dahulu' : undefined}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-50 px-3.5 py-2.5 text-xs font-semibold text-white transition-colors"
              >
                <CloudUpload className="w-4 h-4" />
                {runningAction === 'drive' ? 'Mengunggah...' : 'Backup ke Google Drive'}
              </button>
            </div>
          </div>

          {/* Local Backup Verifier Card */}
          <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100 flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Verifikasi File Backup Lokal
                </h3>
                <p className="mt-1 text-xs text-graphite-500 dark:text-graphite-400">
                  Periksa integritas dan jumlah data dari file backup `.json` di komputer Anda.
                </p>
              </div>
              <input
                ref={inspectInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleInspectLocalFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => inspectInputRef.current?.click()}
                className="rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-50 dark:hover:bg-graphite-800 shrink-0"
              >
                Pilih File .JSON
              </button>
            </div>

            {inspectedBackup && (
              <div className="mt-4 rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 text-xs space-y-2">
                <div className="flex items-center justify-between gap-2 font-semibold text-emerald-900 dark:text-emerald-200">
                  <span className="truncate">{inspectedBackup.fileName}</span>
                  <span className="font-mono-tabular shrink-0">{inspectedBackup.totalRecords} rekaman</span>
                </div>
                <div className="text-[11px] text-emerald-800 dark:text-emerald-300 space-y-0.5">
                  <div>Diekspor pada: {formatTimestamp(inspectedBackup.exportedAt)}</div>
                  <div>
                    Oleh: {inspectedBackup.exportedByName} ({inspectedBackup.exportedByEmail})
                  </div>
                </div>
                <div className="pt-2 border-t border-emerald-200/80 dark:border-emerald-900/50 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-graphite-700 dark:text-graphite-300">
                  {Object.entries(inspectedBackup.summary).map(([key, count]) => (
                    <div key={key} className="flex items-center justify-between">
                      <span className="truncate">{key}</span>
                      <span className="font-mono-tabular font-semibold">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Google Drive Cloud Connection & Backup History */}
        <div className="xl:col-span-7 rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-graphite-200 dark:border-graphite-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100 flex items-center gap-2">
                <Cloud className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />
                Penyimpanan Online Google Drive
              </h2>
              <p className="mt-0.5 text-xs text-graphite-500 dark:text-graphite-400">
                File disimpan aman di folder khusus <span className="font-medium text-graphite-700 dark:text-graphite-200">{DRIVE_BACKUP_FOLDER_NAME}</span> (akses terbatas hanya file aplikasi ini).
              </p>
            </div>

            {driveConnected ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={loadingDriveList}
                  onClick={() => refreshDriveFiles()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-1.5 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-50 dark:hover:bg-graphite-800 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingDriveList ? 'animate-spin' : ''}`} />
                  Muat Ulang
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectDrive}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/50 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  Putuskan
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={connectingDrive}
                onClick={handleConnectDrive}
                className="inline-flex items-center gap-2.5 rounded-lg border border-graphite-300 dark:border-graphite-700 bg-white dark:bg-graphite-800 hover:bg-graphite-50 dark:hover:bg-graphite-700/80 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-graphite-800 dark:text-graphite-100 shadow-xs transition-colors shrink-0"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>{connectingDrive ? 'Menghubungkan...' : 'Hubungkan Google Drive'}</span>
              </button>
            )}
          </div>

          {!driveConnected ? (
            <div className="flex-1 p-8 flex flex-col items-center justify-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-petrol-50 dark:bg-petrol-950/50 border border-petrol-200 dark:border-petrol-800 flex items-center justify-center text-petrol-700 dark:text-petrol-400 mb-3">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
                Google Drive Belum Terhubung
              </h3>
              <p className="mt-1.5 max-w-md text-xs text-graphite-500 dark:text-graphite-400 leading-relaxed">
                Hubungkan akun Google Anda untuk mencadangkan data ERP secara online ke folder{' '}
                <span className="font-medium text-graphite-700 dark:text-graphite-200">{DRIVE_BACKUP_FOLDER_NAME}</span>,
                melihat riwayat arsip, serta mengunduhnya kembali kapan saja. Token otorisasi hanya disimpan di memori sesi aktif.
              </p>
              <button
                type="button"
                disabled={connectingDrive}
                onClick={handleConnectDrive}
                className="mt-5 inline-flex items-center gap-2.5 rounded-lg border border-graphite-300 dark:border-graphite-700 bg-white dark:bg-graphite-800 hover:bg-graphite-50 dark:hover:bg-graphite-700/80 disabled:opacity-60 px-4 py-2.5 text-xs font-semibold text-graphite-800 dark:text-graphite-100 shadow-xs transition-colors"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>{connectingDrive ? 'Menghubungkan Google Drive...' : 'Sign in with Google Drive'}</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left text-xs">
                <thead className="bg-graphite-50 dark:bg-graphite-800/60 text-graphite-500 dark:text-graphite-400 border-b border-graphite-200 dark:border-graphite-800">
                  <tr>
                    <th className="px-4 py-3 font-medium">Nama File Backup</th>
                    <th className="px-4 py-3 font-medium">Waktu Unggah</th>
                    <th className="px-4 py-3 font-medium">Ukuran</th>
                    <th className="px-4 py-3 font-medium text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-graphite-200 dark:divide-graphite-800">
                  {loadingDriveList ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-10 text-center text-graphite-500 dark:text-graphite-400">
                        Memuat daftar arsip backup dari Google Drive...
                      </td>
                    </tr>
                  ) : driveFiles.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-10 text-center text-graphite-500 dark:text-graphite-400">
                        Belum ada file backup di folder Google Drive. Klik &quot;Backup ke Google Drive&quot; untuk membuat arsip pertama.
                      </td>
                    </tr>
                  ) : (
                    driveFiles.map((file) => {
                      const isBusy = busyFileId === file.id;
                      return (
                        <tr key={file.id} className="hover:bg-graphite-50 dark:hover:bg-graphite-800/40">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-graphite-900 dark:text-graphite-100 break-all">
                              {file.name}
                            </div>
                            {file.description && (
                              <div className="text-[11px] text-graphite-500 dark:text-graphite-400 mt-0.5 line-clamp-1">
                                {file.description}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-graphite-600 dark:text-graphite-300 whitespace-nowrap">
                            {formatTimestamp(file.createdTime)}
                          </td>
                          <td className="px-4 py-3 font-mono-tabular text-graphite-700 dark:text-graphite-200 whitespace-nowrap">
                            {formatFileSize(file.size)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleDownloadFromDrive(file)}
                                className="inline-flex items-center gap-1 rounded-lg border border-graphite-200 dark:border-graphite-700 px-2.5 py-1.5 text-[11px] font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 disabled:opacity-50"
                                title="Unduh ke Komputer Lokal"
                              >
                                <Download className="w-3.5 h-3.5 text-petrol-700 dark:text-petrol-400" />
                                {isBusy ? 'Mengunduh...' : 'Unduh'}
                              </button>
                              {file.webViewLink && (
                                <a
                                  href={file.webViewLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 text-graphite-600 dark:text-graphite-300 hover:bg-graphite-100 dark:hover:bg-graphite-800"
                                  title="Buka di Google Drive"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              )}
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setDeleteTarget(file)}
                                className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
                                title="Hapus Backup dari Google Drive"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
          )}
        </div>
      </div>

      {/* Explicit Confirmation Modal for Deleting Google Drive File */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-graphite-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-6 my-auto max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-graphite-200 dark:border-graphite-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
                    Hapus Backup Google Drive?
                  </h3>
                  <p className="text-[11px] text-graphite-500 dark:text-graphite-400">
                    Konfirmasi penghapusan arsip online
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deletingDriveFile}
                onClick={() => setDeleteTarget(null)}
                className="text-graphite-400 hover:text-graphite-700 dark:hover:text-graphite-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs text-graphite-600 dark:text-graphite-300">
              <p>
                Anda akan menghapus file backup berikut dari folder Google Drive{' '}
                <span className="font-semibold text-graphite-900 dark:text-graphite-100">{DRIVE_BACKUP_FOLDER_NAME}</span>:
              </p>
              <div className="rounded-lg border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/50 p-3 space-y-1">
                <div className="font-semibold text-graphite-900 dark:text-graphite-100 break-all">
                  {deleteTarget.name}
                </div>
                <div className="text-[11px] text-graphite-500 dark:text-graphite-400">
                  Dibuat: {formatTimestamp(deleteTarget.createdTime)} · Ukuran: {formatFileSize(deleteTarget.size)}
                </div>
              </div>
              <p className="text-[11px] text-red-600 dark:text-red-400">
                Tindakan ini menghapus file dari Google Drive Anda dan tidak dapat dibatalkan dari portal ini.
              </p>
            </div>

            <div className="mt-5 pt-3 border-t border-graphite-200 dark:border-graphite-800 flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingDriveFile}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-graphite-200 dark:border-graphite-700 px-4 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-50 dark:hover:bg-graphite-800"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingDriveFile}
                onClick={handleConfirmDeleteDriveFile}
                className="rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white"
              >
                {deletingDriveFile ? 'Menghapus...' : 'Ya, Hapus File'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

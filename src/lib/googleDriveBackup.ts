import { GoogleAuthProvider, onAuthStateChanged, reauthenticateWithPopup } from 'firebase/auth';
import { auth } from './firebase';

export const SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;
export const DRIVE_BACKUP_FOLDER_NAME = 'LPK NusaGlobal Backups';

export interface DriveBackupFile {
  id: string;
  name: string;
  size: number;
  createdTime: string;
  modifiedTime: string;
  webViewLink?: string;
  description?: string;
}

export interface DriveConnectionState {
  connected: boolean;
  email: string | null;
  folderId: string | null;
}

// OAuth access token is strictly cached in memory only (never localStorage/sessionStorage).
let cachedAccessToken: string | null = null;
let cachedTokenUid: string | null = null;
let cachedDriveEmail: string | null = null;
let cachedFolderId: string | null = null;
let tokenExpiresAt = 0;

export function clearDriveSession(): void {
  cachedAccessToken = null;
  cachedTokenUid = null;
  cachedDriveEmail = null;
  cachedFolderId = null;
  tokenExpiresAt = 0;
}

// Clear in-memory Drive token whenever Firebase Auth user signs out or switches.
onAuthStateChanged(auth, (user) => {
  if (!user || (cachedTokenUid && user.uid !== cachedTokenUid)) {
    clearDriveSession();
  }
});

export function getDriveConnectionState(): DriveConnectionState {
  const valid =
    !!cachedAccessToken &&
    !!auth.currentUser &&
    cachedTokenUid === auth.currentUser.uid &&
    Date.now() < tokenExpiresAt;

  if (!valid && cachedAccessToken) {
    clearDriveSession();
  }

  return {
    connected: valid,
    email: valid ? cachedDriveEmail : null,
    folderId: valid ? cachedFolderId : null,
  };
}

export function getInMemoryDriveToken(): string | null {
  const state = getDriveConnectionState();
  return state.connected ? cachedAccessToken : null;
}

export async function connectGoogleDrive(): Promise<{ accessToken: string; email: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Anda harus login ke portal LPK terlebih dahulu sebelum menghubungkan Google Drive.');
  }

  const driveProvider = new GoogleAuthProvider();
  for (const scope of SCOPES) {
    driveProvider.addScope(scope);
  }
  driveProvider.setCustomParameters({
    prompt: 'consent select_account',
    ...(currentUser.email ? { login_hint: currentUser.email } : {}),
  });

  try {
    const result = await reauthenticateWithPopup(currentUser, driveProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Token akses Google Drive tidak diterima. Silakan coba otorisasi ulang.');
    }

    cachedAccessToken = credential.accessToken;
    cachedTokenUid = result.user.uid;
    cachedDriveEmail = result.user.email || currentUser.email || 'Akun Google Terhubung';
    cachedFolderId = null;
    tokenExpiresAt = Date.now() + 50 * 60 * 1000;

    return {
      accessToken: cachedAccessToken,
      email: cachedDriveEmail,
    };
  } catch (error: unknown) {
    const errCode =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';

    if (errCode === 'auth/user-mismatch') {
      throw new Error(
        `Pilih akun Google yang sama dengan akun login portal (${currentUser.email || 'akun aktif'}) untuk menghubungkan Google Drive.`
      );
    }
    if (errCode === 'auth/popup-blocked') {
      throw new Error('Jendela pop-up Google diblokir oleh browser. Izinkan pop-up lalu coba kembali.');
    }
    if (errCode === 'auth/popup-closed-by-user' || errCode === 'auth/cancelled-popup-request') {
      throw new Error('Otorisasi Google Drive dibatalkan oleh pengguna.');
    }
    throw error instanceof Error ? error : new Error('Gagal menghubungkan akun Google Drive.');
  }
}

async function driveFetch(url: string, accessToken: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);

  const response = await fetch(url, {
    ...init,
    headers,
  });

  if (response.status === 401) {
    clearDriveSession();
    throw new Error('Sesi akses Google Drive telah berakhir. Klik "Hubungkan Google Drive" untuk menyambungkan ulang.');
  }

  if (!response.ok) {
    let message = `Permintaan Google Drive gagal (HTTP ${response.status}).`;
    try {
      const errJson = (await response.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) {
        message = `Google Drive: ${errJson.error.message}`;
      }
    } catch {
      // ignore json parse errors
    }
    throw new Error(message);
  }

  return response;
}

export async function findOrCreateBackupFolder(accessToken: string): Promise<string> {
  if (cachedFolderId) return cachedFolderId;

  const q = `name = '${DRIVE_BACKUP_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&spaces=drive&pageSize=10`;

  const searchRes = await driveFetch(searchUrl, accessToken);
  const searchData = (await searchRes.json()) as { files?: Array<{ id: string; name: string }> };

  if (searchData.files && searchData.files.length > 0) {
    cachedFolderId = searchData.files[0].id;
    return cachedFolderId;
  }

  const createRes = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id,name', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: DRIVE_BACKUP_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
      description: 'Folder cadangan data internal LPK NusaGlobal ERP',
    }),
  });

  const created = (await createRes.json()) as { id: string };
  cachedFolderId = created.id;
  return created.id;
}

export async function listDriveBackups(accessToken: string, folderId: string): Promise<DriveBackupFile[]> {
  const q = `'${folderId}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`;
  const listUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&orderBy=createdTime%20desc&pageSize=50&fields=files(id,name,size,createdTime,modifiedTime,webViewLink,description)`;

  const res = await driveFetch(listUrl, accessToken);
  const data = (await res.json()) as {
    files?: Array<{
      id: string;
      name: string;
      size?: string;
      createdTime?: string;
      modifiedTime?: string;
      webViewLink?: string;
      description?: string;
    }>;
  };

  return (data.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    size: Number(f.size || 0),
    createdTime: f.createdTime || '',
    modifiedTime: f.modifiedTime || '',
    webViewLink: f.webViewLink,
    description: f.description,
  }));
}

export async function uploadBackupToDrive(
  accessToken: string,
  folderId: string,
  fileName: string,
  jsonContent: string,
  description: string
): Promise<DriveBackupFile> {
  const boundary = `lpk_backup_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const metadata = JSON.stringify({
    name: fileName,
    parents: [folderId],
    mimeType: 'application/json',
    description,
  });

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    metadata,
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    jsonContent,
    `--${boundary}--`,
  ].join('\r\n');

  const uploadUrl =
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime,modifiedTime,webViewLink,description';

  const res = await driveFetch(uploadUrl, accessToken, {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  const f = (await res.json()) as {
    id: string;
    name: string;
    size?: string;
    createdTime?: string;
    modifiedTime?: string;
    webViewLink?: string;
    description?: string;
  };

  return {
    id: f.id,
    name: f.name,
    size: Number(f.size || jsonContent.length),
    createdTime: f.createdTime || new Date().toISOString(),
    modifiedTime: f.modifiedTime || new Date().toISOString(),
    webViewLink: f.webViewLink,
    description: f.description,
  };
}

export async function downloadDriveBackup(accessToken: string, fileId: string): Promise<string> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await driveFetch(url, accessToken);
  return res.text();
}

export async function deleteDriveBackup(accessToken: string, fileId: string): Promise<void> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`;
  await driveFetch(url, accessToken, { method: 'DELETE' });
}

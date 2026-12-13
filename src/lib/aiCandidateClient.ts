export interface KtpAnalysisResult {
  isValidKtp: boolean;
  nik: string;
  fullName: string;
  birthPlace: string;
  birthDate: string;
  gender: string;
  address: string;
  religion: string;
  maritalStatus: string;
  occupation: string;
  confidence: 'tinggi' | 'sedang' | 'rendah';
  notes: string;
}

export interface PreparedKtpPayload {
  dataUrl: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}

const FIRESTORE_SAFE_DOC_BYTES = 400_000;

/**
 * Resize & compress uploaded KTP image/PDF so it works reliably both for AI OCR
 * and optional automatic attachment to Firestore candidate documents (<= 400 KB).
 */
export async function prepareKtpPayload(fileOrDataUrl: File | string): Promise<PreparedKtpPayload> {
  if (typeof fileOrDataUrl !== 'string') {
    const file = fileOrDataUrl;
    if (file.type === 'application/pdf') {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file PDF KTP.'));
        reader.readAsDataURL(file);
      });
      return {
        dataUrl,
        fileName: file.name.slice(0, 110) || `KTP_${Date.now()}.pdf`,
        mimeType: 'application/pdf',
        fileSizeBytes: Math.round((dataUrl.length * 3) / 4),
      };
    }

    const rawUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca file gambar KTP.'));
      reader.readAsDataURL(file);
    });
    const compressed = await compressKtpImageDataUrl(rawUrl);
    return {
      dataUrl: compressed,
      fileName: file.name.slice(0, 110) || `KTP_${Date.now()}.jpg`,
      mimeType: 'image/jpeg',
      fileSizeBytes: Math.round((compressed.length * 3) / 4),
    };
  }

  if (fileOrDataUrl.startsWith('data:application/pdf')) {
    return {
      dataUrl: fileOrDataUrl,
      fileName: `KTP_${Date.now()}.pdf`,
      mimeType: 'application/pdf',
      fileSizeBytes: Math.round((fileOrDataUrl.length * 3) / 4),
    };
  }

  const compressed = await compressKtpImageDataUrl(fileOrDataUrl);
  return {
    dataUrl: compressed,
    fileName: `KTP_${Date.now()}.jpg`,
    mimeType: 'image/jpeg',
    fileSizeBytes: Math.round((compressed.length * 3) / 4),
  };
}

async function compressKtpImageDataUrl(dataUrl: string): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1500;
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      let quality = 0.88;
      let result = canvas.toDataURL('image/jpeg', quality);
      while (result.length > FIRESTORE_SAFE_DOC_BYTES && quality > 0.45) {
        quality -= 0.1;
        result = canvas.toDataURL('image/jpeg', quality);
      }
      resolve(result);
    };
    img.onerror = () => reject(new Error('Gambar KTP tidak valid atau rusak.'));
    img.src = dataUrl;
  });
}

export async function analyzeKtpWithAI(imageDataUrl: string): Promise<KtpAnalysisResult> {
  const response = await fetch('/api/ai/analyze-ktp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageDataUrl }),
  });

  let data: { ok?: boolean; result?: KtpAnalysisResult; error?: string } = {};
  try {
    data = (await response.json()) as { ok?: boolean; result?: KtpAnalysisResult; error?: string };
  } catch {
    throw new Error(`Respons server AI tidak valid (HTTP ${response.status}).`);
  }

  if (!response.ok || !data.result) {
    throw new Error(data.error || `Gagal menganalisa KTP dengan AI (HTTP ${response.status}).`);
  }

  return data.result;
}

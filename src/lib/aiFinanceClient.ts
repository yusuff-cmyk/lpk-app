export interface ReceiptAnalysisResult {
  type: 'pemasukan' | 'pengeluaran';
  date: string;
  amount: number;
  category: string;
  division: string;
  description: string;
  merchantOrParty: string;
  receiptNumber: string;
  confidence: 'tinggi' | 'sedang' | 'rendah';
  analysisSummary: string;
}

export interface AnalyzeReceiptRequest {
  imageDataUrl: string;
  extraNote?: string;
  userName?: string;
  userRole?: string;
  userDivision?: string;
  defaultDate?: string;
}

/**
 * Resize and compress receipt image data URL so mobile uploads and AI OCR are fast and crisp.
 */
export async function prepareReceiptImageDataUrl(fileOrDataUrl: File | string): Promise<string> {
  if (typeof fileOrDataUrl !== 'string') {
    if (fileOrDataUrl.type === 'application/pdf') {
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file PDF nota.'));
        reader.readAsDataURL(fileOrDataUrl);
      });
    }
    const rawUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca gambar nota.'));
      reader.readAsDataURL(fileOrDataUrl);
    });
    return compressImageDataUrl(rawUrl);
  }
  if (fileOrDataUrl.startsWith('data:application/pdf')) {
    return fileOrDataUrl;
  }
  return compressImageDataUrl(fileOrDataUrl);
}

async function compressImageDataUrl(dataUrl: string): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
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
      resolve(canvas.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = () => reject(new Error('Gambar nota tidak valid atau rusak.'));
    img.src = dataUrl;
  });
}

export async function analyzeReceiptWithAI(
  payload: AnalyzeReceiptRequest
): Promise<ReceiptAnalysisResult> {
  const response = await fetch('/api/ai/analyze-receipt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  let data: { ok?: boolean; result?: ReceiptAnalysisResult; error?: string } = {};
  try {
    data = (await response.json()) as { ok?: boolean; result?: ReceiptAnalysisResult; error?: string };
  } catch {
    throw new Error(`Respons server AI tidak valid (HTTP ${response.status}).`);
  }

  if (!response.ok || !data.result) {
    throw new Error(data.error || `Gagal menganalisa dokumen (HTTP ${response.status}).`);
  }

  return data.result;
}

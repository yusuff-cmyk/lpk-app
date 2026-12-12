import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

interface AnalyzeReceiptBody {
  imageDataUrl?: string;
  extraNote?: string;
  userName?: string;
  userRole?: string;
  userDivision?: string;
  defaultDate?: string;
}

interface ParsedReceiptResult {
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

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractBase64Payload(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:([a-zA-Z0-9.+/-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  const mimeType = match[1].toLowerCase();
  const data = match[2].replace(/\s+/g, '');
  if (!ALLOWED_MIME_TYPES.has(mimeType) || data.length < 16) {
    return null;
  }
  return { mimeType, data };
}

function normalizeDateString(raw: unknown, fallbackDate: string): string {
  if (typeof raw !== 'string') return fallbackDate;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  return fallbackDate;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/analyze-receipt', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Kunci API Gemini belum tersedia di lingkungan server. Periksa pengaturan kunci API di panel Settings > Secrets.',
      });
      return;
    }

    const body = (req.body || {}) as AnalyzeReceiptBody;
    if (!body.imageDataUrl || typeof body.imageDataUrl !== 'string') {
      res.status(400).json({ error: 'Lampiran foto nota, kwitansi, atau dokumen wajib dikirimkan.' });
      return;
    }

    const parsedFile = extractBase64Payload(body.imageDataUrl);
    if (!parsedFile) {
      res.status(400).json({
        error: 'Format dokumen tidak didukung. Gunakan foto JPG, PNG, WebP, atau file PDF.',
      });
      return;
    }

    const fallbackDate =
      typeof body.defaultDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.defaultDate)
        ? body.defaultDate
        : new Date().toISOString().slice(0, 10);

    const userContext = [
      body.userName ? `Nama Staf: ${body.userName}` : '',
      body.userRole ? `Jabatan: ${body.userRole}` : '',
      body.userDivision ? `Divisi Default: ${body.userDivision}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    const promptText = [
      'Analisa gambar/dokumen nota, kwitansi, bukti transfer, atau catatan keuangan ini untuk sistem akuntansi LPK (Lembaga Penyalur Kerja).',
      userContext ? `Profil pengguna yang menginput: ${userContext}.` : '',
      body.extraNote ? `Catatan tambahan dari pengguna: "${body.extraNote}".` : '',
      `Tanggal referensi hari ini: ${fallbackDate}.`,
      'Ekstrak nominal total akhir (bukan kembalian/uang tunai dibayar jika ada total belanja), tanggal transaksi (format YYYY-MM-DD), jenis arus kas (pemasukan atau pengeluaran), kategori akuntansi LPK yang sesuai, divisi terkait, nomor nota/kwitansi, nama toko/pihak terkait, serta ringkasan keterangan transaksi dalam bahasa Indonesia yang rapi.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: parsedFile.mimeType,
                data: parsedFile.data,
              },
            },
            { text: promptText },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Anda adalah analis akuntansi & OCR keuangan senior di perusahaan LPK (Lembaga Penyalur Kerja) Indonesia. Baca nota belanja, kwitansi resmi, struk kasir, bukti transfer bank/QRIS, maupun catatan tulisan tangan secara akurat. Kembalikan angka nominal total transaksi sebagai bilangan bulat IDR tanpa titik/koma. Jika nota pembelian barang/jasa/operasional/biaya pelatihan/paspor/konsumsi/transport, jenisnya adalah "pengeluaran". Jika bukti penerimaan uang dari peserta/sponsor/klien masuk ke kas LPK, jenisnya adalah "pemasukan". Gunakan kategori ringkas (maks 60 karakter) dan keterangan jelas (maks 180 karakter) yang menyertakan nama toko/pihak dan barang/jasa utama.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              type: {
                type: Type.STRING,
                description: 'Harus tepat "pemasukan" atau "pengeluaran".',
              },
              date: {
                type: Type.STRING,
                description: 'Tanggal transaksi format YYYY-MM-DD, atau string kosong jika tidak terbaca.',
              },
              amount: {
                type: Type.INTEGER,
                description: 'Nominal total transaksi akhir dalam Rupiah (bilangan bulat > 0).',
              },
              category: {
                type: Type.STRING,
                description:
                  'Kategori transaksi LPK, misal: Operasional Kantor, Biaya Pelatihan & Asrama, Transportasi & Akomodasi, Konsumsi & Rapat, Dokumen Paspor & Visa, Komisi Sponsor, Pembayaran Peserta, Utilitas & Internet, Lainnya.',
              },
              division: {
                type: Type.STRING,
                description:
                  'Divisi LPK terkait, misal: Keuangan & Akuntansi, Administrasi Pendaftaran, Human Resources & Pelatihan, Operasional Penempatan, Pemasaran & Rekrutmen, Eksekutif & Manajemen.',
              },
              description: {
                type: Type.STRING,
                description:
                  'Keterangan transaksi ringkas untuk buku kas (maks 180 karakter) mencakup toko/pihak, item utama, dan nomor nota jika ada.',
              },
              merchantOrParty: {
                type: Type.STRING,
                description: 'Nama toko, vendor, klinik MCU, pengirim, atau penerima dana.',
              },
              receiptNumber: {
                type: Type.STRING,
                description: 'Nomor nota/kwitansi/referensi jika tercantum, atau "-" jika tidak ada.',
              },
              confidence: {
                type: Type.STRING,
                description: 'Tingkat kejelasan pembacaan dokumen: "tinggi", "sedang", atau "rendah".',
              },
              analysisSummary: {
                type: Type.STRING,
                description: 'Penjelasan singkat item/rincian yang berhasil dibaca AI dari nota/dokumen.',
              },
            },
            required: [
              'type',
              'date',
              'amount',
              'category',
              'division',
              'description',
              'merchantOrParty',
              'receiptNumber',
              'confidence',
              'analysisSummary',
            ],
          },
        },
      });

      const rawText = (response.text || '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'AI tidak mengembalikan hasil pembacaan dokumen. Pastikan foto nota terlihat jelas.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Partial<ParsedReceiptResult>;
      const normalizedType = parsed.type === 'pemasukan' ? 'pemasukan' : 'pengeluaran';
      const normalizedAmount = Math.max(0, Math.round(Number(parsed.amount) || 0));
      const normalizedConfidence =
        parsed.confidence === 'tinggi' || parsed.confidence === 'rendah'
          ? parsed.confidence
          : 'sedang';

      const result: ParsedReceiptResult = {
        type: normalizedType,
        date: normalizeDateString(parsed.date, fallbackDate),
        amount: normalizedAmount,
        category: String(parsed.category || 'Operasional Kantor').trim().slice(0, 60) || 'Operasional Kantor',
        division:
          String(parsed.division || body.userDivision || 'Keuangan & Akuntansi').trim().slice(0, 60) ||
          'Keuangan & Akuntansi',
        description:
          String(parsed.description || parsed.analysisSummary || 'Transaksi dari hasil scan dokumen').trim().slice(0, 195),
        merchantOrParty: String(parsed.merchantOrParty || '-').trim().slice(0, 100),
        receiptNumber: String(parsed.receiptNumber || '-').trim().slice(0, 60),
        confidence: normalizedConfidence,
        analysisSummary: String(parsed.analysisSummary || '').trim().slice(0, 300),
      };

      res.json({ ok: true, result });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error('Gemini analyze-receipt error:', msg);

      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
        res.status(403).json({
          error:
            'Akses Gemini API ditolak atau kunci API tidak valid. Periksa kunci API pada panel Settings > Secrets.',
        });
        return;
      }
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
        res.status(429).json({
          error:
            'Kuota Gemini API sementara terlampaui. Coba beberapa saat lagi atau periksa kuota kunci API di Settings > Secrets.',
        });
        return;
      }
      res.status(500).json({
        error: `Gagal menganalisa dokumen dengan AI: ${msg}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('sw.js')) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            } else if (filePath.endsWith('.webmanifest')) {
              res.setHeader('Content-Type', 'application/manifest+json');
            }
          },
        })
      );
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`LPK NusaGlobal ERP server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

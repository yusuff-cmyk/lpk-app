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

interface AnalyzeKtpBody {
  imageDataUrl?: string;
}

interface ParsedKtpResult {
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

function formatKtpName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  // Indonesian KTPs are typically printed in ALL CAPS; convert cleanly to Title Case
  const isAllUpper = cleaned === cleaned.toUpperCase();
  if (!isAllUpper) return cleaned.slice(0, 120);
  return cleaned
    .split(' ')
    .map((word) => {
      if (!word) return '';
      if (/^(?:[A-Z]\.)+$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ')
    .slice(0, 120);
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

  app.post('/api/ai/analyze-ktp', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Kunci API Gemini belum tersedia di lingkungan server. Periksa pengaturan kunci API di panel Settings > Secrets.',
      });
      return;
    }

    const body = (req.body || {}) as AnalyzeKtpBody;
    if (!body.imageDataUrl || typeof body.imageDataUrl !== 'string') {
      res.status(400).json({ error: 'Foto, scan, atau file KTP peserta wajib dikirimkan.' });
      return;
    }

    const parsedFile = extractBase64Payload(body.imageDataUrl);
    if (!parsedFile) {
      res.status(400).json({
        error: 'Format dokumen KTP tidak didukung. Gunakan foto JPG, PNG, WebP, atau PDF.',
      });
      return;
    }

    const promptText = [
      'Analisa gambar/dokumen Kartu Tanda Penduduk (e-KTP / KTP Indonesia) ini untuk formulir pendaftaran peserta LPK.',
      'Ekstrak seluruh kolom identitas resmi yang tertera secara teliti: NIK (16 digit angka tanpa spasi/tanda baca), Nama Lengkap, Tempat Lahir, Tanggal Lahir, Jenis Kelamin, Alamat lengkap (Jalan/Dusun, RT/RW, Kel/Desa, Kecamatan, Kota/Kabupaten, Provinsi), Agama, Status Perkawinan, dan Pekerjaan.',
      'Jika ada karakter yang buram atau terpotong, jangan mengarang angka NIK—ekstrak hanya angka yang jelas terlihat dan jelaskan pada kolom notes.',
    ].join('\n');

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
            'Anda adalah sistem OCR & ekstraksi identitas resmi Indonesia (e-KTP) untuk pendaftaran calon pekerja migran di LPK. Baca setiap kolom KTP dengan akurasi tinggi. NIK Indonesia terdiri dari 16 digit angka (perhatikan kemiripan angka 0/O, 1/I, 5/S, 6/G, 8/B agar selalu menghasilkan digit numerik yang valid). Kembalikan isValidKtp=false jika gambar bukan KTP atau sama sekali tidak terbaca.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isValidKtp: {
                type: Type.BOOLEAN,
                description: 'True jika dokumen adalah KTP / e-KTP Indonesia yang dapat dikenali.',
              },
              nik: {
                type: Type.STRING,
                description: '16 digit angka NIK KTP tanpa spasi atau strip. Kosongkan jika tidak terbaca.',
              },
              fullName: {
                type: Type.STRING,
                description: 'Nama lengkap sesuai kolom Nama di KTP.',
              },
              birthPlace: {
                type: Type.STRING,
                description: 'Tempat lahir peserta pada kolom Tempat/Tgl Lahir.',
              },
              birthDate: {
                type: Type.STRING,
                description: 'Tanggal lahir format DD-MM-YYYY sesuai KTP.',
              },
              gender: {
                type: Type.STRING,
                description: '"Laki-laki" atau "Perempuan", atau kosong jika tidak terbaca.',
              },
              address: {
                type: Type.STRING,
                description: 'Alamat lengkap KTP digabung rapi (Alamat, RT/RW, Kel/Desa, Kecamatan, Kab/Kota, Provinsi).',
              },
              religion: {
                type: Type.STRING,
                description: 'Agama sesuai KTP.',
              },
              maritalStatus: {
                type: Type.STRING,
                description: 'Status perkawinan sesuai KTP.',
              },
              occupation: {
                type: Type.STRING,
                description: 'Pekerjaan sesuai KTP.',
              },
              confidence: {
                type: Type.STRING,
                description: 'Tingkat kejelasan pembacaan KTP: "tinggi", "sedang", atau "rendah".',
              },
              notes: {
                type: Type.STRING,
                description: 'Catatan singkat bahasa Indonesia mengenai kejelasan foto atau bagian yang perlu dicek ulang.',
              },
            },
            required: [
              'isValidKtp',
              'nik',
              'fullName',
              'birthPlace',
              'birthDate',
              'gender',
              'address',
              'religion',
              'maritalStatus',
              'occupation',
              'confidence',
              'notes',
            ],
          },
        },
      });

      const rawText = (response.text || '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'AI tidak mengembalikan hasil pembacaan KTP. Pastikan foto KTP terang dan jelas.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as Partial<ParsedKtpResult>;
      const cleanNik = String(parsed.nik || '')
        .replace(/\D/g, '')
        .slice(0, 16);
      const normalizedConfidence =
        parsed.confidence === 'tinggi' || parsed.confidence === 'rendah'
          ? parsed.confidence
          : 'sedang';

      const result: ParsedKtpResult = {
        isValidKtp: Boolean(parsed.isValidKtp),
        nik: cleanNik,
        fullName: formatKtpName(parsed.fullName),
        birthPlace: formatKtpName(parsed.birthPlace).slice(0, 80),
        birthDate: String(parsed.birthDate || '').trim().slice(0, 30),
        gender: String(parsed.gender || '').trim().slice(0, 30),
        address: String(parsed.address || '').trim().replace(/\s+/g, ' ').slice(0, 260),
        religion: formatKtpName(parsed.religion).slice(0, 40),
        maritalStatus: formatKtpName(parsed.maritalStatus).slice(0, 40),
        occupation: formatKtpName(parsed.occupation).slice(0, 80),
        confidence: normalizedConfidence,
        notes: String(parsed.notes || '').trim().slice(0, 240),
      };

      res.json({ ok: true, result });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error('Gemini analyze-ktp error:', msg);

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
        error: `Gagal menganalisa KTP dengan AI: ${msg}`,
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

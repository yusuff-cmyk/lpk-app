export type ScannerDpi = 150 | 200 | 300;
export type ScannerColorMode = 'RGB24' | 'Grayscale8' | 'BlackAndWhite1';
export type ScannerInputSource = 'Platen' | 'Feeder';

export interface ESCLScanOptions {
  dpi: ScannerDpi;
  colorMode: ScannerColorMode;
  inputSource: ScannerInputSource;
}

export interface ScannerConnectionResult {
  ok: boolean;
  model?: string;
  message: string;
  isMixedContent?: boolean;
}

export interface VideoInputDeviceOption {
  deviceId: string;
  label: string;
}

export async function listWebcamDevices(): Promise<VideoInputDeviceOption[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices
    .filter((d) => d.kind === 'videoinput')
    .map((d, idx) => ({
      deviceId: d.deviceId,
      label: d.label || `Webcam / Kamera #${idx + 1}`,
    }));
}

export function normalizeScannerBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

function isMixedContentBlocked(targetUrl: string): boolean {
  if (typeof window === 'undefined') return false;
  const isHttpsPage = window.location.protocol === 'https:';
  const isHttpTarget = /^http:\/\//i.test(targetUrl);
  const isLocalhost = /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(targetUrl);
  return isHttpsPage && isHttpTarget && !isLocalhost;
}

export async function testESCLConnection(rawUrl: string): Promise<ScannerConnectionResult> {
  const baseUrl = normalizeScannerBaseUrl(rawUrl);
  if (!baseUrl) {
    return { ok: false, message: 'Masukkan alamat IP printer/scanner atau URL bridge lokal terlebih dahulu.' };
  }

  if (isMixedContentBlocked(baseUrl)) {
    return {
      ok: false,
      isMixedContent: true,
      message:
        'Browser memblokir koneksi HTTP ke IP jaringan lokal dari halaman HTTPS. Gunakan jembatan lokal HTTPS / http://localhost, atau pindai lewat utilitas scanner OS lalu unggah di panel bawah.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(`${baseUrl}/eSCL/ScannerCapabilities`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        ok: false,
        message: `Perangkat merespons HTTP ${res.status}. Pastikan fitur AirScan / eSCL aktif pada printer/scanner.`,
      };
    }
    const xml = await res.text();
    const match = xml.match(/<(?:pwg:)?MakeAndModel>([^<]+)<\/(?:pwg:)?MakeAndModel>/i);
    const model = match?.[1]?.trim() || 'Perangkat Scanner / MFP eSCL';
    return {
      ok: true,
      model,
      message: `Terhubung ke ${model}. Siap memindai dokumen.`,
    };
  } catch (err) {
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return {
      ok: false,
      message: isAbort
        ? 'Koneksi timeout. Pastikan printer/scanner menyala dan berada dalam jaringan yang sama.'
        : 'Tidak dapat terhubung langsung (diblokir CORS browser atau alamat bridge tidak aktif). Gunakan utilitas scanner komputer lalu muat hasilnya di bawah.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function triggerESCLScan(
  rawUrl: string,
  opts: ESCLScanOptions
): Promise<{ dataUrl: string; mimeType: string; fileName: string }> {
  const baseUrl = normalizeScannerBaseUrl(rawUrl);
  if (!baseUrl) {
    throw new Error('Alamat scanner / printer belum diisi.');
  }
  if (isMixedContentBlocked(baseUrl)) {
    throw new Error(
      'Koneksi HTTP ke IP LAN diblokir oleh kebijakan HTTPS browser. Gunakan localhost bridge atau impor hasil scan dari utilitas scanner.'
    );
  }

  const scanSettingsXml = `<?xml version="1.0" encoding="UTF-8"?>
<scan:ScanSettings xmlns:scan="http://schemas.hp.com/imaging/escl/2011/05/03" xmlns:pwg="http://www.pwg.org/schemas/2010/12/sm">
  <pwg:Version>2.6</pwg:Version>
  <pwg:ScanRegions>
    <pwg:ScanRegion>
      <pwg:ContentRegionUnits>escl:ThreeHundredthsOfInches</pwg:ContentRegionUnits>
      <pwg:XOffset>0</pwg:XOffset>
      <pwg:YOffset>0</pwg:YOffset>
      <pwg:Width>2550</pwg:Width>
      <pwg:Height>3508</pwg:Height>
    </pwg:ScanRegion>
  </pwg:ScanRegions>
  <pwg:InputSource>${opts.inputSource}</pwg:InputSource>
  <scan:ColorMode>${opts.colorMode}</scan:ColorMode>
  <scan:XResolution>${opts.dpi}</scan:XResolution>
  <scan:YResolution>${opts.dpi}</scan:YResolution>
  <pwg:DocumentFormat>image/jpeg</pwg:DocumentFormat>
</scan:ScanSettings>`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const jobRes = await fetch(`${baseUrl}/eSCL/ScanJobs`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/xml; charset=utf-8' },
      body: scanSettingsXml,
      signal: controller.signal,
    });

    if (!jobRes.ok) {
      throw new Error(`Printer/Scanner menolak perintah scan (HTTP ${jobRes.status}).`);
    }

    const locationHeader = jobRes.headers.get('Location');
    if (!locationHeader) {
      throw new Error(
        'Scanner tidak mengembalikan header Location (pastikan Access-Control-Expose-Headers: Location aktif pada bridge).'
      );
    }

    const jobUrl = locationHeader.startsWith('http')
      ? locationHeader.replace(/\/+$/, '')
      : `${baseUrl}${locationHeader.startsWith('/') ? '' : '/'}${locationHeader}`.replace(/\/+$/, '');

    const docRes = await fetch(`${jobUrl}/NextDocument`, {
      method: 'GET',
      signal: controller.signal,
    });

    if (!docRes.ok) {
      throw new Error(`Gagal mengambil hasil scan dari printer/scanner (HTTP ${docRes.status}).`);
    }

    const blob = await docRes.blob();
    const mimeType = blob.type || 'image/jpeg';
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Gagal membaca aliran gambar dari scanner.'));
      reader.readAsDataURL(blob);
    });

    return {
      dataUrl,
      mimeType,
      fileName: `scanner_mfp_${Date.now()}.${mimeType.includes('pdf') ? 'pdf' : 'jpg'}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

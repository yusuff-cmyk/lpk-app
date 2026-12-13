import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, HelpCircle, Smartphone, X } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export const MobileInstallQRCard: React.FC = () => {
  const [appUrl, setAppUrl] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const targetUrl = window.location.origin;
    setAppUrl(targetUrl);

    QRCode.toDataURL(targetUrl, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#144850',
        light: '#FFFFFF',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, []);

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="mt-6 pt-5 border-t border-graphite-200 dark:border-graphite-800">
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-50/80 dark:bg-graphite-800/35 p-3.5 flex flex-col sm:flex-row items-center sm:items-start gap-4">
        {/* Crisp white quiet-zone container so QR code scans reliably in both light & dark mode */}
        <div className="shrink-0 rounded-lg bg-white p-2 border border-graphite-200">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="QR Code Install Aplikasi Mobile LPK NusaGlobal ERP"
              className="w-24 h-24 block"
            />
          ) : (
            <div className="w-24 h-24 flex items-center justify-center text-[11px] text-graphite-400">
              Memuat QR...
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 text-center sm:text-left">
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs font-semibold text-graphite-900 dark:text-graphite-100">
            <Smartphone className="w-3.5 h-3.5 text-petrol-700 dark:text-petrol-400 shrink-0" />
            <span>Install Aplikasi Mobile (PWA)</span>
          </div>
          <p className="mt-1 text-[11px] text-graphite-600 dark:text-graphite-300 leading-relaxed">
            Scan QR Code dengan kamera HP staf untuk membuka dan menginstall aplikasi langsung ke layar utama Android / iPhone.
          </p>

          <div className="mt-2.5 flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-2.5 py-1.5 text-[11px] font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  Salin Link
                </>
              )}
            </button>
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download="qr-install-lpk-nusaglobal.png"
                className="inline-flex items-center gap-1 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-2.5 py-1.5 text-[11px] font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors"
              >
                <Download className="w-3 h-3" />
                Unduh QR
              </a>
            )}
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-2.5 py-1.5 text-[11px] font-medium text-petrol-700 dark:text-petrol-400 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors"
            >
              <HelpCircle className="w-3 h-3" />
              Panduan HP
            </button>
          </div>
        </div>
      </div>

      {guideOpen && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-graphite-950/60 p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-6 my-auto max-h-[calc(100dvh-2rem)] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-graphite-200 dark:border-graphite-800">
              <h3 className="text-base font-semibold text-graphite-900 dark:text-graphite-100">
                Cara Install Aplikasi di HP Staf
              </h3>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="p-1 text-graphite-400 hover:text-graphite-700 dark:hover:text-graphite-200"
                aria-label="Tutup panduan install"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs text-graphite-600 dark:text-graphite-300">
              <div className="rounded-lg border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-3">
                <div className="font-semibold text-graphite-900 dark:text-graphite-100 mb-1.5">
                  Android (Google Chrome)
                </div>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Scan QR Code lalu buka tautan di browser Chrome.</li>
                  <li>Ketuk tombol <strong>Install Aplikasi</strong> di bagian atas atau ikon menu titik tiga (⋮).</li>
                  <li>Pilih <strong>Install aplikasi</strong> / <strong>Tambahkan ke layar utama</strong>.</li>
                </ol>
              </div>

              <div className="rounded-lg border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-3">
                <div className="font-semibold text-graphite-900 dark:text-graphite-100 mb-1.5">
                  iPhone / iPad (Safari)
                </div>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Scan QR Code lalu buka tautan menggunakan browser <strong>Safari</strong>.</li>
                  <li>Ketuk ikon <strong>Bagikan (Share)</strong> di bilah bawah Safari.</li>
                  <li>Pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong> lalu ketuk <strong>Tambah</strong>.</li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="mt-5 w-full rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 py-2 text-xs font-semibold text-white transition-colors"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

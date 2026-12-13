import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Globe2,
  LogOut,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Upload,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { localNowTimeLabel } from '../lib/formatters';
import { FIELD_LIMITS } from '../types/lpk';

interface AttendanceSelfieGateProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const NOTE_PRESETS = [
  'Hadir di Kantor Pusat',
  'Kunjungan Lapangan / Rekrutmen',
  'Tugas Luar / Pengurusan Dokumen',
  'Kerja Jarak Jauh (WFH)',
];

async function compressSelfieDataUrl(sourceUrl: string): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 640;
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
        resolve(sourceUrl);
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => reject(new Error('Foto selfie tidak valid atau gagal diproses.'));
    img.src = sourceUrl;
  });
}

export const AttendanceSelfieGate: React.FC<AttendanceSelfieGateProps> = ({
  theme,
  onToggleTheme,
}) => {
  const {
    firebaseUser,
    profile,
    activeRole,
    attendanceDateKey,
    submitDailyAttendance,
    logout,
  } = useAuth();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileFallbackRef = useRef<HTMLInputElement | null>(null);

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedSelfie, setCapturedSelfie] = useState<string | null>(null);
  const [notes, setNotes] = useState('Hadir di Kantor Pusat');
  const [nowClock, setNowClock] = useState(() => localNowTimeLabel());
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowClock(localNowTimeLabel());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      setDevices(all.filter((d) => d.kind === 'videoinput'));
    } catch {
      // ignore enumeration errors
    }
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Browser ini tidak mendukung pratinjau kamera langsung. Gunakan tombol Ambil dari Kamera Perangkat di bawah.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: selectedDeviceId
          ? { deviceId: { exact: selectedDeviceId }, width: { ideal: 960 }, height: { ideal: 720 } }
          : { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      refreshDevices();
    } catch {
      setCameraError(
        'Kamera tidak dapat diakses. Izinkan akses kamera pada browser lalu klik Muat Ulang Kamera, atau gunakan Kamera Perangkat.'
      );
    }
  }, [selectedDeviceId, stopCamera, refreshDevices]);

  useEffect(() => {
    if (!capturedSelfie) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [capturedSelfie, startCamera, stopCamera]);

  const handleCaptureSelfie = () => {
    setSubmitError(null);
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Kamera belum siap. Tunggu gambar tampil lalu tekan tombol lagi.');
      return;
    }

    const maxDim = 640;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      const scale = maxDim / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Mirror horizontally to match natural selfie preview
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    setCapturedSelfie(dataUrl);
  };

  const handleFallbackFileChange = async (file: File) => {
    setSubmitError(null);
    try {
      const raw = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca foto dari perangkat.'));
        reader.readAsDataURL(file);
      });
      const compressed = await compressSelfieDataUrl(raw);
      setCapturedSelfie(compressed);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal memproses foto selfie.');
    }
  };

  const handleConfirmAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capturedSelfie || submitting) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      await submitDailyAttendance(capturedSelfie, notes);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal menyimpan absensi harian.');
    } finally {
      setSubmitting(false);
    }
  };

  const formattedDate = new Date(`${attendanceDateKey}T00:00:00`).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const staffName = profile?.displayName || firebaseUser?.displayName || 'Karyawan LPK';
  const roleLabel = activeRole?.name || profile?.roleId || 'Staf LPK';
  const divisionLabel = activeRole?.division || profile?.division || 'Internal LPK';

  return (
    <div className="min-h-screen bg-graphite-50 dark:bg-graphite-950 text-graphite-900 dark:text-graphite-100 flex flex-col">
      {/* Top Bar */}
      <header className="h-16 px-4 sm:px-8 border-b border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="w-8 h-8 rounded-lg bg-petrol-700 dark:bg-petrol-600 flex items-center justify-center text-white shrink-0">
            <Globe2 className="w-4 h-4" />
          </div>
          <span className="text-sm font-semibold tracking-tight">LPK NusaGlobal</span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-lg border border-graphite-200 dark:border-graphite-800 text-graphite-600 dark:text-graphite-300 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors"
            aria-label="Ganti mode terang atau gelap"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Akun
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Info Panel */}
          <div className="lg:col-span-5 rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="text-xs font-semibold text-petrol-700 dark:text-petrol-400">
                Verifikasi Kehadiran Harian
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-graphite-900 dark:text-graphite-100">
                Absensi Selfie Masuk Portal
              </h1>
              <p className="text-xs sm:text-sm text-graphite-600 dark:text-graphite-300 leading-relaxed">
                Sesuai kebijakan sesi kerja internal LPK, verifikasi selfie diperlukan satu kali pada awal masuk di setiap hari kalender. Jika Anda logout lalu masuk kembali pada tanggal yang sama, portal langsung terbuka tanpa verifikasi ulang.
              </p>

              <div className="pt-4 border-t border-graphite-200 dark:border-graphite-800 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-graphite-500 dark:text-graphite-400">Karyawan</span>
                  <span className="font-semibold text-graphite-900 dark:text-graphite-100 text-right truncate">
                    {staffName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-graphite-500 dark:text-graphite-400">Role & Divisi</span>
                  <span className="font-medium text-graphite-800 dark:text-graphite-200 text-right">
                    {roleLabel} · {divisionLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-graphite-500 dark:text-graphite-400">Tanggal Absen</span>
                  <span className="font-medium text-graphite-800 dark:text-graphite-200 text-right">
                    {formattedDate}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-graphite-500 dark:text-graphite-400">Jam Lokal</span>
                  <span className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-petrol-700 dark:text-petrol-400">
                    <Clock className="w-3.5 h-3.5" />
                    {nowClock}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-graphite-200 dark:border-graphite-800 text-[11px] text-graphite-500 dark:text-graphite-400">
              Pastikan wajah terlihat jelas di dalam bingkai kamera sebelum menekan tombol konfirmasi kehadiran.
            </div>
          </div>

          {/* Right Selfie Capture Panel */}
          <form
            onSubmit={handleConfirmAttendance}
            className="lg:col-span-7 rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-6 flex flex-col justify-between gap-5"
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
                  {capturedSelfie ? 'Pratinjau Selfie Kehadiran' : 'Kamera Selfie Langsung'}
                </span>
                {!capturedSelfie && devices.length > 1 && (
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                    className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-2.5 py-1.5 text-xs text-graphite-900 dark:text-graphite-100 max-w-[210px]"
                  >
                    <option value="">Kamera Depan Default</option>
                    {devices.map((dev, idx) => (
                      <option key={dev.deviceId} value={dev.deviceId}>
                        {dev.label || `Kamera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Camera Viewport / Preview */}
              <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-graphite-950 border border-graphite-200 dark:border-graphite-800 flex items-center justify-center">
                {capturedSelfie ? (
                  <img
                    src={capturedSelfie}
                    alt="Foto Selfie Kehadiran"
                    className="w-full h-full object-cover"
                  />
                ) : cameraError ? (
                  <div className="p-6 text-center space-y-3 max-w-sm">
                    <p className="text-xs text-amber-300 leading-relaxed">{cameraError}</p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={startCamera}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-graphite-800 hover:bg-graphite-700 px-3 py-2 text-xs font-medium text-white"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Muat Ulang Kamera
                      </button>
                      <button
                        type="button"
                        onClick={() => fileFallbackRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 px-3 py-2 text-xs font-semibold text-white"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Kamera Perangkat
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover -scale-x-100"
                    />
                    {/* Subtle Face Frame Guide */}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="w-44 h-56 sm:w-52 sm:h-64 rounded-full border-2 border-dashed border-white/60" />
                    </div>
                  </>
                )}

                <input
                  ref={fileFallbackRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (file) handleFallbackFileChange(file);
                  }}
                />
              </div>

              {/* Optional Attendance Note */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-medium text-graphite-700 dark:text-graphite-300">
                    Keterangan Lokasi / Aktivitas Kerja
                  </label>
                  <span className="text-[11px] text-graphite-400 font-mono-tabular">
                    {notes.length}/{FIELD_LIMITS.ATTENDANCE_NOTES_MAX}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {NOTE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNotes(preset)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                        notes === preset
                          ? 'bg-petrol-700 border-petrol-700 dark:bg-petrol-600 dark:border-petrol-600 text-white'
                          : 'border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 text-graphite-600 dark:text-graphite-300 hover:bg-graphite-100 dark:hover:bg-graphite-700'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.ATTENDANCE_NOTES_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Hadir di Kantor Pusat / Tugas Lapangan"
                  className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs text-graphite-900 dark:text-graphite-100"
                />
              </div>

              {submitError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-3 text-xs text-red-700 dark:text-red-300">
                  {submitError}
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="pt-3 border-t border-graphite-200 dark:border-graphite-800 flex flex-wrap items-center justify-between gap-3">
              {!capturedSelfie ? (
                <>
                  <button
                    type="button"
                    onClick={() => fileFallbackRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3.5 py-2.5 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Kamera Perangkat
                  </button>
                  <button
                    type="button"
                    disabled={!cameraActive}
                    onClick={handleCaptureSelfie}
                    className="inline-flex items-center gap-2 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-50 px-5 py-2.5 text-xs font-semibold text-white transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                    Ambil Foto Selfie
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setSubmitError(null);
                      setCapturedSelfie(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-4 py-2.5 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Foto Ulang
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-5 py-2.5 text-xs font-semibold text-white transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {submitting ? 'Menyimpan Absensi...' : 'Verifikasi Hadir & Masuk Portal'}
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      </main>
    </div>
  );
};

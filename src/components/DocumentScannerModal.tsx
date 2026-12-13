import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  FlipHorizontal,
  Printer,
  QrCode,
  RefreshCw,
  RotateCw,
  ScanLine,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import {
  listWebcamDevices,
  testESCLConnection,
  triggerESCLScan,
  type ScannerColorMode,
  type ScannerDpi,
  type ScannerInputSource,
  type VideoInputDeviceOption,
} from '../lib/scannerBridge';
import {
  CANDIDATE_DOC_TYPES,
  FIELD_LIMITS,
  type CandidateDocType,
  type PendingScannedDoc,
} from '../types/lpk';

export type ScannerSourceMode = 'webcam' | 'printer' | 'upload';

export interface WebcamDetectedParticipantData {
  raw: string;
  nik?: string;
  sponsorCode?: string;
  fullName?: string;
  phone?: string;
}

interface DocumentScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAttach: (docItem: PendingScannedDoc) => void;
  defaultDocType?: CandidateDocType;
  initialMode?: ScannerSourceMode;
  autoAnalyzeKtp?: boolean;
  onAnalyzeKtp?: (docItem: PendingScannedDoc) => void;
  onDetectedParticipantData?: (data: WebcamDetectedParticipantData) => void;
}

type FilterMode = 'original' | 'enhance' | 'bw_scan';

interface BarcodeDetectorInstance {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

const SCANNER_URL_STORAGE_KEY = 'lpk_escl_scanner_url';

function parseDetectedCodePayload(raw: string): WebcamDetectedParticipantData {
  const trimmed = raw.trim();
  const result: WebcamDetectedParticipantData = { raw: trimmed };

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (typeof parsed.nik === 'string' && /^\d{16}$/.test(parsed.nik.trim())) {
        result.nik = parsed.nik.trim();
      }
      if (typeof parsed.fullName === 'string' && parsed.fullName.trim().length >= 2) {
        result.fullName = parsed.fullName.trim();
      } else if (typeof parsed.nama === 'string' && parsed.nama.trim().length >= 2) {
        result.fullName = parsed.nama.trim();
      }
      if (typeof parsed.phone === 'string' && parsed.phone.trim().length >= 8) {
        result.phone = parsed.phone.trim();
      }
      if (typeof parsed.sponsorCode === 'string' && /^SPN-\d{3,6}$/i.test(parsed.sponsorCode.trim())) {
        result.sponsorCode = parsed.sponsorCode.trim().toUpperCase();
      }
      return result;
    } catch {
      // Fallback to regex extraction below
    }
  }

  const nikMatch = trimmed.match(/\b(\d{16})\b/);
  if (nikMatch) result.nik = nikMatch[1];

  const sponsorMatch = trimmed.match(/\b(SPN-\d{3,6})\b/i);
  if (sponsorMatch) result.sponsorCode = sponsorMatch[1].toUpperCase();

  return result;
}

export const DocumentScannerModal: React.FC<DocumentScannerModalProps> = ({
  isOpen,
  onClose,
  onAttach,
  defaultDocType = 'KTP',
  initialMode = 'webcam',
  autoAnalyzeKtp = false,
  onAnalyzeKtp,
  onDetectedParticipantData,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [docType, setDocType] = useState<CandidateDocType>(defaultDocType);
  const [mode, setMode] = useState<ScannerSourceMode>(initialMode);
  const [analyzeKtpAfterAttach, setAnalyzeKtpAfterAttach] = useState<boolean>(
    autoAnalyzeKtp || defaultDocType === 'KTP'
  );

  // Webcam state
  const [webcamDevices, setWebcamDevices] = useState<VideoInputDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [mirrorPreview, setMirrorPreview] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraResolution, setCameraResolution] = useState<string>('');
  const [qrScanEnabled, setQrScanEnabled] = useState<boolean>(false);
  const [detectedBanner, setDetectedBanner] = useState<string | null>(null);

  // Printer / Scanner (eSCL / Local Bridge & Batch) state
  const [scannerUrl, setScannerUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(SCANNER_URL_STORAGE_KEY) || 'http://localhost:8787';
    } catch {
      return 'http://localhost:8787';
    }
  });
  const [scannerDpi, setScannerDpi] = useState<ScannerDpi>(200);
  const [scannerColor, setScannerColor] = useState<ScannerColorMode>('RGB24');
  const [scannerSource, setScannerSource] = useState<ScannerInputSource>('Platen');
  const [scannerStatus, setScannerStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [scannerBusy, setScannerBusy] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Image processing / preview state
  const [rawImageUrl, setRawImageUrl] = useState<string | null>(null);
  const [processedDataUrl, setProcessedDataUrl] = useState<string | null>(null);
  const [processedMime, setProcessedMime] = useState<string>('image/jpeg');
  const [processedBytes, setProcessedBytes] = useState<number>(0);
  const [fileName, setFileName] = useState<string>('');
  const [rotation, setRotation] = useState<number>(0);
  const [filterMode, setFilterMode] = useState<FilterMode>('enhance');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setCameraResolution('');
  }, []);

  const refreshDevices = useCallback(async () => {
    const list = await listWebcamDevices();
    setWebcamDevices(list);
    setSelectedDeviceId((prev) => {
      if (prev && list.some((d) => d.deviceId === prev)) return prev;
      return list[0]?.deviceId || '';
    });
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError(null);
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Browser tidak mendukung akses webcam langsung. Gunakan tab Printer/Scanner atau Unggah File.');
      return;
    }
    try {
      const videoConstraint: MediaTrackConstraints = selectedDeviceId
        ? {
            deviceId: { exact: selectedDeviceId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          }
        : {
            facingMode,
            width: { ideal: 1280 },
            height: { ideal: 720 },
          };

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraint,
        audio: false,
      });
      streamRef.current = stream;

      const track = stream.getVideoTracks()[0];
      const settings = track?.getSettings();
      if (settings?.width && settings?.height) {
        setCameraResolution(`${settings.width}×${settings.height}`);
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      await refreshDevices();
    } catch {
      setCameraError(
        'Izin webcam ditolak atau perangkat kamera tidak terhubung. Periksa kabel webcam / izin browser, atau gunakan mode Printer/Scanner.'
      );
    }
  }, [selectedDeviceId, facingMode, stopCamera, refreshDevices]);

  // Reset modal state on open
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    setDocType(defaultDocType);
    setMode(initialMode);
    setAnalyzeKtpAfterAttach(autoAnalyzeKtp || defaultDocType === 'KTP');
    setMirrorPreview(defaultDocType === 'Foto');
    setFilterMode(defaultDocType === 'Foto' ? 'original' : 'enhance');
    setRawImageUrl(null);
    setProcessedDataUrl(null);
    setRotation(0);
    setErrorMsg(null);
    setDetectedBanner(null);
    setScannerStatus(null);
    refreshDevices();
  }, [isOpen, defaultDocType, initialMode, autoAnalyzeKtp, stopCamera, refreshDevices]);

  // Listen to USB webcam plug/unplug events
  useEffect(() => {
    if (!isOpen || !navigator.mediaDevices?.addEventListener) return;
    const handler = () => {
      refreshDevices();
    };
    navigator.mediaDevices.addEventListener('devicechange', handler);
    return () => navigator.mediaDevices.removeEventListener('devicechange', handler);
  }, [isOpen, refreshDevices]);

  // Bind webcam lifecycle only when webcam mode is visible & <video> is mounted
  useEffect(() => {
    if (!isOpen || mode !== 'webcam' || processedDataUrl) {
      stopCamera();
      return;
    }
    startCamera();
    return () => {
      stopCamera();
    };
  }, [isOpen, mode, selectedDeviceId, facingMode, processedDataUrl, startCamera, stopCamera]);

  // Real-time QR / Barcode reader loop on active webcam
  useEffect(() => {
    if (!isOpen || mode !== 'webcam' || !cameraActive || !qrScanEnabled || processedDataUrl) {
      return;
    }
    const DetectorCtor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
      .BarcodeDetector;
    if (!DetectorCtor) {
      setCameraError('Browser ini belum mendukung pembacaan QR/Barcode otomatis (gunakan Chrome/Edge).');
      setQrScanEnabled(false);
      return;
    }

    const detector = new DetectorCtor({
      formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'pdf417'],
    });

    let active = true;
    const interval = setInterval(async () => {
      if (!active || !videoRef.current || videoRef.current.readyState < 2) return;
      try {
        const codes = await detector.detect(videoRef.current);
        const firstValue = codes.find((c) => c.rawValue)?.rawValue;
        if (firstValue) {
          const parsed = parseDetectedCodePayload(firstValue);
          setDetectedBanner(`Data terbaca dari webcam: ${parsed.raw.slice(0, 60)}`);
          onDetectedParticipantData?.(parsed);
          setQrScanEnabled(false);
        }
      } catch {
        // Ignore single frame detection error
      }
    }, 650);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [isOpen, mode, cameraActive, qrScanEnabled, processedDataUrl, onDetectedParticipantData]);

  // Process raw image onto canvas with rotation, resize, filter & compression
  useEffect(() => {
    if (!rawImageUrl) return;
    let cancelled = false;

    const img = new Image();
    img.onload = () => {
      if (cancelled || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const isQuarterTurn = rotation % 180 !== 0;
      const srcW = img.width;
      const srcH = img.height;
      const maxDim = 1050;
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const drawW = Math.round(srcW * scale);
      const drawH = Math.round(srcH * scale);

      canvas.width = isQuarterTurn ? drawH : drawW;
      canvas.height = isQuarterTurn ? drawW : drawH;

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      if (filterMode === 'enhance') {
        ctx.filter = 'contrast(1.22) brightness(1.06)';
      } else if (filterMode === 'bw_scan') {
        ctx.filter = 'grayscale(1) contrast(1.45) brightness(1.08)';
      } else {
        ctx.filter = 'none';
      }
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();

      let quality = 0.8;
      let result = canvas.toDataURL('image/jpeg', quality);
      while (result.length > FIELD_LIMITS.DOC_MAX_BYTES && quality > 0.35) {
        quality -= 0.1;
        result = canvas.toDataURL('image/jpeg', quality);
      }

      if (result.length > FIELD_LIMITS.DOC_MAX_BYTES) {
        setErrorMsg('Ukuran hasil scan terlalu besar. Coba turunkan DPI atau potret ulang lebih dekat.');
      } else {
        setErrorMsg(null);
      }
      setProcessedDataUrl(result);
      setProcessedMime('image/jpeg');
      setProcessedBytes(result.length);
    };
    img.src = rawImageUrl;

    return () => {
      cancelled = true;
    };
  }, [rawImageUrl, rotation, filterMode]);

  if (!isOpen) return null;

  const processSingleFile = (file: File, attachImmediately: boolean) => {
    setErrorMsg(null);

    if (file.type === 'application/pdf') {
      if (file.size > 300000) {
        setErrorMsg(
          `File PDF "${file.name}" melebihi 300 KB. Pindai sebagai gambar (JPG/PNG) agar dikompresi otomatis.`
        );
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        if (res.length > FIELD_LIMITS.DOC_MAX_BYTES) {
          setErrorMsg('Ukuran PDF melebihi batas lampiran cloud (maks 300 KB).');
          return;
        }
        if (attachImmediately) {
          onAttach({
            tempId: `doc_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
            docType,
            fileName: file.name.slice(0, 120),
            mimeType: 'application/pdf',
            dataUrl: res,
            fileSizeBytes: res.length,
          });
        } else {
          setRawImageUrl(null);
          setProcessedDataUrl(res);
          setProcessedMime('application/pdf');
          setProcessedBytes(res.length);
          setFileName(file.name.slice(0, 120));
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    if (!file.type.startsWith('image/')) {
      setErrorMsg(`Format "${file.name}" tidak didukung. Gunakan hasil scan JPG, PNG, BMP, WEBP, atau PDF.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (attachImmediately) {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas');
          const maxDim = 1050;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          const ctx = c.getContext('2d');
          if (!ctx) return;
          ctx.filter = filterMode === 'bw_scan' ? 'grayscale(1) contrast(1.4)' : 'contrast(1.18) brightness(1.04)';
          ctx.drawImage(img, 0, 0, c.width, c.height);
          let q = 0.78;
          let out = c.toDataURL('image/jpeg', q);
          while (out.length > FIELD_LIMITS.DOC_MAX_BYTES && q > 0.35) {
            q -= 0.1;
            out = c.toDataURL('image/jpeg', q);
          }
          onAttach({
            tempId: `doc_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
            docType,
            fileName: file.name.slice(0, 120),
            mimeType: 'image/jpeg',
            dataUrl: out,
            fileSizeBytes: out.length,
          });
        };
        img.src = rawUrl;
      } else {
        setFileName(file.name.slice(0, 120));
        setRotation(0);
        setRawImageUrl(rawUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCaptureFrame = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = video.videoWidth || 1280;
    tempCanvas.height = video.videoHeight || 720;
    const ctx = tempCanvas.getContext('2d');
    if (!ctx) return;
    if (mirrorPreview) {
      ctx.translate(tempCanvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, tempCanvas.width, tempCanvas.height);
    const dataUrl = tempCanvas.toDataURL('image/jpeg', 0.92);
    stopCamera();
    setFileName(`webcam_${docType.toLowerCase().replace(/\s+/g, '_')}_${Date.now()}.jpg`);
    setRotation(0);
    setRawImageUrl(dataUrl);
  };

  const handleFileList = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (files.length === 1) {
      processSingleFile(files[0], false);
      return;
    }
    // Batch multi-page import (ADF Printer / Scanner)
    Array.from(files).forEach((f) => processSingleFile(f, true));
    onClose();
  };

  const handleTestScanner = async () => {
    setScannerBusy(true);
    setErrorMsg(null);
    try {
      localStorage.setItem(SCANNER_URL_STORAGE_KEY, scannerUrl);
    } catch {
      // Ignore storage quota
    }
    const res = await testESCLConnection(scannerUrl);
    setScannerStatus({ ok: res.ok, text: res.message });
    setScannerBusy(false);
  };

  const handleTriggerPrinterScan = async () => {
    setScannerBusy(true);
    setErrorMsg(null);
    setScannerStatus(null);
    try {
      localStorage.setItem(SCANNER_URL_STORAGE_KEY, scannerUrl);
    } catch {
      // Ignore storage quota
    }
    try {
      const scanRes = await triggerESCLScan(scannerUrl, {
        dpi: scannerDpi,
        colorMode: scannerColor,
        inputSource: scannerSource,
      });
      setFileName(scanRes.fileName);
      setRotation(0);
      if (scanRes.mimeType === 'application/pdf') {
        setRawImageUrl(null);
        setProcessedDataUrl(scanRes.dataUrl);
        setProcessedMime('application/pdf');
        setProcessedBytes(scanRes.dataUrl.length);
      } else {
        setRawImageUrl(scanRes.dataUrl);
      }
      setScannerStatus({ ok: true, text: 'Berhasil memindai dokumen dari perangkat scanner.' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menjalankan pemindaian perangkat.';
      setScannerStatus({ ok: false, text: msg });
    } finally {
      setScannerBusy(false);
    }
  };

  const handleReset = () => {
    setRawImageUrl(null);
    setProcessedDataUrl(null);
    setErrorMsg(null);
  };

  const handleConfirmAttach = () => {
    if (!processedDataUrl || processedBytes > FIELD_LIMITS.DOC_MAX_BYTES) return;
    const docItem: PendingScannedDoc = {
      tempId: `doc_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      docType,
      fileName: fileName || `${docType}_${Date.now()}.jpg`,
      mimeType: processedMime,
      dataUrl: processedDataUrl,
      fileSizeBytes: processedBytes,
    };
    onAttach(docItem);
    if (docType === 'KTP' && analyzeKtpAfterAttach && onAnalyzeKtp) {
      onAnalyzeKtp(docItem);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start sm:items-center justify-center bg-graphite-950/75 p-4 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5 my-auto max-h-[calc(100dvh-2rem)] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-graphite-200 dark:border-graphite-800">
          <div className="flex items-center gap-2">
            <ScanLine className="w-4 h-4 text-petrol-700 dark:text-petrol-400" />
            <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
              Pemindai Dokumen, Printer/Scanner & Webcam Peserta
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-graphite-400 hover:text-graphite-700 dark:hover:text-graphite-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Document Type & Source Switcher */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
          <div className="sm:col-span-4">
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              Jenis Dokumen / Foto *
            </label>
            <select
              value={docType}
              onChange={(e) => {
                const next = e.target.value as CandidateDocType;
                setDocType(next);
                if (next === 'Foto') {
                  setFilterMode('original');
                  setMirrorPreview(true);
                }
              }}
              className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-graphite-900 dark:text-graphite-100"
            >
              {CANDIDATE_DOC_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-8">
            <label className="block font-medium text-graphite-700 dark:text-graphite-300 mb-1">
              Sumber Perangkat Input
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-graphite-100 dark:bg-graphite-800">
              <button
                type="button"
                onClick={() => {
                  setProcessedDataUrl(null);
                  setRawImageUrl(null);
                  setErrorMsg(null);
                  setMode('webcam');
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md font-medium transition-colors whitespace-nowrap ${
                  mode === 'webcam'
                    ? 'bg-white dark:bg-graphite-900 text-graphite-900 dark:text-graphite-100 shadow-xs'
                    : 'text-graphite-600 dark:text-graphite-400'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                Webcam / Kamera
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setProcessedDataUrl(null);
                  setRawImageUrl(null);
                  setErrorMsg(null);
                  setMode('printer');
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md font-medium transition-colors whitespace-nowrap ${
                  mode === 'printer'
                    ? 'bg-white dark:bg-graphite-900 text-graphite-900 dark:text-graphite-100 shadow-xs'
                    : 'text-graphite-600 dark:text-graphite-400'
                }`}
              >
                <Printer className="w-3.5 h-3.5" />
                Printer / Scanner
              </button>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setProcessedDataUrl(null);
                  setRawImageUrl(null);
                  setErrorMsg(null);
                  setMode('upload');
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md font-medium transition-colors whitespace-nowrap ${
                  mode === 'upload'
                    ? 'bg-white dark:bg-graphite-900 text-graphite-900 dark:text-graphite-100 shadow-xs'
                    : 'text-graphite-600 dark:text-graphite-400'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                Unggah File
              </button>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 p-2.5 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {detectedBanner && (
          <div className="mt-3 rounded-lg border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/40 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
            {detectedBanner}
          </div>
        )}

        {/* Main Workspace Area */}
        <div className="mt-4">
          {!processedDataUrl ? (
            mode === 'webcam' ? (
              <div className="space-y-3">
                {/* Webcam Device Selection Bar */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                    className="flex-1 min-w-[180px] rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-1.5 text-graphite-900 dark:text-graphite-100"
                  >
                    {webcamDevices.length === 0 ? (
                      <option value="">Kamera / Webcam Default</option>
                    ) : (
                      webcamDevices.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={refreshDevices}
                    className="inline-flex items-center gap-1 rounded-lg border border-graphite-200 dark:border-graphite-700 px-2.5 py-1.5 text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
                    title="Deteksi ulang perangkat webcam USB"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Deteksi
                  </button>
                  <button
                    type="button"
                    onClick={() => setMirrorPreview((m) => !m)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
                      mirrorPreview
                        ? 'border-petrol-600 bg-petrol-50 dark:bg-petrol-950/40 text-petrol-700 dark:text-petrol-300'
                        : 'border-graphite-200 dark:border-graphite-700 text-graphite-700 dark:text-graphite-200'
                    }`}
                  >
                    <FlipHorizontal className="w-3.5 h-3.5" />
                    Cermin
                  </button>
                  {onDetectedParticipantData && (
                    <button
                      type="button"
                      onClick={() => setQrScanEnabled((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
                        qrScanEnabled
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'border-graphite-200 dark:border-graphite-700 text-graphite-700 dark:text-graphite-200'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      {qrScanEnabled ? 'Scanning QR...' : 'Baca QR/Barcode'}
                    </button>
                  )}
                </div>

                {cameraError ? (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-800 dark:text-amber-300">
                    {cameraError}
                  </div>
                ) : (
                  <div className="relative rounded-xl overflow-hidden bg-graphite-950 aspect-[16/10] flex items-center justify-center border border-graphite-800">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${mirrorPreview ? '-scale-x-100' : ''}`}
                    />
                    {docType === 'Foto' ? (
                      <div className="pointer-events-none absolute inset-y-6 w-48 border-2 border-dashed border-emerald-400/80 rounded-full" />
                    ) : (
                      <div className="pointer-events-none absolute inset-6 border-2 border-dashed border-petrol-400/80 rounded-lg" />
                    )}
                    <div className="pointer-events-none absolute top-3 left-3 rounded-md bg-graphite-950/80 px-2.5 py-1 text-[11px] font-mono-tabular text-graphite-200">
                      {cameraActive
                        ? `Webcam Aktif ${cameraResolution ? `(${cameraResolution})` : ''}`
                        : 'Menghubungkan webcam...'}
                    </div>
                    <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md bg-graphite-950/80 px-3 py-1 text-[11px] text-white whitespace-nowrap">
                      {qrScanEnabled
                        ? 'Arahkan QR Code / Barcode kartu peserta ke webcam'
                        : docType === 'Foto'
                        ? 'Posisikan wajah peserta di tengah bingkai untuk Pas Foto'
                        : `Posisikan ${docType} di dalam bingkai putus-putus`}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Kamera Depan / Belakang
                  </button>
                  <button
                    type="button"
                    disabled={!cameraActive}
                    onClick={handleCaptureFrame}
                    className="inline-flex items-center gap-2 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Camera className="w-4 h-4" />
                    {docType === 'Foto' ? 'Ambil Foto Peserta' : 'Ambil Gambar Dokumen'}
                  </button>
                </div>
              </div>
            ) : mode === 'printer' ? (
              <div className="space-y-4 text-xs">
                {/* Hardware / Network eSCL Scanner Connection */}
                <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-50 dark:bg-graphite-800/40 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-graphite-900 dark:text-graphite-100">
                        Koneksi Printer MFP / Scanner Dokumen (eSCL / AirScan / Local Bridge)
                      </div>
                      <p className="text-[11px] text-graphite-500 dark:text-graphite-400">
                        Mendukung printer scanner jaringan (HP, Canon, Epson, Brother) atau bridge TWAIN/WIA lokal
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <div className="sm:col-span-6">
                      <label className="block text-[11px] font-medium text-graphite-600 dark:text-graphite-300 mb-1">
                        Alamat URL Bridge / IP Printer Scanner
                      </label>
                      <input
                        type="text"
                        value={scannerUrl}
                        onChange={(e) => setScannerUrl(e.target.value)}
                        placeholder="http://localhost:8787 atau 192.168.1.50"
                        className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-1.5 font-mono-tabular text-graphite-900 dark:text-graphite-100"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-graphite-600 dark:text-graphite-300 mb-1">
                        Resolusi
                      </label>
                      <select
                        value={scannerDpi}
                        onChange={(e) => setScannerDpi(Number(e.target.value) as ScannerDpi)}
                        className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-2 py-1.5 font-mono-tabular"
                      >
                        <option value={150}>150 DPI</option>
                        <option value={200}>200 DPI</option>
                        <option value={300}>300 DPI</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-graphite-600 dark:text-graphite-300 mb-1">
                        Warna
                      </label>
                      <select
                        value={scannerColor}
                        onChange={(e) => setScannerColor(e.target.value as ScannerColorMode)}
                        className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-2 py-1.5"
                      >
                        <option value="RGB24">Warna</option>
                        <option value="Grayscale8">Abu-abu</option>
                        <option value="BlackAndWhite1">Hitam-Putih</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-graphite-600 dark:text-graphite-300 mb-1">
                        Sumber
                      </label>
                      <select
                        value={scannerSource}
                        onChange={(e) => setScannerSource(e.target.value as ScannerInputSource)}
                        className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-2 py-1.5"
                      >
                        <option value="Platen">Flatbed</option>
                        <option value="Feeder">ADF Feeder</option>
                      </select>
                    </div>
                  </div>

                  {scannerStatus && (
                    <div
                      className={`rounded-lg border p-2.5 text-[11px] ${
                        scannerStatus.ok
                          ? 'border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {scannerStatus.text}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={scannerBusy}
                      onClick={handleTestScanner}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 bg-white dark:bg-graphite-900 px-3 py-1.5 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 disabled:opacity-50"
                    >
                      <Wifi className="w-3.5 h-3.5" />
                      Uji Koneksi Scanner
                    </button>
                    <button
                      type="button"
                      disabled={scannerBusy}
                      onClick={handleTriggerPrinterScan}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-petrol-700 hover:bg-petrol-800 dark:bg-petrol-600 dark:hover:bg-petrol-500 disabled:opacity-50 px-3.5 py-1.5 font-semibold text-white"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      {scannerBusy ? 'Memindai...' : 'Mulai Scan dari Printer/Scanner'}
                    </button>
                  </div>
                </div>

                {/* Dropzone for Local OS Printer/Scanner Utility Output (WIA / TWAIN / Image Capture) */}
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    handleFileList(e.dataTransfer.files);
                  }}
                  className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 cursor-pointer transition-colors ${
                    dragActive
                      ? 'border-petrol-600 bg-petrol-50/70 dark:bg-petrol-950/30'
                      : 'border-graphite-300 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800/30 hover:border-petrol-500'
                  }`}
                >
                  <Printer className="w-7 h-7 text-graphite-400" />
                  <span className="mt-2 font-semibold text-graphite-800 dark:text-graphite-100 text-center">
                    Atau Tarik & Lepas Hasil Scan dari Utilitas Printer/Scanner Anda
                  </span>
                  <span className="mt-1 text-[11px] text-graphite-500 dark:text-graphite-400 text-center max-w-md">
                    Pindai menggunakan Windows Scan, Epson Scan, Canon IJ, HP Smart, atau macOS Image Capture, lalu pilih 1 atau beberapa halaman sekaligus (batch ADF).
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/*,application/pdf"
                    onChange={(e) => handleFileList(e.target.files)}
                    className="sr-only"
                  />
                </label>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-graphite-300 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800/40 p-8 cursor-pointer hover:border-petrol-500 transition-colors">
                <Upload className="w-8 h-8 text-graphite-400" />
                <span className="mt-2 text-xs font-semibold text-graphite-700 dark:text-graphite-200">
                  Pilih Foto Dokumen (JPG / PNG) atau PDF (bisa lebih dari 1 file)
                </span>
                <span className="mt-1 text-[11px] text-graphite-500 dark:text-graphite-400">
                  Gambar akan dikompresi otomatis agar optimal di Cloud Firestore
                </span>
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  onChange={(e) => handleFileList(e.target.files)}
                  className="sr-only"
                />
              </label>
            )
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-graphite-100 dark:bg-graphite-950 p-3 flex items-center justify-center max-h-72 overflow-hidden">
                {processedMime === 'application/pdf' ? (
                  <div className="py-10 text-center text-xs text-graphite-700 dark:text-graphite-200">
                    <div className="font-semibold">Dokumen PDF Siap Dilampirkan</div>
                    <div className="mt-1 font-mono-tabular text-graphite-500">{fileName}</div>
                  </div>
                ) : (
                  <img
                    src={processedDataUrl}
                    alt={`Hasil scan ${docType}`}
                    className="max-h-64 w-auto object-contain rounded-lg"
                  />
                )}
              </div>

              {processedMime !== 'application/pdf' && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-graphite-100 dark:bg-graphite-800">
                    {(
                      [
                        { id: 'enhance', label: 'Cerahkan' },
                        { id: 'bw_scan', label: 'Scan Hitam-Putih' },
                        { id: 'original', label: 'Asli' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFilterMode(opt.id)}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                          filterMode === opt.id
                            ? 'bg-white dark:bg-graphite-900 text-graphite-900 dark:text-graphite-100 shadow-xs'
                            : 'text-graphite-600 dark:text-graphite-400'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-1.5 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Putar 90°
                  </button>
                </div>
              )}

              {docType === 'KTP' && onAnalyzeKtp && (
                <label className="flex items-center gap-2.5 rounded-lg border border-petrol-200 dark:border-petrol-900/50 bg-petrol-50/70 dark:bg-petrol-950/30 px-3 py-2 text-xs text-graphite-800 dark:text-graphite-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={analyzeKtpAfterAttach}
                    onChange={(e) => setAnalyzeKtpAfterAttach(e.target.checked)}
                    className="rounded border-graphite-300 dark:border-graphite-600 accent-petrol-700"
                  />
                  <span>
                    Analisa KTP dengan AI &amp; isi otomatis form identitas peserta (NIK, Nama, &amp; ringkasan KTP)
                  </span>
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-graphite-200 dark:border-graphite-800 text-xs">
                <span className="font-mono-tabular text-graphite-500 dark:text-graphite-400">
                  Ukuran terkompresi: {Math.round(processedBytes / 1024)} KB
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="min-h-[40px] rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800"
                  >
                    Ulangi
                  </button>
                  <button
                    type="button"
                    disabled={!!errorMsg}
                    onClick={handleConfirmAttach}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-4 py-2 font-semibold text-white"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {docType === 'KTP' && analyzeKtpAfterAttach && onAnalyzeKtp
                      ? 'Lampirkan & Analisa KTP'
                      : `Lampirkan ${docType}`}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <canvas ref={canvasRef} className="hidden" />
      </div>
    </div>
  );
};

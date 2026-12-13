# Changelog

Seluruh perubahan penting pada aplikasi **LPK NusaGlobal ERP** dicatat di dokumen ini.

## [1.5.7] — Pembaruan Nuansa UI Graphite & Petrol (Kalem & Anti-AI Slop)

### Diubah
- **Palet Warna Graphite & Petrol (`src/index.css`, `index.html`, `vite.config.ts`, `public/icon.svg`)**:
  - Mendefinisikan skala warna netral **Graphite** (`#F5F6F5`–`#101214`) dan aksen **Petrol** (`#EEF5F6`–`#061A1E`) di Tailwind CSS v4 untuk tampilan kerja yang lebih kalem, minim silau, dan nyaman di mode terang maupun gelap.
  - Menyesuaikan warna tema PWA, `manifest`, ikon aplikasi, serta warna QR Code login agar selaras dengan identitas **Graphite & Petrol**.
- **Penyempurnaan Detail Antarmuka di Seluruh Modul**:
  - Menenangkan sorotan navigasi sidebar aktif menggunakan aksen Petrol lembut dengan garis tepi tipis, merapikan kerataan tipografi judul (`text-balance`), serta mengganti ikon dekoratif `Sparkles` dengan `ScanLine`.
  - Menghilangkan skeleton berdenyut (`animate-pulse`), melembutkan bayangan modal (`shadow-md`), dan mengganti bilah progres `rounded-full` menjadi `rounded-sm` yang tegas (tetap mempertahankan bingkai oval pada kamera selfie & pas foto).

## [1.5.6] — Validasi Syarat Tambahan Pendaftaran (BNSP, Psiko Test & MCU Lengkap Tahap Akhir)

### Ditambahkan & Diperketat
- **Syarat Tambahan Pendaftaran Peserta (`src/types/lpk.ts`, `CandidatesView.tsx`, `firebase-blueprint.json`, `firestore.rules`)**:
  - **Sertifikasi BNSP / Keahlian**: Pencatatan status (`Belum Dilengkapi`, `Sedang Diproses`, `Terpenuhi / Lulus`, `Tidak Lolos`) beserta nomor sertifikat BNSP / lembaga keahlian.
  - **Psiko Test**: Pencatatan status kelulusan Psiko Test beserta skor penilaian (0–100).
  - **Gerbang Validasi Admin**: Keputusan `Lolos Verifikasi` kini memvalidasi bahwa status BNSP dan Psiko Test tidak berada pada kondisi `Belum Dilengkapi` atau `Tidak Lolos`.
- **Validasi Tahap Akhir — MCU Lengkap (`CandidatesView.tsx`, `firestore.rules`)**:
  - Pencatatan status **MCU Lengkap** (`Belum MCU Lengkap`, `Jadwal / Proses Klinik`, `Fit Lengkap (Siap Berangkat)`, `Perlu Tindak Lanjut`, `Tidak Fit`), tanggal pemeriksaan, dan nama Klinik / RS pemeriksa.
  - Penegakan di UI dan aturan keamanan Firestore bahwa peserta tidak dapat dipindahkan ke tahap akhir **Berangkat** sebelum status MCU Lengkap dinyatakan **Fit Lengkap**.
- **Scan Dokumen & Ekspor Laporan (`CANDIDATE_DOC_TYPES`, `exportUtils.ts`, `sampleData.ts`)**:
  - Menambahkan jenis dokumen **Sertifikat BNSP / Keahlian**, **Hasil Psiko Test**, dan **Hasil MCU Lengkap** pada pemindai & lampiran berkas peserta.
  - Memperbarui kolom rekapitulasi peserta pada ekspor Excel (`.xlsx`) dan PDF.

## [1.5.5] — Hybrid Backup (Google Drive & Lokal) + Izin RBAC Backup

### Ditambahkan
- **Modul Hybrid Backup (`src/components/views/BackupView.tsx`, `src/lib/backupService.ts`, `src/lib/googleDriveBackup.ts`)**:
  - **Backup Online ke Google Drive**: Integrasi OAuth sisi klien (`drive.file`) dengan penyimpanan token di memori saja, manajemen folder otomatis `LPK NusaGlobal Backups`, unggah snapshot data ERP, daftar riwayat file backup, unduh ulang dari Drive, serta hapus file dengan modal konfirmasi eksplisit.
  - **Unduh Backup Lokal (`.json`)**: Pencadangan selektif per modul (Peserta, Scan Dokumen, Sponsor, Invoice, Transaksi Kas, Kategori Kas, Marketing, Role/Divisi, Absensi, Log Aktivitas, dan Akun Staf untuk Manajer) ke file `.json` terstruktur beserta fitur **Verifikasi File Backup Lokal**.
- **Izin RBAC Hybrid Backup (`src/types/lpk.ts`, `RolesUsersView.tsx`, `firestore.rules`, `App.tsx`)**:
  - Menambahkan izin `manage_backup` (**Hybrid Backup (Drive & Lokal)**) ke daftar konfigurasi RBAC role/divisi dan aturan keamanan Firestore untuk akses baca koleksi operasional yang diperlukan.

## [1.5.4] — QR Code Install Aplikasi Mobile (PWA) pada Halaman Login

### Ditambahkan
- **QR Code Install Mobile di Halaman Login (`src/components/MobileInstallQRCard.tsx`, `src/components/LoginScreen.tsx`, `server.ts`)**:
  - Menambahkan panel QR Code yang dapat langsung dipindai kamera ponsel staf untuk membuka dan memasang aplikasi PWA (**LPK NusaGlobal ERP**) ke layar utama Android atau iPhone.
  - Dilengkapi tombol **Salin Link**, **Unduh QR** (format PNG siap cetak), tombol install PWA langsung saat tersedia, serta modal **Panduan HP** untuk Android Chrome dan iOS Safari.
  - Memastikan header produksi untuk `sw.js` dan `manifest.webmanifest` serta menampilkan indikator mode offline di halaman login.

## [1.5.3] — Preview Lengkap Peserta & Paginasi Tabel Peserta

### Ditambahkan
- **Tombol View & Modal Preview Peserta Lengkap (`src/components/views/CandidatesView.tsx`)**:
  - Menambahkan tombol ikon mata (**Lihat Preview Peserta Lengkap**) di kolom **Aksi** pada tabel peserta.
  - Modal preview menampilkan profil lengkap peserta: identitas & kontak, Sponsor (referal), penempatan & seleksi HR/Operasional, status validasi Admin & MCU, ringkasan biaya + progres pelunasan, catatan divisi, serta galeri lampiran dokumen hasil scan beserta pintasan **Validasi Admin** dan **Edit Data**.
- **Paginasi Tabel Peserta (`src/components/PaginationBar.tsx`, `CandidatesView.tsx`)**:
  - Menambahkan navigasi halaman, indikator jumlah baris yang ditampilkan, dan pemilih jumlah baris per halaman (`5`, `10`, `25`, `50`) agar daftar peserta lebih rapi dan nyaman dibaca.

## [1.5.2] — Kategori Pemasukan & Pengeluaran Cashflow Dinamis (Divisi Keuangan)

### Ditambahkan
- **Pilihan Kategori Arus Kas & Tombol (`+`) (`src/components/views/FinanceView.tsx`, `src/types/lpk.ts`, `firestore.rules`)**:
  - Menambahkan daftar kategori standar untuk **Pemasukan** dan **Pengeluaran** beserta koleksi Firestore `cashflowCategories` untuk menyimpan kategori kustom perusahaan secara real-time.
  - Mengubah kolom **Kategori** pada form **Catat Transaksi Kas Real-Time** menjadi dropdown terfilter sesuai jenis arus kas (`Pemasukan` / `Pengeluaran`), dilengkapi tombol **`(+)`** tepat di sisi form Kategori untuk menambah kategori baru dan langsung memilihnya.
  - Menambahkan tombol **Kategori Kas** pada tab **Arus Kas & Laporan** untuk meninjau, menambah, maupun menghapus kategori kustom Pemasukan dan Pengeluaran.

## [1.5.1] — Pembatasan Login Khusus Email Staf Terdaftar

### Diubah & Diperketat
- **Login Khusus Staf Terdaftar (`src/contexts/AuthContext.tsx`, `firestore.rules`, `RolesUsersView.tsx`)**:
  - Akun Google yang belum didaftarkan sebagai staf di daftar pra-otorisasi (`staffInvites`) atau belum memiliki akun staf aktif (`users`) kini langsung ditolak dan dikeluarkan otomatis (`signOut`) dengan pesan penolakan yang jelas di layar login.
  - Aturan `firestore.rules` pada `/users/{userId}` menghapus jalur pendaftaran mandiri `pending`, sehingga pengguna luar yang tidak terdaftar tidak dapat membuat dokumen profil di database.
  - Manajer dapat mendaftarkan email Google staf baru maupun mencabut/menghapus pendaftaran staf langsung dari menu **Role, Divisi & Staf**.

## [1.5.0] — Sesi Login sebagai Absensi Harian Karyawan (Selfie Check-In)

### Ditambahkan
- **Gerbang Verifikasi Selfie Harian (`src/components/AttendanceSelfieGate.tsx`, `src/contexts/AuthContext.tsx`)**:
  - Saat pertama kali login pada suatu hari kalender (berdasarkan zona waktu lokal perangkat), karyawan (kecuali role **Manajer**) wajib melakukan verifikasi kehadiran menggunakan kamera selfie langsung (dengan dukungan pilih perangkat kamera serta fallback kamera perangkat) beserta keterangan kerja.
  - Rekaman absensi disimpan ke koleksi Firestore `attendances/{uid}_{YYYY-MM-DD}` beserta jam masuk lokal, foto selfie terkompresi, perangkat, dan pencatatan log aktivitas `ATTENDANCE_CHECKIN`.
  - **Bypass Otomatis pada Hari & Tanggal yang Sama**: Jika karyawan melakukan logout lalu login kembali pada tanggal yang sama, sistem mendeteksi absensi hari tersebut sudah tercatat, langsung membuka ruang kerja tanpa meminta selfie ulang, dan menambah hitungan `loginSessions` beserta `lastLoginAt`.
  - **Deteksi Pergantian Hari Otomatis**: Ketika berganti hari dan tanggal baru (baik saat login berikutnya maupun melewati tengah malam), sistem otomatis meminta verifikasi selfie kembali untuk mencatat absensi hari baru.
- **Menu Absensi & Sesi Login (`src/components/views/AttendanceView.tsx`)**:
  - Menampilkan status kehadiran hari ini milik staf yang login beserta jumlah sesi login harian.
  - Manajer dan HR dapat melihat rekap absensi selfie seluruh karyawan, memfilter berdasarkan tanggal/pencarian, memperbesar foto selfie bukti hadir, dan mengekspor rekapitulasi absensi ke format Excel (`.xlsx`).
  - Penegakan aturan keamanan Firestore (`attendances`) di `firebase-blueprint.json` dan `firestore.rules`.

## [1.4.0] — Integrasi AI Pembaca Nota/Kwitansi Keuangan & Perbaikan Transaksi Kas

### Diperbaiki
- **Validasi & Penyimpanan Transaksi Kas (`FinanceView.tsx`)**:
  - Memperbaiki batas minimal input nominal dari `1000` ke `1` serta penanganan nilai kosong/`NaN` pada form **Catat Transaksi Kas Real-Time**.
  - Menambahkan validasi panjang kategori, divisi, tanggal, batas nominal (maks. Rp 5 Miliar), dan keterangan agar sinkron dengan aturan keamanan Firestore sebelum pengiriman.
  - Memastikan pencatatan log aktivitas berjalan non-blocking setelah transaksi tersimpan sehingga mencegah duplikasi penyimpanan jika log gagal ditulis, serta menampilkan error hapus transaksi pada notifikasi UI.
  - Menambahkan scroll adaptif dan kontras mode gelap pada seluruh modal Keuangan.

### Ditambahkan
- **Integrasi AI Server-Side untuk Analisa Nota, Kwitansi & Catatan Keuangan (`server.ts`, `src/lib/aiFinanceClient.ts`)**:
  - Endpoint `POST /api/ai/analyze-receipt` menggunakan SDK `@google/genai` di sisi server dengan konteks profil pengguna aktif (nama, jabatan/role, dan divisi default) agar klasifikasi divisi dan kategori akurat.
  - Tombol cepat **Potret / Scan Nota (AI)** pada buku kas dan panel AI di dalam modal **Catat Transaksi Kas Real-Time** yang mendukung potret kamera langsung (depan/belakang) maupun unggah foto/PDF nota.
  - Pengisian otomatis jenis arus kas, tanggal, kategori, divisi terkait, nominal total, dan keterangan transaksi beserta opsi **Simpan otomatis setelah analisa** serta pratinjau hasil pembacaan AI (nama toko/pihak, nomor nota, tingkat keyakinan).

## [1.3.0] — Validasi Admin Pendaftaran & Status Kepesertaan LPK

### Ditambahkan
- **Validasi Admin pada Proses Pendaftaran**:
  - Panel checklist Validasi Admin di formulir pendaftaran/edit serta modal cepat **Validasi Admin & Status Kepesertaan** pada daftar peserta.
  - Pemeriksaan hasil **Medical Check-Up (MCU)** oleh Admin, pencentangan **validasi dokumen pendukung secara manual**, pencatatan nama pemeriksa & tanggal verifikasi otomatis, serta keputusan **Lolos Verifikasi** atau **Tidak Lolos / Ditolak** beserta catatan.
  - Penjaga validasi: keputusan `Lolos Verifikasi` mewajibkan pengecekan MCU dan validasi manual dokumen sudah dicentang, serta otomatis memajukan tahap peserta dari `Terdaftar` ke `Verifikasi Admin`.
- **Status Kepesertaan Peserta LPK**:
  - Penandaan status kepesertaan: **Aktif**, **MD (Mengundurkan Diri)**, **Nonaktif**, **Cuti / Ditangguhkan**, dan **Selesai / Penempatan**.
  - Filter berdasarkan Status Kepesertaan & Keputusan Validasi Admin, ringkasan KPI dashboard untuk antrean validasi Admin & peserta MD/nonaktif, serta kolom baru pada ekspor Excel dan PDF.
  - Penegakan skema dan izin pembaruan di `firebase-blueprint.json` serta `firestore.rules`.

## [1.2.0] — Integrasi Printer/Scanner Dokumen & Koneksi Webcam Real-Time

### Ditambahkan
- **Dukungan Printer MFP & Perangkat Scanner Dokumen (`src/lib/scannerBridge.ts`)**:
  - Koneksi langsung protokol **eSCL / AirScan / Local Scanner Bridge** dengan uji koneksi (`ScannerCapabilities`), pengaturan resolusi (150/200/300 DPI), mode warna (RGB/Grayscale/Hitam-Putih), dan sumber kertas (Flatbed / ADF Feeder).
  - Zona tarik-dan-lepas (*drag-and-drop*) serta impor *batch* multi-halaman untuk hasil pindaian utilitas scanner OS (Windows Scan, Epson/Canon/HP, macOS Image Capture) dengan kompresi otomatis.
- **Koneksi Webcam Real-Time untuk Data & Foto Peserta**:
  - Pemilih perangkat kamera/webcam USB terhubung (`enumerateDevices`), deteksi perubahan perangkat otomatis, informasi resolusi kamera aktif, dan tombol *Mirror* horizontal.
  - Tombol **Ambil Foto Webcam** langsung di form registrasi dan laci dokumen peserta (bingkai panduan pas foto + pratinjau langsung di formulir).
  - Fitur **Baca QR / Barcode Real-Time** lewat webcam (`BarcodeDetector`) untuk mengisi otomatis NIK, nama, nomor HP, dan kode Sponsor dari kartu/QR peserta.
  - Penambahan izin `camera` pada `metadata.json`.

## [1.1.0] — Perbaikan Error, Sistem Sponsor & Scan Dokumen

### Diperbaiki
- **Aturan Query `allow list` Firestore**: Menghapus pemeriksaan `resource.data` yang tidak kompatibel pada kueri daftar koleksi di `firestore.rules` dan menggantinya dengan pemeriksaan RBAC konstan sehingga tidak lagi muncul error izin (`Missing or insufficient permissions`) saat memuat data.
- **Penanganan Error Asinkron & Kamera**: Menambahkan pelaporan error UI terstruktur (`logAndFormatFirestoreError`) agar kegagalan tulis/baca Firestore tampil jelas di modal atau banner aplikasi (tanpa membekukan layar pemuatan atau menjadi unhandled rejection), serta memperbaiki siklus hidup kamera saat menekan tombol **Ulangi** pada pemindai dokumen.
- **Kompatibilitas Data Lama & Email Undangan**: Pencocokan email undangan staf dibuat *case-insensitive* di `firestore.rules`, serta dukungan pembaruan pembayaran & lampiran dokumen bagi peserta tahap keberangkatan.

### Ditambahkan
- **Sistem Referal / Sponsor Wajib (`sponsors`)**:
  - Modul **Sponsor & Referal** lengkap dengan KPI Sponsor Aktif, Peserta Tereferensi, Estimasi Komisi Referal, dan Top Sponsor.
  - Setiap pendaftaran peserta LPK kini wajib memilih Sponsor perekomendasi (atau menambahkan Sponsor cepat langsung dari form registrasi).
  - Filter peserta per Sponsor, kolom Sponsor pada ekspor Excel/PDF peserta, dan fitur ekspor daftar Sponsor & komisi ke Excel.
- **Fitur Scan Dokumen Pendukung (`DocumentScannerModal`)**:
  - Pemindai dokumen terintegrasi pada form registrasi peserta dan laci berkas (`candidates/{candidateId}/documents`).
  - Mendukung tangkapan kamera langsung (bingkai panduan, ganti kamera depan/belakang, putar 90°, mode filter *Cerahkan* / *Scan Hitam-Putih* / *Asli*, kompresi otomatis < 420 KB) serta unggah file gambar/PDF.
  - Verifikasi keaslian dokumen (KTP, KK, Ijazah, Akta Kelahiran, Paspor, SKCK, Foto, Lainnya) dan unduh/hapus berkas oleh staf berwenang.

## [1.0.0] — Tahap 1: Sistem Internal Perusahaan LPK

### Ditambahkan
- **Integrasi Cloud Firestore & Firebase Auth**:
  - Skema basis data terstruktur (`firebase-blueprint.json`) mencakup koleksi `roles`, `users`, `staffInvites`, `candidates`, `invoices`, `transactions`, `campaigns`, dan `activityLogs`.
  - Aturan keamanan Firestore (`firestore.rules`) dengan validasi skema ketat, isolasi PII, dan penegakan RBAC di sisi server.
- **Sistem RBAC & Manajemen Divisi Dinamis**:
  - Role bawaan: `Manajer` (kendali penuh), `Administrasi` (registrasi peserta), `Keuangan` (invoicing & kas), `Marketing` (kampanye & leads), `HR` (seleksi & MCU), dan `Operasional` (paspor, visa & keberangkatan).
  - Fitur tambah/ubah Role & Divisi kustom beserta 11 izin akses granular.
  - Fitur undangan staf berbasis email (`staffInvites`) dan persetujuan/penangguhan akun staf.
- **Dashboard Statistik & Grafik Real-Time**:
  - Widget KPI adaptif per divisi dengan angka tabular (`tabular-nums`).
  - Grafik batang arus kas bulanan interaktif, grafik pipeline tahapan peserta, sebaran negara tujuan, dan rasio konversi kampanye marketing.
- **Manajemen Peserta LPK**:
  - Pendaftaran peserta, filter negara & tahap, pembaruan skor HR/MCU, serta data paspor & keberangkatan.
- **Manajemen Keuangan & Invoicing Real-Time**:
  - Pembuatan invoice peserta, pencatatan pembayaran DP/pelunasan atomik (`writeBatch`), cetak PDF invoice tunggal, dan pencatatan arus kas masuk/keluar.
- **Sistem Log Aktivitas (Audit Trail)**:
  - Pencatatan otomatis aktivitas pengguna ke koleksi `activityLogs` yang bersifat *append-only* serta filter pencarian per modul.
- **Ekspor Excel & PDF**:
  - Ekspor Rekapitulasi Peserta ke `.xlsx` dan `.pdf`.
  - Ekspor Laporan Keuangan (Ringkasan, Arus Kas, Invoice) ke `.xlsx` dan `.pdf`.
  - Ekspor Log Aktivitas ke `.xlsx`.
- **UI/UX Adaptif, Mode Gelap & PWA**:
  - Dukungan penuh Dark/Light mode dengan Tailwind CSS v4.
  - Konfigurasi PWA (`vite-plugin-pwa`), ikon multi-resolusi (192x192, 512x512, maskable, Apple Touch Icon), tombol instalasi di dalam aplikasi, dan indikator mode offline.

# LPK NusaGlobal ERP

Aplikasi manajemen internal berbasis web dan Progressive Web App (PWA) untuk perusahaan **Lembaga Penyalur Kerja (LPK)** yang merekrut dan menyalurkan tenaga kerja ke berbagai negara penempatan (Jepang, Korea Selatan, Taiwan, Singapura, Jerman, Australia).

## Fitur Utama (Tahap 1 — Internal Perusahaan)

1. **Autentikasi, Sesi Login Absensi Selfie & Kontrol Akses Berbasis Peran (RBAC)**
   - Login aman menggunakan Google Authentication (`Firebase Auth`) dengan **otorisasi staf ketat**: hanya email Google yang sudah didaftarkan sebagai staf oleh Manajer (atau akun Manajer utama) yang diizinkan login. Akun yang belum terdaftar otomatis ditolak saat mencoba masuk.
   - **Absensi Karyawan Berbasis Sesi Login**: Pada login awal setiap hari kalender, karyawan (kecuali role **Manajer**) wajib melakukan verifikasi kehadiran dengan **foto selfie langsung** yang tercatat ke koleksi `attendances`. Jika karyawan logout dan masuk kembali pada tanggal yang sama, portal langsung terbuka tanpa meminta verifikasi ulang (namun jumlah sesi login tercatat); saat berganti hari/tanggal baru, sistem kembali meminta verifikasi selfie sebagai absensi harian.
   - Role tertinggi **Manajer** memiliki kendali penuh atas seluruh divisi, pengguna, absensi, keuangan, dan log audit.
   - Divisi bawaan: **Manajer**, **Administrasi** (registrasi peserta, bukan administrator IT), **Keuangan**, **Marketing**, **HR**, dan **Operasional**.
   - **Manajemen Role & Divisi Dinamis**: Manajer dapat menambah role/divisi baru serta mengatur matriks 12 izin akses secara granular yang langsung ditegakkan baik di UI maupun di **Firestore Security Rules**.
   - **Pendaftaran & Manajemen Staf**: Manajer mendaftarkan email Google staf beserta divisinya terlebih dahulu agar staf tersebut dapat login.

2. **Dashboard Peran & Grafik Performa Real-Time**
   - Setiap divisi memiliki ringkasan statistik KPI dan grafik performa interaktif real-time (arus kas bulanan, pipeline penyaluran peserta, sebaran negara tujuan, dan konversi kampanye marketing).
   - Mode pratinjau divisi khusus Manajer untuk memantau pengalaman tiap divisi.

3. **Manajemen Pendaftaran, Sponsor (Referal), Printer/Scanner & Webcam Real-Time**
   - **Sistem Sponsor / Referal Wajib**: Setiap peserta LPK wajib terhubung dengan Sponsor perekomendasi (`SPN-XXX`), lengkap dengan pelacakan jumlah peserta tereferensi, estimasi komisi referal per peserta, dan form tambah cepat Sponsor saat pendaftaran.
   - **Scan Melalui Printer MFP / Perangkat Scanner Dokumen**: Mendukung koneksi protokol **eSCL (AirScan / Mopria / Local Scanner Bridge)** untuk memindai langsung dari printer atau scanner (Flatbed/ADF, pilihan 150/200/300 DPI, mode Warna/Grayscale/Hitam-Putih) serta impor batch multi-halaman hasil utilitas scanner (Windows Scan, Epson/Canon/HP, macOS Image Capture).
   - **Koneksi Webcam Real-Time**: Pemilih perangkat kamera/webcam USB terhubung, pratinjau cermin, pengambilan **Pas Foto** peserta secara langsung, serta pembacaan **QR/Barcode** real-time untuk mengisi data NIK/Sponsor ke formulir pendaftaran.
   - **Validasi Admin Pendaftaran & Status Kepesertaan LPK**: Divisi Administrasi memeriksa hasil Medical Check-Up (MCU), memvalidasi dokumen pendukung secara manual, dan menentukan keputusan verifikasi (`Menunggu Validasi`, `Lolos Verifikasi`, `Tidak Lolos / Ditolak`), sekaligus mengelola status kepesertaan (`Aktif`, `MD - Mengundurkan Diri`, `Nonaktif`, `Cuti / Ditangguhkan`, `Selesai / Penempatan`).
   - Registrasi peserta oleh Divisi Administrasi (NIK 16 digit, nomor registrasi terstandar `LPK-YYYY-NNN`, negara tujuan, sektor kerja, sumber marketing, biaya paket).
   - Pembaruan terpisah per divisi: HR (skor seleksi, status MCU, tahap pelatihan) dan Operasional (nomor paspor, jadwal keberangkatan).

4. **Keuangan, Invoicing & Pembacaan Nota AI Real-Time**
   - Pembuatan tagihan (invoice) peserta, pencatatan pembayaran bertahap (DP / pelunasan) secara atomik ke invoice, saldo terbayar peserta, dan buku kas pemasukan.
   - **Scan / Potret Nota & Kwitansi Berbasis AI**: Staf Keuangan dapat memotret langsung via kamera atau mengunggah foto/PDF nota, kwitansi, maupun catatan keuangan; AI membaca nominal, tanggal, jenis arus kas, kategori, divisi terkait (disesuaikan profil peran pengguna), serta keterangan transaksi secara otomatis atau menyimpannya langsung ke buku kas.
   - Cetak / unduh Invoice resmi berformat PDF per peserta.
   - Pencatatan pemasukan & pengeluaran operasional secara real-time dengan ringkasan surplus kas dan piutang.

5. **Sistem Log Aktivitas (Audit Trail)**
   - Mencatat setiap aksi penting pengguna (login, pendaftaran peserta, scan dokumen, sponsor, pembayaran, transaksi kas/AI, perubahan role/user, ekspor laporan) secara immutable (`append-only` di Firestore).

6. **Ekspor Excel (.xlsx) & PDF (.pdf)**
   - Ekspor laporan keuangan lengkap (multi-sheet Excel & PDF), rekapitulasi peserta beserta data Sponsor & jumlah dokumen, rekapitulasi Sponsor & komisi, dan log aktivitas.

7. **Adaptif, Mode Gelap & PWA**
   - Desain responsif untuk desktop, tablet, dan ponsel dengan dukungan **Light/Dark Mode** serta dapat diinstal sebagai aplikasi mandiri (**PWA**) lengkap dengan indikator status offline.

## Stack Teknologi

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Server & AI**: Express (`server.ts`) + `@google/genai` (server-side AI untuk analisa dokumen keuangan)
- **Backend & Database**: Firebase Authentication & Cloud Firestore (Enterprise Edition)
- **Ekspor Dokumen**: SheetJS (`xlsx`), `jspdf`, `jspdf-autotable`
- **PWA**: `vite-plugin-pwa` (Workbox offline caching & Web App Manifest)

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Build produksi:

```bash
npm run build
```

# Rencana Fitur & Pengembangan Lanjutan (FEATURES)

Dokumen ini memuat daftar fitur yang telah diimplementasikan pada **Tahap 1** serta peta jalan pengembangan (**Tahap 2 & Tahap 3**) untuk **LPK NusaGlobal ERP**.

## Status Implementasi Saat Ini (Tahap 1.1 — Selesai)
- [x] Autentikasi Google dan isolasi profil staf internal
- [x] **Absensi Karyawan Berbasis Sesi Login & Selfie**: Verifikasi selfie wajib pada login awal per tanggal kalender, masuk ulang tanpa selfie di tanggal yang sama, deteksi pergantian hari otomatis, rekap Manajer/HR, dan ekspor Excel
- [x] Manajemen Role & Divisi dinamis berbasis RBAC (Manajer, Administrasi, Keuangan, Marketing, HR, Operasional, + Role Kustom)
- [x] Dashboard statistik & grafik performa kerja real-time per peran
- [x] Registrasi & pelacakan pipeline peserta LPK lintas divisi
- [x] **Sistem Referal / Sponsor Wajib**: Manajemen data Sponsor (`SPN-XXX`), komisi per peserta, integrasi wajib pada registrasi peserta, dan ekspor Excel
- [x] **Fitur Scan Printer/Scanner & Webcam Real-Time**: Pemindaian lewat Printer/Scanner MFP (eSCL/AirScan/Local Bridge & impor batch ADF), pemilih webcam USB untuk Pas Foto real-time, serta pembacaan QR/Barcode data peserta via webcam (KTP, KK, Ijazah, Akta Kelahiran, Paspor, SKCK, Foto) beserta verifikasi berkas di subkoleksi Firestore
- [x] **Validasi Admin & Status Kepesertaan LPK**: Checklist cek hasil MCU, validasi manual dokumen pendukung, keputusan verifikasi pendaftaran (Lolos / Ditolak), serta penandaan status kepesertaan (`Aktif`, `MD - Mengundurkan Diri`, `Nonaktif`, `Cuti`, `Selesai`)
- [x] Invoicing peserta, pembayaran cicilan/pelunasan otomatis ke arus kas, dan laporan keuangan real-time
- [x] **AI Pembaca Nota & Kwitansi Keuangan**: Potret langsung lewat kamera atau unggah foto/PDF nota, kwitansi, dan catatan keuangan untuk dianalisa AI sesuai profil pengguna dan diinput otomatis ke buku kas
- [x] Audit log aktivitas pengguna (immutable)
- [x] Ekspor Excel (`.xlsx`) dan PDF (`.pdf`) untuk laporan keuangan, invoice, peserta, sponsor, dan log aktivitas
- [x] Antarmuka responsif, dukungan Mode Gelap, dan instalasi PWA di desktop & mobile

---

## Rencana Pengembangan Tahap 2 (Operasional & Dokumen Lanjutan)
- [ ] **Pembayaran & Pencairan Komisi Sponsor**: Buku besar pembayaran komisi Sponsor (status pending/dibayar, bukti transfer) yang terhubung ke laporan pengeluaran keuangan.
- [ ] **Manajemen Kelas & Absensi Pelatihan**: Penjadwalan batch pelatihan bahasa (Jepang/Korea/Jerman), absensi harian siswa, dan rekap nilai evaluasi mingguan oleh tim HR/Instruktur.
- [ ] **Manajemen Mitra Perusahaan Luar Negeri (Sending & Receiving Organizations)**: Database agen/perusahaan penerima di negara tujuan, kuota lowongan (Job Order), dan pencocokan kandidat (*job matching*).
- [ ] **Pengingat Jatuh Tempo & Notifikasi Otomatis**: Peringatan otomatis untuk invoice jatuh tempo, masa berlaku paspor/MCU, dan jadwal keberangkatan.

## Rencana Pengembangan Tahap 3 (Portal Peserta & Otomasi Lanjutan)
- [ ] **Portal Mandiri Calon Tenaga Kerja (Candidate Self-Service)**: Halaman pendaftaran online publik dan pemantauan progres visa/tagihan oleh peserta.
- [ ] **Multi-Mata Uang & Kurs Penempatan**: Konversi otomatis biaya atau pinjaman penempatan dalam JPY, KRW, TWD, EUR, SGD, dan AUD ke IDR.
- [ ] **Analitik Prediktif & Performa Cabang**: Perbandingan target vs realisasi keberangkatan per cabang/perwakilan daerah LPK dan proyeksi arus kas kuartalan.
- [ ] **Integrasi Tanda Tangan Digital & Kwitansi QR**: Verifikasi keaslian invoice dan surat perjanjian penempatan melalui QR Code.

import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ADMIN_VERIFICATION_LABELS,
  FINAL_MCU_LABELS,
  INVOICE_STATUS_LABELS,
  MEDICAL_LABELS,
  MEMBERSHIP_STATUS_LABELS,
  REQUIREMENT_STATUS_LABELS,
  STAGE_LABELS,
  type ActivityLog,
  type Candidate,
  type EmployeeAttendance,
  type FinancialTransaction,
  type Invoice,
  type Sponsor,
} from '../types/lpk';
import { formatIDR, formatTimestamp } from './formatters';

export function exportCandidatesExcel(candidates: Candidate[]) {
  const rows = candidates.map((c, idx) => ({
    No: idx + 1,
    'No. Registrasi': c.registrationNo,
    'Status Kepesertaan': MEMBERSHIP_STATUS_LABELS[c.membershipStatus || 'aktif'],
    'Nama Lengkap': c.fullName,
    NIK: c.nik,
    Telepon: c.phone,
    Email: c.email || '-',
    'Kode Sponsor': c.sponsorCode || '-',
    'Nama Sponsor': c.sponsorName || '-',
    'Lampiran Dokumen': c.documentsCount ?? 0,
    'Cek MCU Admin': c.adminMcuChecked ? 'Sudah Dicek' : 'Belum Dicek',
    'Validasi Dokumen Manual': c.adminDocsValidated ? 'Sudah Divalidasi' : 'Belum Divalidasi',
    'Keputusan Validasi Admin': ADMIN_VERIFICATION_LABELS[c.adminVerificationStatus || 'menunggu'],
    'Sertifikasi BNSP': REQUIREMENT_STATUS_LABELS[c.bnspStatus || 'belum'],
    'No. Sertifikat BNSP': c.bnspCertificateNo || '-',
    'Psiko Test': REQUIREMENT_STATUS_LABELS[c.psychoTestStatus || 'belum'],
    'Skor Psiko Test': c.psychoTestScore ?? 0,
    'Diverifikasi Oleh': c.adminVerifiedBy || '-',
    'Catatan Validasi Admin': c.adminVerificationNotes || '-',
    'Negara Tujuan': c.targetCountry,
    'Sektor Kerja': c.jobSector,
    'Sumber Marketing': c.marketingSource,
    'Tahap Proses': STAGE_LABELS[c.stage],
    'Skor HR': c.hrScore,
    'MCU Awal': MEDICAL_LABELS[c.medicalStatus],
    'MCU Lengkap (Tahap Akhir)': FINAL_MCU_LABELS[c.finalMcuStatus || 'belum'],
    'Tgl MCU Lengkap': c.finalMcuDate || '-',
    'Klinik / RS MCU Lengkap': c.finalMcuClinic || '-',
    'No. Paspor': c.passportNo || '-',
    'Tgl Berangkat': c.departureDate || '-',
    'Biaya Paket (IDR)': c.packageFee,
    'Sudah Dibayar (IDR)': c.paidAmount,
    'Sisa Tagihan (IDR)': Math.max(0, c.packageFee - c.paidAmount),
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Peserta');
  XLSX.writeFile(wb, `Rekap_Peserta_LPK_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportCandidatesPDF(candidates: Candidate[]) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFontSize(14);
  doc.text('LPK NusaGlobal ERP — Rekapitulasi Peserta & Penyaluran Kerja', 14, 15);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')} | Total Peserta: ${candidates.length}`, 14, 21);

  autoTable(doc, {
    startY: 26,
    styles: { fontSize: 6.8, cellPadding: 1.6 },
    headStyles: { fillColor: [29, 78, 216] },
    head: [[
      'No. Reg', 'Kepesertaan', 'Nama Lengkap', 'Sponsor', 'Negara', 'Tahap', 'Validasi Admin', 'BNSP & Psiko', 'MCU Awal', 'MCU Lengkap', 'Biaya Paket', 'Terbayar',
    ]],
    body: candidates.map((c) => [
      c.registrationNo,
      MEMBERSHIP_STATUS_LABELS[c.membershipStatus || 'aktif'],
      c.fullName,
      c.sponsorName ? `${c.sponsorCode || ''} ${c.sponsorName}`.trim() : '-',
      c.targetCountry,
      STAGE_LABELS[c.stage],
      ADMIN_VERIFICATION_LABELS[c.adminVerificationStatus || 'menunggu'],
      `BNSP: ${REQUIREMENT_STATUS_LABELS[c.bnspStatus || 'belum']} | Psiko: ${REQUIREMENT_STATUS_LABELS[c.psychoTestStatus || 'belum']} (${c.psychoTestScore ?? 0})`,
      MEDICAL_LABELS[c.medicalStatus],
      FINAL_MCU_LABELS[c.finalMcuStatus || 'belum'],
      formatIDR(c.packageFee),
      formatIDR(c.paidAmount),
    ]),
  });

  doc.save(`Rekap_Peserta_LPK_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportSponsorsExcel(sponsors: Sponsor[], candidates: Candidate[]) {
  const rows = sponsors.map((s, idx) => {
    const referred = candidates.filter((c) => c.sponsorId === s.id);
    const departed = referred.filter((c) => c.stage === 'berangkat').length;
    return {
      No: idx + 1,
      'Kode Sponsor': s.sponsorCode,
      'Nama Sponsor': s.fullName,
      Kategori: s.category,
      Telepon: s.phone,
      Email: s.email || '-',
      'Rekening Komisi': s.bankInfo || '-',
      'Komisi / Peserta (IDR)': s.commissionRate,
      'Total Peserta Direferensikan': referred.length,
      'Peserta Sudah Berangkat': departed,
      'Estimasi Total Komisi (IDR)': referred.length * s.commissionRate,
      Status: s.status,
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Sponsor');
  XLSX.writeFile(wb, `Rekap_Sponsor_LPK_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportFinanceExcel(invoices: Invoice[], transactions: FinancialTransaction[]) {
  const totalIncome = transactions
    .filter((t) => t.type === 'pemasukan')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === 'pengeluaran')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalReceivable = invoices
    .filter((i) => i.status !== 'batal')
    .reduce((acc, i) => acc + Math.max(0, i.amount - i.paidAmount), 0);

  const summarySheet = XLSX.utils.json_to_sheet([
    { Indikator: 'Total Pemasukan Kas', Nilai_IDR: totalIncome },
    { Indikator: 'Total Pengeluaran Operasional', Nilai_IDR: totalExpense },
    { Indikator: 'Laba / Arus Kas Bersih', Nilai_IDR: totalIncome - totalExpense },
    { Indikator: 'Total Piutang Peserta (Belum Lunas)', Nilai_IDR: totalReceivable },
    { Indikator: 'Jumlah Invoice Aktif', Nilai_IDR: invoices.filter((i) => i.status !== 'batal').length },
  ]);

  const txSheet = XLSX.utils.json_to_sheet(
    transactions.map((t, idx) => ({
      No: idx + 1,
      Tanggal: t.date,
      Jenis: t.type === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
      Kategori: t.category,
      'Sub-Kategori': t.subCategory || '-',
      'Karyawan / Staf Terkait':
        t.recipientStaffNames && t.recipientStaffNames.length > 0
          ? t.recipientStaffNames.join(', ')
          : '-',
      Divisi: t.division,
      Keterangan: t.description,
      'Nominal (IDR)': t.amount,
      Referensi: t.referenceId || '-',
    }))
  );

  const invSheet = XLSX.utils.json_to_sheet(
    invoices.map((i, idx) => ({
      No: idx + 1,
      'No. Invoice': i.invoiceNo,
      Peserta: i.candidateName,
      Negara: i.targetCountry,
      'Judul Tagihan': i.title,
      'Nominal Tagihan (IDR)': i.amount,
      'Terbayar (IDR)': i.paidAmount,
      'Sisa Tagihan (IDR)': Math.max(0, i.amount - i.paidAmount),
      Status: INVOICE_STATUS_LABELS[i.status],
      'Jatuh Tempo': i.dueDate,
      Metode: i.paymentMethod,
    }))
  );

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Ringkasan Keuangan');
  XLSX.utils.book_append_sheet(wb, txSheet, 'Arus Kas');
  XLSX.utils.book_append_sheet(wb, invSheet, 'Daftar Invoice');
  XLSX.writeFile(wb, `Laporan_Keuangan_LPK_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportFinancePDF(invoices: Invoice[], transactions: FinancialTransaction[]) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const totalIncome = transactions
    .filter((t) => t.type === 'pemasukan')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalExpense = transactions
    .filter((t) => t.type === 'pengeluaran')
    .reduce((acc, t) => acc + t.amount, 0);
  const netCash = totalIncome - totalExpense;
  const totalReceivable = invoices
    .filter((i) => i.status !== 'batal')
    .reduce((acc, i) => acc + Math.max(0, i.amount - i.paidAmount), 0);

  doc.setFontSize(15);
  doc.text('LPK NusaGlobal ERP — Laporan Keuangan Real-Time', 14, 16);
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(`Dicetak pada: ${new Date().toLocaleString('id-ID')}`, 14, 22);

  autoTable(doc, {
    startY: 28,
    styles: { fontSize: 9 },
    headStyles: { fillColor: [15, 23, 42] },
    head: [['Ringkasan Keuangan', 'Nilai']],
    body: [
      ['Total Pemasukan Kas', formatIDR(totalIncome)],
      ['Total Pengeluaran Operasional', formatIDR(totalExpense)],
      ['Surplus / Laba Bersih Kas', formatIDR(netCash)],
      ['Total Piutang Tagihan Peserta', formatIDR(totalReceivable)],
    ],
  });

  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 70;

  doc.setFontSize(11);
  doc.setTextColor(15);
  doc.text('Rincian Arus Kas Terbaru', 14, afterSummaryY + 10);

  autoTable(doc, {
    startY: afterSummaryY + 14,
    styles: { fontSize: 8 },
    headStyles: { fillColor: [29, 78, 216] },
    head: [['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Nominal']],
    body: transactions.slice(0, 40).map((t) => [
      t.date,
      t.type === 'pemasukan' ? 'Masuk' : 'Keluar',
      t.subCategory ? `${t.category} (${t.subCategory})` : t.category,
      t.recipientStaffNames && t.recipientStaffNames.length > 0
        ? `${t.description} [Staf: ${t.recipientStaffNames.join(', ')}]`
        : t.description,
      formatIDR(t.amount),
    ]),
  });

  doc.save(`Laporan_Keuangan_LPK_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportSingleInvoicePDF(invoice: Invoice) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFontSize(16);
  doc.text('INVOICE RESMI — LPK NUSAGLOBAL', 14, 20);
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(`No. Invoice: ${invoice.invoiceNo}`, 14, 28);
  doc.text(`Status: ${INVOICE_STATUS_LABELS[invoice.status]}`, 14, 34);
  doc.text(`Jatuh Tempo: ${invoice.dueDate}`, 14, 40);

  autoTable(doc, {
    startY: 48,
    styles: { fontSize: 10 },
    headStyles: { fillColor: [29, 78, 216] },
    head: [['Keterangan', 'Detail']],
    body: [
      ['Nama Peserta', invoice.candidateName],
      ['Negara Penempatan', invoice.targetCountry],
      ['Deskripsi Tagihan', invoice.title],
      ['Total Tagihan', formatIDR(invoice.amount)],
      ['Total Sudah Dibayar', formatIDR(invoice.paidAmount)],
      ['Sisa Kekurangan', formatIDR(Math.max(0, invoice.amount - invoice.paidAmount))],
      ['Metode Pembayaran', invoice.paymentMethod],
      ['Tanggal Pembayaran Terakhir', invoice.paidAt || '-'],
    ],
  });

  doc.save(`${invoice.invoiceNo}_${invoice.candidateName.replace(/\s+/g, '_')}.pdf`);
}

export function exportActivityLogsExcel(logs: ActivityLog[]) {
  const rows = logs.map((l, idx) => ({
    No: idx + 1,
    Waktu: formatTimestamp(l.createdAt),
    Nama: l.actorName,
    Email: l.actorEmail,
    Role: l.actorRole,
    Divisi: l.actorDivision,
    Modul: l.module,
    Aksi: l.action,
    Detail: l.details,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Log Aktivitas');
  XLSX.writeFile(wb, `Audit_Log_LPK_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportAttendancesExcel(attendances: EmployeeAttendance[]) {
  const rows = attendances.map((a, idx) => ({
    No: idx + 1,
    Tanggal: a.date,
    'Nama Karyawan': a.userName,
    Email: a.userEmail,
    Role: a.roleName,
    Divisi: a.division,
    'Jam Masuk Awal': a.checkInTime,
    'Login Terakhir': a.lastLoginAt,
    'Jumlah Sesi Login': a.loginSessions,
    Keterangan: a.notes || '-',
    Perangkat: a.deviceInfo || '-',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Rekap Absensi');
  XLSX.writeFile(wb, `Rekap_Absensi_Karyawan_LPK_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

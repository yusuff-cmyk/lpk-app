import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export async function seedSampleLPKData(actorUid: string): Promise<void> {
  try {
    const batch = writeBatch(db);

    const sponsors = [
      {
        id: 'spn_sample_01',
        sponsorCode: 'SPN-001',
        fullName: 'H. Ahmad Fauzi',
        phone: '081299001122',
        email: 'ahmad.fauzi@example.com',
        category: 'Mitra Daerah',
        bankInfo: 'BCA 5220381920 a.n Ahmad Fauzi',
        commissionRate: 1500000,
        status: 'aktif',
        notes: 'Koordinator sponsor wilayah Jawa Barat.',
      },
      {
        id: 'spn_sample_02',
        sponsorCode: 'SPN-002',
        fullName: 'Dewi Sartika (Alumni Tokyo)',
        phone: '085788112233',
        email: 'dewi.alumni@example.com',
        category: 'Alumni',
        bankInfo: 'Mandiri 137000918273 a.n Dewi Sartika',
        commissionRate: 1250000,
        status: 'aktif',
        notes: 'Alumni program Caregiver Jepang batch 2023.',
      },
    ];

    for (const s of sponsors) {
      const { id, ...rest } = s;
      batch.set(doc(db, 'sponsors', id), {
        ...rest,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const candidates = [
      {
        id: 'cand_sample_01',
        registrationNo: 'LPK-2026-001',
        fullName: 'Rizky Pratama Wijaya',
        nik: '3201120405990001',
        phone: '081234567801',
        email: 'rizky.pratama@example.com',
        targetCountry: 'Jepang',
        jobSector: 'Manufaktur Otomotif',
        marketingSource: 'TikTok Ads',
        sponsorId: 'spn_sample_01',
        sponsorCode: 'SPN-001',
        sponsorName: 'H. Ahmad Fauzi',
        documentsCount: 0,
        membershipStatus: 'aktif',
        adminMcuChecked: true,
        adminDocsValidated: true,
        adminVerificationStatus: 'lolos',
        adminVerificationNotes: 'Berkas KTP, KK, Ijazah, dan hasil MCU Fit lengkap.',
        adminVerifiedBy: 'Administrasi LPK',
        adminVerifiedAt: '2026-12-01',
        bnspStatus: 'lulus',
        bnspCertificateNo: 'BNSP-OTO-2026-0192',
        psychoTestStatus: 'lulus',
        psychoTestScore: 86,
        finalMcuStatus: 'proses',
        finalMcuDate: '',
        finalMcuClinic: 'Klinik Medika Prima Jakarta',
        stage: 'pelatihan',
        hrScore: 88,
        medicalStatus: 'fit',
        passportNo: 'C4829102',
        departureDate: '2027-02-15',
        packageFee: 28000000,
        paidAmount: 18000000,
        notes: 'Lulus wawancara user Tokyo, sedang pelatihan N4.',
      },
      {
        id: 'cand_sample_02',
        registrationNo: 'LPK-2026-002',
        fullName: 'Siti Nurhaliza Putri',
        nik: '3374091508010002',
        phone: '081398765402',
        email: 'siti.putri@example.com',
        targetCountry: 'Jepang',
        jobSector: 'Perawat (Caregiver)',
        marketingSource: 'Referensi Alumni',
        sponsorId: 'spn_sample_02',
        sponsorCode: 'SPN-002',
        sponsorName: 'Dewi Sartika (Alumni Tokyo)',
        documentsCount: 0,
        membershipStatus: 'aktif',
        adminMcuChecked: true,
        adminDocsValidated: true,
        adminVerificationStatus: 'lolos',
        adminVerificationNotes: 'Seluruh berkas dan MCU terverifikasi valid.',
        adminVerifiedBy: 'Administrasi LPK',
        adminVerifiedAt: '2026-12-02',
        bnspStatus: 'lulus',
        bnspCertificateNo: 'BNSP-CGV-2026-0441',
        psychoTestStatus: 'lulus',
        psychoTestScore: 91,
        finalMcuStatus: 'fit_lengkap',
        finalMcuDate: '2026-12-06',
        finalMcuClinic: 'RS Pelni Jakarta',
        stage: 'proses_visa',
        hrScore: 93,
        medicalStatus: 'fit',
        passportNo: 'C9938120',
        departureDate: '2027-01-20',
        packageFee: 26000000,
        paidAmount: 26000000,
        notes: 'COE sudah terbit, menunggu jadwal penerbangan.',
      },
      {
        id: 'cand_sample_03',
        registrationNo: 'LPK-2026-003',
        fullName: 'Bagas Aditya Saputra',
        nik: '3578042107980003',
        phone: '085611223303',
        email: 'bagas.aditya@example.com',
        targetCountry: 'Korea Selatan',
        jobSector: 'Perikanan & Logistik',
        marketingSource: 'Instagram Ads',
        sponsorId: 'spn_sample_01',
        sponsorCode: 'SPN-001',
        sponsorName: 'H. Ahmad Fauzi',
        documentsCount: 0,
        membershipStatus: 'aktif',
        adminMcuChecked: false,
        adminDocsValidated: false,
        adminVerificationStatus: 'menunggu',
        adminVerificationNotes: 'Menunggu pengecekan ulang dokumen ijazah asli oleh Admin.',
        adminVerifiedBy: '',
        adminVerifiedAt: '',
        bnspStatus: 'proses',
        bnspCertificateNo: '',
        psychoTestStatus: 'proses',
        psychoTestScore: 0,
        finalMcuStatus: 'belum',
        finalMcuDate: '',
        finalMcuClinic: '',
        stage: 'seleksi_hr',
        hrScore: 79,
        medicalStatus: 'fit',
        passportNo: '',
        departureDate: '',
        packageFee: 32000000,
        paidAmount: 10000000,
        notes: 'Persiapan ujian EPS-TOPIK gelombang berikutnya.',
      },
    ];

    for (const c of candidates) {
      const { id, ...rest } = c;
      batch.set(doc(db, 'candidates', id), {
        ...rest,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const invoices = [
      {
        id: 'inv_sample_01',
        invoiceNo: 'INV-2026-001',
        candidateId: 'cand_sample_01',
        candidateName: 'Rizky Pratama Wijaya',
        targetCountry: 'Jepang',
        title: 'Termin 1 & 2 Biaya Pelatihan dan Pemberkasan Jepang',
        amount: 28000000,
        paidAmount: 18000000,
        status: 'sebagian',
        dueDate: '2027-01-10',
        paymentMethod: 'Transfer Bank',
        paidAt: '2026-12-05',
      },
      {
        id: 'inv_sample_02',
        invoiceNo: 'INV-2026-002',
        candidateId: 'cand_sample_02',
        candidateName: 'Siti Nurhaliza Putri',
        targetCountry: 'Jepang',
        title: 'Paket Penempatan Caregiver Jepang (Lunas)',
        amount: 26000000,
        paidAmount: 26000000,
        status: 'lunas',
        dueDate: '2026-12-15',
        paymentMethod: 'Virtual Account',
        paidAt: '2026-12-08',
      },
    ];

    for (const inv of invoices) {
      const { id, ...rest } = inv;
      batch.set(doc(db, 'invoices', id), {
        ...rest,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const transactions = [
      {
        id: 'tx_sample_01',
        type: 'pemasukan',
        category: 'Pembayaran Peserta',
        description: 'Pelunasan paket caregiver Siti Nurhaliza (INV-2026-002)',
        amount: 26000000,
        date: '2026-12-08',
        referenceId: 'inv_sample_02',
        division: 'Keuangan & Akuntansi',
      },
      {
        id: 'tx_sample_02',
        type: 'pengeluaran',
        category: 'Biaya Pelatihan & Asrama',
        description: 'Honor instruktur bahasa Jepang & modul pelatihan batch Q4',
        amount: 9500000,
        date: '2026-12-09',
        referenceId: '',
        division: 'Human Resources & Pelatihan',
      },
    ];

    for (const tx of transactions) {
      const { id, ...rest } = tx;
      batch.set(doc(db, 'transactions', id), {
        ...rest,
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'campaigns', 'camp_sample_01'), {
      title: 'Rekrutmen Caregiver & Manufaktur Jepang Batch Q1',
      channel: 'TikTok & Instagram Ads',
      targetCountry: 'Jepang',
      budget: 8500000,
      leadsCount: 340,
      convertedCount: 42,
      status: 'aktif',
      createdBy: actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sample_seed');
  }
}

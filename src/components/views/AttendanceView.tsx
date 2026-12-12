import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Eye,
  FileSpreadsheet,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { useAuth } from '../../contexts/AuthContext';
import { exportAttendancesExcel } from '../../lib/exportUtils';
import { db, logAndFormatFirestoreError, OperationType } from '../../lib/firebase';
import { Permission, type EmployeeAttendance } from '../../types/lpk';

export const AttendanceView: React.FC = () => {
  const {
    firebaseUser,
    isManager,
    previewRoleId,
    hasPermission,
    todayAttendance,
    attendanceDateKey,
    logUserAction,
  } = useAuth();

  const canViewAll = isManager || hasPermission(Permission.MANAGE_HR);
  const effectiveIsManager = isManager && !previewRoleId;

  const [records, setRecords] = useState<EmployeeAttendance[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState<string>(attendanceDateKey);
  const [showAllDates, setShowAllDates] = useState<boolean>(!canViewAll);
  const [previewRecord, setPreviewRecord] = useState<EmployeeAttendance | null>(null);

  useEffect(() => {
    setDateFilter(attendanceDateKey);
  }, [attendanceDateKey]);

  useEffect(() => {
    if (!firebaseUser) return;
    setLoading(true);
    setErrorMsg(null);

    const q = canViewAll
      ? query(collection(db, 'attendances'), orderBy('date', 'desc'), limit(200))
      : query(collection(db, 'attendances'), where('uid', '==', firebaseUser.uid), limit(100));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as Omit<EmployeeAttendance, 'id'>),
          id: d.id,
        }));
        list.sort((a, b) => {
          const dateDiff = b.date.localeCompare(a.date);
          if (dateDiff !== 0) return dateDiff;
          return b.checkInTime.localeCompare(a.checkInTime);
        });
        setRecords(list);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(logAndFormatFirestoreError(err, OperationType.LIST, 'attendances'));
        setLoading(false);
      }
    );

    return unsub;
  }, [firebaseUser, canViewAll]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      if (!showAllDates && dateFilter && rec.date !== dateFilter) {
        return false;
      }
      if (!q) return true;
      return (
        rec.userName.toLowerCase().includes(q) ||
        rec.roleName.toLowerCase().includes(q) ||
        rec.division.toLowerCase().includes(q) ||
        rec.notes.toLowerCase().includes(q)
      );
    });
  }, [records, search, dateFilter, showAllDates]);

  const stats = useMemo(() => {
    const todayRows = records.filter((r) => r.date === attendanceDateKey);
    const totalSessionsToday = todayRows.reduce((acc, r) => acc + (r.loginSessions || 1), 0);
    const personalTotalDays = records.filter((r) => r.uid === firebaseUser?.uid).length;
    return {
      presentTodayCount: todayRows.length,
      totalSessionsToday,
      personalTotalDays,
      totalRecordsCount: records.length,
    };
  }, [records, attendanceDateKey, firebaseUser]);

  const handleDeleteAttendance = async (rec: EmployeeAttendance) => {
    if (!effectiveIsManager) return;
    setErrorMsg(null);
    try {
      await deleteDoc(doc(db, 'attendances', rec.id));
      logUserAction(
        'DELETE_ATTENDANCE',
        'Absensi',
        `Menghapus data absensi ${rec.userName} tanggal ${rec.date}.`,
        rec.id
      ).catch(() => {});
    } catch (error) {
      setErrorMsg(logAndFormatFirestoreError(error, OperationType.DELETE, `attendances/${rec.id}`));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Absensi Selfie & Sesi Login Karyawan
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Verifikasi selfie wajib saat login pertama setiap hari untuk staf (dikecualikan bagi role Manajer) · Masuk ulang di tanggal yang sama tanpa selfie ulang
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            exportAttendancesExcel(filteredRecords);
            logUserAction(
              'EXPORT_EXCEL',
              'Absensi',
              `Mengekspor ${filteredRecords.length} data absensi karyawan ke Excel.`
            ).catch(() => {});
          }}
          disabled={filteredRecords.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 self-start sm:self-auto"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
          Ekspor Excel
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Active User Today Session Summary */}
      {todayAttendance && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => setPreviewRecord(todayAttendance)}
              className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 hover:opacity-90 transition-opacity"
              title="Lihat foto selfie absensi hari ini"
            >
              <img
                src={todayAttendance.selfieDataUrl}
                alt={`Selfie ${todayAttendance.userName}`}
                className="w-full h-full object-cover"
              />
            </button>
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Kehadiran Hari Ini Terverifikasi</span>
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                {todayAttendance.userName} · {todayAttendance.roleName}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>Tanggal: <strong className="font-mono-tabular text-slate-700 dark:text-slate-200">{todayAttendance.date}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Masuk: <strong className="font-mono-tabular text-slate-700 dark:text-slate-200">{todayAttendance.checkInTime}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Keterangan: {todayAttendance.notes || '-'}</span>
              </div>
            </div>
          </div>

          <div className="flex sm:flex-col items-start sm:items-end justify-between gap-1 text-xs shrink-0 border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100 dark:border-slate-800">
            <div className="text-slate-500 dark:text-slate-400">Sesi Login Hari Ini</div>
            <div className="text-base font-bold font-mono-tabular text-blue-700 dark:text-blue-400">
              {todayAttendance.loginSessions}x Masuk
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
              Login terakhir: {todayAttendance.lastLoginAt}
            </div>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {canViewAll ? 'Hadir Hari Ini' : 'Status Hari Ini'}
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
            {canViewAll ? `${stats.presentTodayCount} Staf` : todayAttendance ? 'Hadir' : 'Belum'}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
            Tanggal {attendanceDateKey}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Sesi Login Hari Ini</div>
          <div className="mt-1.5 text-xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
            {stats.totalSessionsToday}x
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Termasuk login ulang hari sama
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isManager ? 'Kebijakan Role Anda' : 'Kehadiran Saya'}
          </div>
          <div className="mt-1.5 text-xl font-bold font-mono-tabular text-blue-700 dark:text-blue-400">
            {isManager ? 'Dikecualikan' : `${stats.personalTotalDays} Hari`}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {isManager ? 'Manajer bebas verifikasi selfie' : 'Tercatat dengan verifikasi selfie'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Arsip Absensi</div>
          <div className="mt-1.5 text-xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
            {stats.totalRecordsCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {canViewAll ? 'Seluruh karyawan LPK' : 'Riwayat pribadi Anda'}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama karyawan, divisi, role, atau keterangan..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              disabled={showAllDates}
              value={dateFilter}
              onChange={(e) => {
                setShowAllDates(false);
                setDateFilter(e.target.value);
              }}
              className="bg-transparent font-mono-tabular text-slate-900 dark:text-slate-100 disabled:opacity-40 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowAllDates((v) => !v)}
            className={`rounded-lg border px-3 py-2 font-medium transition-colors ${
              showAllDates
                ? 'bg-blue-700 border-blue-700 text-white'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {showAllDates ? 'Menampilkan Semua Tanggal' : 'Tampilkan Semua Tanggal'}
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold">
              <tr>
                <th className="px-4 py-3">Selfie</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Karyawan & Divisi</th>
                <th className="px-4 py-3">Jam Masuk</th>
                <th className="px-4 py-3 text-right">Sesi Login</th>
                <th className="px-4 py-3">Keterangan & Perangkat</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Memuat data absensi karyawan...
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Belum ada catatan absensi untuk filter yang dipilih.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => setPreviewRecord(rec)}
                        className="w-10 h-10 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 hover:opacity-85 transition-opacity block"
                        title="Perbesar foto selfie"
                      >
                        <img
                          src={rec.selfieDataUrl}
                          alt={`Selfie ${rec.userName}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {rec.date}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{rec.userName}</div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {rec.roleName} · {rec.division}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                        <Clock className="w-3 h-3" />
                        {rec.checkInTime}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
                        Terakhir: {rec.lastLoginAt}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {rec.loginSessions}x
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800 dark:text-slate-200">{rec.notes || '-'}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{rec.deviceInfo}</div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewRecord(rec)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Lihat Detail Selfie"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {effectiveIsManager && (
                          <button
                            type="button"
                            onClick={() => handleDeleteAttendance(rec)}
                            className="p-1.5 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                            title="Hapus Data Absensi"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selfie Preview Modal */}
      {previewRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Bukti Selfie Kehadiran
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {previewRecord.userName} · {previewRecord.date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950">
              <img
                src={previewRecord.selfieDataUrl}
                alt={`Selfie ${previewRecord.userName}`}
                className="w-full max-h-80 object-contain"
              />
            </div>

            <div className="mt-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Role & Divisi</span>
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {previewRecord.roleName} · {previewRecord.division}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Jam Masuk Awal</span>
                <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                  {previewRecord.checkInTime}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Login Terakhir</span>
                <span className="font-mono-tabular">
                  {previewRecord.lastLoginAt} ({previewRecord.loginSessions}x sesi)
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Keterangan</span>
                <span className="text-right">{previewRecord.notes || '-'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Perangkat</span>
                <span>{previewRecord.deviceInfo}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Search } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { exportActivityLogsExcel } from '../../lib/exportUtils';
import { formatTimestamp } from '../../lib/formatters';
import { Permission, type ActivityLog } from '../../types/lpk';

interface ActivityLogsViewProps {
  logs: ActivityLog[];
}

export const ActivityLogsView: React.FC<ActivityLogsViewProps> = ({ logs }) => {
  const { hasPermission, logUserAction } = useAuth();
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');

  const modules = useMemo(() => {
    const set = new Set(logs.map((l) => l.module));
    return Array.from(set).sort();
  }, [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (moduleFilter !== 'ALL' && l.module !== moduleFilter) return false;
      if (!q) return true;
      return (
        l.actorName.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q)
      );
    });
  }, [logs, search, moduleFilter]);

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-graphite-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari pengguna, aksi, atau keterangan..."
              className="w-full rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 pl-9 pr-3 py-2 text-xs text-graphite-900 dark:text-graphite-100 focus:outline-none focus:ring-2 focus:ring-petrol-600/30 focus:border-petrol-600"
            />
          </div>
          <select
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="rounded-lg border border-graphite-200 dark:border-graphite-700 bg-graphite-50 dark:bg-graphite-800 px-3 py-2 text-xs text-graphite-800 dark:text-graphite-100"
          >
            <option value="ALL">Semua Modul</option>
            {modules.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>

        {hasPermission(Permission.EXPORT_REPORTS) && (
          <button
            type="button"
            onClick={() => {
              exportActivityLogsExcel(filtered);
              logUserAction('EXPORT_LOGS', 'Laporan', `Mengekspor ${filtered.length} baris log aktivitas ke Excel.`).catch(() => {});
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-graphite-200 dark:border-graphite-700 px-3 py-2 text-xs font-medium text-graphite-700 dark:text-graphite-200 hover:bg-graphite-100 dark:hover:bg-graphite-800 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Ekspor Log Excel
          </button>
        )}
      </div>

      <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-graphite-50 dark:bg-graphite-800/60 text-graphite-500 dark:text-graphite-400 border-b border-graphite-200 dark:border-graphite-800">
              <tr>
                <th className="px-4 py-3 font-medium">Waktu</th>
                <th className="px-4 py-3 font-medium">Pengguna & Divisi</th>
                <th className="px-4 py-3 font-medium">Modul & Aksi</th>
                <th className="px-4 py-3 font-medium">Detail Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-graphite-200 dark:divide-graphite-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-10 text-center text-graphite-500 dark:text-graphite-400">
                    Belum ada riwayat aktivitas yang cocok.
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-graphite-50 dark:hover:bg-graphite-800/40">
                    <td className="px-4 py-3 font-mono-tabular text-graphite-500 dark:text-graphite-400 whitespace-nowrap">
                      {formatTimestamp(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-graphite-900 dark:text-graphite-100">{log.actorName}</div>
                      <div className="text-graphite-500 dark:text-graphite-400">
                        {log.actorRole} · {log.actorDivision}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-semibold text-petrol-700 dark:text-petrol-400">{log.module}</div>
                      <div className="font-mono-tabular text-graphite-500 dark:text-graphite-400">{log.action}</div>
                    </td>
                    <td className="px-4 py-3 text-graphite-700 dark:text-graphite-300">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

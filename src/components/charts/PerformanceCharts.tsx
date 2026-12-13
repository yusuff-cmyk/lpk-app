import React, { useMemo, useState } from 'react';
import {
  CANDIDATE_STAGES,
  STAGE_LABELS,
  TARGET_COUNTRIES,
  type Candidate,
  type FinancialTransaction,
  type MarketingCampaign,
} from '../../types/lpk';
import { formatCompactIDR, formatIDR } from '../../lib/formatters';

interface CashflowChartProps {
  transactions: FinancialTransaction[];
}

export const CashflowBarChart: React.FC<CashflowChartProps> = ({ transactions }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const monthlyData = useMemo(() => {
    const map = new Map<string, { label: string; income: number; expense: number }>();
    for (const tx of transactions) {
      const ym = tx.date ? tx.date.slice(0, 7) : '2026-12';
      const existing = map.get(ym) || { label: ym, income: 0, expense: 0 };
      if (tx.type === 'pemasukan') existing.income += tx.amount;
      else existing.expense += tx.amount;
      map.set(ym, existing);
    }
    const sorted = Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([, v]) => v);

    if (sorted.length === 0) {
      return [{ label: new Date().toISOString().slice(0, 7), income: 0, expense: 0 }];
    }
    return sorted;
  }, [transactions]);

  const maxVal = Math.max(
    1,
    ...monthlyData.flatMap((d) => [d.income, d.expense])
  );

  return (
    <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
            Arus Kas Bulanan Real-Time
          </h3>
          <p className="text-xs text-graphite-500 dark:text-graphite-400">
            Perbandingan pemasukan dan pengeluaran operasional per bulan
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-graphite-600 dark:text-graphite-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-petrol-600 dark:bg-petrol-500" />
            Pemasukan
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
            Pengeluaran
          </span>
        </div>
      </div>

      <div className="mt-6 h-52 flex items-end gap-4 sm:gap-6 px-2 pt-6 border-b border-graphite-200 dark:border-graphite-800">
        {monthlyData.map((d, idx) => {
          const incPct = Math.max(4, Math.round((d.income / maxVal) * 100));
          const expPct = Math.max(4, Math.round((d.expense / maxVal) * 100));
          return (
            <div
              key={d.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="relative flex-1 flex flex-col items-center h-full justify-end group"
            >
              {hoveredIdx === idx && (
                <div className="absolute -top-2 z-10 -translate-y-full rounded-lg border border-graphite-700 bg-graphite-900 dark:bg-graphite-800 px-3 py-2 text-xs text-white shadow-sm whitespace-nowrap">
                  <div className="font-semibold">{d.label}</div>
                  <div className="text-petrol-300 font-mono-tabular">Masuk: {formatIDR(d.income)}</div>
                  <div className="text-amber-300 font-mono-tabular">Keluar: {formatIDR(d.expense)}</div>
                </div>
              )}
              <div className="w-full flex items-end justify-center gap-1.5 h-40">
                <div
                  style={{ height: `${d.income === 0 ? 3 : incPct}%` }}
                  className="w-full max-w-[26px] rounded-t-sm bg-petrol-600 dark:bg-petrol-500 transition-all duration-200 group-hover:bg-petrol-700 dark:group-hover:bg-petrol-400"
                  title={`Pemasukan: ${formatIDR(d.income)}`}
                />
                <div
                  style={{ height: `${d.expense === 0 ? 3 : expPct}%` }}
                  className="w-full max-w-[26px] rounded-t-sm bg-amber-500 dark:bg-amber-400 transition-all duration-200 group-hover:bg-amber-600"
                  title={`Pengeluaran: ${formatIDR(d.expense)}`}
                />
              </div>
              <span className="mt-2 pb-1 text-[11px] font-mono-tabular text-graphite-500 dark:text-graphite-400">
                {d.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between text-xs text-graphite-500 dark:text-graphite-400 font-mono-tabular">
        <span>Skala maks: {formatCompactIDR(maxVal)}</span>
        <span>{transactions.length} transaksi tercatat</span>
      </div>
    </div>
  );
};

interface CountryChartProps {
  candidates: Candidate[];
}

export const CountryDistributionChart: React.FC<CountryChartProps> = ({ candidates }) => {
  const rows = useMemo(() => {
    const counts = TARGET_COUNTRIES.map((country) => {
      const list = candidates.filter((c) => c.targetCountry === country);
      return {
        country,
        count: list.length,
        departed: list.filter((c) => c.stage === 'berangkat').length,
      };
    }).filter((r) => r.count > 0);
    return counts.sort((a, b) => b.count - a.count);
  }, [candidates]);

  const maxCount = Math.max(1, ...rows.map((r) => r.count));

  return (
    <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
      <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
        Sebaran Negara Penempatan
      </h3>
      <p className="text-xs text-graphite-500 dark:text-graphite-400">
        Distribusi peserta aktif berdasarkan negara tujuan kerja
      </p>

      {rows.length === 0 ? (
        <div className="mt-8 py-10 text-center text-xs text-graphite-500 dark:text-graphite-400">
          Belum ada data peserta untuk ditampilkan.
        </div>
      ) : (
        <div className="mt-5 space-y-3.5">
          {rows.map((row) => {
            const pct = Math.round((row.count / maxCount) * 100);
            return (
              <div key={row.country}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-graphite-800 dark:text-graphite-200">{row.country}</span>
                  <span className="font-mono-tabular text-graphite-600 dark:text-graphite-400">
                    {row.count} peserta · {row.departed} berangkat
                  </span>
                </div>
                <div className="h-2 w-full rounded-sm bg-graphite-100 dark:bg-graphite-800 overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className="h-full rounded-sm bg-petrol-600 dark:bg-petrol-500 transition-all duration-300"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface StageChartProps {
  candidates: Candidate[];
}

export const StagePipelineChart: React.FC<StageChartProps> = ({ candidates }) => {
  const stageStats = useMemo(() => {
    return CANDIDATE_STAGES.filter((s) => s !== 'batal').map((stage) => ({
      stage,
      label: STAGE_LABELS[stage],
      count: candidates.filter((c) => c.stage === stage).length,
    }));
  }, [candidates]);

  const maxCount = Math.max(1, ...stageStats.map((s) => s.count));

  return (
    <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
      <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
        Pipeline Penyaluran Peserta
      </h3>
      <p className="text-xs text-graphite-500 dark:text-graphite-400">
        Progres kandidat dari registrasi administrasi hingga keberangkatan
      </p>

      <div className="mt-5 space-y-3">
        {stageStats.map((item) => {
          const pct = Math.round((item.count / maxCount) * 100);
          return (
            <div key={item.stage} className="grid grid-cols-12 items-center gap-3 text-xs">
              <div className="col-span-5 sm:col-span-4 truncate text-graphite-700 dark:text-graphite-300">
                {item.label}
              </div>
              <div className="col-span-5 sm:col-span-6 h-2 rounded-sm bg-graphite-100 dark:bg-graphite-800 overflow-hidden">
                <div
                  style={{ width: `${item.count === 0 ? 0 : Math.max(6, pct)}%` }}
                  className={`h-full rounded-sm ${
                    item.stage === 'berangkat'
                      ? 'bg-emerald-600 dark:bg-emerald-500'
                      : 'bg-petrol-600 dark:bg-petrol-500'
                  }`}
                />
              </div>
              <div className="col-span-2 text-right font-mono-tabular font-semibold text-graphite-900 dark:text-graphite-100">
                {item.count}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface MarketingChartProps {
  campaigns: MarketingCampaign[];
}

export const CampaignConversionChart: React.FC<MarketingChartProps> = ({ campaigns }) => {
  return (
    <div className="rounded-xl border border-graphite-200 dark:border-graphite-800 bg-white dark:bg-graphite-900 p-5">
      <h3 className="text-sm font-semibold text-graphite-900 dark:text-graphite-100">
        Performa Konversi Kampanye Rekrutmen
      </h3>
      <p className="text-xs text-graphite-500 dark:text-graphite-400">
        Rasio prospek (leads) terhadap pendaftar resmi per kampanye aktif
      </p>

      {campaigns.length === 0 ? (
        <div className="mt-6 py-8 text-center text-xs text-graphite-500 dark:text-graphite-400">
          Belum ada kampanye marketing yang tercatat.
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {campaigns.slice(0, 5).map((camp) => {
            const rate = camp.leadsCount > 0 ? Math.round((camp.convertedCount / camp.leadsCount) * 100) : 0;
            return (
              <div key={camp.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-graphite-800 dark:text-graphite-200 truncate max-w-[65%]">
                    {camp.title} ({camp.targetCountry})
                  </span>
                  <span className="font-mono-tabular text-graphite-600 dark:text-graphite-400">
                    {camp.convertedCount}/{camp.leadsCount} ({rate}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-sm bg-graphite-100 dark:bg-graphite-800 overflow-hidden">
                  <div
                    style={{ width: `${Math.min(100, rate)}%` }}
                    className="h-full rounded-sm bg-petrol-600 dark:bg-petrol-500"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

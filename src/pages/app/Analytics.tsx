import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CircleDollarSign,
  Info,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { PageHeader, Skeleton, Spinner } from "../../components/ui";
import { TxIcon } from "../../components/app/TransactionUI";
import { api } from "../../lib/api";
import {
  categoryLabel,
  formatDate,
  formatIDR,
  formatNumber,
} from "../../lib/format";
import { usePageMeta } from "../../lib/hooks";
import type { Analytics as AnalyticsData } from "../../lib/types";

const RANGES = [
  { value: "30d", label: "30 hari" },
  { value: "90d", label: "90 hari" },
  { value: "6m", label: "6 bulan" },
  { value: "12m", label: "12 bulan" },
] as const;

interface TooltipProps {
  active?: boolean;
  payload?: { dataKey?: string | number; value?: number; color?: string }[];
  label?: string;
}

function AnalyticsTooltip({ active, payload, label }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const names: Record<string, string> = {
    income: "Pemasukan",
    expense: "Pengeluaran",
    net: "Bersih",
  };
  return (
    <div className="chart-tooltip">
      <strong>{label}</strong>
      {payload.map((entry) => (
        <span key={String(entry.dataKey)}>
          {names[String(entry.dataKey)] || String(entry.dataKey)}
          <b>{formatIDR(Number(entry.value || 0), { compact: true })}</b>
        </span>
      ))}
    </div>
  );
}

export function Analytics() {
  usePageMeta("Analitik — Sagara");
  const [range, setRange] = useState<(typeof RANGES)[number]["value"]>("30d");
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["analytics", range],
    queryFn: () => api.analytics.get(range),
  });

  return (
    <div className="page-analytics">
      <PageHeader
        eyebrow="Wawasan"
        title="Analitik arus kas"
        description="Pahami ke mana uang bisnis Anda pergi dan dari mana ia datang."
        actions={
          <div className="filter-tabs">
            {RANGES.map((item) => (
              <button
                type="button"
                key={item.value}
                className={range === item.value ? "is-active" : ""}
                onClick={() => setRange(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
        }
      />

      {isLoading || !data ? (
        <div className="stack" style={{ gap: 16 }}>
          <Skeleton height={120} />
          <Skeleton height={340} />
        </div>
      ) : (
        <AnalyticsContent data={data} fetching={isFetching} />
      )}
    </div>
  );
}

function AnalyticsContent({
  data,
  fetching,
}: {
  data: AnalyticsData;
  fetching: boolean;
}) {
  const categories = data.categories.slice(0, 6);
  const maxCategory = Math.max(1, ...categories.map((item) => item.amount));

  return (
    <div className={`analytics-content ${fetching ? "is-fetching" : ""}`}>
      <div className="stat-grid stat-grid--wide">
        <div className="stat-card stat-card--accent">
          <div className="stat-card__head">Total pemasukan <span className="stat-card__icon"><ArrowDownLeft size={16} /></span></div>
          <strong>{formatIDR(data.totals.income, { compact: true })}</strong>
          <span className={data.totals.incomeDelta >= 0 ? "delta delta--up" : "delta delta--down"}>
            {data.totals.incomeDelta >= 0 ? "↑" : "↓"} {Math.abs(data.totals.incomeDelta)}%
            <span className="delta__suffix"> vs periode sebelumnya</span>
          </span>
        </div>
        <div className="stat-card">
          <div className="stat-card__head">Total pengeluaran <span className="stat-card__icon"><ArrowUpRight size={16} /></span></div>
          <strong>{formatIDR(data.totals.expense, { compact: true })}</strong>
          <span className={data.totals.expenseDelta >= 0 ? "delta delta--down" : "delta delta--up"}>
            {data.totals.expenseDelta >= 0 ? "↑" : "↓"} {Math.abs(data.totals.expenseDelta)}%
            <span className="delta__suffix"> vs sebelumnya</span>
          </span>
        </div>
        <div className="stat-card">
          <div className="stat-card__head">Arus kas bersih <span className="stat-card__icon"><TrendingUp size={16} /></span></div>
          <strong className={data.totals.net >= 0 ? "positive" : "negative"}>
            {formatIDR(data.totals.net, { compact: true })}
          </strong>
          <small>{formatNumber(data.totals.transactionCount)} transaksi berhasil</small>
        </div>
        <div className="stat-card">
          <div className="stat-card__head">Rata-rata penerimaan <span className="stat-card__icon"><CircleDollarSign size={16} /></span></div>
          <strong>{formatIDR(data.totals.averageTicket, { compact: true })}</strong>
          <small>Per transaksi masuk · {data.totals.successRate}% sukses</small>
        </div>
      </div>

      <section className="panel panel--white analytics-chart-panel">
        <header className="panel__header">
          <div>
            <div className="panel__title">Tren arus kas</div>
            <div className="panel__subtitle">
              {data.range === "30d" || data.range === "90d"
                ? `${data.days} hari terakhir`
                : `${data.days / 30} bulan terakhir`} · dibandingkan periode sebelumnya
            </div>
          </div>
          <div className="chart-legend">
            <span><i className="chart-legend__income" /> Pemasukan</span>
            <span><i className="chart-legend__expense" /> Pengeluaran</span>
            <span><i className="chart-legend__net" /> Bersih</span>
          </div>
        </header>
        <div className="panel__body">
          <div className="chart-frame chart-frame--tall">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.series} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="analyticsArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1f8a70" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#1f8a70" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#e6e2d5" strokeDasharray="3 4" />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  interval={data.range === "30d" ? 4 : data.range === "90d" ? 1 : 0}
                  tick={{ fontSize: 10, fill: "#8a928b" }}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: "#8a928b" }}
                  tickFormatter={(value: number) => formatIDR(value, { compact: true })}
                />
                <Tooltip content={<AnalyticsTooltip />} />
                <Area type="monotone" dataKey="net" stroke="none" fill="url(#analyticsArea)" />
                <Bar dataKey="income" fill="#1f8a70" radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Bar dataKey="expense" fill="#c9f26b" radius={[4, 4, 0, 0]} maxBarSize={22} />
                <Line type="monotone" dataKey="net" stroke="#0b241c" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <div className="analytics-grid">
        <section className="panel panel--white">
          <header className="panel__header">
            <div>
              <div className="panel__title">Kategori pengeluaran</div>
              <div className="panel__subtitle">Pos dengan porsi terbesar</div>
            </div>
            <BarChart3 size={18} className="muted" />
          </header>
          <div className="panel__body category-bars">
            {categories.length === 0 && <p className="muted">Belum ada pengeluaran pada periode ini.</p>}
            {categories.map((item) => (
              <div className="category-bar" key={item.key}>
                <div className="row row--between">
                  <strong>{categoryLabel(item.key)}</strong>
                  <span>{item.share}%</span>
                </div>
                <div className="category-bar__track">
                  <i style={{ width: `${(item.amount / maxCategory) * 100}%` }} />
                </div>
                <small>{formatIDR(item.amount)}</small>
              </div>
            ))}
          </div>
        </section>

        <div className="analytics-side">
          <section className="insight-list">
            {data.insights.map((insight) => (
              <div className={`insight-item insight-item--${insight.tone}`} key={insight.title}>
                <span>{insight.tone === "positive" ? <Sparkles size={17} /> : <Info size={17} />}</span>
                <div>
                  <strong>{insight.title}</strong>
                  <p>{insight.body}</p>
                </div>
              </div>
            ))}
          </section>

          <section className="panel panel--white">
            <header className="panel__header">
              <div>
                <div className="panel__title">Transaksi terbesar</div>
                <div className="panel__subtitle">Lima transaksi terbesar periode ini</div>
              </div>
            </header>
            <div className="panel__body analytics-top-list">
              {data.topTransactions.map((tx) => (
                <div className="analytics-top-row" key={tx.id}>
                  <TxIcon category={tx.category} direction={tx.direction} />
                  <span>
                    <strong>{tx.counterparty}</strong>
                    <small>{formatDate(tx.createdAt, "short")} · {categoryLabel(tx.category)}</small>
                  </span>
                  <strong className={tx.direction === "in" ? "positive" : ""}>
                    {formatIDR(tx.amount, { compact: true })}
                  </strong>
                </div>
              ))}
            </div>
          </section>

          {data.busiest && (
            <div className="busiest-note">
              <CalendarDays size={18} />
              <div>
                <strong>Hari terbaik Anda: {data.busiest.label}</strong>
                <span>Penerimaan {formatIDR(data.busiest.income, { compact: true })} pada periode ini.</span>
              </div>
            </div>
          )}
        </div>
      </div>
      {fetching && <Spinner size={14} />}
    </div>
  );
}

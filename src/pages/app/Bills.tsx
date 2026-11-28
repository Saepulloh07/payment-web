import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  ReceiptText,
  Sparkles,
} from "lucide-react";
import {
  EmptyState,
  Modal,
  PageHeader,
  Skeleton,
  Spinner,
  StatusBadge,
} from "../../components/ui";
import { api } from "../../lib/api";
import { useAuth } from "../../contexts/AuthContext";
import { useToast } from "../../contexts/ToastContext";
import { daysUntil, formatDate, formatIDR } from "../../lib/format";
import { usePageMeta } from "../../lib/hooks";
import type { Bill } from "../../lib/types";

const TABS = [
  { value: "semua", label: "Semua" },
  { value: "belum", label: "Belum dibayar" },
  { value: "lunas", label: "Lunas" },
];

export function Bills() {
  usePageMeta("Tagihan — Sagara");
  const { patchAccount } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("semua");
  const [selected, setSelected] = useState<Bill | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["bills"],
    queryFn: api.bills.list,
  });

  const pay = useMutation({
    mutationFn: (id: string) => api.bills.pay(id),
    onSuccess: (result) => {
      patchAccount({ balance: result.balance });
      queryClient.invalidateQueries({ queryKey: ["bills"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      setSelected(null);
      toast.success("Tagihan dibayar", `${result.bill.provider} sebesar ${formatIDR(result.bill.amount)} lunas.`);
    },
    onError: (error) => toast.error("Pembayaran gagal", (error as Error).message),
  });

  const bills = data || [];
  const unpaid = bills.filter((bill) => bill.status !== "lunas");
  const totalUnpaid = unpaid.reduce((sum, bill) => sum + bill.amount, 0);
  const overdue = unpaid.filter((bill) => daysUntil(bill.dueDate) < 0).length;
  const paid = bills.filter((bill) => bill.status === "lunas");
  const visible = bills.filter((bill) => {
    if (tab === "belum") return bill.status !== "lunas";
    if (tab === "lunas") return bill.status === "lunas";
    return true;
  });

  return (
    <div className="page-bills">
      <PageHeader
        eyebrow="Pembayaran"
        title="Tagihan"
        description="Pantau tagihan rutin bisnis dan lunasi sebelum jatuh tempo."
      />

      <div className="stat-grid stat-grid--page">
        <div className="stat-card">
          <div className="stat-card__head">Total belum dibayar <span className="stat-card__icon"><ReceiptText size={16} /></span></div>
          <strong>{formatIDR(totalUnpaid, { compact: true })}</strong>
          <small>{unpaid.length} tagihan masih terbuka</small>
        </div>
        <div className="stat-card">
          <div className="stat-card__head">Terlambat <span className="stat-card__icon"><AlertCircle size={16} /></span></div>
          <strong className={overdue ? "negative" : ""}>{overdue}</strong>
          <small>Segera diselesaikan</small>
        </div>
        <div className="stat-card">
          <div className="stat-card__head">Sudah lunas <span className="stat-card__icon"><CheckCircle2 size={16} /></span></div>
          <strong>{paid.length}</strong>
          <small>{formatIDR(paid.reduce((sum, bill) => sum + bill.amount, 0), { compact: true })} dibayar</small>
        </div>
      </div>

      <div className="section-label">
        <div className="filter-tabs">
          {TABS.map((item) => (
            <button
              type="button"
              key={item.value}
              className={tab === item.value ? "is-active" : ""}
              onClick={() => setTab(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="muted" style={{ fontSize: 12 }}>{visible.length} tagihan</span>
      </div>

      {isLoading ? (
        <div className="bill-grid">
          {[0, 1, 2, 3].map((item) => <Skeleton height={210} key={item} />)}
        </div>
      ) : visible.length === 0 ? (
        <div className="panel panel--white">
          <EmptyState
            icon={Sparkles}
            title="Tidak ada tagihan di sini"
            description="Semua tagihan pada kategori ini sudah tertangani dengan baik."
          />
        </div>
      ) : (
        <div className="bill-grid">
          {visible.map((bill) => {
            const days = daysUntil(bill.dueDate);
            return (
              <article className={`bill-card ${bill.status === "terlambat" ? "bill-card--late" : ""}`} key={bill.id}>
                <div className="bill-card__top">
                  <span className="bill-card__logo">{bill.provider.slice(0, 2).toUpperCase()}</span>
                  <StatusBadge status={bill.status} />
                </div>
                <div className="bill-card__body">
                  <h3>{bill.provider}</h3>
                  <p>{bill.period}</p>
                  <strong>{formatIDR(bill.amount)}</strong>
                </div>
                <div className="bill-card__meta">
                  <span><CalendarDays size={14} /> {formatDate(bill.dueDate)}</span>
                  <span className={days <= 3 && bill.status !== "lunas" ? "negative" : ""}>
                    {bill.status === "lunas"
                      ? "Selesai"
                      : days < 0
                        ? `Terlambat ${Math.abs(days)} hari`
                        : `${days} hari lagi`}
                  </span>
                </div>
                <div className="bill-card__foot">
                  <span>No. pelanggan<br /><strong>{bill.accountNumber}</strong></span>
                  {bill.status === "lunas" ? (
                    <span className="bill-card__paid"><CheckCircle2 size={16} /> Lunas</span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => setSelected(bill)}
                    >
                      <CreditCard size={15} /> Bayar
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Bayar tagihan"
        description="Pastikan nominal dan penyedia sudah sesuai."
        footer={
          <>
            <button className="btn btn--outline" type="button" onClick={() => setSelected(null)}>Batal</button>
            <button
              className="btn"
              type="button"
              disabled={pay.isPending}
              onClick={() => selected && pay.mutate(selected.id)}
            >
              {pay.isPending ? <Spinner /> : <CreditCard size={16} />}
              {pay.isPending ? "Memproses…" : "Bayar sekarang"}
            </button>
          </>
        }
      >
        {selected && (
          <div className="confirm-summary">
            <span>Total pembayaran</span>
            <strong>{formatIDR(selected.amount)}</strong>
            <dl className="detail-list">
              <div><dt>Penyedia</dt><dd>{selected.provider}</dd></div>
              <div><dt>Periode</dt><dd>{selected.period}</dd></div>
              <div><dt>Nomor pelanggan</dt><dd>{selected.accountNumber}</dd></div>
              <div><dt>Jatuh tempo</dt><dd>{formatDate(selected.dueDate, "long")}</dd></div>
            </dl>
          </div>
        )}
      </Modal>
    </div>
  );
}

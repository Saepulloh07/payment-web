import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  CircleDollarSign,
  FileText,
  Landmark,
  Megaphone,
  Package,
  Phone,
  Plus,
  ReceiptText,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  CopyButton,
  Modal,
  Skeleton,
  Spinner,
  StatusBadge,
} from "../ui";
import { api } from "../../lib/api";
import {
  categoryLabel,
  formatDateTime,
  signedAmount,
} from "../../lib/format";
import type { Transaction } from "../../lib/types";

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  pendapatan: ArrowDownLeft,
  invoice: FileText,
  transfer: ArrowLeftRight,
  topup: Plus,
  operasional: Package,
  gaji: Users,
  pemasaran: Megaphone,
  utilitas: Landmark,
  pajak: Landmark,
  asuransi: ShieldCheck,
  komunikasi: Phone,
  biaya: ReceiptText,
  lainnya: CircleDollarSign,
};

export function TxIcon({
  category,
  direction,
}: {
  category: string;
  direction?: "in" | "out";
}) {
  const Icon = CATEGORY_ICONS[category] || CircleDollarSign;
  return (
    <span className={`tx-cell__icon ${direction === "out" ? "is-out" : ""}`}>
      <Icon size={17} />
    </span>
  );
}

export function TransactionDetailModal({
  id,
  onClose,
}: {
  id: string | null;
  onClose: () => void;
}) {
  const { data, isLoading } = useQuery({
    queryKey: ["transaction", id],
    queryFn: () => api.transactions.get(id!),
    enabled: Boolean(id),
  });

  const tx: Transaction | undefined = data;

  return (
    <Modal
      open={Boolean(id)}
      onClose={onClose}
      title="Detail transaksi"
      description="Rincian lengkap transaksi yang dipilih."
    >
      {isLoading || !tx ? (
        <div className="stack" style={{ gap: 14 }}>
          <Skeleton height={90} />
          <Skeleton height={36} />
          <Skeleton height={36} />
          <Skeleton height={36} />
          {isLoading && (
            <span className="muted row">
              <Spinner /> Memuat transaksi…
            </span>
          )}
        </div>
      ) : (
        <div className="tx-detail">
          <div className="tx-detail__amount">
            <span>{tx.direction === "in" ? "Dana masuk" : "Dana keluar"}</span>
            <strong className={tx.direction === "in" ? "positive" : ""}>
              {signedAmount(tx.amount, tx.direction)}
            </strong>
            <div style={{ marginTop: 10 }}>
              <StatusBadge status={tx.status} />
            </div>
          </div>
          <dl className="detail-list">
            <div>
              <dt>Judul</dt>
              <dd>{tx.title}</dd>
            </div>
            <div>
              <dt>Lawan transaksi</dt>
              <dd>{tx.counterparty}</dd>
            </div>
            <div>
              <dt>Kategori</dt>
              <dd>{categoryLabel(tx.category)}</dd>
            </div>
            <div>
              <dt>Metode</dt>
              <dd>{tx.method}</dd>
            </div>
            <div>
              <dt>Waktu</dt>
              <dd>{formatDateTime(tx.createdAt)}</dd>
            </div>
            <div>
              <dt>Catatan</dt>
              <dd>{tx.note || "—"}</dd>
            </div>
            <div>
              <dt>Nomor referensi</dt>
              <dd>
                <span className="row" style={{ justifyContent: "flex-end" }}>
                  <span>{tx.reference}</span>
                  <CopyButton value={tx.reference} label="" aria-label="Salin nomor referensi" />
                </span>
              </dd>
            </div>
          </dl>
        </div>
      )}
    </Modal>
  );
}

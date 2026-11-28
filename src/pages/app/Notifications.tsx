import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Inbox,
  Info,
  ShieldCheck,
} from "lucide-react";
import { PageHeader, Skeleton, Spinner } from "../../components/ui";
import { api } from "../../lib/api";
import { useToast } from "../../contexts/ToastContext";
import { cx, formatDateTime } from "../../lib/format";
import { usePageMeta } from "../../lib/hooks";
import type { AppNotification } from "../../lib/types";

const ICONS = {
  success: CheckCircle2,
  warning: AlertTriangle,
  info: Info,
  security: ShieldCheck,
};

export function Notifications() {
  usePageMeta("Notifikasi — Sagara");
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("semua");
  const { data, isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: api.notifications.list,
  });

  const readAll = useMutation({
    mutationFn: api.notifications.readAll,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
      toast.success("Semua notifikasi dibaca");
    },
  });

  const read = useMutation({
    mutationFn: (id: string) => api.notifications.read(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["overview"] });
    },
  });

  function open(item: AppNotification) {
    if (!item.read) read.mutate(item.id);
    navigate(item.href);
  }

  const items = (data?.items || []).filter((item) =>
    tab === "belum" ? !item.read : true,
  );

  return (
    <div className="page-notifications">
      <PageHeader
        eyebrow="Akun"
        title="Notifikasi"
        description="Semua pembaruan penting tentang transaksi dan keamanan akun Anda."
        actions={
          Boolean(data?.unread) && (
            <button
              className="btn btn--outline"
              type="button"
              onClick={() => readAll.mutate()}
              disabled={readAll.isPending}
            >
              {readAll.isPending ? <Spinner /> : <CheckCheck size={16} />}
              Tandai semua dibaca
            </button>
          )
        }
      />

      <section className="panel panel--white">
        <header className="panel__header panel__header--stack">
          <div>
            <div className="panel__title">Kotak masuk</div>
            <div className="panel__subtitle">
              {data?.unread ? `${data.unread} notifikasi belum dibaca` : "Semua notifikasi sudah dibaca"}
            </div>
          </div>
          <div className="filter-tabs">
            <button type="button" className={tab === "semua" ? "is-active" : ""} onClick={() => setTab("semua")}>Semua</button>
            <button type="button" className={tab === "belum" ? "is-active" : ""} onClick={() => setTab("belum")}>Belum dibaca</button>
          </div>
        </header>
        <div className="panel__body notification-list">
          {isLoading ? (
            <div className="stack" style={{ gap: 10 }}>
              {[0, 1, 2, 3].map((item) => <Skeleton height={76} key={item} />)}
            </div>
          ) : items.length === 0 ? (
            <div className="empty-state">
              <span className="empty-state__icon"><Inbox /></span>
              <h3>Belum ada notifikasi</h3>
              <p>Aktivitas penting pada akun Anda akan muncul di sini.</p>
            </div>
          ) : (
            items.map((item) => {
              const Icon = ICONS[item.type] || Bell;
              return (
                <button
                  type="button"
                  key={item.id}
                  className={cx("notification-item", !item.read && "is-unread")}
                  onClick={() => open(item)}
                >
                  <span className={`notification-item__icon notification-item__icon--${item.type}`}>
                    <Icon size={19} />
                  </span>
                  <span className="notification-item__body">
                    <span className="row row--between">
                      <strong>{item.title}</strong>
                      {!item.read && <i className="unread-dot" />}
                    </span>
                    <span>{item.body}</span>
                    <small>{formatDateTime(item.createdAt)}</small>
                  </span>
                </button>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}

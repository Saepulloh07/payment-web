import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { Copy, Loader2, X, type LucideIcon } from "lucide-react";
import { copyText, cx, STATUS_META } from "../lib/format";
import { useToast } from "../contexts/ToastContext";

export function PageLoader({ label = "Menyiapkan ruang kerja…" }: { label?: string }) {
  return (
    <div className="page-loader" role="status" aria-label={label}>
      <div>
        <div className="loader-mark">
          <svg viewBox="0 0 40 40" aria-hidden="true" width="30" height="30">
            <path
              d="M7 14.5c4.2-4 8.4-4 12.6 0s8.4 4 12.6 0M7 21.5c4.2-4 8.4-4 12.6 0s8.4 4 12.6 0M7 28.5c4.2-4 8.4-4 12.6 0s8.4 4 12.6 0"
              fill="none"
              stroke="#c9f26b"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <p className="page-loader__label">{label}</p>
      </div>
    </div>
  );
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <Loader2 size={size} className="spinner" aria-hidden="true" />;
}

export function Badge({
  children,
  tone = "neutral",
  dot = true,
  className,
}: {
  children: ReactNode;
  tone?: "success" | "warning" | "danger" | "info" | "neutral" | "dark";
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cx("badge", `badge--${tone}`, !dot && "badge--no-dot", className)}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const meta = STATUS_META[status] || { label: status, variant: "neutral" as const };
  return (
    <Badge tone={meta.variant === "danger" ? "danger" : meta.variant}>
      {label || meta.label}
    </Badge>
  );
}

export function Avatar({
  name,
  color,
  size = "md",
}: {
  name: string;
  color?: string;
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
  return (
    <span
      className={cx("avatar", size !== "md" && `avatar--${size}`)}
      style={color ? { background: color } : undefined}
      aria-hidden="true"
    >
      {letters}
    </span>
  );
}

export function Field({
  label,
  hint,
  error,
  optional,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("field", className)}>
      <label className="field__label" htmlFor={htmlFor}>
        {label}
        {(hint || optional) && <span>{optional ? "Opsional" : hint}</span>}
      </label>
      {children}
      {error && <span className="field__error">{error}</span>}
      {!error && hint && <span className="field__hint">{hint}</span>}
    </div>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx("input", props.className)} />;
}

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  wide,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={cx("modal", wide && "modal--wide")}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      aria-label={title}
    >
      <header className="modal__header">
        <div>
          <h2 className="modal__title">{title}</h2>
          {description && <p className="modal__desc">{description}</p>}
        </div>
        <button
          type="button"
          className="modal__close"
          onClick={onClose}
          aria-label="Tutup"
        >
          <X />
        </button>
      </header>
      <div className="modal__body">{children}</div>
      {footer && <footer className="modal__footer">{footer}</footer>}
    </dialog>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon">
        <Icon />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function Skeleton({
  width,
  height = 16,
  className,
}: {
  width?: number | string;
  height?: number;
  className?: string;
}) {
  return (
    <span
      className={cx("skeleton", className)}
      style={{ width, height, display: "block" }}
      aria-hidden="true"
    />
  );
}

export function CopyButton({
  value,
  label = "Salin",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { value: string; label?: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className={cx("copy-btn", className)}
      onClick={async () => {
        const ok = await copyText(value);
        toast[ok ? "success" : "error"](ok ? "Tersalin" : "Gagal menyalin", ok ? label : "Coba lagi.");
      }}
      {...rest}
    >
      <Copy size={15} />
      {label}
    </button>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  );
}

export function Delta({ value, suffix = "vs periode lalu" }: { value: number; suffix?: string }) {
  const positive = value >= 0;
  return (
    <span className={cx("delta", positive ? "delta--up" : "delta--down")}>
      {positive ? "↑" : "↓"} {Math.abs(value).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%
      {suffix && <span className="delta__suffix"> {suffix}</span>}
    </span>
  );
}

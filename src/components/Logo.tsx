import { Link } from "react-router-dom";
import { cx } from "../lib/format";

interface LogoProps {
  to?: string;
  inverse?: boolean;
  compact?: boolean;
  className?: string;
}

export function LogoMark({ inverse = false }: { inverse?: boolean }) {
  return (
    <span className={cx("logo__mark", inverse && "logo__mark--inverse")}>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <path d="M7 14.5c4.2-4 8.4-4 12.6 0s8.4 4 12.6 0" />
        <path d="M7 21.5c4.2-4 8.4-4 12.6 0s8.4 4 12.6 0" />
        <path d="M7 28.5c4.2-4 8.4-4 12.6 0s8.4 4 12.6 0" />
      </svg>
    </span>
  );
}

export function Logo({
  to = "/",
  inverse = false,
  compact = false,
  className,
}: LogoProps) {
  return (
    <Link
      to={to}
      className={cx("logo", inverse && "logo--inverse", className)}
      aria-label="Sagara — beranda"
    >
      <LogoMark inverse={inverse} />
      {!compact && <span className="logo__word">sagara</span>}
    </Link>
  );
}

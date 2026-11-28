import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Logo } from "./Logo";

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[sagara] UI error:", error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="fatal-error">
        <Logo />
        <div className="fatal-error__card">
          <span className="fatal-error__icon">
            <AlertTriangle size={26} />
          </span>
          <h1>Halaman ini perlu dimuat ulang</h1>
          <p>
            Ada yang tidak beres saat menampilkan antarmuka. Muat ulang halaman
            untuk melanjutkan—data Anda tetap aman.
          </p>
          <button className="btn" type="button" onClick={() => window.location.reload()}>
            Muat ulang halaman
          </button>
        </div>
      </div>
    );
  }
}

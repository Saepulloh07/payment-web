import { Link } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";
import { Logo } from "../components/Logo";
import { usePageMeta } from "../lib/hooks";

export function NotFound() {
  usePageMeta("Halaman tidak ditemukan — Sagara");
  return (
    <main className="not-found" id="main-content">
      <Logo />
      <div className="not-found__card">
        <span className="not-found__icon"><Compass size={32} /></span>
        <span className="mono">404 · HALAMAN TIDAK DITEMUKAN</span>
        <h1 className="display">Sepertinya Anda tersesat di laut lepas.</h1>
        <p>Halaman yang Anda cari tidak tersedia atau sudah dipindahkan.</p>
        <div className="not-found__actions">
          <Link className="btn" to="/"><ArrowLeft size={16} /> Kembali ke beranda</Link>
          <Link className="btn btn--outline" to="/app">Buka dashboard</Link>
        </div>
      </div>
    </main>
  );
}

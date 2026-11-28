# Sagara

Platform pembayaran dan arus kas bisnis berbasis **React + Vite** di sisi klien dan **Express** di sisi server. Seluruh antarmuka berbahasa Indonesia dan data demo disimpan dalam file JSON lokal.

## Menjalankan proyek

Butuh Node.js **20.19+** (atau 22+).

```bash
npm install
npm run dev
```

- Frontend Vite: `http://localhost:5173`
- API Express: `http://localhost:4000`
- Vite mem-proxy `/api` ke port `4000`, sehingga cukup membuka port 5173 saat development.

Untuk mode produksi:

```bash
npm run build
npm start
```

Aplikasi dan API lalu disajikan bersama di `http://localhost:4000`.

Salin `.env.example` menjadi `.env` untuk mengubah port, origin, atau JWT secret. **Wajib set `JWT_SECRET` di produksi.**

## Akun demo

| Item | Nilai |
| --- | --- |
| Email | `demo@sagara.id` |
| Kata sandi | `sagara123` |
| PIN transaksi | `123456` |

Tombol **Jelajahi akun demo** di halaman masuk akan langsung membuka sesi demo. Data demo dibuat otomatis saat `server/data/store.json` belum ada; hapus file tersebut untuk mengembalikan data ke kondisi awal.

## Yang termasuk

- Halaman publik: landings page editorial, masuk, daftar, dan halaman pembayaran invoice publik (`/i/:code`).
- Dashboard terlindungi: ringkasan, transaksi + filter + ekspor CSV, transfer dengan PIN, top up + virtual account, tagihan, invoice + pratinjau, analitik, kartu, pengaturan, notifikasi, dan bantuan.
- Fitur UI: pencarian cepat (`Ctrl/⌘ + K`), panel notifikasi, toast, modal konfirmasi, pagination, grafik Recharts, dan layout responsif dengan sidebar drawer di ponsel.
- API: autentikasi berbasis cookie httpOnly, RBAC sederhana, validasi Zod, rate limiting, dan persistensi JSON.

## Endpoint API

| Method | Path | Fungsi |
| --- | --- | --- |
| `GET` | `/api/health` | Health check |
| `POST` | `/api/auth/demo` | Masuk sebagai akun demo |
| `POST` | `/api/auth/login` | Masuk dengan email & kata sandi |
| `POST` | `/api/auth/register` | Buat akun baru |
| `GET` | `/api/auth/me` | Sesi saat ini |
| `POST` | `/api/auth/logout` | Keluar |
| `GET` | `/api/overview` | Ringkasan dashboard |
| `GET` | `/api/transactions` | Daftar transaksi + filter + pagination |
| `GET` | `/api/transactions/export` | Ekspor CSV |
| `GET` | `/api/transactions/:id` | Detail transaksi |
| `GET` | `/api/contacts` | Daftar kontak |
| `POST` | `/api/transfers` | Buat transfer |
| `GET` | `/api/topups` | Riwayat top up |
| `POST` | `/api/topups` | Buat permintaan top up |
| `POST` | `/api/topups/:id/simulate` | Simulasikan pembayaran top up |
| `GET` | `/api/bills` | Daftar tagihan |
| `POST` | `/api/bills/:id/pay` | Bayar tagihan |
| `GET` | `/api/invoices` | Daftar invoice + ringkasan |
| `POST` | `/api/invoices` | Buat invoice |
| `POST` | `/api/invoices/:id/remind` | Kirim pengingat |
| `POST` | `/api/invoices/:id/cancel` | Batalkan invoice |
| `GET` | `/api/public/invoices/:code` | Detail invoice publik |
| `POST` | `/api/public/invoices/:code/pay` | Bayar invoice publik (simulasi langsung) |
| `POST` | `/api/public/invoices/:code/snap-token` | Buat token Midtrans Snap untuk invoice |
| `GET` | `/api/public/invoices/:code/midtrans-status` | Cek & sinkronisasi status invoice ke Midtrans |
| `GET` | `/api/public/payment-config` | Konfigurasi publik gateway |
| `POST` | `/api/topups/:id/snap-token` | Buat token Midtrans Snap untuk top up |
| `GET` | `/api/topups/:id/midtrans-status` | Cek status top up ke Midtrans |
| `POST` | `/api/webhooks/midtrans` | Webhook HTTP Notification dari Midtrans |
| `POST` | `/api/webhooks/midtrans/simulate` | Simulator webhook untuk testing lokal |
| `GET` | `/api/settings/gateway` | Status & konfigurasi payment gateway |
| `GET` | `/api/analytics?range=30d\|90d\|6m\|12m` | Data analitik |
| `GET` | `/api/cards` | Daftar kartu |
| `PATCH` | `/api/cards/:id` | Bekukan kartu / ubah limit |
| `GET` | `/api/settings` | Profil & preferensi |
| `PUT` | `/api/settings/profile` | Ubah profil |
| `PUT` | `/api/settings/notifications` | Ubah preferensi notifikasi |
| `PUT` | `/api/settings/security/*` | Ubah PIN, kata sandi, 2FA |
| `GET` | `/api/notifications` | Daftar notifikasi |
| `PATCH` | `/api/notifications/:id/read` | Tandai dibaca |
| `POST` | `/api/notifications/read-all` | Tandai semua dibaca |

## Integrasi Payment Gateway (Midtrans)

Sagara terintegrasi penuh dengan **Midtrans Payment Gateway** untuk memproses pembayaran invoice publik dan top up saldo:

- **Midtrans Snap Checkout**: Pelanggan dapat membayar lewat popup modal Snap yang mendukung:
  - QRIS (GoPay, ShopeePay, Dana, LinkAja, BCA, Mandiri, dan seluruh aplikasi m-banking)
  - Virtual Account (BCA, Mandiri Bill Payment, BNI, BRI, Permata, CIMB)
  - Kartu Kredit / Debit (Visa, Mastercard, JCB, Amex) dengan 3D Secure
  - E-Wallet & Convenience Store (Indomaret, Alfamart)
- **Webhook Notifikasi (`/api/webhooks/midtrans`)**:
  - Verifikasi signature otomatis dengan algoritma SHA-512 (`SHA512(order_id + status_code + gross_amount + ServerKey)`).
  - Penanganan idempotensi dan update saldo merchant secara otomatis saat status `settlement` atau `capture (accept)`.
  - Audit trail tercatat dalam riwayat transaksi.
- **Mode Fleksibel (Live vs Simulator)**:
  - Bila `MIDTRANS_SERVER_KEY` belum diset, aplikasi otomatis berjalan dalam **Mode Simulator** yang memungkinkan pengujian end-to-end tanpa memerlukan akun Midtrans asli.
  - Begitu kredensial diisi di `.env`, sistem langsung terhubung secara live ke server Midtrans (Sandbox maupun Production).

### Setup Kredensial Midtrans
Tambahkan variabel berikut ke file `.env`:
```env
MIDTRANS_SERVER_KEY=SB-Mid-server-xxxxxxxxxxxx
MIDTRANS_CLIENT_KEY=SB-Mid-client-xxxxxxxxxxxx
MIDTRANS_MERCHANT_ID=Gxxxxxxxxx
MIDTRANS_IS_PRODUCTION=false
```
Webhook URL yang didaftarkan di Midtrans Dashboard:
`https://domain-anda.com/api/webhooks/midtrans`

## Struktur

```
src/
  components/        Komponen bersama, shell aplikasi, dan UI transaksi
  contexts/          AuthContext dan ToastContext
  lib/               API client, tipe, formatter, hooks
  pages/             Landing, auth, invoice publik, dan halaman dashboard
  styles/            Design system + stylesheet per area
server/
  routes/            Router Express per domain
  index.js           Entry server + static SPA fallback
  seed.js            Data demo
  store.js           Persistensi JSON
```

## Verifikasi

```bash
npm run check   # tsc --noEmit
npm run build   # bundle produksi
```

Alur utama sudah diuji di browser nyata (login demo, pencarian, notifikasi, transfer, top up, pembayaran tagihan, pembuatan dan pembayaran invoice publik, kartu, dan pengaturan) tanpa error runtime.

## Catatan sumber

File `ARCHITECTURE.md`, `PRD (1).md`, dan `SYSTEM_DESIGN.md` yang disebutkan dalam permintaan tidak dapat dibaca di lingkungan ini (permission denied pada level sistem). Karena itu produk di sini dibangun sebagai implementasi mandiri dengan asumsi umum platform pembayaran bisnis Indonesia, bukan turunan literal dari dokumen tersebut. File-file aslinya sengaja tidak diubah.

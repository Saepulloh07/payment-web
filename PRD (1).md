# PRD — Halaman Checkout & Pembayaran Pembelian VPS

| Atribut | Nilai |
|---|---|
| Versi | 1.0.0 |
| Status | Siap eksekusi (Ready for Development) |
| Owner | Principal Product Manager |
| Dokumen terkait | `ARCHITECTURE.md`, `SYSTEM_DESIGN.md` |
| Gateway | Midtrans (Snap / Core API) dan Duitku (POP / API V2), dapat dialihkan lewat konfigurasi |
| Mata uang | IDR (Rupiah, bilangan bulat tanpa desimal) |

---

## 1. Product Overview & Goals

### 1.1 Ringkasan
Modul ini adalah alur *checkout* untuk pembelian layanan Virtual Private Server (VPS). Pengguna memilih paket, mengonfigurasi server (OS, region, hostname), menerapkan voucher, memilih metode bayar lokal, membayar, lalu VPS di-*provision* otomatis begitu pembayaran terkonfirmasi.

### 1.2 Problem Statement
- Checkout yang panjang dan membingungkan menurunkan konversi.
- Pembayaran lokal (VA, QRIS, e-wallet) bersifat asinkron. Tanpa status *real-time*, pengguna ragu dan mengirim tiket dukungan.
- Notifikasi gateway (*webhook*) dapat terkirim ganda atau terlambat. Tanpa *idempotency*, VPS bisa ter-*provision* dua kali atau tidak sama sekali.
- Ketergantungan pada satu gateway adalah risiko bisnis (downtime, biaya, kegagalan metode tertentu).

### 1.3 Tujuan Bisnis
| ID | Tujuan | Indikator |
|---|---|---|
| G1 | Meningkatkan konversi checkout | Checkout conversion rate (CCR) ≥ 65% dari sesi yang mencapai langkah 1 |
| G2 | Mempercepat penyelesaian bayar | Median waktu dari klik "Bayar Sekarang" hingga status `PAID` < 2 menit (metode QRIS/e-wallet) |
| G3 | Otomatisasi penuh | ≥ 99% pesanan terbayar masuk `ACTIVE` tanpa intervensi manual |
| G4 | Keandalan finansial | 0 kasus *double-provisioning*; selisih rekonsiliasi gateway vs database = 0 |
| G5 | Fleksibilitas vendor | Pergantian gateway aktif cukup lewat konfigurasi, tanpa *deploy* kode |

### 1.4 Metrik Keberhasilan (KPI)
| Metrik | Definisi | Target | Sumber |
|---|---|---|---|
| Checkout Conversion Rate | `orders PAID / sesi masuk checkout` | ≥ 65% | Analytics + DB |
| Payment Success Rate | `transaksi PAID / transaksi WAITING_PAYMENT dibuat` | ≥ 85% | DB |
| Time-to-Pay (median) | `paid_at - transactions.created_at` | < 2 menit (QRIS/e-wallet), < 10 menit (VA) | DB |
| Webhook Latency p95 | Callback diterima hingga status `PAID` tersimpan | < 3 detik | APM |
| Provisioning Lead Time p95 | `PAID` hingga `ACTIVE` | < 90 detik | DB |
| Duplicate Webhook Handled | Webhook duplikat yang ditangani idempoten | 100% | `payment_logs` |
| Support Ticket Rate | Tiket terkait pembayaran per 100 order | < 3 | Helpdesk |
| Drop-off per Step | Persentase keluar tiap langkah | Dipantau, alert jika naik > 10% WoW | Analytics |

---

## 2. Target Personas

### P1 — Rizky, Developer / Indie Hacker (22–35 th)
- Butuh VPS cepat untuk *side project*, *bot*, atau *staging*.
- Mengutamakan kecepatan dan transparansi harga. Membayar dengan QRIS atau GoPay.
- Pain point: formulir panjang, harga tersembunyi, tidak jelas kapan server aktif.

### P2 — Sari, Owner UKM / Toko Online (28–45 th)
- Memakai VPS untuk web/aplikasi bisnis. Non-teknis, mengandalkan template.
- Membayar lewat Virtual Account bank. Butuh invoice PDF dan faktur untuk pembukuan.
- Pain point: istilah teknis, takut salah konfigurasi, perlu bukti pembayaran.

### P3 — Budi, DevOps / IT Manager Perusahaan (30–50 th)
- Membeli beberapa VPS, siklus tahunan demi diskon. Perlu invoice dengan PPN jelas.
- Pembayaran via VA Mandiri/BCA atau kartu kredit korporat.
- Pain point: tidak ada rincian pajak, tidak ada kepastian hubungan antara pembayaran dan *provisioning*.

### P4 — Admin Platform (internal)
- Mengatur gateway aktif, kode promo, dan memantau transaksi bermasalah.
- Pain point: sulit melacak webhook yang gagal, tidak ada audit trail.

---

## 3. User Stories & Acceptance Criteria

Format: **Given – When – Then**.

### US-01 Memilih paket & siklus tagihan
*Sebagai calon pelanggan, saya ingin membandingkan siklus tagihan agar bisa menghemat dengan paket tahunan.*

- **AC-01.1** Given halaman checkout terbuka dengan paket terpilih, When saya mengganti siklus dari Bulanan ke Tahunan, Then ringkasan harga diperbarui dalam ≤ 300 ms (tampilan dan hasil dari endpoint `calculate`) dan menampilkan label hemat (contoh "Hemat 15%").
- **AC-01.2** Given siklus Tahunan aktif, When saya melihat ringkasan, Then harga per bulan efektif ditampilkan di samping total siklus.
- **AC-01.3** Given paket kehabisan stok pada region terpilih, When saya memilih region tersebut, Then opsi region *disabled* dengan keterangan "Stok habis" dan tombol lanjut tidak aktif jika tidak ada region lain yang valid.

### US-02 Konfigurasi OS, region, hostname
- **AC-02.1** Given langkah Konfigurasi, When saya memilih OS "Windows Server", Then harga lisensi tambahan (jika ada) muncul sebagai baris terpisah di ringkasan.
- **AC-02.2** Given saya mengisi hostname `My_Server!`, When saya meninggalkan field, Then muncul pesan inline "Hanya huruf, angka, dan tanda hubung (RFC 1123)" dan tombol "Lanjut" tidak aktif.
- **AC-02.3** Given saya tidak mengisi hostname, When saya klik "Lanjut", Then sistem menyarankan hostname otomatis (contoh `vps-jkt-a1b2c3`) dan boleh diubah.
- **AC-02.4** Given OS Windows dipilih, When RAM paket < 2 GB, Then muncul peringatan kompatibilitas dan opsi dinonaktifkan sesuai aturan katalog.

### US-03 Kode promo & PPN real-time
- **AC-03.1** Given kode `HEMAT10` valid, When saya menerapkannya, Then baris "Diskon promo" muncul, PPN dihitung dari nilai setelah diskon, dan total diperbarui tanpa reload halaman.
- **AC-03.2** Given kode tidak valid, kedaluwarsa, atau kuota habis, When saya menerapkannya, Then muncul pesan spesifik ("Kode sudah kedaluwarsa" atau "Kuota habis") dan total tidak berubah.
- **AC-03.3** Given kode hanya berlaku untuk siklus Tahunan, When siklus Bulanan aktif, Then pesan "Kode hanya berlaku untuk paket tahunan" ditampilkan.
- **AC-03.4** Given PPN 11% aktif, When subtotal setelah diskon Rp1.377.000, Then PPN = Rp151.470 dan total = Rp1.528.470.

### US-04 Memilih metode pembayaran
- **AC-04.1** Given langkah Review & Bayar, When halaman dimuat, Then metode dikelompokkan (QRIS, Virtual Account, E-Wallet, Kartu Kredit) hanya dengan metode yang didukung gateway aktif dan nominal memenuhi batas minimum/maksimum metode.
- **AC-04.2** Given saya memilih Virtual Account, When memilih bank BCA, Then tombol berubah menjadi "Bayar Rp1.528.470" dan biaya admin (jika ada) ditampilkan sebelum konfirmasi.
- **AC-04.3** Given saya belum memilih metode, When saya klik bayar, Then tombol tetap *disabled* dan fokus berpindah ke grup metode.

### US-05 Menyelesaikan pembayaran dan melihat instruksi
- **AC-05.1** Given saya klik "Bayar Sekarang", When transaksi berhasil dibuat di gateway, Then saya diarahkan ke halaman instruksi dengan *countdown* kedaluwarsa, dan data (nomor VA, QRIS, atau deeplink) tampil ≤ 3 detik pada koneksi normal.
- **AC-05.2** Given instruksi VA tampil, When saya klik ikon salin, Then nomor VA tersalin ke clipboard, ikon berubah menjadi centang selama 2 detik, dan *toast* "Nomor VA disalin" muncul (dibacakan oleh screen reader).
- **AC-05.3** Given QRIS tampil, When saya klik "Unduh QR", Then gambar QR terunduh dengan nama `qris-{order_id}.png`.
- **AC-05.4** Given klik ganda cepat pada "Bayar Sekarang", When request kedua dikirim, Then sistem mengembalikan transaksi yang sama (idempotent), bukan membuat transaksi baru.

### US-06 Status pembayaran real-time & transisi otomatis
- **AC-06.1** Given halaman status terbuka, When webhook `settlement/success` diterima dan diverifikasi, Then halaman berubah ke tampilan "Pembayaran Berhasil" dalam ≤ 3 detik (via SSE; fallback polling tiap 3 detik).
- **AC-06.2** Given status `PAID`, When animasi sukses selesai, Then pengguna otomatis dialihkan ke halaman *provisioning* dengan *progress stepper* tanpa klik tambahan.
- **AC-06.3** Given koneksi SSE putus, When 3 percobaan reconnect gagal, Then UI beralih ke *polling* tanpa pesan error yang mengganggu.

### US-07 Invoice
- **AC-07.1** Given status `PAID`, When saya klik "Unduh Invoice", Then PDF terunduh berisi nomor invoice, rincian item, diskon, DPP, PPN, total, metode bayar, tanggal bayar, dan data pelanggan.
- **AC-07.2** Given order masih `WAITING_PAYMENT`, When saya membuka invoice, Then PDF berstatus "BELUM DIBAYAR" dengan instruksi pembayaran.

### US-08 Kedaluwarsa & pembatalan
- **AC-08.1** Given countdown mencapai 00:00, When tidak ada pembayaran, Then status menjadi `EXPIRED`, UI menampilkan "Waktu pembayaran habis" dan tombol "Buat Pembayaran Baru" yang mempertahankan konfigurasi.
- **AC-08.2** Given saya klik "Batalkan Pesanan", When saya konfirmasi di dialog, Then transaksi dibatalkan di gateway (jika didukung), status `CANCELLED`, dan voucher dikembalikan kuotanya.
- **AC-08.3** Given saya ingin mengganti metode bayar, When saya klik "Ganti Metode" pada transaksi `WAITING_PAYMENT`, Then transaksi lama dibatalkan atau dibiarkan kedaluwarsa dan transaksi baru dibuat di bawah order yang sama (lihat FR-24).

### US-09 Admin mengganti gateway
- **AC-09.1** Given admin mengubah gateway aktif dari Midtrans ke Duitku, When perubahan disimpan, Then checkout baru memakai Duitku, sedangkan transaksi `WAITING_PAYMENT` yang sudah ada tetap diproses oleh gateway asalnya (webhook kedua gateway selalu aktif).

---

## 4. Functional Requirements

### 4.1 Struktur Alur (Progressive Disclosure)
| Langkah | Nama | Isi |
|---|---|---|
| 1 | Konfigurasi | Paket, siklus tagihan, OS, region, hostname, voucher |
| 2 | Review & Metode Bayar | Data kontak/billing, ringkasan akhir, pilih metode, setujui S&K |
| 3 | Instruksi & Status | Countdown, VA/QRIS/deeplink, status real-time |
| 4 | Provisioning | Stepper: Pembayaran diterima → Menyiapkan server → Instal OS → Aktif, lalu kredensial/akses |

### 4.2 Konfigurasi Paket (FR-01 s.d. FR-09)
| ID | Requirement | Prioritas |
|---|---|---|
| FR-01 | Tampilkan spesifikasi paket: vCPU, RAM, NVMe Storage, Bandwidth, IPv4/IPv6, port speed. | P0 |
| FR-02 | Pemilih siklus tagihan Bulanan (1), Triwulan (3), Tahunan (12). Diskon per siklus dikonfigurasi di `vps_plan_prices`. | P0 |
| FR-03 | Pemilih OS: Ubuntu (LTS), Debian, AlmaLinux, Windows Server. Setiap OS punya `os_code`, `license_fee_monthly`, dan `min_ram_mb`. | P0 |
| FR-04 | Pemilih region/datacenter (Jakarta, Singapura, dst.) dengan indikator latensi dan stok. | P0 |
| FR-05 | Input hostname dengan validasi RFC 1123 (1–63 karakter per label, `[a-z0-9-]`, tidak diawali/diakhiri `-`), cek keunikan per akun. | P0 |
| FR-06 | Persistensi draf konfigurasi (`localStorage` + server draft) untuk pengguna yang kembali. | P1 |
| FR-07 | Pengguna belum login dapat melengkapi konfigurasi. Autentikasi (login/daftar ringan, atau *guest checkout* berbasis email) diminta pada langkah 2. | P0 |
| FR-08 | Opsional: add-on (backup mingguan, IPv4 tambahan) sebagai baris terpisah. | P2 |
| FR-09 | Validasi stok *real-time* saat langkah 1 dan sekali lagi saat membuat transaksi. | P0 |

### 4.3 Kalkulator Harga (FR-10 s.d. FR-13)
Urutan perhitungan dan aturan pembulatan (**dilakukan di backend, frontend hanya menampilkan**):

```
base_monthly      = plan.price_monthly + os.license_fee_monthly + addons
gross             = base_monthly * cycle_months
cycle_discount    = round_half_up(gross * cycle_discount_pct / 100)
after_cycle       = gross - cycle_discount
promo_discount    = min(promo_value, promo.max_discount, after_cycle)   // persen atau nominal tetap
dpp               = after_cycle - promo_discount                          // Dasar Pengenaan Pajak
ppn               = round_half_up(dpp * ppn_rate)                         // ppn_rate default 0.11, configurable
total             = dpp + ppn                                             // + admin_fee metode bayar jika ada
```

| ID | Requirement | Prioritas |
|---|---|---|
| FR-10 | Semua nominal berupa **integer IDR**. Tidak boleh memakai floating point untuk uang. | P0 |
| FR-11 | `PPN rate` dan `PPN inclusive/exclusive` dikonfigurasi di tabel setting, tidak hard-coded. Disimpan *snapshot* pada order. | P0 |
| FR-12 | Endpoint `calculate` bersifat stateless dan idempoten, dengan *debounce* 250 ms di UI. | P0 |
| FR-13 | Harga final saat `create-transaction` dihitung ulang di server dan **mengabaikan** angka dari klien. | P0 |

**Contoh:** paket Rp150.000/bulan, siklus Tahunan (diskon 15%), promo 10% (maks Rp200.000).
`gross = 1.800.000` → `cycle_discount = 270.000` → `after_cycle = 1.530.000` → `promo = 153.000` → `dpp = 1.377.000` → `ppn = 151.470` → **`total = 1.528.470`**.

### 4.4 Manajemen Voucher (FR-14 s.d. FR-17)
| ID | Requirement | Prioritas |
|---|---|---|
| FR-14 | Tipe voucher: `PERCENT` dan `FIXED`. Atribut: `min_order`, `max_discount`, `valid_from/to`, `usage_limit_total`, `usage_limit_per_user`, `applicable_plans`, `applicable_cycles`, `first_order_only`. | P0 |
| FR-15 | Voucher **di-*reserve*** saat transaksi dibuat dan **dikonsumsi** saat `PAID`. Dilepas saat `EXPIRED`, `FAILED`, atau `CANCELLED`. | P0 |
| FR-16 | Validasi kuota atomik (row lock atau `UPDATE ... WHERE used < limit`). | P0 |
| FR-17 | Pesan error spesifik dan ramah per alasan penolakan. | P1 |

### 4.5 Pemilihan Metode Bayar (FR-18 s.d. FR-22)
| ID | Requirement | Prioritas |
|---|---|---|
| FR-18 | Metode yang didukung: **QRIS**, **VA** (BCA, Mandiri, BNI, BRI, Permata), **E-Wallet** (GoPay, OVO, DANA, ShopeePay), **Kartu Kredit**. Ketersediaan mengikuti *capability map* gateway aktif. | P0 |
| FR-19 | Tampilkan biaya admin per metode (jika ada) sebelum konfirmasi. | P1 |
| FR-20 | Sembunyikan metode yang melanggar limit nominal (misal e-wallet di atas limit). | P1 |
| FR-21 | Urutkan metode berdasarkan popularitas (QRIS default teratas). Ingat metode terakhir pengguna. | P2 |
| FR-22 | Kartu kredit memakai komponen hosted/tokenized dari gateway (3DS). **Server tidak pernah menyentuh PAN/CVV** (cakupan PCI-DSS SAQ-A). | P0 |

### 4.6 Halaman Status Pembayaran (FR-23 s.d. FR-29)
| ID | Requirement | Prioritas |
|---|---|---|
| FR-23 | *Countdown timer* sinkron dengan `expires_at` dari server (bukan jam klien). | P0 |
| FR-24 | Aksi: salin nomor VA / kode bayar (1-click), tampil QRIS, tombol buka aplikasi e-wallet (deeplink), "Ganti Metode", "Batalkan". | P0 |
| FR-25 | Pembaruan status otomatis via SSE (utama) dengan fallback *polling* (3 detik, *exponential backoff* hingga 15 detik). | P0 |
| FR-26 | Saat `PAID`, tampilkan animasi sukses lalu redirect otomatis ke halaman provisioning. | P0 |
| FR-27 | Panduan langkah bayar per bank/e-wallet (accordion: ATM, m-banking, internet banking). | P1 |
| FR-28 | URL status dapat dibuka ulang kapan saja selama order valid (`/checkout/status/:order_id`). | P0 |
| FR-29 | Tombol "Saya sudah bayar" memicu *manual status check* ke gateway (rate-limited), bukan mengubah status secara langsung. | P1 |

### 4.7 Provisioning & Invoice (FR-30 s.d. FR-34)
| ID | Requirement | Prioritas |
|---|---|---|
| FR-30 | Setelah `PAID`, *job* provisioning dibuat tepat satu kali (idempoten via `order_id`). | P0 |
| FR-31 | Halaman provisioning menampilkan stepper dan estimasi waktu. Status dari SSE. | P0 |
| FR-32 | Saat `ACTIVE`: tampilkan IP, hostname, port akses, tombol "Buka Dashboard". Password awal dikirim via email dan dapat diatur ulang di dashboard (tidak ditampilkan polos di URL). | P0 |
| FR-33 | Invoice PDF dibuat otomatis (nomor urut `INV-YYYYMM-000123`), dapat diunduh dari halaman status dan email. | P0 |
| FR-34 | Email transaksional: instruksi bayar, pengingat 1 jam sebelum kedaluwarsa, pembayaran diterima, VPS aktif. | P1 |

### 4.8 Admin (FR-35 s.d. FR-37)
| ID | Requirement | Prioritas |
|---|---|---|
| FR-35 | Toggle gateway aktif (`midtrans`/`duitku`) dengan *audit log* siapa dan kapan. | P0 |
| FR-36 | Dashboard transaksi: filter status, pencarian `order_id`, lihat `payment_logs`, *replay webhook* aman, tombol "Sinkronkan Status" manual. | P1 |
| FR-37 | CRUD kode promo. | P1 |

---

## 5. Non-Functional Requirements

### 5.1 Keamanan
| ID | Requirement |
|---|---|
| NFR-S1 | HTTPS/TLS 1.2+ wajib. HSTS aktif. |
| NFR-S2 | Server Key, API Key, Merchant Code hanya di *secret manager* / env, tidak pernah dikirim ke klien. Hanya `client_key` Midtrans yang boleh publik. |
| NFR-S3 | Semua webhook **wajib** lolos verifikasi signature (SHA-512 Midtrans, MD5/SHA-256 Duitku) dengan perbandingan *constant-time*. |
| NFR-S4 | Validasi `gross_amount` webhook = `transactions.amount` sebelum menandai `PAID`. |
| NFR-S5 | Rate limit: `calculate` 30 req/menit/IP, `create-transaction` 5 req/menit/user, `status` 60 req/menit/user. |
| NFR-S6 | Perlindungan CSRF (cookie `SameSite=Lax` + token), validasi input ketat, *prepared statements*. |
| NFR-S7 | Tidak menyimpan data kartu. Log tidak boleh memuat PAN, CVV, atau token sensitif (*redaction*). |
| NFR-S8 | Idempotency-Key wajib pada `create-transaction`. |
| NFR-S9 | Ownership check: pengguna hanya dapat melihat order miliknya (atau token status ber-*signature* untuk guest). |

### 5.2 Performa & Keandalan
| ID | Requirement |
|---|---|
| NFR-P1 | `calculate` p95 < 200 ms. `create-transaction` p95 < 2,5 detik (termasuk panggilan gateway). |
| NFR-P2 | Webhook diproses dan dibalas HTTP 200 dalam < 1 detik. Pekerjaan berat dialihkan ke antrean. |
| NFR-P3 | Latensi update UI setelah webhook ≤ 3 detik (p95). |
| NFR-P4 | Ketersediaan modul checkout ≥ 99,9%. Kegagalan satu gateway tidak mengganggu gateway lain. |
| NFR-P5 | LCP < 2,5 detik, CLS < 0,1, INP < 200 ms pada 4G. Bundle halaman checkout < 200 KB (gzip) di luar SDK gateway. |
| NFR-P6 | Rekonsiliasi terjadwal tiap 5 menit untuk transaksi `WAITING_PAYMENT` yang mendekati/melewati `expires_at`. |

### 5.3 Responsivitas & Kompatibilitas
- *Mobile-first*. Breakpoint 360, 768, 1024, 1280 px. Di mobile, ringkasan order menjadi *collapsible bottom sheet* sticky.
- Dukungan browser: dua versi mayor terbaru Chrome, Safari, Firefox, Edge. Safari iOS ≥ 15.
- Target sentuh minimal 44×44 px.

### 5.4 Aksesibilitas (WCAG 2.2 AA)
- Rasio kontras teks ≥ 4,5:1 (light dan dark).
- Navigasi keyboard penuh, *focus ring* terlihat, urutan tab logis.
- `aria-live="polite"` untuk perubahan status, total harga, dan *toast* salin.
- Countdown tidak boleh diumumkan tiap detik (umumkan tiap menit dan pada 60 detik terakhir).
- Menghormati `prefers-reduced-motion` dan `prefers-color-scheme`.
- Error form terhubung ke field (`aria-describedby`), tidak hanya mengandalkan warna.

### 5.5 Observabilitas
- Log terstruktur (JSON) dengan `order_id`, `transaction_id`, `provider`, `correlation_id`.
- Metrik: jumlah webhook per status, latensi gateway, error rate, antrean provisioning.
- Alert: webhook gagal verifikasi > 5/menit, antrean provisioning > 50, selisih rekonsiliasi > 0.

### 5.6 Kepatuhan
- Invoice memuat NPWP/identitas penjual, DPP, PPN sesuai regulasi berlaku (konfigurasi, bukan *hard-code*).
- Persetujuan S&K dan Kebijakan Privasi dicatat (timestamp, versi, IP) sesuai UU PDP.

---

## 6. Edge Cases & Error Handling

| # | Skenario | Perilaku Sistem | Perilaku UI |
|---|---|---|---|
| E1 | **Pembayaran kedaluwarsa** | Gateway kirim `expire` (atau *reconciler* mendeteksi `expires_at` lewat). Status `EXPIRED`, voucher dilepas, stok *reservation* dilepas. | Banner "Waktu pembayaran habis" + tombol "Buat Pembayaran Baru" (konfigurasi dipertahankan). |
| E2 | **Pembayaran gagal / ditolak** (kartu `deny`, `failure`; Duitku `resultCode=01`) | Status `FAILED`, alasan dicatat di `payment_logs`. | Pesan ramah + saran ("Coba metode lain"), tombol coba lagi. |
| E3 | **Webhook duplikat** | Dedupe berdasarkan `(provider, event_key)` unik + status guard. Respons tetap HTTP 200. Tidak ada efek samping kedua. | Tidak terlihat. |
| E4 | **Webhook datang tidak berurutan** (misal `pending` setelah `settlement`) | *State machine guard*: transisi mundur ditolak dan dicatat sebagai `IGNORED_OUT_OF_ORDER`. | Tidak terlihat. |
| E5 | **Webhook terlambat / hilang** | *Reconciler* memanggil API status gateway tiap 5 menit dan pada akses halaman status (rate-limited), lalu menerapkan transisi yang sama. | Status tetap diperbarui. |
| E6 | **Pengguna menutup browser saat bayar** | Transaksi tetap hidup di gateway. Webhook tetap diproses, provisioning tetap berjalan. | Email "Pembayaran diterima" + tautan status. Membuka URL status menampilkan kondisi terkini. |
| E7 | **Pembatalan oleh pengguna** | Status `CANCELLED`. Panggil *cancel/expire* gateway bila tersedia. Jika sudah `PAID`, pembatalan ditolak (arahkan ke refund/dukungan). | Dialog konfirmasi. Setelah bayar, tombol batal disembunyikan. |
| E8 | **Signature tidak valid** | HTTP 401/403, catat `payment_logs` (`signature_valid=false`), alert keamanan. Status tidak berubah. | — |
| E9 | **Nominal webhook ≠ nominal transaksi** | Tandai `AMOUNT_MISMATCH`, **tidak** meng-*provision*, alert ke admin. | Status "Sedang diverifikasi". |
| E10 | **Double-click / retry jaringan pada "Bayar"** | `Idempotency-Key` mengembalikan transaksi yang sama. | Satu transaksi saja. |
| E11 | **Gateway timeout saat membuat transaksi** | Tandai transaksi `PENDING` + retry dengan *exponential backoff* (maks 2x sinkron). Jika gagal: `FAILED_TO_CREATE`, tawarkan gateway cadangan bila *failover* aktif. | "Layanan pembayaran sedang sibuk, coba lagi." |
| E12 | **Stok habis antara langkah 1 dan bayar** | Re-validasi di `create-transaction`, respons 409 `STOCK_UNAVAILABLE`. | Dialog "Stok baru saja habis", tawarkan region/paket alternatif. |
| E13 | **Voucher habis / kedaluwarsa saat bayar** | Re-validasi, respons 409 `PROMO_NO_LONGER_VALID`. | Total diperbarui, pengguna konfirmasi ulang. |
| E14 | **Provisioning gagal setelah PAID** | Retry otomatis (3x, backoff). Jika tetap gagal: `PROVISION_FAILED`, alert on-call, pengguna diberi tahu, *refund* otomatis opsional jika SLA terlewati. | "Pembayaran diterima, server sedang disiapkan. Tim kami menangani ini." |
| E15 | **Pembayaran masuk setelah expired** (VA dibayar telat) | Webhook `settlement` untuk order `EXPIRED`: tandai `LATE_PAYMENT`, tinjau manual atau otomatis *provision* bila stok ada, selain itu refund. | Email penjelasan. |
| E16 | **Pengguna bayar dua kali** (dua VA berbeda untuk satu order) | Hanya settlement pertama yang diterima. Settlement kedua ditandai `DUPLICATE_PAYMENT` dan diproses refund. | — |
| E17 | **Pergantian gateway saat ada transaksi berjalan** | Transaksi terikat ke `provider` pembuatnya. Kedua endpoint webhook selalu aktif. | Tidak terlihat. |
| E18 | **SSE tidak didukung / diblokir proxy** | Fallback polling otomatis. | Tidak terlihat. |
| E19 | **Hostname bentrok / OS tidak kompatibel** | Validasi server-side, respons 400/422 dengan `field`. | Pesan inline di field terkait. |
| E20 | **Jam perangkat salah** | Countdown dihitung dari `server_time` + `expires_at`. | Countdown tetap akurat. |

---

## 7. Analytics & Event Tracking

| Event | Properti |
|---|---|
| `checkout_viewed` | plan_id, cycle, source |
| `config_changed` | field, from, to |
| `promo_applied` / `promo_rejected` | code, reason |
| `payment_method_selected` | method, provider |
| `pay_clicked` | order_id, amount |
| `payment_instruction_viewed` | order_id, method |
| `payment_copy_clicked` | order_id, kind (VA/QR) |
| `payment_succeeded` / `payment_expired` / `payment_failed` | order_id, duration_ms |
| `provisioning_completed` | order_id, duration_ms |

---

## 8. Out of Scope (v1)
- *Recurring billing* / auto-debit dan perpanjangan otomatis (rencana v1.1).
- Multi-currency, cicilan kartu kredit, *split payment*.
- Marketplace add-on kompleks, kustomisasi spesifikasi bebas (*custom sizing*).
- Self-service refund oleh pengguna (refund dilakukan admin).

## 9. Rencana Rilis

| Fase | Cakupan | Kriteria Keluar |
|---|---|---|
| Alpha | Midtrans sandbox + Duitku sandbox, QRIS/VA saja | Semua AC P0 lulus di sandbox |
| Beta | Semua metode, produksi terbatas (10% traffic, *feature flag*) | Payment Success Rate ≥ 80%, 0 insiden double-provisioning |
| GA | 100% traffic, admin toggle gateway | KPI G1–G5 tercapai selama 2 minggu |

## 10. Dependensi & Pertanyaan Terbuka
1. Layanan provisioning (API hypervisor/panel) harus menyediakan endpoint idempoten (`POST /servers` dengan `external_ref=order_id`).
2. Konfirmasi tarif PPN/DPP yang berlaku dan format faktur pajak dengan tim finansial.
3. Kebijakan refund (otomatis vs manual) dan SLA provisioning.
4. Apakah *guest checkout* diizinkan, atau akun wajib sebelum bayar?
5. Kontrak komersial: biaya MDR per metode di Midtrans vs Duitku (menentukan gateway default).

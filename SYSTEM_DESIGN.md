# SYSTEM DESIGN — UI/UX, Database, State Machine & API Contracts

| Atribut | Nilai |
|---|---|
| Versi | 1.0.0 |
| Dokumen terkait | `PRD.md`, `ARCHITECTURE.md` |
| Database | PostgreSQL 15+ |
| Konvensi | `snake_case` DB, `camelCase` tidak dipakai di JSON API (gunakan `snake_case`), waktu ISO-8601 UTC, uang integer IDR |

---

# 1. UI/UX Wireframe & Design System

## 1.1 Prinsip UX
1. **Satu fokus per langkah** (progressive disclosure). Tidak ada formulir > 6 field terlihat sekaligus.
2. **Harga selalu terlihat** dan transparan (tidak ada biaya kejutan di langkah akhir).
3. **Umpan balik instan**: optimistic UI untuk total, skeleton saat memuat, tidak ada layar kosong.
4. **Bahasa manusiawi** pada error: apa yang terjadi + apa yang bisa dilakukan.
5. **Satu tombol aksi primer** per layar.

## 1.2 Layout Responsif

### Desktop (≥ 1024 px) — Split View 2 Kolom

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  [Logo]                  ① Konfigurasi ─ ② Bayar ─ ③ Status        [☾/☀] [ID] │  Header (64px, sticky)
├───────────────────────────────────────────────┬──────────────────────────────┤
│  KIRI (flex 7 / max 640px konten)             │  KANAN (flex 5) — STICKY     │
│                                               │  ┌────────────────────────┐  │
│  Langkah 1 — Konfigurasi                      │  │ Ringkasan Pesanan      │  │
│  ┌─────────────────────────────────────────┐  │  │ ───────────────────    │  │
│  │ Paket: [VPS-2  2 vCPU · 4GB · 80GB ▾]   │  │  │ VPS-2 (Jakarta)        │  │
│  └─────────────────────────────────────────┘  │  │ Ubuntu 24.04 LTS       │  │
│  Siklus tagihan                               │  │ hostname: web-01       │  │
│  ( ) Bulanan  ( ) 3 Bulan  (●) Tahunan -15%   │  │ ───────────────────    │  │
│  Sistem operasi                               │  │ Paket × 12 bln  1.800K │  │
│  [Ubuntu][Debian][AlmaLinux][Windows]         │  │ Diskon tahunan   -270K │  │
│  Lokasi                                       │  │ Promo HEMAT10    -153K │  │
│  [🇮🇩 Jakarta ●][🇸🇬 Singapura]               │  │ DPP            1.377K  │  │
│  Hostname  [ web-01________ ] ✓               │  │ PPN 11%          151K  │  │
│  Kode promo [__________] [Terapkan]           │  │ ═══════════════════    │  │
│                                               │  │ TOTAL    Rp1.528.470   │  │
│            [ Lanjut ke Pembayaran → ]         │  │ ≈ Rp127.372 / bulan    │  │
│                                               │  │ 🔒 Pembayaran aman     │  │
│                                               │  └────────────────────────┘  │
└───────────────────────────────────────────────┴──────────────────────────────┘
```

### Mobile (< 768 px)
```
┌─────────────────────────┐
│ ←  Checkout       ☾    │
│ ●──○──○  Konfigurasi    │  Stepper ringkas
├─────────────────────────┤
│  (konten langkah aktif) │
│  Kartu satu kolom,      │
│  chip horizontal scroll │
│  untuk OS/region        │
│                         │
├─────────────────────────┤
│ ▲ Total Rp1.528.470     │  Sticky bottom bar (tap → bottom sheet rincian)
│ [  Lanjut  ]            │
└─────────────────────────┘
```

### Langkah 2 — Review & Metode Bayar
```
Kontak:   [Email*]  [Nama*]  [No. WhatsApp]       (autofill, guest atau akun)
Metode pembayaran
  ▸ QRIS                         (Semua e-wallet & m-banking)      ← default, badge "Tercepat"
  ▸ Virtual Account   [BCA][Mandiri][BNI][BRI][Permata]
  ▸ E-Wallet          [GoPay][OVO][DANA][ShopeePay]
  ▸ Kartu Kredit/Debit
☑ Saya menyetujui Syarat & Ketentuan
[ Bayar Rp1.528.470 ]   🔒 Diproses oleh Midtrans/Duitku  ·  Biaya admin: Rp0
```
Metode berupa *radio card* (seluruh kartu dapat diklik, 56 px tinggi). Sub-opsi (bank/e-wallet) muncul **inline** dengan animasi expand 180 ms.

### Langkah 3 — Instruksi & Status Real-time
```
┌──────────────────────────────────────────────────────────────┐
│  Menunggu pembayaran            ⏱  23:41:12  (atau 14:58)    │
│  ─────────────────────────────────────────────────────────   │
│  VA BCA          [ 1234 5678 9012 3456 ]  [⧉ Salin]          │
│  Jumlah          Rp1.528.470              [⧉ Salin]          │
│  — atau —                                                    │
│  [   QR CODE 240×240   ]  [⬇ Unduh QR]                       │
│  [ Buka aplikasi GoPay ]                       (deeplink)    │
│                                                              │
│  ▾ Cara membayar (ATM · m-Banking · Internet Banking)        │
│  ● Status: Menunggu  ○ Dikonfirmasi  ○ Menyiapkan server     │
│  [Ganti metode]   [Batalkan pesanan]    [Saya sudah bayar]   │
└──────────────────────────────────────────────────────────────┘
```

### Langkah 4 — Provisioning
Stepper vertikal: **Pembayaran diterima ✓ → Menyiapkan resource ◔ → Instal OS ○ → Server aktif ○**, estimasi "± 60 detik". Saat `ACTIVE`: kartu detail (IP, hostname, port, OS) + tombol primer "Buka Dashboard" + "Unduh Invoice".

## 1.3 Design System

### Tipografi
| Token | Font | Ukuran/Line-height | Weight | Pemakaian |
|---|---|---|---|---|
| `font-sans` | Inter (fallback: system-ui) | — | — | UI utama |
| `font-mono` | JetBrains Mono (fallback: ui-monospace) | — | — | Nomor VA, IP, hostname, kode promo |
| `display` | Inter | 32/40 | 650 | Judul status |
| `h1` | Inter | 24/32 | 600 | Judul langkah |
| `h2` | Inter | 18/28 | 600 | Judul seksi |
| `body` | Inter | 15/24 | 400 | Teks |
| `small` | Inter | 13/20 | 400 | Bantuan, caption |
| `total` | Inter (tabular-nums) | 28/36 | 700 | Total harga |

Gunakan `font-variant-numeric: tabular-nums` untuk semua nominal agar rapi sejajar.

### Spacing, Radius, Elevasi
- Skala spasi 4 px (4, 8, 12, 16, 24, 32, 48). Padding kartu 24 px (desktop), 16 px (mobile).
- Radius: `sm 6`, `md 10`, `lg 14` px. Tombol 10 px, kartu 14 px.
- Elevasi: kartu = border 1 px + bayangan halus (`0 1px 2px rgba(0,0,0,.04)`). Panel ringkasan memakai *glassmorphism* ringan: `backdrop-filter: blur(12px)` + latar semi-transparan 72%, dengan fallback solid bila `backdrop-filter` tidak didukung.

### Palet Warna Semantik (CSS Variables)

```css
:root {
  --bg: #F8FAFC;           --surface: #FFFFFF;      --surface-glass: rgba(255,255,255,.72);
  --border: #E2E8F0;       --text: #0F172A;         --text-muted: #475569;
  --primary: #4F46E5;      --primary-hover: #4338CA; --primary-contrast: #FFFFFF;
  --success: #16A34A;      --success-bg: #F0FDF4;
  --warning: #D97706;      --warning-bg: #FFFBEB;
  --danger:  #DC2626;      --danger-bg:  #FEF2F2;
  --info:    #0284C7;      --info-bg:    #F0F9FF;
  --focus-ring: 0 0 0 3px rgba(79,70,229,.35);
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg: #0B1020;         --surface: #111827;      --surface-glass: rgba(17,24,39,.72);
    --border: #1F2937;     --text: #F1F5F9;         --text-muted: #94A3B8;
    --primary: #818CF8;    --primary-hover: #A5B4FC; --primary-contrast: #0B1020;
    --success: #4ADE80;    --success-bg: #052E16;
    --warning: #FBBF24;    --warning-bg: #2A1E05;
    --danger:  #F87171;    --danger-bg:  #2D0A0A;
    --info:    #38BDF8;    --info-bg:    #082F49;
    --focus-ring: 0 0 0 3px rgba(129,140,248,.45);
  }
}
:root[data-theme="dark"] { /* nilai dark sama seperti di atas */ }
```
Semua kombinasi teks/latar wajib ≥ 4,5:1 (diverifikasi di CI dengan axe). Status tidak pernah hanya mengandalkan warna (selalu ikon + teks).

### Komponen Inti
| Komponen | Spesifikasi |
|---|---|
| **Stepper** | 3 langkah, state: `done` (centang), `current`, `todo`. `aria-current="step"`. |
| **Radio Card** | Seluruh area klik, border 2 px saat terpilih, ikon bank/logo SVG, `role="radio"`, navigasi panah. |
| **Segmented Control (siklus)** | Badge hemat dinamis dari server (`-15%`). |
| **Order Summary** | Sticky (`top: 88px`), `aria-live="polite"` pada total, animasi angka (count-up 250 ms, nonaktif saat reduced-motion). |
| **Copy Button** | Ikon salin → centang 2 detik, toast, `aria-label="Salin nomor Virtual Account"`. |
| **Countdown** | Format `HH:MM:SS` (VA) atau `MM:SS` (QRIS/e-wallet). ≤ 5 menit berubah `--warning`, ≤ 1 menit `--danger`. Pengumuman SR tiap menit. |
| **Status Banner** | Varian: waiting (info), success, expired (warning), failed (danger). |
| **Toast** | Maks 1 terlihat, auto-dismiss 3 detik, `role="status"`. |
| **Skeleton** | Blok abu bergerak (shimmer 1,2 detik). Wajib untuk daftar metode dan ringkasan awal. |

### Micro-interactions
- Tombol: `hover` naik 1 px + warna, `active` skala 0,98, `loading` memunculkan spinner dan menonaktifkan klik (cegah klik ganda).
- Perubahan siklus: harga lama *fade-out*, baru *fade-in* (150 ms).
- Voucher sukses: baris diskon *slide-in* dengan ikon centang hijau.
- Pembayaran sukses: *checkmark draw animation* 600 ms, lalu hitung mundur 3 detik "Mengalihkan ke provisioning…" (dapat diklik untuk langsung lanjut).
- Semua animasi dinonaktifkan/diperpendek di bawah `prefers-reduced-motion: reduce`.

### Loading Skeleton & Error States

| Konteks | Loading | Error (pesan ramah) | Aksi |
|---|---|---|---|
| Daftar paket/metode | Skeleton kartu | "Gagal memuat metode pembayaran." | **Coba lagi** |
| Kalkulasi harga | Total *shimmer*, tombol Lanjut disabled | "Harga belum bisa dihitung. Periksa koneksi Anda." | **Hitung ulang** |
| Voucher invalid | Spinner pada tombol Terapkan | "Kode sudah kedaluwarsa." (inline, merah + ikon) | Edit kode |
| Hostname invalid | — | "Gunakan huruf kecil, angka, dan tanda hubung." | Saran hostname |
| Stok habis | — | "Paket ini baru saja habis di Jakarta." | **Pilih Singapura** |
| Gateway gagal | Tombol bayar *loading* | "Layanan pembayaran sedang sibuk. Pesanan Anda aman, coba lagi sebentar." | **Coba lagi** / **Ganti metode** |
| Expired | — | "Waktu pembayaran habis. Konfigurasi Anda tersimpan." | **Buat pembayaran baru** |
| Pembayaran gagal | — | "Pembayaran ditolak oleh bank." | **Coba metode lain** |
| SSE putus | Indikator kecil "Menyambung ulang…" | Tidak ada pesan error (fallback polling) | — |
| Offline | Banner "Anda sedang offline" | — | Otomatis lanjut saat online |

### Aksesibilitas Ringkas
Fokus otomatis ke judul langkah saat pindah langkah, `aria-live` untuk status, label field eksplisit, tidak ada *placeholder-as-label*, urutan tab sesuai urutan visual, target ≥ 44 px, dukungan zoom 200%.

---

# 2. Database Schema (ERD)

## 2.1 Diagram ERD

```mermaid
erDiagram
    users ||--o{ orders : places
    vps_plans ||--o{ vps_plan_prices : has
    vps_plans ||--o{ orders : selected_in
    promo_codes ||--o{ orders : applied_to
    orders ||--o{ transactions : has
    transactions ||--o{ payment_logs : audited_by
    orders ||--o| provisioning_jobs : triggers
    orders ||--o{ order_status_history : tracks
    promo_codes ||--o{ promo_redemptions : consumed_as
    orders ||--o{ promo_redemptions : uses

    users {
        uuid id PK
        varchar email UK
        varchar full_name
        varchar phone
        timestamptz created_at
    }

    vps_plans {
        uuid id PK
        varchar code UK
        varchar name
        smallint vcpu
        integer ram_mb
        integer storage_gb
        varchar storage_type
        integer bandwidth_gb
        integer port_speed_mbps
        bigint price_monthly
        jsonb available_regions
        boolean is_active
        smallint sort_order
        timestamptz created_at
        timestamptz updated_at
    }

    vps_plan_prices {
        uuid id PK
        uuid plan_id FK
        varchar billing_cycle
        smallint cycle_months
        numeric discount_pct
        boolean is_active
    }

    promo_codes {
        uuid id PK
        varchar code UK
        varchar discount_type
        bigint discount_value
        bigint max_discount
        bigint min_order
        integer usage_limit_total
        integer usage_limit_per_user
        integer used_count
        jsonb applicable_plans
        jsonb applicable_cycles
        boolean first_order_only
        timestamptz valid_from
        timestamptz valid_until
        boolean is_active
        timestamptz created_at
    }

    orders {
        uuid id PK
        varchar code UK
        uuid user_id FK
        varchar guest_email
        uuid plan_id FK
        varchar billing_cycle
        smallint cycle_months
        varchar os_code
        varchar region_code
        varchar hostname
        uuid promo_id FK
        bigint gross_amount
        bigint cycle_discount
        bigint promo_discount
        bigint dpp_amount
        numeric ppn_rate
        bigint ppn_amount
        bigint admin_fee
        bigint total_amount
        varchar currency
        varchar status
        timestamptz expires_at
        timestamptz paid_at
        varchar invoice_number UK
        jsonb config_snapshot
        timestamptz created_at
        timestamptz updated_at
    }

    transactions {
        uuid id PK
        uuid order_id FK
        smallint attempt
        varchar provider
        varchar provider_order_id UK
        varchar provider_ref
        varchar payment_method
        bigint amount
        varchar status
        jsonb instruction
        varchar idempotency_key
        timestamptz expires_at
        timestamptz paid_at
        varchar failure_reason
        integer version
        timestamptz created_at
        timestamptz updated_at
    }

    payment_logs {
        bigint id PK
        uuid transaction_id FK
        varchar provider
        varchar event_type
        varchar event_key
        varchar raw_status
        boolean signature_valid
        varchar processing_result
        jsonb payload
        inet source_ip
        timestamptz received_at
        timestamptz processed_at
    }

    provisioning_jobs {
        uuid id PK
        uuid order_id FK
        varchar status
        smallint attempts
        varchar external_ref UK
        varchar server_id
        inet ip_address
        text last_error
        timestamptz created_at
        timestamptz completed_at
    }

    order_status_history {
        bigint id PK
        uuid order_id FK
        varchar from_status
        varchar to_status
        varchar source
        jsonb meta
        timestamptz created_at
    }

    promo_redemptions {
        uuid id PK
        uuid promo_id FK
        uuid order_id FK
        uuid user_id FK
        varchar state
        timestamptz created_at
    }
```

## 2.2 Definisi Tabel (DDL)

```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";   -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "citext";

-- ===== ENUM-LIKE TYPES =====
CREATE TYPE order_status AS ENUM (
  'PENDING','WAITING_PAYMENT','PAID','PROVISIONING','ACTIVE',
  'EXPIRED','FAILED','CANCELLED','REFUNDED','PROVISION_FAILED'
);
CREATE TYPE provider_code AS ENUM ('midtrans','duitku');

-- ===== users (minimal; sesuaikan dengan sistem auth yang ada) =====
CREATE TABLE users (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email       citext NOT NULL UNIQUE,
  full_name   varchar(120) NOT NULL,
  phone       varchar(32),
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- ===== vps_plans =====
CREATE TABLE vps_plans (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code             varchar(32)  NOT NULL UNIQUE,            -- 'VPS-2'
  name             varchar(80)  NOT NULL,
  vcpu             smallint     NOT NULL CHECK (vcpu > 0),
  ram_mb           integer      NOT NULL CHECK (ram_mb > 0),
  storage_gb       integer      NOT NULL CHECK (storage_gb > 0),
  storage_type     varchar(16)  NOT NULL DEFAULT 'NVMe',
  bandwidth_gb     integer,                                  -- NULL = unmetered
  port_speed_mbps  integer      NOT NULL DEFAULT 1000,
  price_monthly    bigint       NOT NULL CHECK (price_monthly >= 0),   -- IDR
  available_regions jsonb       NOT NULL DEFAULT '["jakarta","singapore"]',
  is_active        boolean      NOT NULL DEFAULT true,
  sort_order       smallint     NOT NULL DEFAULT 0,
  created_at       timestamptz  NOT NULL DEFAULT now(),
  updated_at       timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX idx_vps_plans_active_sort ON vps_plans (is_active, sort_order);

-- ===== vps_plan_prices (siklus & diskon dinamis) =====
CREATE TABLE vps_plan_prices (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id       uuid NOT NULL REFERENCES vps_plans(id) ON DELETE CASCADE,
  billing_cycle varchar(16) NOT NULL CHECK (billing_cycle IN ('MONTHLY','QUARTERLY','ANNUALLY')),
  cycle_months  smallint    NOT NULL CHECK (cycle_months IN (1,3,12)),
  discount_pct  numeric(5,2) NOT NULL DEFAULT 0 CHECK (discount_pct BETWEEN 0 AND 100),
  is_active     boolean     NOT NULL DEFAULT true,
  UNIQUE (plan_id, billing_cycle)
);

-- ===== promo_codes =====
CREATE TABLE promo_codes (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                  varchar(32) NOT NULL,
  discount_type         varchar(8)  NOT NULL CHECK (discount_type IN ('PERCENT','FIXED')),
  discount_value        bigint      NOT NULL CHECK (discount_value > 0),  -- persen (1-100) atau IDR
  max_discount          bigint,                                           -- cap utk PERCENT
  min_order             bigint      NOT NULL DEFAULT 0,
  usage_limit_total     integer,                                          -- NULL = tak terbatas
  usage_limit_per_user  integer     NOT NULL DEFAULT 1,
  used_count            integer     NOT NULL DEFAULT 0,
  applicable_plans      jsonb,                                            -- NULL = semua
  applicable_cycles     jsonb,                                            -- ['ANNUALLY']
  first_order_only      boolean     NOT NULL DEFAULT false,
  valid_from            timestamptz NOT NULL DEFAULT now(),
  valid_until           timestamptz,
  is_active             boolean     NOT NULL DEFAULT true,
  created_at            timestamptz NOT NULL DEFAULT now(),
  CHECK (discount_type <> 'PERCENT' OR discount_value BETWEEN 1 AND 100),
  CHECK (usage_limit_total IS NULL OR used_count <= usage_limit_total)
);
CREATE UNIQUE INDEX uq_promo_code_ci ON promo_codes (upper(code));
CREATE INDEX idx_promo_active_valid ON promo_codes (is_active, valid_until);

-- ===== orders =====
CREATE TABLE orders (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code             varchar(24) NOT NULL UNIQUE,                -- 'ORD-20261125-8F3K2A' (dipakai sbg order_id publik)
  user_id          uuid REFERENCES users(id),
  guest_email      citext,
  plan_id          uuid NOT NULL REFERENCES vps_plans(id),
  billing_cycle    varchar(16) NOT NULL,
  cycle_months     smallint    NOT NULL,
  os_code          varchar(32) NOT NULL,                       -- 'ubuntu-24.04'
  region_code      varchar(32) NOT NULL,
  hostname         varchar(63) NOT NULL,
  promo_id         uuid REFERENCES promo_codes(id),
  -- snapshot harga (tidak bergantung perubahan katalog di masa depan)
  gross_amount     bigint  NOT NULL,
  cycle_discount   bigint  NOT NULL DEFAULT 0,
  promo_discount   bigint  NOT NULL DEFAULT 0,
  dpp_amount       bigint  NOT NULL,
  ppn_rate         numeric(5,4) NOT NULL,                      -- 0.1100
  ppn_amount       bigint  NOT NULL,
  admin_fee        bigint  NOT NULL DEFAULT 0,
  total_amount     bigint  NOT NULL CHECK (total_amount >= 0),
  currency         char(3) NOT NULL DEFAULT 'IDR',
  status           order_status NOT NULL DEFAULT 'PENDING',
  expires_at       timestamptz,
  paid_at          timestamptz,
  invoice_number   varchar(32) UNIQUE,
  config_snapshot  jsonb NOT NULL,                             -- spesifikasi plan saat dibeli
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (user_id IS NOT NULL OR guest_email IS NOT NULL)
);
CREATE INDEX idx_orders_user_created   ON orders (user_id, created_at DESC);
CREATE INDEX idx_orders_status_expires ON orders (status, expires_at) WHERE status IN ('PENDING','WAITING_PAYMENT');
CREATE INDEX idx_orders_guest_email    ON orders (guest_email) WHERE guest_email IS NOT NULL;

-- ===== transactions =====
CREATE TABLE transactions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id          uuid NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  attempt           smallint NOT NULL DEFAULT 1,
  provider          provider_code NOT NULL,                    -- DIKUNCI saat dibuat
  provider_order_id varchar(64) NOT NULL UNIQUE,               -- dikirim ke gateway: order.code || '-' || attempt
  provider_ref      varchar(128),                              -- transaction_id / reference gateway
  payment_method    varchar(32) NOT NULL,                      -- 'VA_BCA','QRIS',...
  amount            bigint  NOT NULL CHECK (amount > 0),
  status            varchar(20) NOT NULL DEFAULT 'PENDING',
  instruction       jsonb,                                     -- VA/QR/paymentUrl (tanpa data sensitif)
  idempotency_key   varchar(64),
  expires_at        timestamptz,
  paid_at           timestamptz,
  failure_reason    varchar(255),
  version           integer NOT NULL DEFAULT 0,                -- optimistic lock tambahan
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (order_id, attempt)
);
CREATE UNIQUE INDEX uq_tx_idem ON transactions (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX idx_tx_order          ON transactions (order_id);
CREATE INDEX idx_tx_provider_ref   ON transactions (provider, provider_ref);
CREATE INDEX idx_tx_waiting_expiry ON transactions (expires_at) WHERE status = 'WAITING_PAYMENT';  -- utk reconciler

-- ===== payment_logs (audit trail webhook & panggilan gateway) =====
CREATE TABLE payment_logs (
  id                 bigserial PRIMARY KEY,
  transaction_id     uuid REFERENCES transactions(id),         -- NULL jika order_id tak dikenal
  provider           provider_code NOT NULL,
  event_type         varchar(24) NOT NULL,                     -- WEBHOOK | RECONCILE | API_CALL | MANUAL
  event_key          varchar(191),                             -- kunci idempotency
  raw_status         varchar(32),
  signature_valid    boolean,
  processing_result  varchar(32) NOT NULL DEFAULT 'RECEIVED',  -- RECEIVED|PROCESSED|DUPLICATE|IGNORED_OUT_OF_ORDER|AMOUNT_MISMATCH|REJECTED|ERROR
  payload            jsonb NOT NULL,                           -- sudah di-redact
  source_ip          inet,
  error_message      text,
  received_at        timestamptz NOT NULL DEFAULT now(),
  processed_at       timestamptz
);
CREATE UNIQUE INDEX uq_paylog_event ON payment_logs (provider, event_key)
  WHERE event_type = 'WEBHOOK' AND signature_valid IS TRUE AND event_key IS NOT NULL;   -- DEDUPE
CREATE INDEX idx_paylog_tx       ON payment_logs (transaction_id, received_at DESC);
CREATE INDEX idx_paylog_received ON payment_logs (received_at DESC);

-- ===== promo_redemptions (reserve → consume → release) =====
CREATE TABLE promo_redemptions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  promo_id   uuid NOT NULL REFERENCES promo_codes(id),
  order_id   uuid NOT NULL REFERENCES orders(id),
  user_id    uuid REFERENCES users(id),
  state      varchar(12) NOT NULL CHECK (state IN ('RESERVED','CONSUMED','RELEASED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (promo_id, order_id)
);
CREATE INDEX idx_redemption_user ON promo_redemptions (promo_id, user_id, state);

-- ===== provisioning_jobs =====
CREATE TABLE provisioning_jobs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id      uuid NOT NULL UNIQUE REFERENCES orders(id),    -- tepat satu job per order
  status        varchar(16) NOT NULL DEFAULT 'QUEUED',         -- QUEUED|RUNNING|SUCCEEDED|FAILED
  attempts      smallint NOT NULL DEFAULT 0,
  external_ref  varchar(64) NOT NULL UNIQUE,                   -- = orders.code
  server_id     varchar(64),
  ip_address    inet,
  last_error    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  completed_at  timestamptz
);

-- ===== order_status_history =====
CREATE TABLE order_status_history (
  id          bigserial PRIMARY KEY,
  order_id    uuid NOT NULL REFERENCES orders(id),
  from_status order_status,
  to_status   order_status NOT NULL,
  source      varchar(24) NOT NULL,                            -- WEBHOOK|RECONCILER|USER|ADMIN|SYSTEM
  meta        jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_osh_order ON order_status_history (order_id, created_at);

-- ===== idempotency_keys =====
CREATE TABLE idempotency_keys (
  key           varchar(64)  NOT NULL,
  scope         varchar(64)  NOT NULL,                         -- 'create-transaction:{user_or_guest}'
  request_hash  char(64)     NOT NULL,
  response_code smallint,
  response_body jsonb,
  expires_at    timestamptz  NOT NULL,
  PRIMARY KEY (scope, key)
);

-- ===== outbox_events =====
CREATE TABLE outbox_events (
  id            bigserial PRIMARY KEY,
  aggregate_id  uuid NOT NULL,
  type          varchar(48) NOT NULL,                          -- 'order.paid', 'order.expired', ...
  payload       jsonb NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  dispatched_at timestamptz
);
CREATE INDEX idx_outbox_pending ON outbox_events (id) WHERE dispatched_at IS NULL;

-- ===== app_settings (admin toggle gateway, PPN, dll) =====
CREATE TABLE app_settings (
  key        varchar(64) PRIMARY KEY,                          -- 'payment.active_gateway', 'tax.ppn_rate'
  value      jsonb NOT NULL,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

### Catatan Desain Data
- **Snapshot harga di `orders`**: perubahan katalog tidak mengubah invoice lama.
- **`provider_order_id` UNIQUE** mencegah order ganda di sisi gateway. Setiap *attempt* (ganti metode) menambah akhiran `-N`.
- **Partial unique index `uq_paylog_event`** menjadi penjaga *idempotency* webhook di level database.
- **`transactions.version`** + `FOR UPDATE` = proteksi ganda terhadap *lost update*.
- **Partisi**: `payment_logs` dapat dipartisi `RANGE (received_at)` per bulan bila > 50 juta baris.
- **Retensi**: `payment_logs` 24 bulan, `idempotency_keys` 48 jam (hapus via cron).
- **Nomor invoice**: dibuat dari `SEQUENCE` per bulan (`INV-202611-000123`) saat transisi ke `PAID`.

---

# 3. Transaction State Machine

## 3.1 Diagram

```mermaid
stateDiagram-v2
    [*] --> PENDING : order dibuat (draft tervalidasi)
    PENDING --> WAITING_PAYMENT : charge dibuat di gateway
    PENDING --> FAILED : gateway error / gagal membuat charge
    PENDING --> CANCELLED : user batal sebelum charge

    WAITING_PAYMENT --> PAID : webhook settlement / reconcile sukses
    WAITING_PAYMENT --> EXPIRED : expire webhook / lewat expires_at
    WAITING_PAYMENT --> FAILED : deny / failure
    WAITING_PAYMENT --> CANCELLED : user batal / cancel gateway

    PAID --> PROVISIONING : job provisioning dimulai
    PROVISIONING --> ACTIVE : server siap
    PROVISIONING --> PROVISION_FAILED : retry habis
    PROVISION_FAILED --> PROVISIONING : retry manual / admin
    PROVISION_FAILED --> REFUNDED : refund SLA

    PAID --> REFUNDED : refund
    ACTIVE --> REFUNDED : refund

    EXPIRED --> PAID : late payment diterima (opsional, stok tersedia)
    EXPIRED --> REFUNDED : late payment tidak dapat dipenuhi

    ACTIVE --> [*]
    FAILED --> [*]
    CANCELLED --> [*]
    REFUNDED --> [*]
```

> `CANCELLED` dan `PROVISION_FAILED` adalah **ekstensi** di luar daftar status minimum (`PENDING → WAITING_PAYMENT → PAID → PROVISIONING → ACTIVE | EXPIRED | FAILED | REFUNDED`) agar pembatalan pengguna dan kegagalan *provisioning* dapat dibedakan dari `FAILED` pembayaran.

## 3.2 Tabel Transisi (sumber kebenaran untuk `OrderService.transition()`)

| Dari | Ke | Pemicu | Efek samping (dalam satu DB transaction) |
|---|---|---|---|
| `PENDING` | `WAITING_PAYMENT` | `createCharge` sukses | Simpan instruksi, set `expires_at`, voucher `RESERVED` |
| `PENDING` | `FAILED` | Gateway error permanen | Lepas voucher/stok |
| `PENDING` | `CANCELLED` | User batal | Lepas voucher/stok |
| `WAITING_PAYMENT` | `PAID` | Webhook sukses terverifikasi + nominal cocok, atau reconcile | `paid_at`, voucher `CONSUMED`, buat `invoice_number`, outbox `order.paid` |
| `WAITING_PAYMENT` | `EXPIRED` | Webhook `expire` atau `now > expires_at + grace` (reconciler) | Lepas voucher/stok, outbox `order.expired` |
| `WAITING_PAYMENT` | `FAILED` | Webhook `deny/failure` | Simpan `failure_reason`, lepas voucher |
| `WAITING_PAYMENT` | `CANCELLED` | User batal | Panggil `gateway.cancel()` (best-effort), lepas voucher |
| `PAID` | `PROVISIONING` | Consumer outbox `order.paid` | Buat `provisioning_jobs` (UNIQUE order_id), enqueue |
| `PROVISIONING` | `ACTIVE` | Engine melapor server siap | Simpan IP/server_id, outbox `order.active` (email) |
| `PROVISIONING` | `PROVISION_FAILED` | Retry habis | Alert on-call |
| `PROVISION_FAILED` | `PROVISIONING` | Retry manual | Reset attempts |
| `PAID` / `ACTIVE` / `PROVISION_FAILED` | `REFUNDED` | Refund disetujui (admin) atau webhook refund | Hentikan/hapus server bila ada |
| `EXPIRED` | `PAID` | Webhook sukses terlambat & stok tersedia | Tandai `LATE_PAYMENT` di history |
| `EXPIRED` | `REFUNDED` | Late payment tidak bisa dipenuhi | Proses refund |

**Aturan penjaga (guard):**
1. Transisi di luar tabel ditolak → dicatat `IGNORED_OUT_OF_ORDER` dan tidak melempar error ke gateway.
2. State terminal (`ACTIVE` dapat ke `REFUNDED` saja, `FAILED`, `CANCELLED`, `REFUNDED` final).
3. Transisi hanya lewat `UPDATE ... WHERE status = :from` (compare-and-set) di dalam `SELECT ... FOR UPDATE`.
4. Setiap transisi menulis `order_status_history`.

```ts
const TRANSITIONS: Record<Status, Status[]> = {
  PENDING:          ['WAITING_PAYMENT', 'FAILED', 'CANCELLED'],
  WAITING_PAYMENT:  ['PAID', 'EXPIRED', 'FAILED', 'CANCELLED'],
  PAID:             ['PROVISIONING', 'REFUNDED'],
  PROVISIONING:     ['ACTIVE', 'PROVISION_FAILED'],
  PROVISION_FAILED: ['PROVISIONING', 'REFUNDED'],
  ACTIVE:           ['REFUNDED'],
  EXPIRED:          ['PAID', 'REFUNDED'],
  FAILED:           [], CANCELLED: [], REFUNDED: [],
};
```

---

# 4. REST API Contracts

## 4.1 Konvensi Umum
- **Base URL:** `/api/v1` · **Content-Type:** `application/json` (kecuali webhook Duitku: `application/x-www-form-urlencoded`).
- **Auth:** `Authorization: Bearer <jwt>` atau cookie sesi. Guest memakai `X-Guest-Token` (diterbitkan saat langkah 2).
- **Header umum:** `X-Request-Id` (opsional, dikembalikan di respons), `Accept-Language: id`.
- **Format error seragam:**

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Hostname tidak valid.",
    "details": [{ "field": "hostname", "reason": "INVALID_FORMAT" }],
    "request_id": "req_01HZX9..."
  }
}
```

| HTTP | Kode error umum |
|---|---|
| 400 | `VALIDATION_ERROR`, `PROMO_INVALID`, `INVALID_SIGNATURE` |
| 401 | `UNAUTHENTICATED` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 409 | `STOCK_UNAVAILABLE`, `PROMO_NO_LONGER_VALID`, `ORDER_STATE_CONFLICT` |
| 422 | `IDEMPOTENCY_KEY_REUSED` |
| 429 | `RATE_LIMITED` |
| 502 | `GATEWAY_ERROR` |
| 500 | `INTERNAL_ERROR` |

---

## 4.2 `POST /api/v1/checkout/calculate`
Menghitung subtotal, diskon, dan PPN. Stateless, tanpa efek samping.

**Headers**
```
Content-Type: application/json
Authorization: Bearer <jwt>        (opsional)
```

**Request Body**
```json
{
  "plan_code": "VPS-2",
  "billing_cycle": "ANNUALLY",
  "os_code": "ubuntu-24.04",
  "region_code": "jakarta",
  "promo_code": "HEMAT10",
  "payment_method": "VA_BCA"
}
```

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `plan_code` | string | ya | Harus ada dan aktif |
| `billing_cycle` | enum | ya | `MONTHLY` \| `QUARTERLY` \| `ANNUALLY` |
| `os_code` | string | ya | Harus tersedia untuk plan |
| `region_code` | string | ya | Harus ada di `available_regions` |
| `promo_code` | string | tidak | Case-insensitive, 3–32 karakter |
| `payment_method` | string | tidak | Untuk menghitung `admin_fee` |

**Response 200**
```json
{
  "currency": "IDR",
  "plan": { "code": "VPS-2", "name": "VPS 2", "vcpu": 2, "ram_mb": 4096, "storage_gb": 80, "bandwidth_gb": 4000 },
  "billing_cycle": "ANNUALLY",
  "cycle_months": 12,
  "breakdown": {
    "base_monthly": 150000,
    "os_license_monthly": 0,
    "gross_amount": 1800000,
    "cycle_discount": { "pct": 15, "amount": 270000 },
    "promo": { "code": "HEMAT10", "valid": true, "amount": 153000, "message": null },
    "dpp_amount": 1377000,
    "ppn": { "rate": 0.11, "amount": 151470 },
    "admin_fee": 0,
    "total_amount": 1528470,
    "effective_monthly": 127373
  },
  "available_payment_methods": [
    { "code": "QRIS", "group": "QRIS", "admin_fee": 0, "enabled": true },
    { "code": "VA_BCA", "group": "VIRTUAL_ACCOUNT", "admin_fee": 4000, "enabled": true },
    { "code": "EWALLET_OVO", "group": "EWALLET", "admin_fee": 0, "enabled": false, "disabled_reason": "AMOUNT_ABOVE_LIMIT" }
  ],
  "stock": { "available": true },
  "calculated_at": "2026-11-25T08:15:30Z"
}
```

**Response 400** (promo tidak valid tidak menggagalkan kalkulasi, hanya `promo.valid=false`; 400 untuk input tidak valid)
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Paket tidak ditemukan.",
  "details": [{ "field": "plan_code", "reason": "NOT_FOUND" }], "request_id": "req_..." } }
```

**Response 200 dengan promo gagal**
```json
{ "breakdown": { "promo": { "code": "OLD10", "valid": false, "amount": 0, "message": "Kode sudah kedaluwarsa." } } }
```

**Response 500**
```json
{ "error": { "code": "INTERNAL_ERROR", "message": "Terjadi kesalahan. Coba lagi.", "request_id": "req_..." } }
```

---

## 4.3 `POST /api/v1/checkout/create-transaction`
Membuat order + transaksi, memanggil gateway aktif, mengembalikan instruksi pembayaran.

**Headers**
```
Content-Type: application/json
Authorization: Bearer <jwt>
Idempotency-Key: 6f1c1a0e-9d3b-4a8e-8c3b-2f6a7b9c1d10     (WAJIB, UUID v4)
```

**Request Body**
```json
{
  "plan_code": "VPS-2",
  "billing_cycle": "ANNUALLY",
  "os_code": "ubuntu-24.04",
  "region_code": "jakarta",
  "hostname": "web-01",
  "promo_code": "HEMAT10",
  "payment_method": "VA_BCA",
  "customer": { "name": "Rizky Pratama", "email": "rizky@example.com", "phone": "+6281234567890" },
  "accept_terms": true,
  "expected_total": 1528470,
  "return_url": "https://app.example.com/checkout/status"
}
```

| Field | Aturan |
|---|---|
| `hostname` | RFC 1123, `^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$`, unik per akun |
| `accept_terms` | Wajib `true` |
| `expected_total` | Opsional. Jika ≠ hasil hitung server → 409 `PRICE_CHANGED` (UI menampilkan total baru). **Server selalu memakai hitungan sendiri.** |
| `customer.phone` | Format E.164, wajib untuk e-wallet tertentu |

**Response 200 (VA)**
```json
{
  "order_id": "ORD-20261125-8F3K2A",
  "status": "WAITING_PAYMENT",
  "provider": "midtrans",
  "amount": 1528470,
  "currency": "IDR",
  "expires_at": "2026-11-26T08:16:02Z",
  "server_time": "2026-11-25T08:16:02Z",
  "payment": {
    "type": "VA",
    "method": "VA_BCA",
    "bank_code": "BCA",
    "va_number": "81234567890123456",
    "admin_fee": 4000,
    "snap_token": null,
    "payment_url": null,
    "qr_string": null,
    "deeplink_url": null
  },
  "status_url": "https://app.example.com/checkout/status/ORD-20261125-8F3K2A?token=eyJhbGciOi...",
  "stream_url": "/api/v1/transactions/ORD-20261125-8F3K2A/stream"
}
```

**Response 200 (QRIS)** — bagian `payment`:
```json
{ "type": "QR", "method": "QRIS", "qr_string": "00020101021226...", "qr_image_url": null, "expires_at": "2026-11-25T08:46:02Z" }
```

**Response 200 (E-Wallet / Duitku POP)** — bagian `payment`:
```json
{ "type": "REDIRECT", "method": "EWALLET_DANA", "payment_url": "https://sandbox.duitku.com/topup/v2/...", "deeplink_url": null }
```

**Response 200 (idempotent replay)** — header tambahan `Idempotent-Replayed: true`, body identik dengan respons pertama.

**Response 400**
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Data tidak valid.",
  "details": [ { "field": "hostname", "reason": "INVALID_FORMAT" }, { "field": "accept_terms", "reason": "MUST_BE_TRUE" } ],
  "request_id": "req_..." } }
```

**Response 409**
```json
{ "error": { "code": "STOCK_UNAVAILABLE", "message": "Paket ini baru saja habis di Jakarta.",
  "details": [{ "field": "region_code", "alternatives": ["singapore"] }], "request_id": "req_..." } }
```
```json
{ "error": { "code": "PRICE_CHANGED", "message": "Total diperbarui.", "details": [{ "new_total": 1528470 }], "request_id": "req_..." } }
```

**Response 422**
```json
{ "error": { "code": "IDEMPOTENCY_KEY_REUSED", "message": "Idempotency-Key dipakai untuk permintaan berbeda.", "request_id": "req_..." } }
```

**Response 429** `{ "error": { "code": "RATE_LIMITED", "message": "Terlalu banyak percobaan.", "retry_after": 30 } }`

**Response 502**
```json
{ "error": { "code": "GATEWAY_ERROR", "message": "Layanan pembayaran sedang sibuk. Pesanan Anda aman, coba lagi sebentar.", "details": [{ "retryable": true }], "request_id": "req_..." } }
```

**Response 500** — format `INTERNAL_ERROR` standar.

**Alur server (urut):** validasi → cek idempotency → hitung ulang harga → re-validasi stok/voucher → `BEGIN` (insert order, transaction `PENDING`, reserve voucher/stok) → `gateway.createCharge()` → update `WAITING_PAYMENT` → `COMMIT` → simpan respons idempotency. Gagal di gateway ⇒ rollback reservasi, order `FAILED`.

---

## 4.4 `POST /api/v1/webhooks/midtrans`
Menerima HTTP Notification Midtrans. **Tanpa autentikasi pengguna**; keamanan melalui signature (+ opsional IP allowlist).

**Headers**
```
Content-Type: application/json
```

**Request Body (contoh `settlement` VA)**
```json
{
  "transaction_time": "2026-11-25 15:20:11",
  "transaction_status": "settlement",
  "transaction_id": "9aed5972-5b6a-401e-894b-a32c91ed1a3a",
  "status_message": "midtrans payment notification",
  "status_code": "200",
  "signature_key": "8d5f0c...128hex...",
  "payment_type": "bank_transfer",
  "order_id": "ORD-20261125-8F3K2A-1",
  "merchant_id": "G123456789",
  "gross_amount": "1528470.00",
  "fraud_status": "accept",
  "currency": "IDR",
  "va_numbers": [{ "bank": "bca", "va_number": "81234567890123456" }]
}
```

**Verifikasi:** `SHA512(order_id + status_code + gross_amount + SERVER_KEY) == signature_key` (constant-time).

**Response 200** (diterima, termasuk duplikat atau diabaikan, agar gateway berhenti mengulang)
```json
{ "received": true, "result": "PROCESSED" }
```
`result` ∈ `PROCESSED` | `DUPLICATE` | `IGNORED`.

**Response 400** (payload tidak dapat di-*parse*)
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Payload tidak valid." } }
```

**Response 401 / 403** (signature salah)
```json
{ "error": { "code": "INVALID_SIGNATURE", "message": "Signature tidak valid." } }
```

**Response 500** (kegagalan internal; gateway akan mengirim ulang)
```json
{ "error": { "code": "INTERNAL_ERROR", "message": "Gagal memproses notifikasi." } }
```

**Pemetaan status Midtrans:** `settlement` → `PAID`; `capture` + `fraud_status=accept` → `PAID`; `capture` + `fraud_status=challenge` → tahan (`WAITING_PAYMENT`, tinjau manual); `pending` → abaikan; `deny`/`failure` → `FAILED`; `cancel` → `CANCELLED`; `expire` → `EXPIRED`; `refund`/`partial_refund` → `REFUNDED`.

---

## 4.5 `POST /api/v1/webhooks/duitku`
Menerima callback Duitku.

**Headers**
```
Content-Type: application/x-www-form-urlencoded
```

**Request Body (form)**
```
merchantCode=DS12345
&amount=1528470
&merchantOrderId=ORD-20261125-8F3K2A-1
&productDetail=VPS-2 Tahunan
&additionalParam=
&paymentCode=BC
&resultCode=00
&merchantUserId=usr_123
&reference=D1234ABCD5678
&signature=0f3a...32hex...
&publisherOrderId=MGUHWKJKJ4I5K9B
&spUserHash=
&settlementDate=2026-11-26
&issuerCode=014
```

**Verifikasi:** `MD5(merchantCode + amount + merchantOrderId + API_KEY) == signature` (constant-time). Bila akun memakai varian SHA-256, gunakan algoritma sesuai dokumentasi akun (dikonfigurasi `DUITKU_CALLBACK_HASH=md5|sha256`).

**Response 200**
```json
{ "received": true, "result": "PROCESSED" }
```

**Response 400** `{ "error": { "code": "VALIDATION_ERROR", "message": "Parameter tidak lengkap." } }`
**Response 401/403** `{ "error": { "code": "INVALID_SIGNATURE", "message": "Signature tidak valid." } }`
**Response 500** `{ "error": { "code": "INTERNAL_ERROR", "message": "Gagal memproses callback." } }`

**Pemetaan status Duitku:** `resultCode=00` → `PAID`; `resultCode=01` → `FAILED`. Status `expired`/`cancel` ditentukan lewat *transactionStatus check* oleh reconciler (`statusCode 02` = batal).

> **Validasi lanjutan (kedua webhook):** `order_id` dikenal → `provider` cocok → `amount` = `transactions.amount` → transisi sah. Pelanggaran nominal ⇒ `AMOUNT_MISMATCH`, tetap balas 200 agar tidak di-*retry* tanpa akhir, dan picu alert.

---

## 4.6 `GET /api/v1/transactions/:order_id/status`
Cek status *real-time* (polling fallback). Respons ringan dan dapat di-*cache* ≤ 1 detik.

**Headers**
```
Authorization: Bearer <jwt>       atau   X-Guest-Token: <token>   atau   ?token=<signed_token>
If-None-Match: "v12"              (opsional, 304 jika tidak berubah)
```

**Path:** `order_id` = `orders.code`. **Query opsional:** `refresh=true` (memicu *manual gateway check*, rate-limit 1x/10 detik).

**Response 200**
```json
{
  "order_id": "ORD-20261125-8F3K2A",
  "status": "PAID",
  "transaction": {
    "provider": "midtrans",
    "method": "VA_BCA",
    "amount": 1528470,
    "status": "PAID",
    "paid_at": "2026-11-25T08:20:11Z",
    "expires_at": "2026-11-26T08:16:02Z"
  },
  "provisioning": { "status": "RUNNING", "step": "INSTALLING_OS", "progress_pct": 60, "eta_seconds": 40 },
  "server": null,
  "invoice_url": "/api/v1/orders/ORD-20261125-8F3K2A/invoice.pdf",
  "next_action": "REDIRECT_PROVISIONING",
  "server_time": "2026-11-25T08:20:13Z",
  "version": 12
}
```

Saat `ACTIVE`: `"server": { "hostname": "web-01", "ip_address": "103.x.x.x", "os": "ubuntu-24.04", "region": "jakarta", "dashboard_url": "https://panel.example.com/servers/srv_123" }` (kredensial **tidak** disertakan).

`next_action` ∈ `WAIT_PAYMENT` | `REDIRECT_PROVISIONING` | `SHOW_ACTIVE` | `RETRY_PAYMENT` | `CONTACT_SUPPORT`.

**Response 304** — tanpa body.

**Response 400** `{ "error": { "code": "VALIDATION_ERROR", "message": "Format order_id tidak valid." } }`
**Response 401** `{ "error": { "code": "UNAUTHENTICATED", "message": "Token tidak valid." } }`
**Response 404** `{ "error": { "code": "NOT_FOUND", "message": "Pesanan tidak ditemukan." } }` (juga untuk order milik orang lain, mencegah enumerasi)
**Response 429** `{ "error": { "code": "RATE_LIMITED", "message": "Terlalu sering memeriksa status.", "retry_after": 5 } }`
**Response 500** `{ "error": { "code": "INTERNAL_ERROR", "message": "Gagal mengambil status." } }`

---

## 4.7 Endpoint Pendukung

### `GET /api/v1/transactions/:order_id/stream` (SSE)
```
Accept: text/event-stream
```
```
event: status
id: 12
data: {"order_id":"ORD-20261125-8F3K2A","status":"PAID","version":12,"next_action":"REDIRECT_PROVISIONING"}

event: heartbeat
data: {"t":"2026-11-25T08:20:30Z"}
```
- Kirim snapshot awal saat koneksi dibuka, heartbeat tiap 20 detik, dukung `Last-Event-ID` untuk *resume*.
- Tutup stream setelah status terminal (`ACTIVE`, `EXPIRED`, `FAILED`, `CANCELLED`, `REFUNDED`).

### `POST /api/v1/transactions/:order_id/cancel`
Body: `{ "reason": "USER_CHANGED_MIND" }`. 200 `{ "order_id": "...", "status": "CANCELLED" }`. 409 `ORDER_STATE_CONFLICT` bila sudah `PAID` (arahkan ke dukungan).

### `POST /api/v1/transactions/:order_id/change-method`
Body: `{ "payment_method": "QRIS" }`, `Idempotency-Key` wajib. Membatalkan transaksi aktif (best-effort), membuat transaksi `attempt+1` pada order yang sama. Respons sama seperti `create-transaction`.

### `GET /api/v1/orders/:order_id/invoice.pdf`
`Content-Type: application/pdf`. 200 (PDF), 404, 409 bila order belum dapat ditagih. Status belum bayar → PDF berlabel "BELUM DIBAYAR".

### `POST /api/v1/checkout/promo/validate` (opsional, ringan)
Body `{ "promo_code": "HEMAT10", "plan_code": "VPS-2", "billing_cycle": "ANNUALLY" }` → `{ "valid": true, "discount_preview": 153000, "message": null }`.

### Admin (butuh role `admin`)
- `GET /api/v1/admin/settings/payment` → `{ "active_gateway": "midtrans", "failover_enabled": false }`
- `PUT /api/v1/admin/settings/payment` body `{ "active_gateway": "duitku" }` → dicatat di `app_settings` + audit log.
- `POST /api/v1/admin/transactions/:order_id/sync` → memicu sinkronisasi status ke gateway.
- `POST /api/v1/admin/payment-logs/:id/replay` → memproses ulang webhook tersimpan (idempoten).

---

# 5. Frontend Implementation Notes

## 5.1 Struktur State (contoh)
```ts
type CheckoutState = {
  step: 1 | 2 | 3 | 4;
  config: { planCode: string; cycle: 'MONTHLY'|'QUARTERLY'|'ANNUALLY'; osCode: string; regionCode: string; hostname: string; promoCode?: string };
  customer: { name: string; email: string; phone?: string };
  paymentMethod?: PaymentMethodCode;
  price?: PriceBreakdown;            // dari /calculate, bukan dihitung klien
  idempotencyKey: string;            // dibuat sekali per "niat bayar", dipakai ulang saat retry
  tx?: { orderId: string; status: Status; expiresAt: string; serverOffsetMs: number; payment: PaymentInstruction };
};
```

## 5.2 Perilaku Penting
- **Debounce** `calculate` 250 ms, batalkan request usang (`AbortController`) agar tidak terjadi *stale total*.
- **Idempotency-Key** dibuat saat pengguna menekan "Bayar Sekarang" pertama kali dan dipertahankan untuk retry yang sama. Diganti hanya jika input pembayaran berubah.
- **Countdown:** `remaining = expires_at - (Date.now() + serverOffsetMs)`, di mana `serverOffsetMs = server_time - Date.now()` saat respons diterima.
- **Realtime:** `EventSource` → fallback polling (`GET /status`, interval 3 detik, backoff hingga 15 detik, hentikan di status terminal). Hentikan polling saat tab tidak terlihat (Page Visibility API) dan lakukan *refresh* sekali saat tab aktif kembali.
- **Redirect setelah `PAID`:** tunggu animasi 1,5 detik, lalu `router.replace('/checkout/provisioning/:order_id')`.
- **Midtrans Snap (opsional):** bila `snap_token` ada, panggil `window.snap.pay(token, { onSuccess, onPending, onError, onClose })`. Callback ini **hanya untuk UX**; status resmi tetap dari backend (webhook).
- **Duitku POP (opsional):** bila `payment_url`/`reference` ada, buka `checkout.pay(reference, {...})` atau redirect. Sama seperti Snap, hanya UX.
- **Returning user:** membuka `/checkout/status/:order_id` langsung mengambil status terkini dan melanjutkan tampilan yang sesuai (instruksi, sukses, atau provisioning).

## 5.3 Daftar Periksa QA Akhir
- [ ] Harga `calculate` = harga di invoice = nominal di gateway (integer IDR, sampai ke digit terakhir).
- [ ] Klik ganda "Bayar" menghasilkan satu transaksi.
- [ ] Menutup tab lalu membayar: VPS tetap aktif dan email terkirim.
- [ ] Webhook duplikat/palsu/nominal beda/tidak berurutan teruji.
- [ ] Dark mode, `prefers-reduced-motion`, keyboard-only, dan screen reader (NVDA/VoiceOver) lulus.
- [ ] Layout 360 px tanpa *horizontal scroll*, target sentuh ≥ 44 px.
- [ ] Toggle gateway tidak mengganggu transaksi berjalan.
- [ ] LCP < 2,5 detik pada throttling 4G.

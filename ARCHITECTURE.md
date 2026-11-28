# ARCHITECTURE — Checkout & Payment Integration (Midtrans + Duitku)

| Atribut | Nilai |
|---|---|
| Versi | 1.0.0 |
| Dokumen terkait | `PRD.md`, `SYSTEM_DESIGN.md` |
| Pendekatan | Modular monolith + worker asinkron (siap dipecah menjadi service) |
| Stack referensi | Next.js (React, TypeScript) · NestJS/Fastify (TypeScript) · PostgreSQL 15+ · Redis 7 · BullMQ · Docker |

> Stack hanya referensi. Pola (Strategy/Adapter, idempotency, row locking, outbox) bersifat *language-agnostic* dan dapat diterjemahkan ke Go, Laravel, atau Django.

---

## 1. Prinsip Desain

1. **Server adalah sumber kebenaran.** Harga, status, dan kedaluwarsa selalu ditentukan backend. UI hanya merender.
2. **Webhook adalah satu-satunya sumber kebenaran pembayaran sukses**, dilengkapi *reconciliation* ke API status gateway sebagai jaring pengaman.
3. **Idempotent di setiap batas.** Pembuatan transaksi, webhook, dan provisioning dapat dijalankan ulang tanpa efek ganda.
4. **Gateway terisolasi di balik satu interface.** Domain tidak mengenal Midtrans/Duitku.
5. **Respons webhook cepat.** Verifikasi dan simpan, lalu proses berat lewat antrean.
6. **Uang = integer.** Tidak ada *floating point*.
7. **Setiap perubahan status tercatat** (audit trail) dan hanya lewat *state machine* terpusat.

---

## 2. High-Level Architecture

```mermaid
flowchart TB
    subgraph Client["Client Layer"]
        FE["Frontend Checkout - Next.js"]
        SDK["Gateway JS SDK - Snap / Duitku POP"]
    end

    subgraph Backend["Backend API - Modular Monolith"]
        GW["API Gateway / Reverse Proxy - Rate Limit, TLS"]
        CAPI["Checkout API - calculate, create-transaction, status"]
        PRICE["Pricing Engine - harga, voucher, PPN"]
        ORD["Order Service - state machine"]
        PAY["Payment Service"]
        FACT["PaymentGatewayFactory"]
        subgraph Adapters["Payment Gateway Adapters"]
            MA["MidtransAdapter"]
            DA["DuitkuAdapter"]
        end
        WH["Webhook Controller - verify and persist"]
        SSE["Realtime Gateway - SSE / WebSocket"]
    end

    subgraph Async["Async Workers"]
        Q[("Redis - BullMQ Queues")]
        WW["Webhook Worker"]
        RW["Reconciliation Worker - cron 5 menit"]
        EW["Expiry Worker"]
        PW["Provisioning Worker"]
        NW["Notification / Invoice Worker"]
    end

    subgraph Data["Data Layer"]
        PG[("PostgreSQL")]
        RD[("Redis - cache, pubsub, locks")]
    end

    subgraph External["External Systems"]
        MID["Midtrans API"]
        DUI["Duitku API"]
        PROV["VPS Provisioning Engine - Hypervisor / Panel API"]
        MAIL["Email / WhatsApp Provider"]
    end

    FE -->|HTTPS REST| GW
    FE -.->|SSE status| SSE
    FE --> SDK
    GW --> CAPI
    CAPI --> PRICE
    CAPI --> ORD
    CAPI --> PAY
    PAY --> FACT
    FACT --> MA
    FACT --> DA
    MA -->|Snap / Core API| MID
    DA -->|POP / V2 API| DUI
    MID -->|HTTP Notification| WH
    DUI -->|HTTP Callback| WH
    WH -->|enqueue| Q
    Q --> WW
    WW --> ORD
    ORD --> PG
    ORD -->|outbox event| Q
    Q --> PW
    PW -->|POST /servers idempotent| PROV
    PW --> ORD
    Q --> NW
    NW --> MAIL
    RW -->|query status| MA
    RW -->|query status| DA
    RW --> ORD
    EW --> ORD
    ORD -->|publish status| RD
    RD --> SSE
    PRICE --> PG
    PAY --> PG
```

### 2.1 Tanggung Jawab Komponen

| Komponen | Tanggung jawab | Catatan |
|---|---|---|
| **Frontend Checkout** | Wizard 3 langkah, kalkulasi tampilan, SSE client, countdown. | Tidak menyimpan secret. |
| **Checkout API** | Validasi input, orkestrasi `calculate` dan `create-transaction`. | Memakai `Idempotency-Key`. |
| **Pricing Engine** | Fungsi murni `calculate(input) → PriceBreakdown`, validasi voucher. | Mudah diuji unit. Dipakai ulang oleh `create-transaction`. |
| **Order Service** | Pemilik *state machine* (satu-satunya pintu mengubah status), locking, outbox. | Lihat `SYSTEM_DESIGN.md` §4. |
| **Payment Service** | Memilih adapter, memanggil `createCharge`, menyimpan hasil. | Gateway dipilih per transaksi. |
| **Adapters** | Menerjemahkan model domain ↔ API gateway. | Satu file per gateway. |
| **Webhook Controller** | Terima mentah, verifikasi signature, simpan `payment_logs`, enqueue, balas 200. | Tidak ada logika bisnis berat. |
| **Webhook Worker** | Normalisasi event, validasi nominal, terapkan transisi status. | Retry dengan backoff. |
| **Reconciliation Worker** | Cek status gateway untuk transaksi `WAITING_PAYMENT`. | Menutup celah webhook hilang. |
| **Expiry Worker** | Menandai `EXPIRED` setelah `expires_at + grace`. | Grace 2–5 menit (menghindari *race* dengan webhook). |
| **Provisioning Worker** | Memanggil engine provisioning secara idempoten. | Retry, `PROVISION_FAILED` bila habis. |
| **Realtime Gateway** | Mendorong perubahan status via SSE dari Redis Pub/Sub. | Fallback polling. |

---

## 3. Sequence Diagram End-to-End

### 3.1 Happy Path (Bayar sukses hingga Provisioning)

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant FE as Frontend
    participant API as Checkout API
    participant PS as Payment Service
    participant AD as Gateway Adapter
    participant PG as Midtrans / Duitku
    participant DB as PostgreSQL
    participant WH as Webhook Controller
    participant Q as Queue
    participant WK as Webhook Worker
    participant OS as Order Service
    participant PV as Provisioning Engine
    participant RT as SSE Gateway

    U->>FE: Klik Bayar Sekarang
    FE->>API: POST /checkout/create-transaction + Idempotency-Key
    API->>DB: Cek Idempotency-Key
    API->>API: Hitung ulang harga, validasi stok dan voucher
    API->>DB: BEGIN - INSERT order + transaction PENDING, reserve voucher dan stok
    API->>PS: createTransaction(order, method)
    PS->>AD: createCharge(request)
    AD->>PG: POST create invoice / charge
    PG-->>AD: reference, VA / QR / paymentUrl, expiry
    AD-->>PS: Normalized PaymentInstruction
    PS->>DB: UPDATE transaction WAITING_PAYMENT + instruksi, COMMIT
    API-->>FE: 200 order_id, instruksi, expires_at
    FE->>RT: Subscribe SSE /transactions/:order_id/stream
    FE-->>U: Tampilkan VA / QRIS + countdown

    U->>PG: Bayar via m-banking / e-wallet
    PG->>WH: POST webhook notification
    WH->>WH: Verifikasi signature, constant-time compare
    WH->>DB: INSERT payment_logs, unique event_key
    WH->>Q: Enqueue process_webhook
    WH-->>PG: 200 OK

    Q->>WK: process_webhook
    WK->>DB: BEGIN, SELECT transaction FOR UPDATE
    WK->>WK: Validasi gross_amount dan state guard
    WK->>OS: transition WAITING_PAYMENT to PAID
    OS->>DB: UPDATE status PAID, consume voucher, INSERT outbox event, COMMIT
    OS->>RT: Publish status PAID
    RT-->>FE: SSE event PAID
    FE-->>U: Animasi sukses, redirect ke Provisioning

    OS->>Q: Enqueue provision_vps
    Q->>PV: POST /servers + external_ref = order_id
    PV-->>Q: 202 Accepted atau 200 Created
    PV->>OS: Callback atau poll: server ready
    OS->>DB: UPDATE PROVISIONING to ACTIVE
    OS->>RT: Publish status ACTIVE
    RT-->>FE: SSE event ACTIVE, tampilkan akses
```

### 3.2 Jalur Alternatif (Webhook Hilang, Duplikat, Expired)

```mermaid
sequenceDiagram
    autonumber
    participant PG as Gateway
    participant WH as Webhook Controller
    participant DB as PostgreSQL
    participant RW as Reconciliation Worker
    participant AD as Adapter
    participant OS as Order Service

    Note over PG,WH: Skenario A - Webhook duplikat
    PG->>WH: settlement (kiriman ke-1)
    WH->>DB: INSERT payment_logs OK, diproses
    PG->>WH: settlement (kiriman ke-2)
    WH->>DB: INSERT payment_logs konflik event_key
    WH-->>PG: 200 OK, ditandai DUPLICATE, tanpa efek samping

    Note over PG,OS: Skenario B - Webhook hilang
    RW->>DB: SELECT WAITING_PAYMENT mendekati atau lewat expires_at
    RW->>AD: getStatus(order_id)
    AD->>PG: GET status / transactionStatus
    PG-->>AD: settlement
    AD-->>RW: Normalized PAID
    RW->>OS: transition WAITING_PAYMENT to PAID, sumber RECONCILIATION
    OS->>DB: UPDATE, idempotent via state guard

    Note over PG,OS: Skenario C - Kedaluwarsa
    PG->>WH: expire
    WH->>OS: transition WAITING_PAYMENT to EXPIRED
    OS->>DB: Release voucher dan stok reservation
```

---

## 4. Payment Gateway Strategy Pattern

### 4.1 Tujuan
Menyembunyikan perbedaan Midtrans dan Duitku (endpoint, signature, field, kode status, kode metode) di balik satu kontrak. Menambah gateway baru (misal Xendit) = menulis satu adapter + mendaftarkannya di *registry*, **tanpa menyentuh kode domain**.

### 4.2 Struktur Direktori

```
src/
 ├─ modules/
 │   ├─ checkout/            # controller, DTO
 │   ├─ pricing/             # PricingEngine, PromoService
 │   ├─ orders/              # OrderService, StateMachine, OutboxRepo
 │   ├─ payments/
 │   │   ├─ payment.service.ts
 │   │   ├─ payment-gateway.interface.ts
 │   │   ├─ payment-gateway.factory.ts
 │   │   ├─ payment-method.catalog.ts      # mapping metode internal ↔ kode gateway
 │   │   ├─ gateways/
 │   │   │   ├─ midtrans/
 │   │   │   │   ├─ midtrans.adapter.ts
 │   │   │   │   ├─ midtrans.signature.ts
 │   │   │   │   └─ midtrans.mapper.ts
 │   │   │   └─ duitku/
 │   │   │       ├─ duitku.adapter.ts
 │   │   │       ├─ duitku.signature.ts
 │   │   │       └─ duitku.mapper.ts
 │   ├─ webhooks/            # controller, WebhookProcessor
 │   ├─ provisioning/
 │   └─ realtime/            # SSE
 └─ workers/                 # reconcile, expiry, provisioning, notification
```

### 4.3 Kontrak Domain (TypeScript)

```ts
// payment-gateway.interface.ts
export type ProviderCode = 'midtrans' | 'duitku';

export type PaymentMethodCode =
  | 'QRIS'
  | 'VA_BCA' | 'VA_MANDIRI' | 'VA_BNI' | 'VA_BRI' | 'VA_PERMATA'
  | 'EWALLET_GOPAY' | 'EWALLET_OVO' | 'EWALLET_DANA' | 'EWALLET_SHOPEEPAY'
  | 'CREDIT_CARD';

export type NormalizedStatus =
  | 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'CANCELLED' | 'REFUNDED';

export interface CreateChargeInput {
  orderId: string;              // merchant order id (unik, stabil per transaksi)
  amount: number;               // IDR integer
  method: PaymentMethodCode;
  customer: { name: string; email: string; phone?: string };
  items: { id: string; name: string; price: number; qty: number }[];
  expiresAt: Date;              // absolut, dihitung server
  callbackUrl: string;          // webhook URL
  returnUrl: string;            // redirect setelah bayar (UX saja, bukan bukti bayar)
}

export interface PaymentInstruction {
  providerRef: string;          // transaction_id (Midtrans) / reference (Duitku)
  type: 'VA' | 'QR' | 'REDIRECT' | 'DEEPLINK' | 'CARD_POPUP';
  vaNumber?: string;
  bankCode?: string;
  qrString?: string;            // payload QRIS (render ke QR di klien)
  qrImageUrl?: string;
  paymentUrl?: string;
  deeplinkUrl?: string;
  snapToken?: string;           // Midtrans Snap token
  expiresAt: Date;
  adminFee?: number;
  raw: unknown;                 // disimpan ke payment_logs (redacted)
}

export interface NormalizedWebhookEvent {
  provider: ProviderCode;
  orderId: string;
  providerRef?: string;
  status: NormalizedStatus;
  amount: number;
  paymentMethod?: string;
  eventKey: string;             // kunci idempotency: unik per (provider, event)
  occurredAt?: Date;
  rawStatus: string;
  raw: unknown;
}

export interface PaymentGatewayInterface {
  readonly code: ProviderCode;

  /** Metode yang didukung + batas nominal (untuk filter UI) */
  getSupportedMethods(amount: number): Promise<SupportedMethod[]>;

  /** Buat transaksi di gateway, hasil dinormalisasi */
  createCharge(input: CreateChargeInput): Promise<PaymentInstruction>;

  /** Ambil status terkini dari gateway (reconciliation, manual check) */
  getStatus(orderId: string): Promise<{ status: NormalizedStatus; amount: number; raw: unknown }>;

  /** Batalkan / expire transaksi di gateway (jika didukung) */
  cancel(orderId: string): Promise<void>;

  /** Verifikasi signature dari request mentah, constant-time, tanpa melempar bocoran detail */
  verifyWebhook(rawBody: Buffer, headers: Record<string, string>): boolean;

  /** Ubah payload mentah menjadi event domain */
  parseWebhook(rawBody: Buffer, headers: Record<string, string>): NormalizedWebhookEvent;

  /** Respons yang diharapkan gateway saat sukses */
  webhookAckResponse(): { status: number; body: unknown };
}
```

### 4.4 Factory & Pemilihan Gateway

```ts
// payment-gateway.factory.ts
@Injectable()
export class PaymentGatewayFactory {
  private readonly registry = new Map<ProviderCode, PaymentGatewayInterface>();

  constructor(
    midtrans: MidtransAdapter,
    duitku: DuitkuAdapter,
    private readonly settings: SettingsService,
  ) {
    [midtrans, duitku].forEach((g) => this.registry.set(g.code, g));
  }

  /** Gateway aktif untuk transaksi BARU (admin toggle > env default) */
  async getActive(): Promise<PaymentGatewayInterface> {
    const code = (await this.settings.get('payment.active_gateway')) ?? process.env.PAYMENT_DEFAULT_GATEWAY;
    return this.get(code as ProviderCode);
  }

  /** Gateway tertentu: wajib untuk webhook, status, dan cancel transaksi yang sudah ada */
  get(code: ProviderCode): PaymentGatewayInterface {
    const gw = this.registry.get(code);
    if (!gw) throw new Error(`Unknown payment provider: ${code}`);
    return gw;
  }
}
```

**Aturan penting:**
- Transaksi baru → `factory.getActive()`. Provider **dikunci ke baris `transactions.provider`**.
- Operasi lanjutan (status, cancel, webhook) → `factory.get(transaction.provider)`.
- Endpoint webhook untuk kedua gateway **selalu aktif**, apa pun toggle-nya.
- Opsional *failover*: jika `createCharge` gagal karena timeout/5xx, ulangi ke gateway cadangan (flag `payment.failover_enabled`). Order tetap sama, transaksi baru dengan `attempt+1`.

### 4.5 Perbedaan yang Dienkapsulasi Adapter

| Aspek | Midtrans | Duitku |
|---|---|---|
| Mode | Snap (`POST /snap/v1/transactions` → token/redirect) atau Core API (`POST /v2/charge`) | POP (`POST /api/merchant/createInvoice` → `paymentUrl`/`reference`) atau V2 inquiry (`POST /webapi/api/merchant/v2/inquiry`) |
| Auth request | HTTP Basic: `base64(ServerKey + ":")` | Header `x-duitku-signature = SHA256(merchantCode + timestamp + apiKey)`, `x-duitku-timestamp`, `x-duitku-merchantcode` (POP). Inquiry V2: `signature = MD5(merchantCode + orderId + amount + apiKey)` |
| Order ID | `transaction_details.order_id` | `merchantOrderId` |
| Nominal | `gross_amount` (string, contoh `"1528470.00"` di notifikasi) | `paymentAmount` / `amount` (integer) |
| Signature webhook | `SHA512(order_id + status_code + gross_amount + ServerKey)` → field `signature_key` | `MD5(merchantCode + amount + merchantOrderId + apiKey)` → field `signature` (SHA-256 untuk endpoint yang mendukungnya, ikuti dokumentasi akun) |
| Format webhook | JSON | `application/x-www-form-urlencoded` |
| Status sukses | `transaction_status = settlement` (non-kartu) atau `capture` + `fraud_status = accept` (kartu) | `resultCode = "00"` |
| Status gagal/expire | `deny`, `cancel`, `expire`, `failure` | `resultCode = "01"` (gagal); expire dideteksi lewat status check |
| Cek status | `GET /v2/{order_id}/status` | `POST /webapi/api/merchant/transactionStatus` (`statusCode 00=sukses, 01=pending, 02=batal`) |
| Respons ack | HTTP 200 | HTTP 200 (body bebas, disarankan `OK`) |

> Kode metode Duitku (misal `BC`, `M2`, `I1`, `BR`, `BT`, `OV`, `DA`, `SP`, `SQ`, `VC`) dan batas nominal dapat berubah. **Ambil dinamis** lewat `getpaymentmethod` dan simpan di cache (TTL 10 menit). Jangan di-*hard-code* tanpa fallback. Pada Midtrans, metode yang tampil di Snap diatur lewat `enabled_payments`.

### 4.6 Pemetaan Status ke State Internal

| Normalized | Midtrans | Duitku | Transisi internal |
|---|---|---|---|
| `PENDING` | `pending` | `statusCode 01` | tetap `WAITING_PAYMENT` |
| `PAID` | `settlement`, `capture`+`accept` | `resultCode 00` / `statusCode 00` | `WAITING_PAYMENT → PAID` |
| `FAILED` | `deny`, `failure`, `capture`+`challenge/deny` (ditinjau) | `resultCode 01` | `→ FAILED` |
| `EXPIRED` | `expire` | deteksi `expires_at` + status check | `→ EXPIRED` |
| `CANCELLED` | `cancel` | `statusCode 02` | `→ CANCELLED` |
| `REFUNDED` | `refund`, `partial_refund` | Callback refund bila ada | `PAID/ACTIVE → REFUNDED` |

### 4.7 Contoh Adapter (ringkas)

```ts
// midtrans.signature.ts
import { createHash, timingSafeEqual } from 'crypto';

export function midtransSignature(orderId: string, statusCode: string, grossAmount: string, serverKey: string) {
  return createHash('sha512').update(orderId + statusCode + grossAmount + serverKey).digest('hex');
}
export function safeEqualHex(a: string, b: string) {
  const A = Buffer.from(a, 'hex'), B = Buffer.from(b, 'hex');
  return A.length === B.length && timingSafeEqual(A, B);
}
```

```ts
// midtrans.adapter.ts (cuplikan)
verifyWebhook(rawBody: Buffer): boolean {
  const p = JSON.parse(rawBody.toString('utf8'));
  const expected = midtransSignature(p.order_id, p.status_code, p.gross_amount, this.cfg.serverKey);
  return safeEqualHex(expected, String(p.signature_key ?? ''));
}

parseWebhook(rawBody: Buffer): NormalizedWebhookEvent {
  const p = JSON.parse(rawBody.toString('utf8'));
  return {
    provider: 'midtrans',
    orderId: p.order_id,
    providerRef: p.transaction_id,
    status: mapMidtransStatus(p.transaction_status, p.fraud_status),
    amount: Math.round(Number(p.gross_amount)),          // "1528470.00" → 1528470
    eventKey: `${p.transaction_id}:${p.transaction_status}:${p.status_code}`,
    rawStatus: p.transaction_status,
    paymentMethod: p.payment_type,
    raw: p,
  };
}
```

```ts
// duitku.adapter.ts (cuplikan)
verifyWebhook(rawBody: Buffer): boolean {
  const p = Object.fromEntries(new URLSearchParams(rawBody.toString('utf8')));
  const expected = createHash('md5')
    .update(`${p.merchantCode}${p.amount}${p.merchantOrderId}${this.cfg.apiKey}`)
    .digest('hex');
  return safeEqualHex(expected, String(p.signature ?? ''));
}

parseWebhook(rawBody: Buffer): NormalizedWebhookEvent {
  const p = Object.fromEntries(new URLSearchParams(rawBody.toString('utf8')));
  return {
    provider: 'duitku',
    orderId: p.merchantOrderId,
    providerRef: p.reference,
    status: p.resultCode === '00' ? 'PAID' : 'FAILED',
    amount: parseInt(p.amount, 10),
    eventKey: `${p.reference}:${p.resultCode}`,
    rawStatus: p.resultCode,
    paymentMethod: p.paymentCode,
    raw: p,
  };
}
```

> **Penting:** verifikasi signature dilakukan terhadap **raw body** yang belum diubah. Aktifkan *raw body parser* khusus route webhook. Pada Duitku, URL-encoded body perlu di-*parse* tanpa normalisasi nilai `amount`.

### 4.7.1 Pola *Mid-flight Webhook Router*

```ts
// webhooks.controller.ts
@Post('webhooks/:provider')
@HttpCode(200)
async handle(@Param('provider') provider: ProviderCode, @Req() req: RawBodyRequest) {
  const gw = this.factory.get(provider);                       // 404 jika provider tidak dikenal
  const valid = gw.verifyWebhook(req.rawBody, req.headers);
  const event = valid ? gw.parseWebhook(req.rawBody, req.headers) : null;

  await this.logs.insert({                                      // selalu dicatat (audit)
    provider, orderId: event?.orderId, eventKey: event?.eventKey,
    signatureValid: valid, payload: redact(req.rawBody), sourceIp: req.ip,
  });
  if (!valid) throw new UnauthorizedException();                // 401, tanpa detail

  await this.queue.add('process_webhook', { logId }, { jobId: `${provider}:${event.eventKey}` }); // dedupe di level queue
  return gw.webhookAckResponse();
}
```

---

## 5. Security & Reliability Architecture

### 5.1 Validasi Signature
| Gateway | Algoritma | Input | Perbandingan |
|---|---|---|---|
| Midtrans | SHA-512 | `order_id + status_code + gross_amount + ServerKey` | `timingSafeEqual` |
| Duitku | MD5 (callback) / SHA-256 (header request POP) | `merchantCode + amount + merchantOrderId + apiKey` | `timingSafeEqual` |

Lapisan tambahan (**defense in depth**) — signature saja belum cukup:
1. **Cocokkan `order_id` ke database**, tolak jika tidak dikenal.
2. **Cocokkan nominal** webhook dengan `transactions.amount`.
3. **Cocokkan `provider`** webhook dengan `transactions.provider`.
4. **Verifikasi balik ke API gateway** (*server-to-server status check*) untuk event `PAID` bernilai besar (opsional, `payment.verify_paid_via_api = true`) — menutup risiko pemalsuan jika kunci bocor.

### 5.2 IP Whitelisting
- Terapkan *allowlist* IP sumber webhook di tingkat WAF/Nginx **bila gateway mempublikasikan rentang IP**, dan simpan di konfigurasi yang mudah diperbarui (`WEBHOOK_ALLOWLIST_MIDTRANS`, `WEBHOOK_ALLOWLIST_DUITKU`).
- Perlakukan IP allowlist sebagai lapisan tambahan, **bukan pengganti signature** (IP gateway dapat berubah). Selalu ambil IP dari header proxy tepercaya (`X-Forwarded-For` hanya dari proxy yang dikenal).
- Daftarkan URL webhook secara eksplisit di dashboard gateway: `https://api.example.com/api/v1/webhooks/midtrans` dan `/duitku`.

### 5.3 Idempotency

| Lapisan | Mekanisme |
|---|---|
| **Create transaction** | Header `Idempotency-Key` (UUID dari klien). Tabel `idempotency_keys(key, scope, request_hash, response, expires_at)`. Key sama + hash sama → kembalikan respons tersimpan. Key sama + hash beda → 422. |
| **Order ID ke gateway** | `merchantOrderId = order.code + '-' + attempt` stabil, sehingga retry tidak membuat transaksi ganda di gateway (gateway menolak order_id duplikat). |
| **Webhook** | `UNIQUE (provider, event_key)` pada `payment_logs` + `jobId` unik di BullMQ. |
| **State transition** | *State guard*: `UPDATE ... SET status='PAID' WHERE id=? AND status='WAITING_PAYMENT'` — jika 0 baris terpengaruh, event dianggap sudah diproses. |
| **Provisioning** | `provisioning_jobs.order_id UNIQUE` + `external_ref = order.code` ke engine provisioning. Engine harus menolak duplikat atau mengembalikan server yang sama. |

### 5.4 Pencegahan Race Condition (Row Locking)
Skenario nyata: webhook `settlement` dan *reconciler* tiba bersamaan, atau pengguna klik "Batalkan" saat webhook masuk.

```sql
BEGIN;
  -- Kunci baris transaksi. Proses lain menunggu atau skip.
  SELECT id, status, amount, provider
    FROM transactions
   WHERE order_code = $1
   FOR UPDATE;

  -- Re-validasi status dalam kunci
  -- Terapkan transisi hanya jika valid (lihat state machine)
  UPDATE transactions SET status = 'PAID', paid_at = now()
   WHERE id = $2 AND status = 'WAITING_PAYMENT';

  UPDATE orders SET status = 'PAID' WHERE id = $3 AND status IN ('WAITING_PAYMENT');
  INSERT INTO outbox_events (aggregate_id, type, payload) VALUES ($3, 'order.paid', '{}');
COMMIT;
```

- **Reconciler** memakai `FOR UPDATE SKIP LOCKED` agar beberapa *worker* tidak berebut baris yang sama.
- **Kuota voucher:** `UPDATE promo_codes SET used_count = used_count + 1 WHERE id=? AND (usage_limit IS NULL OR used_count < usage_limit)`; cek `rowCount`.
- **Stok:** reservasi atomik serupa (`UPDATE inventory SET reserved = reserved + 1 WHERE available > reserved`).
- **Advisory lock** per `order_code` (`pg_advisory_xact_lock(hashtext(order_code))`) bila perlu serialisasi lintas tabel.
- Isolasi default `READ COMMITTED` cukup karena kombinasi `FOR UPDATE` + *state guard*.

### 5.5 Transactional Outbox
Untuk menjamin "status tersimpan ⇒ provisioning pasti dipicu" tanpa 2-phase commit:
1. Dalam transaksi DB yang sama dengan perubahan ke `PAID`, tulis baris `outbox_events`.
2. *Outbox relay* (worker) membaca baris belum terkirim (`FOR UPDATE SKIP LOCKED`) dan mem-*publish* ke BullMQ, lalu menandai `dispatched_at`.
3. Konsumen idempoten (lihat §5.3), sehingga pengiriman *at-least-once* aman.

### 5.6 Retry Mechanism

| Operasi | Kebijakan |
|---|---|
| Panggilan `createCharge` (sinkron) | Timeout 8 detik, maks 2 retry untuk 5xx/timeout (jitter 300–800 ms). Tidak retry untuk 4xx. |
| `process_webhook` | BullMQ: 8 percobaan, *exponential backoff* (2 detik → ~4 menit), lalu *dead-letter queue* + alert. |
| `provision_vps` | 5 percobaan, backoff 10 detik → 10 menit. Gagal akhir → `PROVISION_FAILED` + alert on-call. |
| Reconciliation | Cron 5 menit; transaksi `WAITING_PAYMENT` dengan `expires_at` dalam 10 menit ke depan dicek tiap menit. Setelah `expires_at + 24 jam`, dicek terakhir untuk *late payment*. |
| Notifikasi email | 5 percobaan, DLQ. |

**Circuit breaker** per gateway (misal 5 kegagalan beruntun dalam 30 detik → *open* 60 detik) agar tidak membebani gateway yang sedang bermasalah dan memicu *failover*.

### 5.7 Kontrol Keamanan Lain
- **Secrets:** simpan di secret manager (Vault/AWS Secrets Manager/Doppler). Rotasi berkala. `NODE_ENV=production` memaksa endpoint produksi gateway.
- **Input validation:** skema (Zod/class-validator), batas ukuran body (webhook ≤ 64 KB).
- **Anti-tamper harga:** klien tidak pernah mengirim harga. Backend menghitung ulang.
- **Token status guest:** `GET /transactions/:order_id/status` untuk guest memakai `?token=` (HMAC dari `order_id` + secret, TTL 7 hari).
- **PII & log:** redaksi email/telepon pada log, enkripsi kolom sensitif bila perlu, retensi `payment_logs` 18–24 bulan.
- **CORS:** *allowlist* origin frontend. **CSP:** izinkan hanya domain SDK gateway (`app.midtrans.com`, `app.sandbox.midtrans.com`, domain POP Duitku).
- **Dependency & image scanning** di CI.

### 5.8 Observabilitas & Operasional
- **Tracing:** `correlation_id` dari frontend → API → worker → log gateway (OpenTelemetry).
- **Dashboard:** payment funnel, webhook lag, error per provider, antrean, rekonsiliasi.
- **Alert kritis:** signature gagal beruntun, `AMOUNT_MISMATCH`, DLQ tidak kosong, `PROVISION_FAILED`, `WAITING_PAYMENT` tertahan > 30 menit setelah `expires_at`.
- **Runbook:** langkah replay webhook, rekonsiliasi manual, dan refund.

### 5.9 Skalabilitas
- API stateless (horizontal scaling di balik load balancer). SSE memakai Redis Pub/Sub sehingga instance mana pun dapat melayani koneksi.
- Worker dapat diskalakan per antrean (`webhook`, `provision`, `notify`) secara independen.
- PostgreSQL: indeks sesuai `SYSTEM_DESIGN.md`, PgBouncer untuk *connection pooling*, partisi `payment_logs` per bulan bila volume tinggi.
- Cache katalog paket/harga (Redis, TTL 60 detik) dan daftar metode bayar gateway (TTL 10 menit).

---

## 6. Konfigurasi Environment

```bash
# --- App ---
NODE_ENV=production
APP_BASE_URL=https://app.example.com
API_BASE_URL=https://api.example.com

# --- Gateway selection ---
PAYMENT_DEFAULT_GATEWAY=midtrans        # midtrans | duitku (override oleh admin toggle di DB)
PAYMENT_FAILOVER_ENABLED=false
PAYMENT_EXPIRY_MINUTES_VA=1440          # 24 jam
PAYMENT_EXPIRY_MINUTES_QRIS=30
PAYMENT_EXPIRY_MINUTES_EWALLET=15
PPN_RATE=0.11

# --- Midtrans ---
MIDTRANS_ENV=production                 # sandbox | production
MIDTRANS_MERCHANT_ID=
MIDTRANS_CLIENT_KEY=
MIDTRANS_SERVER_KEY=
MIDTRANS_MODE=snap                      # snap | core

# --- Duitku ---
DUITKU_ENV=production                   # sandbox | production
DUITKU_MERCHANT_CODE=
DUITKU_API_KEY=
DUITKU_MODE=pop                         # pop | v2

# --- Infra ---
DATABASE_URL=postgres://...
REDIS_URL=redis://...
WEBHOOK_ALLOWLIST_MIDTRANS=             # CIDR dipisah koma (opsional)
WEBHOOK_ALLOWLIST_DUITKU=
PROVISIONING_API_URL=
PROVISIONING_API_TOKEN=
```

---

## 7. Deployment Topology

```mermaid
flowchart LR
    CDN["CDN + WAF"] --> LB["Load Balancer"]
    LB --> A1["API Pod 1"]
    LB --> A2["API Pod 2"]
    LB --> A3["API Pod N"]
    A1 --> PGB["PgBouncer"]
    A2 --> PGB
    A3 --> PGB
    PGB --> PGP[("PostgreSQL Primary")]
    PGP --> PGR[("Read Replica")]
    A1 --> R[("Redis")]
    A2 --> R
    A3 --> R
    R --> W1["Worker: webhook"]
    R --> W2["Worker: provisioning"]
    R --> W3["Worker: reconcile, expiry, notify"]
    W2 --> PV["Provisioning Engine"]
    A1 -. egress .-> GWS["Midtrans / Duitku"]
    GWS -. webhook .-> CDN
```

- **Lingkungan:** `local` (docker-compose + sandbox gateway) → `staging` (sandbox) → `production`.
- **Webhook di lokal/staging:** gunakan tunnel (ngrok/cloudflared) dan daftarkan URL ke dashboard sandbox.
- **Zero-downtime deploy:** *rolling update*, worker melakukan *graceful shutdown* (menyelesaikan job aktif).

---

## 8. Strategi Pengujian

| Level | Cakupan |
|---|---|
| Unit | `PricingEngine` (pembulatan, voucher, PPN), signature function, state machine (tabel transisi lengkap), mapper status. |
| Contract | Adapter vs *fixture* respons asli sandbox Midtrans/Duitku. Pastikan `parseWebhook` menghasilkan `NormalizedWebhookEvent` yang sama untuk event setara. |
| Integration | Webhook duplikat, tidak berurutan, nominal beda, signature palsu, race (dua webhook paralel + reconciler) terhadap PostgreSQL nyata. |
| E2E | Playwright: konfigurasi → bayar (sandbox) → simulasi webhook → provisioning → ACTIVE. Termasuk dark mode, mobile viewport, expired. |
| Load | k6: 200 RPS `calculate`, 50 RPS `create-transaction`, burst 500 webhook/menit. |
| Chaos | Matikan Redis/gateway di tengah alur, pastikan reconciler dan outbox memulihkan. |
| Security | Fuzzing payload webhook, uji replay, uji IDOR pada endpoint status. |

### Definition of Done (Arsitektur)
- [ ] Tidak ada jalur kode yang menandai `PAID` tanpa melewati `OrderService.transition()`.
- [ ] `UNIQUE` constraint idempotency terpasang dan teruji.
- [ ] Kedua endpoint webhook lolos uji signature valid/invalid.
- [ ] Reconciler memulihkan transaksi yang webhook-nya sengaja dibuang di uji staging.
- [ ] Toggle gateway diuji dengan transaksi `WAITING_PAYMENT` yang masih berjalan.
- [ ] Tidak ada secret di repo, log, atau bundle klien.

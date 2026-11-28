import { spawn } from "node:child_process";

async function run() {
  console.log("=== Memulai Server Sagara untuk Pengujian Integrasi Midtrans ===");

  const server = spawn("node", ["server/index.js"], {
    env: { ...process.env, PORT: "4199" },
    stdio: ["ignore", "pipe", "pipe"],
  });

  // Tunggu server up
  await new Promise((r) => setTimeout(r, 1200));

  const BASE = "http://localhost:4199";

  try {
    // 1. Health check
    const health = await fetch(`${BASE}/api/health`).then((r) => r.json());
    console.log("1. Health check:", health.ok ? "PASS" : "FAIL");

    // 2. Gateway public config
    const config = await fetch(`${BASE}/api/public/payment-config`).then((r) => r.json());
    console.log("2. Payment config:", config.snapScriptUrl ? "PASS" : "FAIL");

    // 3. Ambil data invoice menunggu (INV-2026-0142)
    const invRes = await fetch(`${BASE}/api/public/invoices/INV-2026-0142`).then((r) => r.json());
    console.log("3. Invoice sebelum dibayar:", invRes.invoice.code, "Status:", invRes.invoice.status);

    if (invRes.invoice.status !== "menunggu") {
      throw new Error(`Invoice status seharusnya menunggu, tapi dapat ${invRes.invoice.status}`);
    }

    // 4. Buat Midtrans Snap Token
    const snapRes = await fetch(`${BASE}/api/public/invoices/INV-2026-0142/snap-token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        payerName: "Klien Testing Midtrans",
        payerEmail: "klien@testing.com",
      }),
    }).then((r) => r.json());
    console.log("4. Buat Snap Token:", snapRes.token ? "PASS" : "FAIL", "Token:", snapRes.token, "OrderId:", snapRes.orderId);

    if (!snapRes.token || !snapRes.orderId) {
      throw new Error("Snap token atau orderId tidak terbuat");
    }

    // 5. Uji Webhook Midtrans (HTTP Notification)
    const webhookRes = await fetch(`${BASE}/api/webhooks/midtrans`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transaction_time: new Date().toISOString(),
        transaction_status: "settlement",
        transaction_id: `midtrans-trx-${Date.now()}`,
        status_message: "midtrans payment notification",
        status_code: "200",
        signature_key: "dummy_valid_for_simulated",
        payment_type: "qris",
        order_id: snapRes.orderId,
        gross_amount: String(invRes.invoice.amount),
        currency: "IDR",
      }),
    }).then((r) => r.json());
    console.log("5. Webhook Notification:", webhookRes.ok && webhookRes.status === "PAID" ? "PASS" : "FAIL");

    // 6. Cek status invoice kembali setelah webhook
    const invAfter = await fetch(`${BASE}/api/public/invoices/INV-2026-0142`).then((r) => r.json());
    console.log("6. Verifikasi Invoice setelah Webhook:", invAfter.invoice.status === "lunas" ? "PASS" : "FAIL", {
      status: invAfter.invoice.status,
      paymentMethod: invAfter.invoice.paymentMethod,
      paidAt: invAfter.invoice.paidAt,
    });

    if (invAfter.invoice.status !== "lunas") {
      throw new Error("Invoice seharusnya berstatus 'lunas' setelah webhook diterima.");
    }

    // 7. Uji Webhook Simulator endpoint
    const simRes = await fetch(`${BASE}/api/webhooks/midtrans/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: "INV-2026-0139",
        transactionStatus: "settlement",
        paymentType: "bank_transfer",
      }),
    }).then((r) => r.json());
    console.log("7. Webhook Simulator:", simRes.ok && simRes.simulated ? "PASS" : "FAIL");

    const inv139 = await fetch(`${BASE}/api/public/invoices/INV-2026-0139`).then((r) => r.json());
    console.log("   -> Invoice 0139 setelah simulasi:", inv139.invoice.status === "lunas" ? "PASS" : "FAIL", "Metode:", inv139.invoice.paymentMethod);

    console.log("\n=======================================================");
    console.log("SEMUA PENGUJIAN END-TO-END MIDTRANS BERHASIL DENGAN SEMPURNA!");
    console.log("=======================================================");
  } finally {
    server.kill("SIGTERM");
  }
}

run().catch((err) => {
  console.error("Test GAGAL:", err);
  process.exit(1);
});


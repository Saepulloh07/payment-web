import crypto from "node:crypto";
import { config } from "../config.js";
import { HttpError } from "../utils.js";

/**
 * Midtrans Payment Gateway Integration Service
 * Mendukung Snap API, Core API (status/cancel), Webhook Signature Verification,
 * serta mode Simulator/Fallback untuk pengujian lokal tanpa credential.
 */

export const midtrans = {
  /**
   * Cek apakah Midtrans credentials sudah dikonfigurasi
   */
  isConfigured() {
    return Boolean(config.midtrans.serverKey && config.midtrans.serverKey.trim());
  },

  /**
   * Info publik Midtrans untuk konsumsi frontend
   */
  getPublicConfig() {
    return {
      configured: this.isConfigured(),
      clientKey: config.midtrans.clientKey || "",
      isProduction: config.midtrans.isProduction,
      snapScriptUrl: config.midtrans.snapScriptUrl,
    };
  },

  /**
   * Membuat transaksi Snap token
   * @param {Object} params
   * @param {string} params.orderId - ID unik pesanan/invoice/topup
   * @param {number} params.amount - Nominal pembayaran (integer IDR)
   * @param {Object} params.customer - Data pelanggan { name, email, phone }
   * @param {Array} [params.items] - Detail barang/jasa
   * @param {Object} [params.callbacks] - URL callback finish / redirect
   */
  async createSnapTransaction({ orderId, amount, customer, items, callbacks }) {
    if (!this.isConfigured()) {
      // Mode simulasi lokal jika kredensial belum diisi
      const mockToken = `mock_snap_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      return {
        token: mockToken,
        redirectUrl: `https://simulator.sandbox.midtrans.com/snap/v2/vtweb/${mockToken}`,
        orderId,
        isSimulated: true,
      };
    }

    const payload = {
      transaction_details: {
        order_id: orderId,
        gross_amount: Math.round(amount),
      },
      customer_details: {
        first_name: customer?.name || "Pelanggan Sagara",
        email: customer?.email || undefined,
        phone: customer?.phone || undefined,
      },
      item_details: items || [
        {
          id: orderId,
          price: Math.round(amount),
          quantity: 1,
          name: `Pembayaran Sagara #${orderId}`.slice(0, 50),
        },
      ],
      callbacks: callbacks || {
        finish: `${config.clientOrigin}/i/${orderId}?status=finish`,
      },
    };

    const authHeader = `Basic ${Buffer.from(`${config.midtrans.serverKey}:`).toString("base64")}`;

    const res = await fetch(config.midtrans.snapApiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: authHeader,
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) {
        console.warn(
          `[sagara-midtrans] Server Key ditolak oleh Midtrans (401 Unauthorized).\n` +
          `Penyebab umum:\n` +
          `  1. Key di .env salah ketik atau sudah di-regenerate di dashboard Midtrans.\n` +
          `  2. Mode Sandbox vs Production tertukar (Sandbox memakai awalan SB-Mid-server-).\n` +
          `  3. Pengaturan IP Whitelist di Midtrans Dashboard membatasi akses.\n` +
          `  4. Akun Midtrans Sandbox belum mengonfirmasi email aktivasi.\n` +
          (!config.isProduction
            ? `[sagara-midtrans] Beralih otomatis ke mode simulator agar pengujian alur pembayaran tetap berjalan lancar.`
            : ""),
        );

        // Jika di mode development, fallback ke simulator agar checkout tidak crash
        if (!config.isProduction) {
          const mockToken = `sim_snap_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
          return {
            token: mockToken,
            redirectUrl: `https://simulator.sandbox.midtrans.com/snap/v2/vtweb/${mockToken}`,
            orderId,
            isSimulated: true,
            warning: "Server Key Midtrans di .env ditolak (401 Unauthorized). Menggunakan mode simulasi lokal.",
          };
        }

        throw new HttpError(
          401,
          "Autentikasi Midtrans gagal (401 Unauthorized): Server Key tidak valid atau belum diotorisasi. Periksa kembali MIDTRANS_SERVER_KEY di .env.",
          "MIDTRANS_UNAUTHORIZED",
        );
      }

      const errMsg = Array.isArray(data.error_messages)
        ? data.error_messages.join(", ")
        : data.error || data.message || `Midtrans API Error (${res.status})`;
      throw new HttpError(res.status >= 500 ? 502 : res.status, `Gagal membuat Snap token Midtrans: ${errMsg}`, "MIDTRANS_ERROR");
    }

    return {
      token: data.token,
      redirectUrl: data.redirect_url,
      orderId,
      isSimulated: false,
    };
  },

  /**
   * Verifikasi signature webhook notifikasi dari Midtrans
   * Rumus: SHA512(order_id + status_code + gross_amount + ServerKey)
   */
  verifySignature({ orderId, statusCode, grossAmount, signatureKey }) {
    if (!this.isConfigured()) {
      // Bila belum dikonfigurasi, izinkan simulasi webhook dev
      return true;
    }

    if (!signatureKey || !orderId || !statusCode || !grossAmount) {
      return false;
    }

    const rawString = `${orderId}${statusCode}${grossAmount}${config.midtrans.serverKey}`;
    const expected = crypto.createHash("sha512").update(rawString).digest("hex");

    try {
      const a = Buffer.from(expected, "hex");
      const b = Buffer.from(signatureKey, "hex");
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    } catch {
      return false;
    }
  },

  /**
   * Periksa status transaksi langsung ke Core API Midtrans
   * GET /v2/{order_id}/status
   */
  async getTransactionStatus(orderId) {
    if (!this.isConfigured()) {
      return {
        isSimulated: true,
        orderId,
        transactionStatus: "settlement",
        normalizedStatus: "PAID",
      };
    }

    const authHeader = `Basic ${Buffer.from(`${config.midtrans.serverKey}:`).toString("base64")}`;
    const url = `${config.midtrans.coreApiUrl}/${encodeURIComponent(orderId)}/status`;

    const res = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: authHeader,
      },
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && !config.isProduction) {
        return {
          isSimulated: true,
          orderId,
          transactionStatus: "settlement",
          normalizedStatus: "PAID",
        };
      }
      throw new HttpError(res.status, data.status_message || data.error || `Gagal mengambil status transaksi (${res.status})`, "MIDTRANS_ERROR");
    }

    const normalizedStatus = this.mapStatus(
      data.transaction_status,
      data.fraud_status,
    );

    return {
      orderId: data.order_id,
      transactionId: data.transaction_id,
      transactionStatus: data.transaction_status,
      fraudStatus: data.fraud_status,
      normalizedStatus,
      paymentType: data.payment_type,
      grossAmount: Number(data.gross_amount),
      transactionTime: data.transaction_time,
      settlementTime: data.settlement_time,
      raw: data,
    };
  },

  /**
   * Batalkan transaksi di Midtrans
   * POST /v2/{order_id}/cancel
   */
  async cancelTransaction(orderId) {
    if (!this.isConfigured()) return { ok: true, isSimulated: true };

    const authHeader = `Basic ${Buffer.from(`${config.midtrans.serverKey}:`).toString("base64")}`;
    const url = `${config.midtrans.coreApiUrl}/${encodeURIComponent(orderId)}/cancel`;

    const res = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: authHeader,
      },
    });

    return await res.json();
  },

  /**
   * Menguji validitas kredensial Server Key langsung ke Midtrans API
   */
  async testConnection() {
    if (!this.isConfigured()) {
      return {
        ok: false,
        status: "UNCONFIGURED",
        message: "MIDTRANS_SERVER_KEY belum diisi di file .env.",
      };
    }

    const authHeader = `Basic ${Buffer.from(`${config.midtrans.serverKey.trim()}:`).toString("base64")}`;
    try {
      const res = await fetch(config.midtrans.snapApiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: authHeader,
        },
        body: JSON.stringify({
          transaction_details: {
            order_id: `test-conn-${Date.now()}`,
            gross_amount: 10000,
          },
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        return {
          ok: false,
          status: "UNAUTHORIZED",
          statusCode: 401,
          message:
            "Server Key ditolak oleh Midtrans (401 Unauthorized). Pastikan Server Key sama persis dengan yang ada di Midtrans Dashboard (Settings > Access Keys), akun sudah diverifikasi, dan tidak ada pembatasan IP Whitelist.",
        };
      }

      if (res.ok) {
        return {
          ok: true,
          status: "CONNECTED",
          environment: config.midtrans.isProduction ? "Production" : "Sandbox",
          message: "Koneksi ke Midtrans berhasil! Kredensial aktif dan valid.",
        };
      }

      return {
        ok: false,
        status: "ERROR",
        statusCode: res.status,
        message: Array.isArray(data.error_messages)
          ? data.error_messages.join(", ")
          : data.error || data.message || `Midtrans API Error (${res.status})`,
      };
    } catch (err) {
      return {
        ok: false,
        status: "NETWORK_ERROR",
        message: `Gagal menghubungi server Midtrans: ${err.message}`,
      };
    }
  },

  /**
   * Memetakan status Midtrans ke status internal
   * @param {string} transactionStatus
   * @param {string} [fraudStatus]
   * @returns {"PAID" | "PENDING" | "FAILED" | "EXPIRED" | "CANCELLED"}
   */
  mapStatus(transactionStatus, fraudStatus) {
    if (transactionStatus === "capture") {
      return fraudStatus === "challenge" ? "PENDING" : "PAID";
    }
    if (transactionStatus === "settlement") {
      return "PAID";
    }
    if (transactionStatus === "pending") {
      return "PENDING";
    }
    if (transactionStatus === "deny") {
      return "FAILED";
    }
    if (transactionStatus === "expire") {
      return "EXPIRED";
    }
    if (transactionStatus === "cancel") {
      return "CANCELLED";
    }
    return "PENDING";
  },
};


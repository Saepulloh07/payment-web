/**
 * Helper integrasi frontend dengan Midtrans Snap
 */

declare global {
  interface Window {
    snap?: {
      pay: (
        token: string,
        options: {
          onSuccess?: (result: unknown) => void;
          onPending?: (result: unknown) => void;
          onError?: (result: unknown) => void;
          onClose?: () => void;
        },
      ) => void;
      embed?: (token: string, options: { embedId: string }) => void;
    };
  }
}

export interface SnapCallbacks {
  onSuccess?: (result: unknown) => void;
  onPending?: (result: unknown) => void;
  onError?: (result: unknown) => void;
  onClose?: () => void;
}

let snapScriptPromise: Promise<void> | null = null;

export function loadSnapScript(
  scriptUrl = "https://app.sandbox.midtrans.com/snap/snap.js",
  clientKey = "",
): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.snap) return Promise.resolve();
  if (snapScriptPromise) return snapScriptPromise;

  snapScriptPromise = new Promise<void>((resolve, reject) => {
    // Cek apakah script sudah ada di DOM
    const existingScript = document.querySelector(`script[src*="snap/snap.js"]`);
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve());
      existingScript.addEventListener("error", (err) => reject(err));
      if (window.snap) resolve();
      return;
    }

    const script = document.createElement("script");
    script.src = scriptUrl;
    if (clientKey) {
      script.setAttribute("data-client-key", clientKey);
    }
    script.async = true;
    script.onload = () => resolve();
    script.onerror = (err) => {
      snapScriptPromise = null;
      reject(new Error("Gagal memuat script Midtrans Snap: " + String(err)));
    };
    document.body.appendChild(script);
  });

  return snapScriptPromise;
}

/**
 * Membuka modal popup Midtrans Snap
 */
export async function openSnapPopup(
  token: string,
  callbacks: SnapCallbacks = {},
  options?: {
    snapScriptUrl?: string;
    clientKey?: string;
    isSimulated?: boolean;
    orderId?: string;
  },
): Promise<void> {
  // Jika dalam mode simulasi lokal tanpa akun Midtrans
  if (options?.isSimulated) {
    showSimulatedSnapModal(token, callbacks, options.orderId);
    return;
  }

  // Load script jika belum ada
  if (!window.snap && options?.snapScriptUrl) {
    try {
      await loadSnapScript(options.snapScriptUrl, options.clientKey);
    } catch {
      // Fallback ke simulasi jika script gagal dimuat (misal sandbox offline/adblock)
      showSimulatedSnapModal(token, callbacks, options.orderId);
      return;
    }
  }

  if (window.snap && typeof window.snap.pay === "function") {
    window.snap.pay(token, {
      onSuccess: (result) => callbacks.onSuccess?.(result),
      onPending: (result) => callbacks.onPending?.(result),
      onError: (result) => callbacks.onError?.(result),
      onClose: () => callbacks.onClose?.(),
    });
  } else {
    // Fallback simulasi
    showSimulatedSnapModal(token, callbacks, options?.orderId);
  }
}

/**
 * UI Simulasi Midtrans Snap Popup ketika kredensial belum diisi
 */
function showSimulatedSnapModal(
  _token: string,
  callbacks: SnapCallbacks,
  orderId?: string,
) {
  const existing = document.getElementById("sagara-midtrans-sim-modal");
  if (existing) existing.remove();

  const container = document.createElement("div");
  container.id = "sagara-midtrans-sim-modal";
  container.style.cssText = `
    position: fixed; inset: 0; z-index: 99999;
    display: flex; align-items: center; justify-content: center;
    background: rgba(12, 17, 13, 0.75); backdrop-filter: blur(8px);
    padding: 16px; font-family: var(--font-sans, system-ui, sans-serif);
    animation: fadeIn 0.2s ease;
  `;

  container.innerHTML = `
    <div style="
      background: var(--surface, #ffffff); border-radius: 18px; max-width: 440px; width: 100%;
      border: 1px solid var(--line, #e2e8f0); box-shadow: 0 25px 50px -12px rgba(0,0,0,0.25);
      overflow: hidden; text-align: left; color: var(--text, #1e293b);
    ">
      <div style="background: linear-gradient(135deg, #0b4f6c, #01baef); color: white; padding: 20px 24px; display: flex; align-items: center; justify-content: space-between;">
        <div>
          <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.1em; opacity: 0.85; font-weight: 600;">Midtrans Payment Simulator</div>
          <div style="font-size: 18px; font-weight: 700; margin-top: 2px;">Snap Checkout Dialog</div>
        </div>
        <button id="sim-close-x" style="background: rgba(255,255,255,0.2); border: none; color: white; width: 28px; height: 28px; border-radius: 50%; cursor: pointer; font-size: 16px; display: flex; align-items: center; justify-content: center;">✕</button>
      </div>

      <div style="padding: 22px 24px;">
        <div style="background: #f1f5f9; padding: 12px 14px; border-radius: 10px; margin-bottom: 18px; font-size: 13px; line-height: 1.5; color: #475569;">
          <strong>Mode Gateway Simulator:</strong><br/>
          Kredensial Midtrans di <code>.env</code> belum diisi atau sedang diuji di lingkungan lokal. Anda dapat mensimulasikan hasil respon transaksi Snap di bawah ini.
          ${orderId ? `<div style="margin-top: 6px; font-family: monospace; font-size: 11px; color: #0284c7;">Order ID: ${orderId}</div>` : ""}
        </div>

        <div style="font-size: 13px; font-weight: 600; margin-bottom: 10px; color: #334155;">Pilih hasil transaksi untuk dites:</div>

        <div style="display: flex; flex-direction: column; gap: 8px;">
          <button id="sim-btn-success" style="
            background: #10b981; color: white; border: none; padding: 12px 16px; border-radius: 10px;
            font-size: 14px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: space-between;
          ">
            <span>✓ Simulasikan Bayar Sukses (Settlement)</span>
            <small style="opacity: 0.9; font-size: 11px;">Status: 200</small>
          </button>

          <button id="sim-btn-pending" style="
            background: #f59e0b; color: white; border: none; padding: 12px 16px; border-radius: 10px;
            font-size: 14px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: space-between;
          ">
            <span>⌛ Simulasikan Pending (Menunggu Bayar)</span>
            <small style="opacity: 0.9; font-size: 11px;">Status: 201</small>
          </button>

          <button id="sim-btn-fail" style="
            background: #ef4444; color: white; border: none; padding: 12px 16px; border-radius: 10px;
            font-size: 14px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: space-between;
          ">
            <span>✕ Simulasikan Pembayaran Gagal/Deny</span>
            <small style="opacity: 0.9; font-size: 11px;">Status: 400</small>
          </button>
        </div>

        <button id="sim-btn-close" style="
          margin-top: 14px; width: 100%; background: transparent; border: 1px solid #cbd5e1;
          color: #64748b; padding: 10px; border-radius: 10px; font-size: 13px; font-weight: 500; cursor: pointer;
        ">
          Tutup Dialog (User Abort)
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(container);

  const cleanup = () => {
    container.remove();
  };

  document.getElementById("sim-close-x")?.addEventListener("click", () => {
    cleanup();
    callbacks.onClose?.();
  });
  document.getElementById("sim-btn-close")?.addEventListener("click", () => {
    cleanup();
    callbacks.onClose?.();
  });

  document.getElementById("sim-btn-success")?.addEventListener("click", async () => {
    cleanup();
    // Panggil endpoint webhook simulasi bila ada orderId
    if (orderId) {
      try {
        await fetch("/api/webhooks/midtrans/simulate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId,
            transactionStatus: "settlement",
            paymentType: "qris",
          }),
        });
      } catch (err) {
        console.warn("Failed to call webhook simulator:", err);
      }
    }
    callbacks.onSuccess?.({
      status_code: "200",
      status_message: "Success, transaction is settled",
      transaction_id: `sim-trx-${Date.now()}`,
      order_id: orderId || `order-${Date.now()}`,
      transaction_status: "settlement",
      payment_type: "qris",
    });
  });

  document.getElementById("sim-btn-pending")?.addEventListener("click", () => {
    cleanup();
    callbacks.onPending?.({
      status_code: "201",
      status_message: "Transaction is pending",
      transaction_id: `sim-trx-${Date.now()}`,
      order_id: orderId || `order-${Date.now()}`,
      transaction_status: "pending",
      payment_type: "bank_transfer",
    });
  });

  document.getElementById("sim-btn-fail")?.addEventListener("click", () => {
    cleanup();
    callbacks.onError?.({
      status_code: "400",
      status_message: "Transaction is denied",
      transaction_id: `sim-trx-${Date.now()}`,
      order_id: orderId || `order-${Date.now()}`,
      transaction_status: "deny",
    });
  });
}

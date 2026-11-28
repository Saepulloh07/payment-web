import { Router } from "express";
import { z } from "zod";
import { config } from "../config.js";
import { requireAuth } from "../auth.js";
import { midtrans } from "../services/midtrans.js";
import { applyPaymentSuccess } from "./webhooks.js";
import {
  addNotification,
  addTransaction,
  getAccount,
  getDb,
  saveDb,
} from "../store.js";
import {
  HttpError,
  asyncHandler,
  formatIdr,
  generateVa,
  nowIso,
  uid,
  validate,
} from "../utils.js";

const router = Router();
router.use(requireAuth);

const METHODS = {
  midtrans: { label: "Midtrans Payment Gateway (Snap)", bank: null },
  va_bca: { label: "BCA Virtual Account", bank: "BCA" },
  va_mandiri: { label: "Mandiri Virtual Account", bank: "Mandiri" },
  va_bni: { label: "BNI Virtual Account", bank: "BNI" },
  qris: { label: "QRIS", bank: null },
  ewallet: { label: "GoPay / OVO / DANA", bank: null },
};

function recalcPending(db, userId) {
  const account = getAccount(userId);
  if (!account) return;
  account.pending = db.topups
    .filter((item) => item.userId === userId && item.status === "menunggu")
    .reduce((total, item) => total + item.amount, 0);
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const topups = getDb()
      .topups.filter((item) => item.userId === req.userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(topups);
  }),
);

const createSchema = z.object({
  amount: z.coerce
    .number()
    .int()
    .min(10_000, "Minimal top up Rp 10.000.")
    .max(50_000_000, "Maksimal top up Rp 50.000.000."),
  method: z.enum(Object.keys(METHODS)),
});

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const payload = validate(createSchema, req.body);
    const db = getDb();
    const method = METHODS[payload.method];
    const topup = {
      id: uid("top"),
      userId: req.userId,
      amount: payload.amount,
      method: payload.method,
      methodLabel: method.label,
      vaNumber: method.bank ? generateVa(method.bank) : null,
      status: "menunggu",
      createdAt: nowIso(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    };
    db.topups.unshift(topup);

    const transaction = addTransaction(req.userId, {
      type: "topup",
      direction: "in",
      title: "Top up saldo",
      counterparty: method.label,
      category: "topup",
      method: method.bank ? "Virtual Account" : method.label,
      amount: payload.amount,
      status: "menunggu",
      note: "Menunggu pembayaran",
      reference: `TOP-${topup.id.slice(-6).toUpperCase()}`,
      meta: { topupId: topup.id },
    });

    addNotification(req.userId, {
      title: "Instruksi top up dibuat",
      body: `Selesaikan pembayaran ${formatIdr(payload.amount)} via ${method.label} dalam 24 jam.`,
      type: "info",
      href: "/app/topup",
    });
    recalcPending(db, req.userId);
    saveDb(db);
    res.status(201).json({ topup, transaction });
  }),
);

router.post(
  "/:id/simulate",
  asyncHandler(async (req, res) => {
    const db = getDb();
    const topup = db.topups.find(
      (item) => item.id === req.params.id && item.userId === req.userId,
    );
    if (!topup) throw new HttpError(404, "Top up tidak ditemukan.");
    if (topup.status === "berhasil") {
      throw new HttpError(409, "Top up ini sudah dibayar.");
    }
    if (new Date(topup.expiresAt) < new Date()) {
      topup.status = "kedaluwarsa";
      saveDb(db);
      throw new HttpError(410, "Virtual Account sudah kedaluwarsa. Buat top up baru.");
    }

    topup.status = "berhasil";
    topup.paidAt = nowIso();

    const account = getAccount(req.userId);
    account.balance += topup.amount;

    const transaction = db.transactions.find(
      (tx) => tx.meta?.topupId === topup.id,
    );
    if (transaction) {
      transaction.status = "berhasil";
      transaction.createdAt = nowIso();
      transaction.note = "Pembayaran berhasil";
    }

    addNotification(req.userId, {
      title: "Top up berhasil",
      body: `Saldo Anda bertambah ${formatIdr(topup.amount)}.`,
      type: "success",
      href: "/app/transaksi",
    });
    recalcPending(db, req.userId);
    saveDb(db);
    res.json({ topup, transaction, balance: account.balance });
  }),
);

router.post(
  "/:id/snap-token",
  asyncHandler(async (req, res) => {
    const db = getDb();
    const topup = db.topups.find(
      (item) => item.id === req.params.id && item.userId === req.userId,
    );
    if (!topup) throw new HttpError(404, "Top up tidak ditemukan.");
    if (topup.status === "berhasil") {
      throw new HttpError(409, "Top up ini sudah lunas.");
    }

    const orderId = `${topup.id}-${Date.now().toString().slice(-4)}`;
    topup.midtransOrderId = orderId;
    saveDb(db);

    const user = db.users.find((u) => u.id === req.userId);
    const snapResult = await midtrans.createSnapTransaction({
      orderId,
      amount: topup.amount,
      customer: {
        name: user?.name || "Pengguna Sagara",
        email: user?.email || undefined,
        phone: user?.phone || undefined,
      },
      items: [
        {
          id: topup.id,
          price: topup.amount,
          quantity: 1,
          name: `Top Up Saldo Sagara #${topup.id}`.slice(0, 50),
        },
      ],
      callbacks: {
        finish: `${config.clientOrigin}/app/topup?status=finish`,
      },
    });

    res.json({
      ...snapResult,
      clientKey: midtrans.getPublicConfig().clientKey,
      snapScriptUrl: midtrans.getPublicConfig().snapScriptUrl,
      isProduction: midtrans.getPublicConfig().isProduction,
    });
  }),
);

router.get(
  "/:id/midtrans-status",
  asyncHandler(async (req, res) => {
    const db = getDb();
    const topup = db.topups.find(
      (item) => item.id === req.params.id && item.userId === req.userId,
    );
    if (!topup) throw new HttpError(404, "Top up tidak ditemukan.");

    if (topup.status === "berhasil") {
      res.json({ status: "berhasil", topup });
      return;
    }

    const orderId = topup.midtransOrderId || topup.id;
    try {
      const statusRes = await midtrans.getTransactionStatus(orderId);
      if (statusRes.normalizedStatus === "PAID") {
        applyPaymentSuccess({
          orderId,
          amount: topup.amount,
          paymentType: statusRes.paymentType,
          transactionTime: statusRes.settlementTime || statusRes.transactionTime,
        });
      }
      res.json({ status: topup.status, topup, midtransStatus: statusRes });
    } catch {
      res.json({ status: topup.status, topup });
    }
  }),
);

export default router;

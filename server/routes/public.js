import { Router } from "express";
import { z } from "zod";
import { midtrans } from "../services/midtrans.js";
import { applyPaymentSuccess } from "./webhooks.js";
import {
  addNotification,
  addTransaction,
  getAccount,
  getDb,
  getUserById,
  saveDb,
} from "../store.js";
import {
  HttpError,
  asyncHandler,
  formatIdr,
  nowIso,
  validate,
} from "../utils.js";
import { findInvoiceByCode } from "./invoices.js";

const router = Router();

router.get(
  "/invoices/:code",
  asyncHandler(async (req, res) => {
    const invoice = findInvoiceByCode(req.params.code);
    if (!invoice || invoice.status === "dibatalkan") {
      throw new HttpError(404, "Invoice tidak ditemukan.");
    }
    const owner = getUserById(invoice.userId);
    res.json({
      invoice: {
        code: invoice.code,
        clientName: invoice.clientName,
        description: invoice.description,
        amount: invoice.amount,
        status: invoice.status,
        dueDate: invoice.dueDate,
        createdAt: invoice.createdAt,
        paidAt: invoice.paidAt || null,
        paymentMethod: invoice.paymentMethod || null,
      },
      merchant: {
        name: owner?.company || "Sagara Merchant",
        ownerName: owner?.name || "",
      },
      midtrans: midtrans.getPublicConfig(),
    });
  }),
);

router.get(
  "/payment-config",
  asyncHandler(async (_req, res) => {
    res.json(midtrans.getPublicConfig());
  }),
);

const snapSchema = z.object({
  payerName: z.string().trim().max(100).optional(),
  payerEmail: z.string().trim().email().optional().or(z.literal("")),
  payerPhone: z.string().trim().max(20).optional().or(z.literal("")),
});

router.post(
  "/invoices/:code/snap-token",
  asyncHandler(async (req, res) => {
    const payload = validate(snapSchema, req.body || {});
    const db = getDb();
    const invoice = findInvoiceByCode(req.params.code);
    if (!invoice || invoice.status === "dibatalkan") {
      throw new HttpError(404, "Invoice tidak ditemukan.");
    }
    if (invoice.status === "lunas") {
      throw new HttpError(409, "Invoice ini sudah lunas.");
    }

    // Buat orderId unik atau gunakan code invoice
    const orderId = `${invoice.code}-${Date.now().toString().slice(-4)}`;
    invoice.midtransOrderId = orderId;
    saveDb(db);

    const snapResult = await midtrans.createSnapTransaction({
      orderId,
      amount: invoice.amount,
      customer: {
        name: payload.payerName || invoice.clientName,
        email: payload.payerEmail || invoice.clientEmail || undefined,
        phone: payload.payerPhone || undefined,
      },
      items: [
        {
          id: invoice.code,
          price: invoice.amount,
          quantity: 1,
          name: `${invoice.code} - ${invoice.description}`.slice(0, 50),
        },
      ],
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
  "/invoices/:code/midtrans-status",
  asyncHandler(async (req, res) => {
    const invoice = findInvoiceByCode(req.params.code);
    if (!invoice) throw new HttpError(404, "Invoice tidak ditemukan.");

    if (invoice.status === "lunas") {
      res.json({ status: "lunas", invoice });
      return;
    }

    const orderId = invoice.midtransOrderId || invoice.code;
    try {
      const statusRes = await midtrans.getTransactionStatus(orderId);
      if (statusRes.normalizedStatus === "PAID") {
        applyPaymentSuccess({
          orderId,
          amount: invoice.amount,
          paymentType: statusRes.paymentType,
          transactionTime: statusRes.settlementTime || statusRes.transactionTime,
        });
      }
      res.json({ status: invoice.status, invoice, midtransStatus: statusRes });
    } catch {
      res.json({ status: invoice.status, invoice });
    }
  }),
);

const paySchema = z.object({
  method: z.enum(["qris", "va_bca", "va_mandiri", "ewallet"]),
  payerName: z.string().trim().min(2, "Nama pembayar minimal 2 karakter.").max(100),
  payerEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email("Email tidak valid.")
    .optional()
    .or(z.literal("")),
});

const METHOD_LABELS = {
  qris: "QRIS",
  va_bca: "BCA Virtual Account",
  va_mandiri: "Mandiri Virtual Account",
  ewallet: "E-wallet",
};

router.post(
  "/invoices/:code/pay",
  asyncHandler(async (req, res) => {
    const payload = validate(paySchema, req.body);
    const db = getDb();
    const invoice = findInvoiceByCode(req.params.code);
    if (!invoice || invoice.status === "dibatalkan") {
      throw new HttpError(404, "Invoice tidak ditemukan.");
    }
    if (invoice.status === "lunas") {
      throw new HttpError(409, "Invoice ini sudah dibayar.");
    }

    invoice.status = "lunas";
    invoice.paidAt = nowIso();
    invoice.paymentMethod = METHOD_LABELS[payload.method];
    invoice.payerName = payload.payerName;
    invoice.payerEmail = payload.payerEmail || "";

    const account = getAccount(invoice.userId);
    if (account) account.balance += invoice.amount;

    const transaction = addTransaction(invoice.userId, {
      type: "invoice",
      direction: "in",
      title: `Pembayaran invoice ${invoice.code}`,
      counterparty: invoice.clientName,
      category: "pendapatan",
      method: METHOD_LABELS[payload.method],
      amount: invoice.amount,
      status: "berhasil",
      note: `Dibayar oleh ${payload.payerName}`,
      reference: invoice.code,
      meta: { invoiceId: invoice.id, public: true },
    });

    addNotification(invoice.userId, {
      title: "Invoice dibayar",
      body: `${invoice.code} sebesar ${formatIdr(invoice.amount)} telah dibayar oleh ${payload.payerName}.`,
      type: "success",
      href: "/app/invoice",
    });

    saveDb(db);
    res.json({
      ok: true,
      invoice: {
        code: invoice.code,
        status: invoice.status,
        paidAt: invoice.paidAt,
        paymentMethod: invoice.paymentMethod,
        amount: invoice.amount,
        clientName: invoice.clientName,
        description: invoice.description,
      },
      transactionId: transaction.id,
    });
  }),
);

router.get(
  "/health",
  asyncHandler(async (_req, res) => {
    res.json({
      ok: true,
      service: "sagara-api",
      time: nowIso(),
    });
  }),
);

export { formatIdr };
export default router;

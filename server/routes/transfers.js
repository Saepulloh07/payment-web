import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireAuth } from "../auth.js";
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
  nowIso,
  uid,
  validate,
} from "../utils.js";

const router = Router();
router.use(["/contacts", "/transfers"], requireAuth);

router.get(
  "/contacts",
  asyncHandler(async (req, res) => {
    const db = getDb();
    const contacts = db.contacts
      .filter((contact) => contact.userId === req.userId)
      .sort((a, b) => new Date(b.lastTransferAt || 0) - new Date(a.lastTransferAt || 0));
    res.json(contacts);
  }),
);

const transferSchema = z.object({
  contactId: z.string().trim().optional(),
  name: z.string().trim().min(2, "Nama penerima minimal 2 karakter.").max(80),
  bank: z.string().trim().min(2, "Bank tujuan wajib dipilih.").max(40),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[0-9 ]{6,24}$/, "Nomor rekening tidak valid."),
  amount: z.coerce
    .number()
    .int()
    .min(10_000, "Nominal minimal Rp 10.000.")
    .max(50_000_000, "Nominal maksimal Rp 50.000.000 per transaksi."),
  note: z.string().trim().max(140).optional().default(""),
  pin: z.string().regex(/^\d{6}$/, "PIN harus 6 digit."),
});

router.post(
  "/transfers",
  asyncHandler(async (req, res) => {
    const payload = validate(transferSchema, req.body);
    const db = getDb();
    const account = getAccount(req.userId);
    if (!account) throw new HttpError(404, "Akun tidak ditemukan.");

    if (!req.user.pinHash) {
      throw new HttpError(
        409,
        "Atur PIN keamanan terlebih dahulu di halaman Pengaturan.",
        "PIN_NOT_SET",
      );
    }
    const pinValid = await bcrypt.compare(payload.pin, req.user.pinHash);
    if (!pinValid) throw new HttpError(401, "PIN tidak sesuai.");

    if (account.balance < payload.amount) {
      throw new HttpError(400, "Saldo tidak cukup untuk melakukan transfer.");
    }

    account.balance -= payload.amount;

    const transaction = addTransaction(req.userId, {
      type: "transfer",
      direction: "out",
      title: `Transfer ke ${payload.name}`,
      counterparty: payload.name,
      category: "transfer",
      method: "Transfer Bank",
      amount: payload.amount,
      status: "berhasil",
      note:
        payload.note ||
        `${payload.bank} · ${payload.accountNumber.replace(/\s/g, "")}`,
      meta: {
        bank: payload.bank,
        accountNumber: payload.accountNumber,
      },
    });

    let contact = payload.contactId
      ? db.contacts.find(
          (item) => item.id === payload.contactId && item.userId === req.userId,
        )
      : db.contacts.find(
          (item) =>
            item.userId === req.userId &&
            item.name.toLowerCase() === payload.name.toLowerCase(),
        );

    if (contact) {
      contact.lastTransferAt = nowIso();
      contact.bank = payload.bank;
      contact.accountNumber = payload.accountNumber;
    } else {
      contact = {
        id: uid("ctc"),
        userId: req.userId,
        name: payload.name,
        bank: payload.bank,
        accountNumber: payload.accountNumber,
        avatarColor: "#c9f26b",
        lastTransferAt: nowIso(),
      };
      db.contacts.push(contact);
    }

    addNotification(req.userId, {
      title: "Transfer berhasil",
      body: `${formatIdr(payload.amount)} terkirim ke ${payload.name} (${payload.bank}).`,
      type: "success",
      href: "/app/transaksi",
    });

    saveDb(db);
    res.status(201).json({
      transaction,
      contact,
      balance: account.balance,
    });
  }),
);

export default router;

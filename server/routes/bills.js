import { Router } from "express";
import { requireAuth } from "../auth.js";
import {
  addNotification,
  addTransaction,
  getAccount,
  getDb,
  saveDb,
} from "../store.js";
import { HttpError, asyncHandler, formatIdr, nowIso } from "../utils.js";

const router = Router();
router.use(requireAuth);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const bills = getDb()
      .bills.filter((bill) => bill.userId === req.userId)
      .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
    res.json(bills);
  }),
);

router.post(
  "/:id/pay",
  asyncHandler(async (req, res) => {
    const db = getDb();
    const bill = db.bills.find(
      (item) => item.id === req.params.id && item.userId === req.userId,
    );
    if (!bill) throw new HttpError(404, "Tagihan tidak ditemukan.");
    if (bill.status === "lunas") {
      throw new HttpError(409, "Tagihan ini sudah dibayar.");
    }

    const account = getAccount(req.userId);
    if (!account || account.balance < bill.amount) {
      throw new HttpError(400, "Saldo tidak cukup untuk membayar tagihan.");
    }

    account.balance -= bill.amount;
    bill.status = "lunas";
    bill.paidAt = nowIso();

    const transaction = addTransaction(req.userId, {
      type: "bill",
      direction: "out",
      title: `Tagihan ${bill.provider}`,
      counterparty: bill.provider,
      category: bill.category,
      method: "Virtual Account",
      amount: bill.amount,
      status: "berhasil",
      note: `${bill.period} · ${bill.accountNumber}`,
      meta: { billId: bill.id },
    });

    addNotification(req.userId, {
      title: "Tagihan dibayar",
      body: `${bill.provider} sebesar ${formatIdr(bill.amount)} berhasil dibayar.`,
      type: "success",
      href: "/app/tagihan",
    });

    saveDb(db);
    res.json({ bill, transaction, balance: account.balance });
  }),
);

export default router;

import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth.js";
import { addNotification, getDb, saveDb } from "../store.js";
import { HttpError, asyncHandler, validate } from "../utils.js";

const router = Router();
router.use(requireAuth);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const cards = getDb().cards.filter((card) => card.userId === req.userId);
    res.json(cards);
  }),
);

const updateSchema = z.object({
  frozen: z.boolean().optional(),
  monthlyLimit: z.coerce.number().int().min(1_000_000).max(100_000_000).optional(),
});

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const payload = validate(updateSchema, req.body);
    const db = getDb();
    const card = db.cards.find(
      (item) => item.id === req.params.id && item.userId === req.userId,
    );
    if (!card) throw new HttpError(404, "Kartu tidak ditemukan.");

    if (typeof payload.frozen === "boolean") {
      card.frozen = payload.frozen;
      addNotification(req.userId, {
        title: payload.frozen ? "Kartu dibekukan" : "Kartu diaktifkan kembali",
        body: `${card.brand} •••• ${card.last4} ${payload.frozen ? "sementara tidak dapat digunakan." : "kembali dapat digunakan."}`,
        type: payload.frozen ? "warning" : "success",
        href: "/app/kartu",
      });
    }
    if (typeof payload.monthlyLimit === "number") {
      card.monthlyLimit = payload.monthlyLimit;
    }
    saveDb(db);
    res.json(card);
  }),
);

export default router;

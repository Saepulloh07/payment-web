import { Router } from "express";
import { requireAuth } from "../auth.js";
import { getDb, saveDb } from "../store.js";
import { asyncHandler } from "../utils.js";

const router = Router();
router.use(requireAuth);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const notifications = getDb()
      .notifications.filter((item) => item.userId === req.userId)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json({
      items: notifications,
      unread: notifications.filter((item) => !item.read).length,
    });
  }),
);

router.patch(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const notification = getDb().notifications.find(
      (item) => item.id === req.params.id && item.userId === req.userId,
    );
    if (notification) {
      notification.read = true;
      saveDb();
    }
    res.json({ ok: true });
  }),
);

router.post(
  "/read-all",
  asyncHandler(async (req, res) => {
    const db = getDb();
    for (const notification of db.notifications) {
      if (notification.userId === req.userId) notification.read = true;
    }
    saveDb(db);
    res.json({ ok: true });
  }),
);

export default router;

import { Router } from "express";
import { requireAuth } from "../auth.js";
import { getDb } from "../store.js";
import { buildOverview } from "../finance.js";
import { asyncHandler } from "../utils.js";

const router = Router();

router.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    res.json(buildOverview(db, req.userId));
  }),
);

export default router;

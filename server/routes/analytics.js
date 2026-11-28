import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth.js";
import { getDb } from "../store.js";
import { buildAnalytics } from "../finance.js";
import { asyncHandler, validate } from "../utils.js";

const router = Router();

router.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const { range } = validate(
      z.object({
        range: z.enum(["30d", "90d", "6m", "12m"]).optional().default("30d"),
      }),
      req.query,
    );
    res.json(buildAnalytics(getDb(), req.userId, range));
  }),
);

export default router;

import { Router } from "express";
import { verifySession } from "../../middleware/auth.js";
import {
  getMessageStats,
  getRecentMessages,
  getDashboardSummary,
} from "../../services/analytics.js";
import logger from "../../utils/logger.js";

const router = Router();

router.use(verifySession);

router.get("/summary", async (req, res) => {
  try {
    const summary = await getDashboardSummary(req.shop.id);
    res.json(summary);
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to fetch dashboard summary");
    res.status(500).json({ error: "Failed to fetch dashboard summary" });
  }
});

router.get("/stats", async (req, res) => {
  try {
    const days = Math.min(parseInt(req.query.days, 10) || 30, 90);
    const stats = await getMessageStats(req.shop.id, days);
    res.json(stats);
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to fetch message stats");
    res.status(500).json({ error: "Failed to fetch message stats" });
  }
});

router.get("/messages", async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const { status, eventType } = req.query;

    const result = await getRecentMessages(req.shop.id, {
      page,
      limit,
      status,
      eventType,
    });

    res.json(result);
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to fetch messages");
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

export default router;

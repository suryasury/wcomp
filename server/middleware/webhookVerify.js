import { createHmac, timingSafeEqual } from "crypto";
import config from "../config/env.js";
import logger from "../utils/logger.js";

export function verifyShopifyWebhook(req, res, next) {
  const hmacHeader = req.headers["x-shopify-hmac-sha256"];

  if (!hmacHeader) {
    logger.warn({ correlationId: req.correlationId }, "Missing HMAC header on webhook");
    return res.status(401).json({ error: "Missing HMAC header" });
  }

  const rawBody = req.rawBody;
  if (!rawBody) {
    logger.warn({ correlationId: req.correlationId }, "Missing raw body for HMAC verification");
    return res.status(400).json({ error: "Missing request body" });
  }

  const computed = createHmac("sha256", config.shopify.apiSecret)
    .update(rawBody)
    .digest("base64");

  const computedBuf = Buffer.from(computed, "utf8");
  const receivedBuf = Buffer.from(hmacHeader, "utf8");

  if (computedBuf.length !== receivedBuf.length || !timingSafeEqual(computedBuf, receivedBuf)) {
    logger.warn({ correlationId: req.correlationId }, "Invalid HMAC on webhook");
    return res.status(401).json({ error: "Invalid HMAC" });
  }

  req.shopDomain = req.headers["x-shopify-shop-domain"];
  req.webhookTopic = req.headers["x-shopify-topic"];
  next();
}

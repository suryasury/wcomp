import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import { getShopify } from "../config/shopify.js";
import { encrypt } from "../utils/crypto.js";
import { authLimiter } from "../middleware/rateLimiter.js";
import logger from "../utils/logger.js";

const router = Router();
const prisma = new PrismaClient();

router.get("/", authLimiter, async (req, res) => {
  try {
    const shopify = getShopify();
    const shop = req.query.shop;

    if (!shop || typeof shop !== "string" || !shop.endsWith(".myshopify.com")) {
      return res.status(400).json({ error: "Invalid shop parameter" });
    }

    const authUrl = await shopify.auth.begin({
      shop,
      callbackPath: "/auth/callback",
      isOnline: false,
      rawRequest: req,
      rawResponse: res,
    });

    res.redirect(authUrl);
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Auth begin failed");
    res.status(500).json({ error: "Authentication failed" });
  }
});

router.get("/callback", authLimiter, async (req, res) => {
  try {
    const shopify = getShopify();

    const callback = await shopify.auth.callback({
      rawRequest: req,
      rawResponse: res,
    });

    const { session } = callback;
    const shopDomain = session.shop;
    const accessToken = session.accessToken;

    await prisma.shop.upsert({
      where: { shopDomain },
      update: {
        accessToken: encrypt(accessToken),
        isActive: true,
        updatedAt: new Date(),
      },
      create: {
        shopDomain,
        accessToken: encrypt(accessToken),
        isActive: true,
      },
    });

    await seedDefaultNotificationConfigs(shopDomain);

    logger.info({ shopDomain, correlationId: req.correlationId }, "Shop installed/updated");

    const redirectUrl = `https://${shopDomain}/admin/apps/${shopify.config.apiKey}`;
    res.redirect(redirectUrl);
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Auth callback failed");
    res.status(500).json({ error: "Authentication callback failed" });
  }
});

async function seedDefaultNotificationConfigs(shopDomain) {
  const shop = await prisma.shop.findUnique({ where: { shopDomain } });
  if (!shop) return;

  const eventTypes = [
    "ORDER_CONFIRMED",
    "ORDER_SHIPPED",
    "ORDER_DELIVERED",
    "ORDER_CANCELLED",
    "REFUND_ISSUED",
  ];

  for (const eventType of eventTypes) {
    await prisma.notificationConfig.upsert({
      where: {
        shopId_eventType: { shopId: shop.id, eventType },
      },
      update: {},
      create: {
        shopId: shop.id,
        eventType,
        isEnabled: false,
      },
    });
  }
}

export default router;

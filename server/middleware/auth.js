import { getShopify } from "../config/shopify.js";
import { PrismaClient } from "@prisma/client";
import logger from "../utils/logger.js";

const prisma = new PrismaClient();

export async function verifySession(req, res, next) {
  try {
    const shopify = getShopify();
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Missing authorization header" });
    }

    const token = authHeader.replace("Bearer ", "");
    const payload = await shopify.session.decodeSessionToken(token);

    const shopDomain = payload.dest.replace("https://", "");
    const shop = await prisma.shop.findUnique({
      where: { shopDomain },
    });

    if (!shop || !shop.isActive) {
      return res.status(401).json({ error: "Shop not found or inactive" });
    }

    req.shop = shop;
    req.shopDomain = shopDomain;
    next();
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Session verification failed");
    return res.status(401).json({ error: "Invalid session" });
  }
}

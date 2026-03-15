import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import { verifySession } from "../../middleware/auth.js";
import { encrypt, decrypt } from "../../utils/crypto.js";
import { registerWebhooks } from "../../services/shopify.js";
import logger from "../../utils/logger.js";

const router = Router();
const prisma = new PrismaClient();

router.use(verifySession);

router.get("/", async (req, res) => {
  try {
    const shop = req.shop;

    const configs = await prisma.notificationConfig.findMany({
      where: { shopId: shop.id },
      include: {
        template: {
          select: { id: true, name: true, status: true },
        },
      },
    });

    res.json({
      shop: {
        shopDomain: shop.shopDomain,
        whatsappConfigured: !!(shop.whatsappPhoneId && shop.whatsappAccessToken),
        whatsappPhoneId: shop.whatsappPhoneId || null,
        isActive: shop.isActive,
      },
      notificationConfigs: configs,
    });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to fetch settings");
    res.status(500).json({ error: "Failed to fetch settings" });
  }
});

router.put("/whatsapp", async (req, res) => {
  try {
    const { phoneId, businessId, accessToken } = req.body;

    if (!phoneId || typeof phoneId !== "string") {
      return res.status(400).json({ error: "Phone Number ID is required" });
    }
    if (!businessId || typeof businessId !== "string") {
      return res.status(400).json({ error: "Business Account ID is required" });
    }
    if (!accessToken || typeof accessToken !== "string") {
      return res.status(400).json({ error: "Access Token is required" });
    }

    await prisma.shop.update({
      where: { id: req.shop.id },
      data: {
        whatsappPhoneId: phoneId.trim(),
        whatsappBusinessId: businessId.trim(),
        whatsappAccessToken: encrypt(accessToken.trim()),
      },
    });

    logger.info(
      { shopDomain: req.shop.shopDomain, correlationId: req.correlationId },
      "WhatsApp credentials updated"
    );

    res.json({ success: true, whatsappConfigured: true });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to update WhatsApp settings");
    res.status(500).json({ error: "Failed to update WhatsApp settings" });
  }
});

router.put("/notifications/:eventType", async (req, res) => {
  try {
    const { eventType } = req.params;
    const { isEnabled, templateId } = req.body;

    const validEventTypes = [
      "ORDER_CONFIRMED",
      "ORDER_SHIPPED",
      "ORDER_DELIVERED",
      "ORDER_CANCELLED",
      "REFUND_ISSUED",
    ];

    if (!validEventTypes.includes(eventType)) {
      return res.status(400).json({ error: "Invalid event type" });
    }

    if (templateId) {
      const template = await prisma.messageTemplate.findFirst({
        where: { id: templateId, shopId: req.shop.id },
      });
      if (!template) {
        return res.status(400).json({ error: "Template not found" });
      }
    }

    const config = await prisma.notificationConfig.upsert({
      where: {
        shopId_eventType: { shopId: req.shop.id, eventType },
      },
      update: {
        isEnabled: isEnabled !== undefined ? isEnabled : undefined,
        templateId: templateId !== undefined ? templateId : undefined,
      },
      create: {
        shopId: req.shop.id,
        eventType,
        isEnabled: isEnabled || false,
        templateId: templateId || null,
      },
    });

    res.json({ config });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to update notification config");
    res.status(500).json({ error: "Failed to update notification config" });
  }
});

router.post("/register-webhooks", async (req, res) => {
  try {
    const results = await registerWebhooks(req.shop);
    res.json({ results });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to register webhooks");
    res.status(500).json({ error: "Failed to register webhooks" });
  }
});

export default router;

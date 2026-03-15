import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import { verifyShopifyWebhook } from "../middleware/webhookVerify.js";
import logger from "../utils/logger.js";

const router = Router();
const prisma = new PrismaClient();

router.post("/customers/data_request", verifyShopifyWebhook, async (req, res) => {
  try {
    const { shop_domain: shopDomain, customer } = req.body;
    const shopifyCustomerId = String(customer.id);

    logger.info(
      { shopDomain, shopifyCustomerId, correlationId: req.correlationId },
      "GDPR customer data request received"
    );

    const shop = await prisma.shop.findUnique({ where: { shopDomain } });
    if (!shop) {
      return res.status(200).json({ message: "Shop not found, no data stored" });
    }

    const customerRecord = await prisma.customer.findUnique({
      where: {
        shopId_shopifyCustomerId: {
          shopId: shop.id,
          shopifyCustomerId,
        },
      },
      include: {
        messageLogs: {
          select: {
            eventType: true,
            templateName: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    res.status(200).json({
      message: "Data request acknowledged",
      data: customerRecord
        ? {
            phone: customerRecord.phone,
            optedIn: customerRecord.optedIn,
            messageLogs: customerRecord.messageLogs,
          }
        : null,
    });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "GDPR data request failed");
    res.status(200).json({ message: "Request acknowledged" });
  }
});

router.post("/customers/redact", verifyShopifyWebhook, async (req, res) => {
  try {
    const { shop_domain: shopDomain, customer } = req.body;
    const shopifyCustomerId = String(customer.id);

    logger.info(
      { shopDomain, shopifyCustomerId, correlationId: req.correlationId },
      "GDPR customer redact request received"
    );

    const shop = await prisma.shop.findUnique({ where: { shopDomain } });
    if (shop) {
      const customerRecord = await prisma.customer.findUnique({
        where: {
          shopId_shopifyCustomerId: {
            shopId: shop.id,
            shopifyCustomerId,
          },
        },
      });

      if (customerRecord) {
        await prisma.messageLog.deleteMany({
          where: { customerId: customerRecord.id },
        });
        await prisma.customer.delete({
          where: { id: customerRecord.id },
        });
      }
    }

    logger.info(
      { shopDomain, shopifyCustomerId, correlationId: req.correlationId },
      "Customer data redacted"
    );

    res.status(200).json({ message: "Customer data deleted" });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "GDPR customer redact failed");
    res.status(200).json({ message: "Request acknowledged" });
  }
});

router.post("/shop/redact", verifyShopifyWebhook, async (req, res) => {
  try {
    const { shop_domain: shopDomain } = req.body;

    logger.info(
      { shopDomain, correlationId: req.correlationId },
      "GDPR shop redact request received"
    );

    const shop = await prisma.shop.findUnique({ where: { shopDomain } });
    if (shop) {
      await prisma.messageLog.deleteMany({ where: { shopId: shop.id } });
      await prisma.customer.deleteMany({ where: { shopId: shop.id } });
      await prisma.notificationConfig.deleteMany({ where: { shopId: shop.id } });
      await prisma.messageTemplate.deleteMany({ where: { shopId: shop.id } });
      await prisma.shop.delete({ where: { id: shop.id } });
    }

    logger.info({ shopDomain, correlationId: req.correlationId }, "Shop data redacted");

    res.status(200).json({ message: "Shop data deleted" });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "GDPR shop redact failed");
    res.status(200).json({ message: "Request acknowledged" });
  }
});

export default router;

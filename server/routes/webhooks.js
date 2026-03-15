import { Router } from "express";
import { verifyShopifyWebhook } from "../middleware/webhookVerify.js";
import { processWebhookEvent } from "../services/message.js";
import { updateMessageStatus } from "../services/whatsapp.js";
import logger from "../utils/logger.js";

const router = Router();

const TOPIC_EVENT_MAP = {
  "orders/create": "ORDER_CONFIRMED",
  "orders/cancelled": "ORDER_CANCELLED",
  "orders/updated": "ORDER_UPDATED",
  "fulfillments/create": "ORDER_SHIPPED",
  "fulfillments/update": "FULFILLMENT_UPDATED",
  "refunds/create": "REFUND_ISSUED",
};

router.post("/", verifyShopifyWebhook, async (req, res) => {
  const topic = req.webhookTopic;
  const shopDomain = req.shopDomain;

  logger.info(
    { topic, shopDomain, correlationId: req.correlationId },
    "Webhook received"
  );

  res.status(200).json({ received: true });

  try {
    const eventType = TOPIC_EVENT_MAP[topic];
    if (!eventType) {
      logger.debug({ topic }, "Unhandled webhook topic");
      return;
    }

    await processWebhookEvent({
      shopDomain,
      eventType,
      topic,
      payload: req.body,
    });
  } catch (err) {
    logger.error(
      { err, topic, shopDomain, correlationId: req.correlationId },
      "Webhook processing failed"
    );
  }
});

router.post("/whatsapp/status", async (req, res) => {
  try {
    const { entry } = req.body;
    if (!entry || !Array.isArray(entry)) {
      return res.status(200).json({ received: true });
    }

    for (const e of entry) {
      const changes = e.changes || [];
      for (const change of changes) {
        if (change.field !== "messages") continue;

        const statuses = change.value?.statuses || [];
        for (const status of statuses) {
          await updateMessageStatus(
            status.id,
            status.status,
            status.timestamp
          );
        }

        const messages = change.value?.messages || [];
        if (messages.length > 0) {
          logger.info(
            { messageCount: messages.length },
            "Inbound WhatsApp messages received (future: two-way)"
          );
        }
      }
    }

    res.status(200).json({ received: true });
  } catch (err) {
    logger.error({ err }, "WhatsApp status webhook processing failed");
    res.status(200).json({ received: true });
  }
});

router.get("/whatsapp/status", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  res.status(403).json({ error: "Forbidden" });
});

export default router;

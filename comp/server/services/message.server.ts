import prisma from "../../app/db.server";
import { getMessageQueue } from "./queue.server";
import type { OrderData } from "./whatsapp.server";
import pino from "pino";

const logger = pino({ level: process.env.NODE_ENV === "production" ? "info" : "debug" });

export async function processOrderEvent({
  shopDomain,
  eventType,
  topic,
  payload,
}: {
  shopDomain: string;
  eventType: string;
  topic?: string;
  payload: Record<string, unknown>;
}) {
  const shop = await prisma.whatsAppConfig.findUnique({ where: { shopDomain } });
  if (!shop?.isActive || !shop.whatsappPhoneId || !shop.whatsappAccessToken) {
    logger.debug({ shopDomain }, "WhatsApp not configured for shop");
    return;
  }

  const config = await prisma.notificationConfig.findUnique({
    where: { shopDomain_eventType: { shopDomain, eventType } },
    include: { template: true },
  });

  if (!config?.isEnabled || !config.template || config.template.status !== "APPROVED") {
    logger.debug({ shopDomain, eventType }, "Notification not enabled or template not approved");
    return;
  }

  const orderData = extractOrderData(topic || "", payload);
  if (!orderData.phone) {
    logger.debug({ shopDomain, eventType }, "No phone number in order data");
    return;
  }

  const customer = await prisma.customer.findUnique({
    where: {
      shopDomain_shopifyCustomerId: {
        shopDomain,
        shopifyCustomerId: orderData.shopifyCustomerId,
      },
    },
  });

  if (!customer?.optedIn) {
    logger.debug({ shopDomain, eventType }, "Customer not opted in");
    return;
  }

  const messageLog = await prisma.messageLog.create({
    data: {
      shopDomain,
      customerId: customer.id,
      eventType,
      templateName: config.template.name,
      status: "QUEUED",
      metadata: {
        orderNumber: orderData.orderNumber,
        totalPrice: orderData.totalPrice,
      },
    },
  });

  const queue = getMessageQueue();
  await queue.add(
    "send-whatsapp",
    {
      messageLogId: messageLog.id,
      shopDomain,
      whatsappPhoneId: shop.whatsappPhoneId,
      whatsappAccessToken: shop.whatsappAccessToken,
      phoneNumber: customer.phone,
      templateName: config.template.name,
      languageCode: config.template.language,
      orderData,
    },
    {
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
    }
  );

  logger.info({ shopDomain, eventType, messageLogId: messageLog.id }, "Message queued");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type WebhookPayload = Record<string, any>;

function extractOrderData(topic: string, rawPayload: Record<string, unknown>): OrderData {
  const p = rawPayload as WebhookPayload;

  const base: OrderData = {
    customerFirstName: p.customer?.first_name || "Customer",
    customerLastName: p.customer?.last_name || "",
    phone:
      p.customer?.phone ||
      p.shipping_address?.phone ||
      p.billing_address?.phone ||
      null,
    email: p.customer?.email || null,
    orderNumber: p.order_number || p.name || "",
    totalPrice: p.total_price || p.current_total_price || "",
    currency: p.currency || "",
    storeName: p.source_name || "",
    shopifyCustomerId: String(p.customer?.id || ""),
  };

  if (topic === "fulfillments/create" || topic === "fulfillments/update") {
    base.trackingUrl = p.tracking_url || p.tracking_urls?.[0] || "";
    base.trackingNumber = p.tracking_number || "";
    base.trackingCompany = p.tracking_company || "";
  }

  if (topic === "refunds/create") {
    const transactions = Array.isArray(p.transactions) ? p.transactions : [];
    base.refundAmount = transactions.reduce(
      (sum: number, t: { amount?: string }) => sum + parseFloat(t.amount || "0"),
      0
    );
  }

  if (base.phone) {
    base.phone = base.phone.replace(/[^+\d]/g, "");
    if (!base.phone.startsWith("+")) {
      base.phone = `+${base.phone}`;
    }
  }

  return base;
}

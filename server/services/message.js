import { PrismaClient } from "@prisma/client";
import { getMessageQueue } from "../workers/messageWorker.js";
import logger from "../utils/logger.js";

const prisma = new PrismaClient();

export async function processWebhookEvent({ shopDomain, eventType, topic, payload }) {
  const shop = await prisma.shop.findUnique({ where: { shopDomain } });
  if (!shop || !shop.isActive) {
    logger.debug({ shopDomain }, "Shop not found or inactive");
    return;
  }

  if (!shop.whatsappPhoneId || !shop.whatsappAccessToken) {
    logger.debug({ shopDomain }, "WhatsApp not configured for shop");
    return;
  }

  const config = await prisma.notificationConfig.findUnique({
    where: {
      shopId_eventType: { shopId: shop.id, eventType },
    },
    include: { template: true },
  });

  if (!config || !config.isEnabled || !config.template) {
    logger.debug({ shopDomain, eventType }, "Notification not enabled or no template assigned");
    return;
  }

  if (config.template.status !== "APPROVED") {
    logger.debug({ shopDomain, eventType }, "Template not approved yet");
    return;
  }

  const orderData = extractOrderData(topic, payload);
  if (!orderData.phone) {
    logger.debug({ shopDomain, eventType }, "No phone number found in order data");
    return;
  }

  const customer = await findOrCreateCustomer(shop.id, orderData);
  if (!customer || !customer.optedIn) {
    logger.debug({ shopDomain, eventType }, "Customer not opted in");
    return;
  }

  const messageLog = await prisma.messageLog.create({
    data: {
      shopId: shop.id,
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
      shopId: shop.id,
      phoneNumber: customer.phone,
      templateName: config.template.name,
      languageCode: config.template.language,
      orderData,
    },
    {
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 5000,
      },
      removeOnComplete: 100,
      removeOnFail: 500,
    }
  );

  logger.info(
    { shopDomain, eventType, messageLogId: messageLog.id },
    "Message queued for delivery"
  );
}

function extractOrderData(topic, payload) {
  const base = {
    customerFirstName: payload.customer?.first_name || "Customer",
    customerLastName: payload.customer?.last_name || "",
    phone: payload.customer?.phone || payload.shipping_address?.phone || payload.billing_address?.phone,
    email: payload.customer?.email,
    orderNumber: payload.order_number || payload.name,
    totalPrice: payload.total_price || payload.current_total_price,
    currency: payload.currency,
    storeName: payload.source_name || "",
    shopifyCustomerId: String(payload.customer?.id || ""),
  };

  if (topic === "fulfillments/create" || topic === "fulfillments/update") {
    base.trackingUrl = payload.tracking_url || payload.tracking_urls?.[0] || "";
    base.trackingNumber = payload.tracking_number || "";
    base.trackingCompany = payload.tracking_company || "";
    base.orderNumber = payload.order_id;
  }

  if (topic === "refunds/create") {
    const totalRefund = payload.transactions?.reduce(
      (sum, t) => sum + parseFloat(t.amount || 0),
      0
    );
    base.refundAmount = totalRefund || 0;
  }

  if (base.phone) {
    base.phone = base.phone.replace(/[^+\d]/g, "");
    if (!base.phone.startsWith("+")) {
      base.phone = `+${base.phone}`;
    }
  }

  return base;
}

async function findOrCreateCustomer(shopId, orderData) {
  if (!orderData.shopifyCustomerId || !orderData.phone) return null;

  const existing = await prisma.customer.findUnique({
    where: {
      shopId_shopifyCustomerId: {
        shopId,
        shopifyCustomerId: orderData.shopifyCustomerId,
      },
    },
  });

  if (existing) return existing;

  return null;
}

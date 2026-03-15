import axios from "axios";
import { PrismaClient } from "@prisma/client";
import { decrypt } from "../utils/crypto.js";
import whatsappConfig from "../config/whatsapp.js";
import logger from "../utils/logger.js";

const prisma = new PrismaClient();

function createClient(accessToken) {
  return axios.create({
    baseURL: whatsappConfig.baseUrl,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    timeout: 30000,
  });
}

export async function sendTemplateMessage({
  shop,
  phoneNumber,
  templateName,
  languageCode = "en_US",
  components = [],
}) {
  const accessToken = decrypt(shop.whatsappAccessToken);
  if (!accessToken || !shop.whatsappPhoneId) {
    throw new Error("WhatsApp not configured for this shop");
  }

  const client = createClient(accessToken);

  const payload = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: phoneNumber,
    type: "template",
    template: {
      name: templateName,
      language: { code: languageCode },
      components,
    },
  };

  const response = await client.post(
    `/${shop.whatsappPhoneId}/messages`,
    payload
  );

  const messageId = response.data?.messages?.[0]?.id;

  logger.info(
    {
      phoneNumber: phoneNumber.slice(0, 4) + "****",
      templateName,
      messageId,
    },
    "WhatsApp message sent"
  );

  return { messageId, status: "SENT" };
}

export async function submitTemplate({
  shop,
  name,
  language,
  category,
  components,
}) {
  const accessToken = decrypt(shop.whatsappAccessToken);
  if (!accessToken || !shop.whatsappBusinessId) {
    throw new Error("WhatsApp not configured for this shop");
  }

  const client = createClient(accessToken);

  const payload = {
    name,
    language,
    category,
    components,
  };

  const response = await client.post(
    `/${shop.whatsappBusinessId}/message_templates`,
    payload
  );

  return {
    templateId: response.data?.id,
    status: response.data?.status || "PENDING",
  };
}

export async function getTemplateStatus({ shop, templateName }) {
  const accessToken = decrypt(shop.whatsappAccessToken);
  if (!accessToken || !shop.whatsappBusinessId) {
    throw new Error("WhatsApp not configured for this shop");
  }

  const client = createClient(accessToken);

  const response = await client.get(
    `/${shop.whatsappBusinessId}/message_templates`,
    {
      params: { name: templateName },
    }
  );

  const templates = response.data?.data || [];
  return templates[0] || null;
}

export async function deleteTemplate({ shop, templateName }) {
  const accessToken = decrypt(shop.whatsappAccessToken);
  if (!accessToken || !shop.whatsappBusinessId) {
    throw new Error("WhatsApp not configured for this shop");
  }

  const client = createClient(accessToken);

  await client.delete(
    `/${shop.whatsappBusinessId}/message_templates`,
    { params: { name: templateName } }
  );
}

export async function updateMessageStatus(whatsappMessageId, status, timestamp) {
  const statusMap = {
    sent: "SENT",
    delivered: "DELIVERED",
    read: "READ",
    failed: "FAILED",
  };

  const mappedStatus = statusMap[status];
  if (!mappedStatus) return;

  const updateData = { status: mappedStatus };

  if (mappedStatus === "DELIVERED") {
    updateData.deliveredAt = new Date(parseInt(timestamp, 10) * 1000);
  } else if (mappedStatus === "READ") {
    updateData.readAt = new Date(parseInt(timestamp, 10) * 1000);
  }

  const log = await prisma.messageLog.findFirst({
    where: { whatsappMessageId },
  });

  if (log) {
    await prisma.messageLog.update({
      where: { id: log.id },
      data: updateData,
    });

    logger.debug(
      { whatsappMessageId, status: mappedStatus },
      "Message status updated"
    );
  }
}

export function buildOrderComponents(orderData) {
  const params = [];

  if (orderData.customerFirstName) {
    params.push({ type: "text", text: orderData.customerFirstName });
  }
  if (orderData.orderNumber) {
    params.push({ type: "text", text: String(orderData.orderNumber) });
  }
  if (orderData.totalPrice) {
    params.push({
      type: "text",
      text: `${orderData.currency || "$"}${orderData.totalPrice}`,
    });
  }
  if (orderData.trackingUrl) {
    params.push({ type: "text", text: orderData.trackingUrl });
  }
  if (orderData.storeName) {
    params.push({ type: "text", text: orderData.storeName });
  }

  if (params.length === 0) return [];

  return [
    {
      type: "body",
      parameters: params,
    },
  ];
}

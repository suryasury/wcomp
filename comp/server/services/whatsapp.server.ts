import axios, { type AxiosInstance } from "axios";
import { decrypt } from "../utils/crypto.server";
import prisma from "../../app/db.server";
import pino from "pino";

const logger = pino({ level: process.env.NODE_ENV === "production" ? "info" : "debug" });

const WA_API_VERSION = process.env.WHATSAPP_API_VERSION || "v18.0";
const WA_BASE_URL = `https://graph.facebook.com/${WA_API_VERSION}`;

function createClient(accessToken: string): AxiosInstance {
  return axios.create({
    baseURL: WA_BASE_URL,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    timeout: 30000,
  });
}

export interface OrderData {
  customerFirstName: string;
  customerLastName: string;
  phone: string | null;
  email: string | null;
  orderNumber: string;
  totalPrice: string;
  currency: string;
  storeName: string;
  shopifyCustomerId: string;
  trackingUrl?: string;
  trackingNumber?: string;
  trackingCompany?: string;
  refundAmount?: number;
}

export async function sendTemplateMessage({
  whatsappPhoneId,
  accessToken,
  phoneNumber,
  templateName,
  languageCode = "en_US",
  components = [],
}: {
  whatsappPhoneId: string;
  accessToken: string;
  phoneNumber: string;
  templateName: string;
  languageCode?: string;
  components?: Array<Record<string, unknown>>;
}) {
  const token = decrypt(accessToken);
  const client = createClient(token);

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

  const response = await client.post(`/${whatsappPhoneId}/messages`, payload);
  const messageId = response.data?.messages?.[0]?.id;

  logger.info({ templateName, messageId }, "WhatsApp message sent");
  return { messageId, status: "SENT" };
}

export async function submitTemplate({
  whatsappBusinessId,
  accessToken,
  name,
  language,
  category,
  components,
}: {
  whatsappBusinessId: string;
  accessToken: string;
  name: string;
  language: string;
  category: string;
  components: Array<Record<string, unknown>>;
}) {
  const token = decrypt(accessToken);
  const client = createClient(token);

  const response = await client.post(
    `/${whatsappBusinessId}/message_templates`,
    { name, language, category, components }
  );

  return {
    templateId: response.data?.id as string,
    status: (response.data?.status as string) || "PENDING",
  };
}

export async function getTemplateStatus({
  whatsappBusinessId,
  accessToken,
  templateName,
}: {
  whatsappBusinessId: string;
  accessToken: string;
  templateName: string;
}) {
  const token = decrypt(accessToken);
  const client = createClient(token);

  const response = await client.get(
    `/${whatsappBusinessId}/message_templates`,
    { params: { name: templateName } }
  );

  const templates = response.data?.data || [];
  return templates[0] || null;
}

export async function deleteWhatsAppTemplate({
  whatsappBusinessId,
  accessToken,
  templateName,
}: {
  whatsappBusinessId: string;
  accessToken: string;
  templateName: string;
}) {
  const token = decrypt(accessToken);
  const client = createClient(token);

  await client.delete(`/${whatsappBusinessId}/message_templates`, {
    params: { name: templateName },
  });
}

export async function updateMessageStatus(
  whatsappMessageId: string,
  status: string,
  timestamp: string
) {
  const statusMap: Record<string, string> = {
    sent: "SENT",
    delivered: "DELIVERED",
    read: "READ",
    failed: "FAILED",
  };

  const mappedStatus = statusMap[status];
  if (!mappedStatus) return;

  const updateData: Record<string, unknown> = { status: mappedStatus };
  if (mappedStatus === "DELIVERED") {
    updateData.deliveredAt = new Date(parseInt(timestamp, 10) * 1000);
  } else if (mappedStatus === "READ") {
    updateData.readAt = new Date(parseInt(timestamp, 10) * 1000);
  }

  const log = await prisma.messageLog.findFirst({ where: { whatsappMessageId } });
  if (log) {
    await prisma.messageLog.update({ where: { id: log.id }, data: updateData });
    logger.debug({ whatsappMessageId, status: mappedStatus }, "Message status updated");
  }
}

export function buildOrderComponents(orderData: OrderData) {
  const params: Array<{ type: string; text: string }> = [];

  if (orderData.customerFirstName) {
    params.push({ type: "text", text: orderData.customerFirstName });
  }
  if (orderData.orderNumber) {
    params.push({ type: "text", text: String(orderData.orderNumber) });
  }
  if (orderData.totalPrice) {
    params.push({ type: "text", text: `${orderData.currency || "$"}${orderData.totalPrice}` });
  }
  if (orderData.trackingUrl) {
    params.push({ type: "text", text: orderData.trackingUrl });
  }
  if (orderData.storeName) {
    params.push({ type: "text", text: orderData.storeName });
  }

  if (params.length === 0) return [];
  return [{ type: "body", parameters: params }];
}

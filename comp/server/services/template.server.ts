/* eslint-disable @typescript-eslint/no-explicit-any */
import prisma from "../../app/db.server";
import {
  submitTemplate,
  getTemplateStatus,
  deleteWhatsAppTemplate,
} from "./whatsapp.server";

const DEFAULT_TEMPLATES = [
  {
    name: "order_confirmation",
    category: "UTILITY",
    language: "en_US",
    headerText: "Order Confirmed",
    bodyText:
      "Hi {{1}}, your order #{{2}} has been confirmed! Total: {{3}}. Thank you for shopping with {{4}}!",
    footerText: "Reply STOP to unsubscribe",
  },
  {
    name: "order_shipped",
    category: "UTILITY",
    language: "en_US",
    headerText: "Order Shipped",
    bodyText:
      "Hi {{1}}, great news! Your order #{{2}} has been shipped. Track your delivery here: {{3}}",
    footerText: "Reply STOP to unsubscribe",
  },
  {
    name: "order_delivered",
    category: "UTILITY",
    language: "en_US",
    headerText: "Order Delivered",
    bodyText:
      "Hi {{1}}, your order #{{2}} has been delivered! We hope you love it. Thank you for shopping with {{3}}!",
    footerText: "Reply STOP to unsubscribe",
  },
  {
    name: "order_cancelled",
    category: "UTILITY",
    language: "en_US",
    headerText: "Order Cancelled",
    bodyText:
      "Hi {{1}}, your order #{{2}} has been cancelled. If a payment was made, a refund will be processed shortly.",
    footerText: "Reply STOP to unsubscribe",
  },
  {
    name: "refund_issued",
    category: "UTILITY",
    language: "en_US",
    headerText: "Refund Issued",
    bodyText:
      "Hi {{1}}, a refund of {{2}} has been issued for your order #{{3}}. It may take 5-10 business days to appear.",
    footerText: "Reply STOP to unsubscribe",
  },
];

async function ensureWhatsAppConfig(shopDomain: string) {
  await prisma.whatsAppConfig.upsert({
    where: { shopDomain },
    update: {},
    create: { shopDomain },
  });
}

export async function seedDefaultTemplates(shopDomain: string) {
  await ensureWhatsAppConfig(shopDomain);
  const results = [];
  for (const tpl of DEFAULT_TEMPLATES) {
    const existing = await prisma.messageTemplate.findUnique({
      where: { shopDomain_name: { shopDomain, name: tpl.name } },
    });
    if (!existing) {
      const created = await prisma.messageTemplate.create({
        data: { shopDomain, ...tpl },
      });
      results.push(created);
    }
  }
  return results;
}

export async function createTemplate(
  shopDomain: string,
  data: {
    name: string;
    language?: string;
    category?: string;
    headerText?: string;
    bodyText: string;
    footerText?: string;
    buttons?: unknown;
  }
) {
  await ensureWhatsAppConfig(shopDomain);
  return prisma.messageTemplate.create({
    data: {
      shopDomain,
      name: data.name,
      language: data.language || "en_US",
      category: data.category || "UTILITY",
      headerText: data.headerText,
      bodyText: data.bodyText,
      footerText: data.footerText,
      buttons: data.buttons as any,
      status: "PENDING",
    },
  });
}

export async function updateTemplate(
  shopDomain: string,
  templateId: string,
  data: { headerText?: string; bodyText?: string; footerText?: string; buttons?: unknown }
) {
  const template = await prisma.messageTemplate.findFirst({
    where: { id: templateId, shopDomain },
  });
  if (!template) throw new Error("Template not found");

  return prisma.messageTemplate.update({
    where: { id: templateId },
    data: {
      headerText: data.headerText,
      bodyText: data.bodyText,
      footerText: data.footerText,
      buttons: data.buttons as any,
      status: "PENDING",
    },
  });
}

export async function submitTemplateForApproval(shopDomain: string, templateId: string) {
  const template = await prisma.messageTemplate.findFirst({
    where: { id: templateId, shopDomain },
  });
  if (!template) throw new Error("Template not found");

  const shop = await prisma.whatsAppConfig.findUnique({ where: { shopDomain } });
  if (!shop?.whatsappBusinessId || !shop.whatsappAccessToken) {
    throw new Error("WhatsApp not configured");
  }

  const components: Array<Record<string, unknown>> = [];
  if (template.headerText) {
    components.push({ type: "HEADER", format: "TEXT", text: template.headerText });
  }
  components.push({ type: "BODY", text: template.bodyText });
  if (template.footerText) {
    components.push({ type: "FOOTER", text: template.footerText });
  }

  const result = await submitTemplate({
    whatsappBusinessId: shop.whatsappBusinessId,
    accessToken: shop.whatsappAccessToken,
    name: template.name,
    language: template.language,
    category: template.category,
    components,
  });

  await prisma.messageTemplate.update({
    where: { id: templateId },
    data: { whatsappTemplateId: result.templateId, status: result.status },
  });

  return result;
}

export async function syncTemplateStatus(shopDomain: string, templateId: string) {
  const template = await prisma.messageTemplate.findFirst({
    where: { id: templateId, shopDomain },
  });
  if (!template) throw new Error("Template not found");

  const shop = await prisma.whatsAppConfig.findUnique({ where: { shopDomain } });
  if (!shop?.whatsappBusinessId || !shop.whatsappAccessToken) {
    throw new Error("WhatsApp not configured");
  }

  const waTemplate = await getTemplateStatus({
    whatsappBusinessId: shop.whatsappBusinessId,
    accessToken: shop.whatsappAccessToken,
    templateName: template.name,
  });

  if (waTemplate) {
    await prisma.messageTemplate.update({
      where: { id: templateId },
      data: { status: waTemplate.status },
    });
    return waTemplate.status as string;
  }
  return template.status;
}

export async function removeTemplate(shopDomain: string, templateId: string) {
  const template = await prisma.messageTemplate.findFirst({
    where: { id: templateId, shopDomain },
  });
  if (!template) throw new Error("Template not found");

  if (template.whatsappTemplateId) {
    const shop = await prisma.whatsAppConfig.findUnique({ where: { shopDomain } });
    if (shop?.whatsappBusinessId && shop.whatsappAccessToken) {
      await deleteWhatsAppTemplate({
        whatsappBusinessId: shop.whatsappBusinessId,
        accessToken: shop.whatsappAccessToken,
        templateName: template.name,
      });
    }
  }

  await prisma.notificationConfig.updateMany({
    where: { templateId },
    data: { templateId: null },
  });
  await prisma.messageTemplate.delete({ where: { id: templateId } });
}

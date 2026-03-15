import { PrismaClient } from "@prisma/client";
import { submitTemplate, getTemplateStatus, deleteTemplate } from "./whatsapp.js";
import logger from "../utils/logger.js";

const prisma = new PrismaClient();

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

export async function seedDefaultTemplates(shopId) {
  const results = [];

  for (const tpl of DEFAULT_TEMPLATES) {
    const existing = await prisma.messageTemplate.findUnique({
      where: { shopId_name: { shopId, name: tpl.name } },
    });

    if (!existing) {
      const created = await prisma.messageTemplate.create({
        data: { shopId, ...tpl },
      });
      results.push(created);
    }
  }

  return results;
}

export async function createTemplate(shopId, data) {
  const { name, language, category, headerText, bodyText, footerText, buttons } = data;

  return prisma.messageTemplate.create({
    data: {
      shopId,
      name,
      language: language || "en_US",
      category: category || "UTILITY",
      headerText,
      bodyText,
      footerText,
      buttons: buttons || null,
      status: "PENDING",
    },
  });
}

export async function updateTemplate(shopId, templateId, data) {
  const template = await prisma.messageTemplate.findFirst({
    where: { id: templateId, shopId },
  });

  if (!template) {
    throw new Error("Template not found");
  }

  return prisma.messageTemplate.update({
    where: { id: templateId },
    data: {
      headerText: data.headerText,
      bodyText: data.bodyText,
      footerText: data.footerText,
      buttons: data.buttons || null,
      status: "PENDING",
    },
  });
}

export async function submitTemplateForApproval(shop, templateId) {
  const template = await prisma.messageTemplate.findFirst({
    where: { id: templateId, shopId: shop.id },
  });

  if (!template) {
    throw new Error("Template not found");
  }

  const components = [];

  if (template.headerText) {
    components.push({
      type: "HEADER",
      format: "TEXT",
      text: template.headerText,
    });
  }

  components.push({
    type: "BODY",
    text: template.bodyText,
  });

  if (template.footerText) {
    components.push({
      type: "FOOTER",
      text: template.footerText,
    });
  }

  if (template.buttons) {
    components.push({
      type: "BUTTONS",
      buttons: template.buttons,
    });
  }

  const result = await submitTemplate({
    shop,
    name: template.name,
    language: template.language,
    category: template.category,
    components,
  });

  await prisma.messageTemplate.update({
    where: { id: templateId },
    data: {
      whatsappTemplateId: result.templateId,
      status: result.status,
    },
  });

  return result;
}

export async function syncTemplateStatus(shop, templateId) {
  const template = await prisma.messageTemplate.findFirst({
    where: { id: templateId, shopId: shop.id },
  });

  if (!template) {
    throw new Error("Template not found");
  }

  const waTemplate = await getTemplateStatus({
    shop,
    templateName: template.name,
  });

  if (waTemplate) {
    await prisma.messageTemplate.update({
      where: { id: templateId },
      data: { status: waTemplate.status },
    });
    return waTemplate.status;
  }

  return template.status;
}

export async function removeTemplate(shop, templateId) {
  const template = await prisma.messageTemplate.findFirst({
    where: { id: templateId, shopId: shop.id },
  });

  if (!template) {
    throw new Error("Template not found");
  }

  if (template.whatsappTemplateId) {
    await deleteTemplate({ shop, templateName: template.name });
  }

  await prisma.notificationConfig.updateMany({
    where: { templateId },
    data: { templateId: null },
  });

  await prisma.messageTemplate.delete({ where: { id: templateId } });
}

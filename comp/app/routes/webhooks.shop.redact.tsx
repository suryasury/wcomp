import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);

  const config = await db.whatsAppConfig.findUnique({ where: { shopDomain: shop } });
  if (config) {
    await db.messageLog.deleteMany({ where: { shopDomain: shop } });
    await db.customer.deleteMany({ where: { shopDomain: shop } });
    await db.notificationConfig.deleteMany({ where: { shopDomain: shop } });
    await db.messageTemplate.deleteMany({ where: { shopDomain: shop } });
    await db.whatsAppConfig.delete({ where: { shopDomain: shop } });
    console.log(`GDPR shop redact completed for ${shop}`);
  }

  await db.session.deleteMany({ where: { shop } });

  return new Response();
};

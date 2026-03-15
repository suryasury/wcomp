import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import db from "../db.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);

  const body = payload as { customer?: { id?: string | number } };
  const shopifyCustomerId = String(body.customer?.id || "");

  if (shopifyCustomerId) {
    const customer = await db.customer.findUnique({
      where: { shopDomain_shopifyCustomerId: { shopDomain: shop, shopifyCustomerId } },
      include: {
        messageLogs: {
          select: { eventType: true, templateName: true, status: true, createdAt: true },
        },
      },
    });

    if (customer) {
      console.log(`GDPR data request: found customer data for ${shop}/${shopifyCustomerId}`);
    }
  }

  return new Response();
};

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
    });

    if (customer) {
      await db.messageLog.deleteMany({ where: { customerId: customer.id } });
      await db.customer.delete({ where: { id: customer.id } });
      console.log(`GDPR customer redact completed for ${shop}/${shopifyCustomerId}`);
    }
  }

  return new Response();
};

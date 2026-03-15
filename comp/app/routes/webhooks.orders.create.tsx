import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { processOrderEvent } from "../../server/services/message.server";

export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, topic, payload } = await authenticate.webhook(request);
  console.log(`Received ${topic} webhook for ${shop}`);

  await processOrderEvent({
    shopDomain: shop,
    eventType: "ORDER_CONFIRMED",
    topic,
    payload: payload as Record<string, unknown>,
  });

  return new Response();
};

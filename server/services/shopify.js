import axios from "axios";
import { decrypt } from "../utils/crypto.js";
import config from "../config/env.js";
import logger from "../utils/logger.js";

function createShopifyClient(shopDomain, accessToken) {
  const decryptedToken = decrypt(accessToken);

  return axios.create({
    baseURL: `https://${shopDomain}/admin/api/${config.shopify.apiVersion}`,
    headers: {
      "X-Shopify-Access-Token": decryptedToken,
      "Content-Type": "application/json",
    },
    timeout: 30000,
  });
}

export async function getOrder(shop, orderId) {
  const client = createShopifyClient(shop.shopDomain, shop.accessToken);
  const response = await client.get(`/orders/${orderId}.json`);
  return response.data.order;
}

export async function getCustomer(shop, customerId) {
  const client = createShopifyClient(shop.shopDomain, shop.accessToken);
  const response = await client.get(`/customers/${customerId}.json`);
  return response.data.customer;
}

export async function getShopInfo(shop) {
  const client = createShopifyClient(shop.shopDomain, shop.accessToken);
  const response = await client.get("/shop.json");
  return response.data.shop;
}

export async function registerWebhooks(shop) {
  const client = createShopifyClient(shop.shopDomain, shop.accessToken);

  const webhookTopics = [
    "orders/create",
    "orders/cancelled",
    "orders/updated",
    "fulfillments/create",
    "fulfillments/update",
    "refunds/create",
  ];

  const results = [];
  for (const topic of webhookTopics) {
    try {
      const response = await client.post("/webhooks.json", {
        webhook: {
          topic,
          address: `${config.shopify.appUrl}/webhooks`,
          format: "json",
        },
      });
      results.push({ topic, id: response.data.webhook.id, status: "created" });
    } catch (err) {
      if (err.response?.status === 422) {
        results.push({ topic, status: "already_exists" });
      } else {
        logger.error({ err, topic }, "Failed to register webhook");
        results.push({ topic, status: "error", error: err.message });
      }
    }
  }

  return results;
}

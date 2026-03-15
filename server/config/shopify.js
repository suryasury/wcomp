import { shopifyApi, LATEST_API_VERSION } from "@shopify/shopify-api";
import "@shopify/shopify-api/adapters/node";
import config from "./env.js";

let shopify;

export function initShopify() {
  shopify = shopifyApi({
    apiKey: config.shopify.apiKey,
    apiSecretKey: config.shopify.apiSecret,
    scopes: config.shopify.scopes.split(","),
    hostName: new URL(config.shopify.appUrl).hostname,
    hostScheme: new URL(config.shopify.appUrl).protocol.replace(":", ""),
    apiVersion: config.shopify.apiVersion || LATEST_API_VERSION,
    isEmbeddedApp: true,
  });

  return shopify;
}

export function getShopify() {
  if (!shopify) {
    throw new Error("Shopify API not initialized. Call initShopify() first.");
  }
  return shopify;
}

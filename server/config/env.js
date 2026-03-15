const requiredVars = [
  "SHOPIFY_API_KEY",
  "SHOPIFY_API_SECRET",
  "DATABASE_URL",
  "REDIS_URL",
];

export function validateEnv() {
  const missing = requiredVars.filter((v) => !process.env[v]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`
    );
  }
}

const config = {
  shopify: {
    apiKey: process.env.SHOPIFY_API_KEY,
    apiSecret: process.env.SHOPIFY_API_SECRET,
    scopes: process.env.SHOPIFY_SCOPES || "read_orders,read_customers,read_products,read_fulfillments,read_checkouts",
    appUrl: process.env.SHOPIFY_APP_URL || "https://localhost:3000",
    apiVersion: process.env.SHOPIFY_API_VERSION || "2025-01",
  },
  database: {
    url: process.env.DATABASE_URL,
  },
  redis: {
    url: process.env.REDIS_URL || "redis://localhost:6379",
  },
  whatsapp: {
    apiVersion: process.env.WHATSAPP_API_VERSION || "v18.0",
    apiUrl: process.env.WHATSAPP_API_URL || "https://graph.facebook.com",
  },
  encryption: {
    key: process.env.ENCRYPTION_KEY,
  },
  app: {
    env: process.env.NODE_ENV || "development",
    port: parseInt(process.env.PORT, 10) || 3000,
    host: process.env.HOST || "localhost",
    isDev: process.env.NODE_ENV !== "production",
  },
};

export default config;

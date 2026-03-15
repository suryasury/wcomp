import "dotenv/config";
import express from "express";
import compression from "compression";
import helmet from "helmet";
import cors from "cors";
import { v4 as uuidv4 } from "uuid";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

import config, { validateEnv } from "./config/env.js";
import { initShopify } from "./config/shopify.js";
import logger from "./utils/logger.js";
import { apiLimiter, webhookLimiter } from "./middleware/rateLimiter.js";

import authRoutes from "./routes/auth.js";
import webhookRoutes from "./routes/webhooks.js";
import gdprRoutes from "./routes/gdpr.js";
import templateApiRoutes from "./routes/api/templates.js";
import settingsApiRoutes from "./routes/api/settings.js";
import analyticsApiRoutes from "./routes/api/analytics.js";
import customerApiRoutes from "./routes/api/customers.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

validateEnv();
initShopify();

const app = express();

app.use((req, _res, next) => {
  req.correlationId = req.headers["x-correlation-id"] || uuidv4();
  next();
});

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "https://cdn.shopify.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://cdn.shopify.com"],
        imgSrc: ["'self'", "data:", "https://cdn.shopify.com"],
        connectSrc: ["'self'", "https://*.myshopify.com", "https://*.shopify.com"],
        frameSrc: ["'self'", "https://*.myshopify.com", "https://admin.shopify.com"],
        frameAncestors: ["https://admin.shopify.com", "https://*.myshopify.com"],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);
app.use(compression());
app.use(cors({ origin: true, credentials: true }));

app.use(
  "/webhooks",
  webhookLimiter,
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf.toString("utf8");
    },
  })
);

app.use(
  "/webhooks/gdpr",
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf.toString("utf8");
    },
  })
);

app.use(express.json());

app.use(apiLimiter);

app.use("/auth", authRoutes);
app.use("/webhooks/gdpr", gdprRoutes);
app.use("/webhooks", webhookRoutes);
app.use("/api/templates", templateApiRoutes);
app.use("/api/settings", settingsApiRoutes);
app.use("/api/analytics", analyticsApiRoutes);
app.use("/api/customers", customerApiRoutes);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

if (!config.app.isDev) {
  const distPath = resolve(__dirname, "../web/dist");
  app.use(express.static(distPath));
  app.get("/*", (_req, res) => {
    res.sendFile(resolve(distPath, "index.html"));
  });
}

app.use((err, req, res, _next) => {
  logger.error({ err, correlationId: req.correlationId }, "Unhandled error");
  res.status(500).json({ error: "Internal server error" });
});

app.listen(config.app.port, () => {
  logger.info(
    { port: config.app.port, env: config.app.env },
    `Server running on port ${config.app.port}`
  );
});

export default app;

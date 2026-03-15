import pino from "pino";
import config from "../config/env.js";

const redactPaths = [
  "req.headers.authorization",
  "req.headers.cookie",
  'req.headers["x-shopify-access-token"]',
  "accessToken",
  "whatsappAccessToken",
  "password",
  "secret",
  "token",
];

const logger = pino({
  level: config.app.isDev ? "debug" : "info",
  transport: config.app.isDev
    ? { target: "pino-pretty", options: { colorize: true } }
    : undefined,
  redact: {
    paths: redactPaths,
    censor: "[REDACTED]",
  },
  serializers: {
    err: pino.stdSerializers.err,
    req: (req) => ({
      method: req.method,
      url: req.url,
      correlationId: req.correlationId,
    }),
  },
});

export default logger;

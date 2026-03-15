import { Worker, type ConnectionOptions } from "bullmq";
import { PrismaClient } from "@prisma/client";
import {
  sendTemplateMessage,
  buildOrderComponents,
  type OrderData,
} from "../services/whatsapp.server";
import pino from "pino";

const logger = pino({ level: process.env.NODE_ENV === "production" ? "info" : "debug" });
const prisma = new PrismaClient();

function getRedisConnectionConfig(): ConnectionOptions {
  const url = new URL(process.env.REDIS_URL || "redis://localhost:6379");
  return {
    host: url.hostname,
    port: parseInt(url.port || "6379", 10),
    password: url.password || undefined,
    maxRetriesPerRequest: null,
  };
}

interface MessageJob {
  messageLogId: string;
  shopDomain: string;
  whatsappPhoneId: string;
  whatsappAccessToken: string;
  phoneNumber: string;
  templateName: string;
  languageCode: string;
  orderData: OrderData;
}

const worker = new Worker<MessageJob>(
  "whatsapp-messages",
  async (job) => {
    const {
      messageLogId,
      whatsappPhoneId,
      whatsappAccessToken,
      phoneNumber,
      templateName,
      languageCode,
      orderData,
    } = job.data;

    logger.info(
      { messageLogId, templateName, attempt: job.attemptsMade + 1 },
      "Processing message job"
    );

    const components = buildOrderComponents(orderData);

    const result = await sendTemplateMessage({
      whatsappPhoneId,
      accessToken: whatsappAccessToken,
      phoneNumber,
      templateName,
      languageCode,
      components,
    });

    await prisma.messageLog.update({
      where: { id: messageLogId },
      data: {
        status: "SENT",
        whatsappMessageId: result.messageId,
        sentAt: new Date(),
      },
    });

    return result;
  },
  {
    connection: getRedisConnectionConfig(),
    concurrency: 5,
    limiter: { max: 50, duration: 1000 },
  }
);

worker.on("completed", (job) => {
  logger.debug({ jobId: job.id }, "Message job completed");
});

worker.on("failed", async (job, err) => {
  logger.error({ jobId: job?.id, err: err.message, attempts: job?.attemptsMade }, "Message job failed");

  if (job?.data.messageLogId) {
    try {
      await prisma.messageLog.update({
        where: { id: job.data.messageLogId },
        data: { status: "FAILED", errorMessage: err.message.slice(0, 500) },
      });
    } catch (dbErr) {
      logger.error({ dbErr }, "Failed to update message log on failure");
    }
  }
});

worker.on("error", (err) => {
  logger.error({ err: err.message }, "Worker error");
});

logger.info("WhatsApp message worker started");

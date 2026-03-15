import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import { PrismaClient } from "@prisma/client";
import { sendTemplateMessage, buildOrderComponents } from "../services/whatsapp.js";
import logger from "../utils/logger.js";
import config from "../config/env.js";

const prisma = new PrismaClient();

let messageQueue = null;
let connection = null;

function getConnection() {
  if (!connection) {
    connection = new IORedis(config.redis.url, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    });
  }
  return connection;
}

export function getMessageQueue() {
  if (!messageQueue) {
    messageQueue = new Queue("whatsapp-messages", {
      connection: getConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 500,
      },
    });
  }
  return messageQueue;
}

export function startMessageWorker() {
  const worker = new Worker(
    "whatsapp-messages",
    async (job) => {
      const {
        messageLogId,
        shopId,
        phoneNumber,
        templateName,
        languageCode,
        orderData,
      } = job.data;

      logger.info(
        { messageLogId, templateName, attempt: job.attemptsMade + 1 },
        "Processing message job"
      );

      const shop = await prisma.shop.findUnique({ where: { id: shopId } });
      if (!shop || !shop.isActive) {
        throw new Error("Shop not found or inactive");
      }

      const components = buildOrderComponents(orderData);

      const result = await sendTemplateMessage({
        shop,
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
      connection: getConnection(),
      concurrency: 5,
      limiter: {
        max: 50,
        duration: 1000,
      },
    }
  );

  worker.on("completed", (job) => {
    logger.debug({ jobId: job.id }, "Message job completed");
  });

  worker.on("failed", async (job, err) => {
    logger.error(
      { jobId: job?.id, err, attempts: job?.attemptsMade },
      "Message job failed"
    );

    if (job && job.data.messageLogId) {
      try {
        await prisma.messageLog.update({
          where: { id: job.data.messageLogId },
          data: {
            status: "FAILED",
            errorMessage: err.message.slice(0, 500),
          },
        });
      } catch (dbErr) {
        logger.error({ dbErr }, "Failed to update message log on failure");
      }
    }
  });

  worker.on("error", (err) => {
    logger.error({ err }, "Worker error");
  });

  logger.info("Message worker started");
  return worker;
}

if (process.argv[1]?.includes("messageWorker")) {
  const { validateEnv } = await import("../config/env.js");
  validateEnv();
  startMessageWorker();
}

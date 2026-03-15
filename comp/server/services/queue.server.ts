import { Queue, type ConnectionOptions } from "bullmq";

let messageQueue: Queue | null = null;

export function getRedisConnectionConfig(): ConnectionOptions {
  const url = new URL(process.env.REDIS_URL || "redis://localhost:6379");
  return {
    host: url.hostname,
    port: parseInt(url.port || "6379", 10),
    password: url.password || undefined,
    maxRetriesPerRequest: null,
  };
}

export function getMessageQueue(): Queue {
  if (!messageQueue) {
    messageQueue = new Queue("whatsapp-messages", {
      connection: getRedisConnectionConfig(),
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

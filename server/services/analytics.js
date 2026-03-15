import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

export async function getMessageStats(shopId, days = 30) {
  const since = new Date();
  since.setDate(since.getDate() - days);

  const [total, byStatus, byEvent, daily] = await Promise.all([
    prisma.messageLog.count({
      where: { shopId, createdAt: { gte: since } },
    }),

    prisma.messageLog.groupBy({
      by: ["status"],
      where: { shopId, createdAt: { gte: since } },
      _count: true,
    }),

    prisma.messageLog.groupBy({
      by: ["eventType"],
      where: { shopId, createdAt: { gte: since } },
      _count: true,
    }),

    prisma.$queryRaw`
      SELECT
        DATE("createdAt") as date,
        status,
        COUNT(*)::int as count
      FROM "MessageLog"
      WHERE "shopId" = ${shopId}
        AND "createdAt" >= ${since}
      GROUP BY DATE("createdAt"), status
      ORDER BY date ASC
    `,
  ]);

  const statusCounts = {};
  for (const row of byStatus) {
    statusCounts[row.status] = row._count;
  }

  const eventCounts = {};
  for (const row of byEvent) {
    eventCounts[row.eventType] = row._count;
  }

  return {
    total,
    byStatus: statusCounts,
    byEvent: eventCounts,
    daily,
    period: { days, since: since.toISOString() },
  };
}

export async function getRecentMessages(shopId, { page = 1, limit = 20, status, eventType } = {}) {
  const where = { shopId };
  if (status) where.status = status;
  if (eventType) where.eventType = eventType;

  const skip = (page - 1) * limit;

  const [messages, count] = await Promise.all([
    prisma.messageLog.findMany({
      where,
      include: {
        customer: {
          select: { phone: true, shopifyCustomerId: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip,
    }),
    prisma.messageLog.count({ where }),
  ]);

  return {
    messages,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
}

export async function getDashboardSummary(shopId) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const thisWeek = new Date();
  thisWeek.setDate(thisWeek.getDate() - 7);

  const [todayCount, weekCount, optedInCount, failedRecent] = await Promise.all([
    prisma.messageLog.count({
      where: { shopId, createdAt: { gte: today } },
    }),
    prisma.messageLog.count({
      where: { shopId, createdAt: { gte: thisWeek } },
    }),
    prisma.customer.count({
      where: { shopId, optedIn: true },
    }),
    prisma.messageLog.count({
      where: {
        shopId,
        status: "FAILED",
        createdAt: { gte: thisWeek },
      },
    }),
  ]);

  return {
    messagesToday: todayCount,
    messagesThisWeek: weekCount,
    optedInCustomers: optedInCount,
    failedThisWeek: failedRecent,
  };
}
``
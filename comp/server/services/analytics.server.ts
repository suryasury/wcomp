import prisma from "../../app/db.server";

export async function getDashboardSummary(shopDomain: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const thisWeek = new Date();
  thisWeek.setDate(thisWeek.getDate() - 7);

  const [todayCount, weekCount, optedInCount, failedRecent] = await Promise.all([
    prisma.messageLog.count({ where: { shopDomain, createdAt: { gte: today } } }),
    prisma.messageLog.count({ where: { shopDomain, createdAt: { gte: thisWeek } } }),
    prisma.customer.count({ where: { shopDomain, optedIn: true } }),
    prisma.messageLog.count({
      where: { shopDomain, status: "FAILED", createdAt: { gte: thisWeek } },
    }),
  ]);

  return { messagesToday: todayCount, messagesThisWeek: weekCount, optedInCustomers: optedInCount, failedThisWeek: failedRecent };
}

export async function getMessageStats(shopDomain: string, days = 30) {
  const since = new Date();
  since.setDate(since.getDate() - days);

  const [total, byStatus, byEvent] = await Promise.all([
    prisma.messageLog.count({ where: { shopDomain, createdAt: { gte: since } } }),

    prisma.messageLog.groupBy({
      by: ["status"],
      where: { shopDomain, createdAt: { gte: since } },
      _count: true,
    }),

    prisma.messageLog.groupBy({
      by: ["eventType"],
      where: { shopDomain, createdAt: { gte: since } },
      _count: true,
    }),
  ]);

  const statusCounts: Record<string, number> = {};
  for (const row of byStatus) {
    statusCounts[row.status] = row._count;
  }

  const eventCounts: Record<string, number> = {};
  for (const row of byEvent) {
    eventCounts[row.eventType] = row._count;
  }

  return { total, byStatus: statusCounts, byEvent: eventCounts, period: { days, since: since.toISOString() } };
}

export async function getRecentMessages(
  shopDomain: string,
  { page = 1, limit = 20, status, eventType }: { page?: number; limit?: number; status?: string; eventType?: string } = {}
) {
  const where: Record<string, unknown> = { shopDomain };
  if (status) where.status = status;
  if (eventType) where.eventType = eventType;

  const skip = (page - 1) * limit;

  const [messages, count] = await Promise.all([
    prisma.messageLog.findMany({
      where,
      include: { customer: { select: { phone: true, shopifyCustomerId: true } } },
      orderBy: { createdAt: "desc" },
      take: limit,
      skip,
    }),
    prisma.messageLog.count({ where }),
  ]);

  return {
    messages,
    pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) },
  };
}

import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import { verifySession } from "../../middleware/auth.js";
import logger from "../../utils/logger.js";

const router = Router();
const prisma = new PrismaClient();

router.use(verifySession);

router.get("/", async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const optedIn = req.query.optedIn !== undefined ? req.query.optedIn === "true" : undefined;
    const search = req.query.search?.trim();
    const skip = (page - 1) * limit;

    const where = { shopId: req.shop.id };
    if (optedIn !== undefined) where.optedIn = optedIn;
    if (search) {
      where.OR = [
        { phone: { contains: search } },
        { shopifyCustomerId: { contains: search } },
      ];
    }

    const [customers, count] = await Promise.all([
      prisma.customer.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: limit,
        skip,
      }),
      prisma.customer.count({ where }),
    ]);

    res.json({
      customers,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to fetch customers");
    res.status(500).json({ error: "Failed to fetch customers" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { shopifyCustomerId, phone } = req.body;

    if (!shopifyCustomerId || typeof shopifyCustomerId !== "string") {
      return res.status(400).json({ error: "Shopify Customer ID is required" });
    }
    if (!phone || typeof phone !== "string") {
      return res.status(400).json({ error: "Phone number is required" });
    }

    const cleanPhone = phone.replace(/[^+\d]/g, "");
    if (cleanPhone.length < 10) {
      return res.status(400).json({ error: "Invalid phone number format" });
    }

    const customer = await prisma.customer.upsert({
      where: {
        shopId_shopifyCustomerId: {
          shopId: req.shop.id,
          shopifyCustomerId: shopifyCustomerId.trim(),
        },
      },
      update: {
        phone: cleanPhone,
      },
      create: {
        shopId: req.shop.id,
        shopifyCustomerId: shopifyCustomerId.trim(),
        phone: cleanPhone,
        optedIn: false,
      },
    });

    res.status(201).json({ customer });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to create customer");
    res.status(500).json({ error: "Failed to create customer" });
  }
});

router.put("/:id/opt-in", async (req, res) => {
  try {
    const customer = await prisma.customer.findFirst({
      where: { id: req.params.id, shopId: req.shop.id },
    });

    if (!customer) {
      return res.status(404).json({ error: "Customer not found" });
    }

    const updated = await prisma.customer.update({
      where: { id: req.params.id },
      data: {
        optedIn: true,
        optedInAt: new Date(),
        optedOutAt: null,
      },
    });

    res.json({ customer: updated });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to opt-in customer");
    res.status(500).json({ error: "Failed to opt-in customer" });
  }
});

router.put("/:id/opt-out", async (req, res) => {
  try {
    const customer = await prisma.customer.findFirst({
      where: { id: req.params.id, shopId: req.shop.id },
    });

    if (!customer) {
      return res.status(404).json({ error: "Customer not found" });
    }

    const updated = await prisma.customer.update({
      where: { id: req.params.id },
      data: {
        optedIn: false,
        optedOutAt: new Date(),
      },
    });

    res.json({ customer: updated });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to opt-out customer");
    res.status(500).json({ error: "Failed to opt-out customer" });
  }
});

router.post("/import", async (req, res) => {
  try {
    const { customers: customerList } = req.body;

    if (!Array.isArray(customerList) || customerList.length === 0) {
      return res.status(400).json({ error: "Customers array is required" });
    }

    if (customerList.length > 500) {
      return res.status(400).json({ error: "Maximum 500 customers per import" });
    }

    const results = { created: 0, updated: 0, errors: [] };

    for (const c of customerList) {
      try {
        if (!c.shopifyCustomerId || !c.phone) {
          results.errors.push({ input: c, error: "Missing required fields" });
          continue;
        }

        const cleanPhone = c.phone.replace(/[^+\d]/g, "");
        if (cleanPhone.length < 10) {
          results.errors.push({ input: c, error: "Invalid phone" });
          continue;
        }

        const existing = await prisma.customer.findUnique({
          where: {
            shopId_shopifyCustomerId: {
              shopId: req.shop.id,
              shopifyCustomerId: String(c.shopifyCustomerId),
            },
          },
        });

        if (existing) {
          await prisma.customer.update({
            where: { id: existing.id },
            data: {
              phone: cleanPhone,
              optedIn: c.optedIn !== undefined ? c.optedIn : existing.optedIn,
              optedInAt: c.optedIn ? new Date() : existing.optedInAt,
            },
          });
          results.updated++;
        } else {
          await prisma.customer.create({
            data: {
              shopId: req.shop.id,
              shopifyCustomerId: String(c.shopifyCustomerId),
              phone: cleanPhone,
              optedIn: c.optedIn || false,
              optedInAt: c.optedIn ? new Date() : null,
            },
          });
          results.created++;
        }
      } catch (importErr) {
        results.errors.push({
          input: c,
          error: importErr.message,
        });
      }
    }

    res.json(results);
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to import customers");
    res.status(500).json({ error: "Failed to import customers" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const customer = await prisma.customer.findFirst({
      where: { id: req.params.id, shopId: req.shop.id },
    });

    if (!customer) {
      return res.status(404).json({ error: "Customer not found" });
    }

    await prisma.messageLog.deleteMany({ where: { customerId: customer.id } });
    await prisma.customer.delete({ where: { id: customer.id } });

    res.json({ success: true });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to delete customer");
    res.status(500).json({ error: "Failed to delete customer" });
  }
});

export default router;

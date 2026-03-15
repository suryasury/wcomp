import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import { verifySession } from "../../middleware/auth.js";
import {
  createTemplate,
  updateTemplate,
  submitTemplateForApproval,
  syncTemplateStatus,
  removeTemplate,
  seedDefaultTemplates,
} from "../../services/template.js";
import logger from "../../utils/logger.js";

const router = Router();
const prisma = new PrismaClient();

router.use(verifySession);

router.get("/", async (req, res) => {
  try {
    const templates = await prisma.messageTemplate.findMany({
      where: { shopId: req.shop.id },
      orderBy: { createdAt: "desc" },
    });

    res.json({ templates });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to fetch templates");
    res.status(500).json({ error: "Failed to fetch templates" });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const template = await prisma.messageTemplate.findFirst({
      where: { id: req.params.id, shopId: req.shop.id },
    });

    if (!template) {
      return res.status(404).json({ error: "Template not found" });
    }

    res.json({ template });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to fetch template");
    res.status(500).json({ error: "Failed to fetch template" });
  }
});

router.post("/", async (req, res) => {
  try {
    const { name, language, category, headerText, bodyText, footerText, buttons } = req.body;

    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return res.status(400).json({ error: "Template name is required" });
    }
    if (!bodyText || typeof bodyText !== "string" || bodyText.trim().length === 0) {
      return res.status(400).json({ error: "Template body text is required" });
    }

    const template = await createTemplate(req.shop.id, {
      name: name.trim().toLowerCase().replace(/\s+/g, "_"),
      language,
      category,
      headerText,
      bodyText,
      footerText,
      buttons,
    });

    res.status(201).json({ template });
  } catch (err) {
    if (err.code === "P2002") {
      return res.status(409).json({ error: "A template with this name already exists" });
    }
    logger.error({ err, correlationId: req.correlationId }, "Failed to create template");
    res.status(500).json({ error: "Failed to create template" });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const template = await updateTemplate(req.shop.id, req.params.id, req.body);
    res.json({ template });
  } catch (err) {
    if (err.message === "Template not found") {
      return res.status(404).json({ error: err.message });
    }
    logger.error({ err, correlationId: req.correlationId }, "Failed to update template");
    res.status(500).json({ error: "Failed to update template" });
  }
});

router.post("/:id/submit", async (req, res) => {
  try {
    const result = await submitTemplateForApproval(req.shop, req.params.id);
    res.json({ result });
  } catch (err) {
    if (err.message === "Template not found") {
      return res.status(404).json({ error: err.message });
    }
    logger.error({ err, correlationId: req.correlationId }, "Failed to submit template");
    res.status(500).json({ error: "Failed to submit template for approval" });
  }
});

router.post("/:id/sync", async (req, res) => {
  try {
    const status = await syncTemplateStatus(req.shop, req.params.id);
    res.json({ status });
  } catch (err) {
    if (err.message === "Template not found") {
      return res.status(404).json({ error: err.message });
    }
    logger.error({ err, correlationId: req.correlationId }, "Failed to sync template status");
    res.status(500).json({ error: "Failed to sync template status" });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    await removeTemplate(req.shop, req.params.id);
    res.json({ success: true });
  } catch (err) {
    if (err.message === "Template not found") {
      return res.status(404).json({ error: err.message });
    }
    logger.error({ err, correlationId: req.correlationId }, "Failed to delete template");
    res.status(500).json({ error: "Failed to delete template" });
  }
});

router.post("/seed-defaults", async (req, res) => {
  try {
    const templates = await seedDefaultTemplates(req.shop.id);
    res.json({ created: templates.length, templates });
  } catch (err) {
    logger.error({ err, correlationId: req.correlationId }, "Failed to seed default templates");
    res.status(500).json({ error: "Failed to seed default templates" });
  }
});

export default router;

import { useEffect, useRef } from "react";
import type {
  HeadersFunction,
  LoaderFunctionArgs,
  ActionFunctionArgs,
} from "react-router";
import { useLoaderData, useFetcher } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import {
  createTemplate,
  updateTemplate,
  submitTemplateForApproval,
  removeTemplate,
  seedDefaultTemplates,
} from "../../server/services/template.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);

  const templates = await db.messageTemplate.findMany({
    where: { shopDomain: session.shop },
    orderBy: { createdAt: "desc" },
  });

  return { templates };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const formData = await request.formData();
  const intent = formData.get("intent") as string;

  try {
    switch (intent) {
      case "create": {
        const name = (formData.get("name") as string)
          .trim()
          .toLowerCase()
          .replace(/\s+/g, "_");
        await createTemplate(session.shop, {
          name,
          category: formData.get("category") as string,
          headerText: formData.get("headerText") as string,
          bodyText: formData.get("bodyText") as string,
          footerText: formData.get("footerText") as string,
        });
        return { success: true, message: "Template created" };
      }

      case "update": {
        const templateId = formData.get("templateId") as string;
        await updateTemplate(session.shop, templateId, {
          headerText: formData.get("headerText") as string,
          bodyText: formData.get("bodyText") as string,
          footerText: formData.get("footerText") as string,
        });
        return { success: true, message: "Template updated" };
      }

      case "submit": {
        const templateId = formData.get("templateId") as string;
        await submitTemplateForApproval(session.shop, templateId);
        return { success: true, message: "Template submitted for approval" };
      }

      case "delete": {
        const templateId = formData.get("templateId") as string;
        await removeTemplate(session.shop, templateId);
        return { success: true, message: "Template deleted" };
      }

      case "seed": {
        await seedDefaultTemplates(session.shop);
        return { success: true, message: "Default templates loaded" };
      }

      default:
        return { success: false, message: "Unknown action" };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Action failed";
    return { success: false, message };
  }
};

function formatDate(d: string | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

type BadgeTone =
  | "info"
  | "success"
  | "critical"
  | "warning"
  | "caution"
  | "neutral"
  | "auto"
  | undefined;

function badgeTone(status: string): BadgeTone {
  const map: Record<string, BadgeTone> = {
    APPROVED: "success",
    REJECTED: "critical",
    PENDING: "warning",
  };
  return map[status];
}

export default function TemplatesPage() {
  const { templates } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const modalRef = useRef<HTMLElementTagNameMap["s-modal"]>(null);
  const pendingIntent =
    fetcher.state !== "idle"
      ? (fetcher.formData?.get("intent") as string | null)
      : null;
  const pendingTemplateId =
    fetcher.state !== "idle"
      ? (fetcher.formData?.get("templateId") as string | null)
      : null;

  useEffect(() => {
    if (fetcher.data?.message) {
      shopify.toast.show(fetcher.data.message);
      if (fetcher.data.success) {
        modalRef.current?.hideOverlay();
      }
    }
  }, [fetcher.data, shopify]);

  return (
    <>
      <s-page heading="Message Templates">
        <s-button
          slot="primary-action"
          variant="primary"
          commandFor="tpl-modal"
          command="--show"
        >
          Create Template
        </s-button>
        <s-button
          slot="secondary-actions"
          onClick={() => fetcher.submit({ intent: "seed" }, { method: "POST" })}
          {...(pendingIntent === "seed" ? { loading: true } : {})}
        >
          Load Defaults
        </s-button>

        <s-section padding="none">
          {templates.length > 0 ? (
            <s-table>
              <s-table-header-row>
                <s-table-header listSlot="primary">Name</s-table-header>
                <s-table-header listSlot="inline">Category</s-table-header>
                <s-table-header listSlot="labeled">Status</s-table-header>
                <s-table-header listSlot="labeled">Updated</s-table-header>
                <s-table-header>Actions</s-table-header>
              </s-table-header-row>
              <s-table-body>
                {templates.map((t) => (
                  <s-table-row key={t.id}>
                    <s-table-cell>{t.name}</s-table-cell>
                    <s-table-cell>{t.category}</s-table-cell>
                    <s-table-cell>
                      <s-badge tone={badgeTone(t.status)}>{t.status}</s-badge>
                    </s-table-cell>
                    <s-table-cell>
                      {formatDate(t.updatedAt as unknown as string)}
                    </s-table-cell>
                    <s-table-cell>
                      <s-stack direction="inline" gap="small">
                        {t.status === "PENDING" && (
                          <s-button
                            variant="primary"
                            {...(pendingIntent === "submit" &&
                            pendingTemplateId === t.id
                              ? { loading: true }
                              : {})}
                            onClick={() =>
                              fetcher.submit(
                                { intent: "submit", templateId: t.id },
                                { method: "POST" },
                              )
                            }
                          >
                            Submit
                          </s-button>
                        )}
                        <s-button
                          tone="critical"
                          {...(pendingIntent === "delete" &&
                          pendingTemplateId === t.id
                            ? { loading: true }
                            : {})}
                          onClick={() =>
                            fetcher.submit(
                              { intent: "delete", templateId: t.id },
                              { method: "POST" },
                            )
                          }
                        >
                          Delete
                        </s-button>
                      </s-stack>
                    </s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          ) : (
            <s-box padding="large">
              <s-stack gap="base">
                <s-text tone="neutral">No templates yet.</s-text>
                <s-button
                  onClick={() =>
                    fetcher.submit({ intent: "seed" }, { method: "POST" })
                  }
                  {...(pendingIntent === "seed" ? { loading: true } : {})}
                >
                  Load Default Templates
                </s-button>
              </s-stack>
            </s-box>
          )}
        </s-section>
      </s-page>

      <s-modal
        ref={modalRef}
        id="tpl-modal"
        heading="Create Template"
        size="large"
      >
        <fetcher.Form method="POST">
          <input type="hidden" name="intent" value="create" />
          <s-stack gap="base">
            <s-text-field label="Template Name" name="name" required />
            <s-select label="Category" name="category">
              <s-option value="UTILITY" selected>
                Utility
              </s-option>
              <s-option value="MARKETING">Marketing</s-option>
            </s-select>
            <s-text-field label="Header Text" name="headerText" />
            <s-text-area label="Body Text" name="bodyText" required />
            <s-text tone="neutral">
              Use {"{{1}}"}, {"{{2}}"}, etc. for dynamic variables
            </s-text>
            <s-text-field
              label="Footer Text"
              name="footerText"
              defaultValue="Reply STOP to unsubscribe"
            />
          </s-stack>

          <s-button
            slot="primary-action"
            variant="primary"
            type="submit"
            {...(pendingIntent === "create" ? { loading: true } : {})}
          >
            Save
          </s-button>
          <s-button
            slot="secondary-actions"
            commandFor="tpl-modal"
            command="--hide"
          >
            Cancel
          </s-button>
        </fetcher.Form>
      </s-modal>
    </>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

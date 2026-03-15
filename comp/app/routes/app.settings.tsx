import { useEffect } from "react";
import type { HeadersFunction, LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { useLoaderData, useFetcher } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";
import { encrypt } from "../../server/utils/crypto.server";

const EVENT_LABELS: Record<string, string> = {
  ORDER_CONFIRMED: "Order Confirmed",
  ORDER_SHIPPED: "Order Shipped",
  ORDER_DELIVERED: "Order Delivered",
  ORDER_CANCELLED: "Order Cancelled",
  REFUND_ISSUED: "Refund Issued",
};

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopDomain = session.shop;

  const waConfig = await db.whatsAppConfig.findUnique({ where: { shopDomain } });

  let configs = await db.notificationConfig.findMany({
    where: { shopDomain },
    include: { template: { select: { id: true, name: true, status: true } } },
  });

  if (configs.length === 0) {
    await db.whatsAppConfig.upsert({
      where: { shopDomain },
      update: {},
      create: { shopDomain },
    });

    const eventTypes = Object.keys(EVENT_LABELS);
    for (const eventType of eventTypes) {
      await db.notificationConfig.upsert({
        where: { shopDomain_eventType: { shopDomain, eventType } },
        update: {},
        create: { shopDomain, eventType, isEnabled: false },
      });
    }
    configs = await db.notificationConfig.findMany({
      where: { shopDomain },
      include: { template: { select: { id: true, name: true, status: true } } },
    });
  }

  return {
    whatsappConfigured: !!(waConfig?.whatsappPhoneId && waConfig?.whatsappAccessToken),
    whatsappPhoneId: waConfig?.whatsappPhoneId || "",
    configs,
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopDomain = session.shop;
  const formData = await request.formData();
  const intent = formData.get("intent") as string;

  try {
    if (intent === "save-whatsapp") {
      const phoneId = (formData.get("phoneId") as string).trim();
      const businessId = (formData.get("businessId") as string).trim();
      const accessToken = (formData.get("accessToken") as string).trim();

      if (!phoneId || !businessId || !accessToken) {
        return { success: false, message: "All fields are required" };
      }

      await db.whatsAppConfig.upsert({
        where: { shopDomain },
        update: {
          whatsappPhoneId: phoneId,
          whatsappBusinessId: businessId,
          whatsappAccessToken: encrypt(accessToken),
        },
        create: {
          shopDomain,
          whatsappPhoneId: phoneId,
          whatsappBusinessId: businessId,
          whatsappAccessToken: encrypt(accessToken),
        },
      });

      return { success: true, message: "WhatsApp settings saved" };
    }

    if (intent === "toggle-notification") {
      const eventType = formData.get("eventType") as string;
      const isEnabled = formData.get("isEnabled") === "true";

      await db.whatsAppConfig.upsert({
        where: { shopDomain },
        update: {},
        create: { shopDomain },
      });

      await db.notificationConfig.upsert({
        where: { shopDomain_eventType: { shopDomain, eventType } },
        update: { isEnabled },
        create: { shopDomain, eventType, isEnabled },
      });

      return { success: true, message: `${EVENT_LABELS[eventType]} ${isEnabled ? "enabled" : "disabled"}` };
    }

    return { success: false, message: "Unknown action" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Action failed";
    return { success: false, message };
  }
};

export default function SettingsPage() {
  const { whatsappConfigured, whatsappPhoneId, configs } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();

  useEffect(() => {
    if (fetcher.data?.message) {
      shopify.toast.show(fetcher.data.message);
    }
  }, [fetcher.data, shopify]);

  return (
    <s-page heading="Settings">
      <s-section heading="WhatsApp Business Account">
        <s-stack direction="inline" gap="base">
          <s-text>Status:</s-text>
          {whatsappConfigured ? (
            <s-badge tone="success">Connected</s-badge>
          ) : (
            <s-badge tone="warning">Not Connected</s-badge>
          )}
        </s-stack>

        <fetcher.Form method="POST">
          <input type="hidden" name="intent" value="save-whatsapp" />
          <s-stack gap="base">
            <s-text-field
              label="Phone Number ID"
              name="phoneId"
              defaultValue={whatsappPhoneId}
            />
            <s-text-field
              label="WhatsApp Business Account ID"
              name="businessId"
            />
            <s-password-field
              label="Permanent Access Token"
              name="accessToken"
            />
            <s-text tone="neutral">
              System user token with whatsapp_business_messaging permission
            </s-text>
            <s-button variant="primary" type="submit">
              Save WhatsApp Settings
            </s-button>
          </s-stack>
        </fetcher.Form>
      </s-section>

      <s-section heading="Notification Events">
        <s-text tone="neutral">
          Toggle which events trigger WhatsApp notifications.
        </s-text>
        <s-divider />

        {configs.map((config) => (
          <s-stack key={config.id} direction="inline" gap="base">
            <s-stack gap="small">
              <s-text>{EVENT_LABELS[config.eventType] || config.eventType}</s-text>
              {config.template ? (
                <s-text tone="neutral">
                  Template: {config.template.name} ({config.template.status})
                </s-text>
              ) : (
                <s-text tone="neutral">No template assigned</s-text>
              )}
            </s-stack>
            <s-switch
              checked={config.isEnabled || undefined}
              onChange={() =>
                fetcher.submit(
                  {
                    intent: "toggle-notification",
                    eventType: config.eventType,
                    isEnabled: String(!config.isEnabled),
                  },
                  { method: "POST" }
                )
              }
            />
          </s-stack>
        ))}
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

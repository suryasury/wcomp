import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useSearchParams } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { getRecentMessages } from "../../server/services/analytics.server";

const EVENT_LABELS: Record<string, string> = {
  ORDER_CONFIRMED: "Order Confirmed",
  ORDER_SHIPPED: "Order Shipped",
  ORDER_DELIVERED: "Order Delivered",
  ORDER_CANCELLED: "Order Cancelled",
  FULFILLMENT_UPDATED: "Fulfillment Updated",
  REFUND_ISSUED: "Refund Issued",
};

type BadgeTone = "info" | "success" | "critical" | "warning" | "caution" | "neutral" | "auto" | undefined;

function badgeTone(status: string): BadgeTone {
  const map: Record<string, BadgeTone> = {
    QUEUED: undefined, SENT: "info", DELIVERED: "success",
    READ: "success", FAILED: "critical",
  };
  return map[status];
}

function formatDate(d: string | Date | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", {
    month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function formatPhone(phone?: string | null) {
  if (!phone) return "—";
  if (phone.length > 8) return phone.slice(0, 4) + "****" + phone.slice(-4);
  return phone;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);

  const page = Math.max(parseInt(url.searchParams.get("page") || "1", 10), 1);
  const status = url.searchParams.get("status") || undefined;
  const eventType = url.searchParams.get("eventType") || undefined;

  const result = await getRecentMessages(session.shop, { page, limit: 20, status, eventType });

  return result;
};

export default function MessagesPage() {
  const { messages, pagination } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();

  const setFilter = (key: string, value: string) => {
    setSearchParams((prev) => {
      if (value) { prev.set(key, value); } else { prev.delete(key); }
      prev.set("page", "1");
      return prev;
    });
  };

  return (
    <s-page heading="Message Log" inlineSize="large">
      <s-section padding="none">
        <s-stack direction="inline" gap="base">
          <s-select
            label="Status"
            value={searchParams.get("status") || ""}
            onChange={(e: Event) => setFilter("status", (e.currentTarget as HTMLSelectElement).value)}
          >
            <s-option value="">All</s-option>
            <s-option value="QUEUED">Queued</s-option>
            <s-option value="SENT">Sent</s-option>
            <s-option value="DELIVERED">Delivered</s-option>
            <s-option value="READ">Read</s-option>
            <s-option value="FAILED">Failed</s-option>
          </s-select>
          <s-select
            label="Event"
            value={searchParams.get("eventType") || ""}
            onChange={(e: Event) => setFilter("eventType", (e.currentTarget as HTMLSelectElement).value)}
          >
            <s-option value="">All</s-option>
            <s-option value="ORDER_CONFIRMED">Order Confirmed</s-option>
            <s-option value="ORDER_SHIPPED">Order Shipped</s-option>
            <s-option value="ORDER_CANCELLED">Order Cancelled</s-option>
            <s-option value="REFUND_ISSUED">Refund Issued</s-option>
          </s-select>
        </s-stack>

        {messages.length > 0 ? (
          <s-table
            paginate={pagination.totalPages > 1 || undefined}
            hasPreviousPage={pagination.page > 1 || undefined}
            hasNextPage={pagination.page < pagination.totalPages || undefined}
            onPreviousPage={() =>
              setSearchParams((prev) => {
                prev.set("page", String(pagination.page - 1));
                return prev;
              })
            }
            onNextPage={() =>
              setSearchParams((prev) => {
                prev.set("page", String(pagination.page + 1));
                return prev;
              })
            }
          >
            <s-table-header-row>
              <s-table-header listSlot="primary">Event</s-table-header>
              <s-table-header listSlot="secondary">Template</s-table-header>
              <s-table-header listSlot="labeled">Phone</s-table-header>
              <s-table-header listSlot="inline">Status</s-table-header>
              <s-table-header listSlot="labeled">Sent</s-table-header>
              <s-table-header listSlot="labeled">Delivered</s-table-header>
              <s-table-header>Error</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {messages.map((m) => (
                <s-table-row key={m.id}>
                  <s-table-cell>{EVENT_LABELS[m.eventType] || m.eventType}</s-table-cell>
                  <s-table-cell>{m.templateName}</s-table-cell>
                  <s-table-cell>{formatPhone(m.customer?.phone)}</s-table-cell>
                  <s-table-cell>
                    <s-badge tone={badgeTone(m.status)}>{m.status}</s-badge>
                  </s-table-cell>
                  <s-table-cell>{formatDate(m.sentAt)}</s-table-cell>
                  <s-table-cell>{formatDate(m.deliveredAt)}</s-table-cell>
                  <s-table-cell>
                    {m.errorMessage ? (
                      <s-text tone="critical">{m.errorMessage.slice(0, 50)}</s-text>
                    ) : "—"}
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        ) : (
          <s-box padding="large">
            <s-text tone="neutral">No messages found</s-text>
          </s-box>
        )}
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

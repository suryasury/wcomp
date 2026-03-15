import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { getDashboardSummary, getMessageStats } from "../../server/services/analytics.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopDomain = session.shop;

  const [summary, stats] = await Promise.all([
    getDashboardSummary(shopDomain),
    getMessageStats(shopDomain, 30),
  ]);

  return { summary, stats };
};

export default function Dashboard() {
  const { summary, stats } = useLoaderData<typeof loader>();

  return (
    <s-page heading="Dashboard" inlineSize="large">
      <s-section heading="Overview">
        <s-grid gridTemplateColumns="repeat(4, 1fr)" gap="base">
          <StatCard title="Messages Today" value={summary.messagesToday} />
          <StatCard title="Messages This Week" value={summary.messagesThisWeek} />
          <StatCard title="Opted-In Customers" value={summary.optedInCustomers} />
          <StatCard title="Failed This Week" value={summary.failedThisWeek} />
        </s-grid>
      </s-section>

      <s-section heading="Last 30 Days by Status">
        {Object.keys(stats.byStatus).length > 0 ? (
          <s-grid gridTemplateColumns="repeat(5, 1fr)" gap="base">
            {Object.entries(stats.byStatus).map(([status, count]) => (
              <s-stack key={status} gap="small">
                <s-text tone="neutral">{status}</s-text>
                <s-heading>{count}</s-heading>
              </s-stack>
            ))}
          </s-grid>
        ) : (
          <s-text tone="neutral">No messages sent yet</s-text>
        )}
      </s-section>

      <s-section heading="Messages by Event Type">
        {Object.keys(stats.byEvent).length > 0 ? (
          <s-grid gridTemplateColumns="repeat(3, 1fr)" gap="base">
            {Object.entries(stats.byEvent).map(([event, count]) => (
              <s-stack key={event} gap="small">
                <s-text tone="neutral">{event.replace(/_/g, " ")}</s-text>
                <s-heading>{count}</s-heading>
              </s-stack>
            ))}
          </s-grid>
        ) : (
          <s-text tone="neutral">No messages sent yet</s-text>
        )}
      </s-section>
    </s-page>
  );
}

function StatCard({ title, value }: { title: string; value: number }) {
  return (
    <s-box padding="base" border="base" borderRadius="base">
      <s-stack gap="small">
        <s-text tone="neutral">{title}</s-text>
        <s-heading>{value}</s-heading>
      </s-stack>
    </s-box>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

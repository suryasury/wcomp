import React, { useState, useEffect, useCallback } from "react";
import { useApi } from "../hooks/useApi.js";

export default function Dashboard() {
  const { get, loading, error } = useApi();
  const [summary, setSummary] = useState(null);
  const [stats, setStats] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const [summaryData, statsData] = await Promise.all([
        get("/analytics/summary"),
        get("/analytics/stats?days=30"),
      ]);
      setSummary(summaryData);
      setStats(statsData);
    } catch {
      // error handled by hook
    }
  }, [get]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading && !summary) {
    return (
      <s-page heading="Dashboard">
        <s-section>
          <s-box padding="large">
            <s-spinner />
          </s-box>
        </s-section>
      </s-page>
    );
  }

  return (
    <s-page heading="Dashboard" inlineSize="large">
      {error && (
        <s-banner tone="critical" heading="Error loading dashboard">
          {error}
        </s-banner>
      )}

      <s-section heading="Overview">
        <s-grid gridTemplateColumns="repeat(4, 1fr)" gap="base">
          <s-box padding="base" border="base" borderRadius="base">
            <s-stack gap="small">
              <s-text tone="subdued">Messages Today</s-text>
              <s-heading>{summary?.messagesToday ?? "—"}</s-heading>
            </s-stack>
          </s-box>
          <s-box padding="base" border="base" borderRadius="base">
            <s-stack gap="small">
              <s-text tone="subdued">Messages This Week</s-text>
              <s-heading>{summary?.messagesThisWeek ?? "—"}</s-heading>
            </s-stack>
          </s-box>
          <s-box padding="base" border="base" borderRadius="base">
            <s-stack gap="small">
              <s-text tone="subdued">Opted-In Customers</s-text>
              <s-heading>{summary?.optedInCustomers ?? "—"}</s-heading>
            </s-stack>
          </s-box>
          <s-box padding="base" border="base" borderRadius="base">
            <s-stack gap="small">
              <s-text tone="subdued">Failed This Week</s-text>
              <s-heading>{summary?.failedThisWeek ?? "—"}</s-heading>
            </s-stack>
          </s-box>
        </s-grid>
      </s-section>

      <s-section heading="Last 30 Days by Status">
        {stats?.byStatus && Object.keys(stats.byStatus).length > 0 ? (
          <s-grid gridTemplateColumns="repeat(5, 1fr)" gap="base">
            {Object.entries(stats.byStatus).map(([status, count]) => (
              <s-stack key={status} gap="small">
                <s-text tone="subdued">{status}</s-text>
                <s-heading>{count}</s-heading>
              </s-stack>
            ))}
          </s-grid>
        ) : (
          <s-text tone="subdued">No messages sent yet</s-text>
        )}
      </s-section>

      <s-section heading="Messages by Event Type">
        {stats?.byEvent && Object.keys(stats.byEvent).length > 0 ? (
          <s-grid gridTemplateColumns="repeat(3, 1fr)" gap="base">
            {Object.entries(stats.byEvent).map(([event, count]) => (
              <s-stack key={event} gap="small">
                <s-text tone="subdued">{event.replace(/_/g, " ")}</s-text>
                <s-heading>{count}</s-heading>
              </s-stack>
            ))}
          </s-grid>
        ) : (
          <s-text tone="subdued">No messages sent yet</s-text>
        )}
      </s-section>
    </s-page>
  );
}

import React from "react";

export default function AnalyticsCard({ title, value, subtitle, tone }) {
  return (
    <s-box padding="base" border="base" borderRadius="base">
      <s-stack gap="small">
        <s-text tone="subdued">{title}</s-text>
        <s-heading>{value ?? "—"}</s-heading>
        {subtitle && (
          <s-text tone="subdued">{subtitle}</s-text>
        )}
      </s-stack>
    </s-box>
  );
}

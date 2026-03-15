import React from "react";
import { eventTypeLabel, statusBadgeTone } from "../utils/formatters.js";

export default function NotificationToggle({
  config,
  templates = [],
  onToggle,
  onTemplateChange,
}) {
  return (
    <s-section>
      <s-stack direction="inline" gap="base">
        <s-stack gap="small">
          <s-heading>{eventTypeLabel(config.eventType)}</s-heading>
          {config.template && (
            <s-badge tone={statusBadgeTone(config.template.status)}>
              {config.template.name} - {config.template.status}
            </s-badge>
          )}
        </s-stack>

        <s-switch
          checked={config.isEnabled || undefined}
          onChange={() => onToggle(config.eventType, !config.isEnabled)}
        />
      </s-stack>

      <s-select
        label="Template"
        labelAccessibilityVisibility="hidden"
        value={config.templateId || ""}
        onChange={(e) => onTemplateChange(config.eventType, e.currentTarget.value || null)}
      >
        <s-option value="">Select a template...</s-option>
        {templates.map((t) => (
          <s-option key={t.id} value={t.id}>
            {t.name} ({t.status})
          </s-option>
        ))}
      </s-select>
    </s-section>
  );
}

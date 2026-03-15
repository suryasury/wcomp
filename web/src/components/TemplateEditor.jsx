import React from "react";

const VARIABLE_MAP = {
  "{{1}}": "Customer First Name",
  "{{2}}": "Order Number",
  "{{3}}": "Order Total / Refund Amount",
  "{{4}}": "Tracking URL",
  "{{5}}": "Store Name",
};

export default function TemplateEditor({
  template,
  onChange,
  onSave,
  onCancel,
  saving = false,
}) {
  const previewBody = template.bodyText
    .replace("{{1}}", "John")
    .replace("{{2}}", "#1234")
    .replace("{{3}}", "$59.99")
    .replace("{{4}}", "https://tracking.example.com/abc")
    .replace("{{5}}", "My Store");

  return (
    <s-stack gap="base">
      <s-text-field
        label="Template Name"
        value={template.name}
        onInput={(e) => onChange({ ...template, name: e.currentTarget.value })}
        disabled={!!template.id || undefined}
      />

      <s-stack direction="inline" gap="base">
        <s-select
          label="Category"
          value={template.category}
          onChange={(e) => onChange({ ...template, category: e.currentTarget.value })}
        >
          <s-option value="UTILITY">Utility (Transactional)</s-option>
          <s-option value="MARKETING">Marketing</s-option>
        </s-select>

        <s-select
          label="Language"
          value={template.language}
          onChange={(e) => onChange({ ...template, language: e.currentTarget.value })}
        >
          <s-option value="en_US">English (US)</s-option>
          <s-option value="en_GB">English (UK)</s-option>
          <s-option value="es">Spanish</s-option>
          <s-option value="fr">French</s-option>
          <s-option value="de">German</s-option>
          <s-option value="hi">Hindi</s-option>
          <s-option value="pt_BR">Portuguese (BR)</s-option>
        </s-select>
      </s-stack>

      <s-text-field
        label="Header Text"
        value={template.headerText || ""}
        onInput={(e) => onChange({ ...template, headerText: e.currentTarget.value })}
      />

      <s-text-area
        label="Body Text"
        value={template.bodyText}
        onInput={(e) => onChange({ ...template, bodyText: e.currentTarget.value })}
      />

      <s-text-field
        label="Footer Text"
        value={template.footerText || ""}
        onInput={(e) => onChange({ ...template, footerText: e.currentTarget.value })}
      />

      <s-section heading="Available Variables">
        {Object.entries(VARIABLE_MAP).map(([variable, description]) => (
          <s-stack key={variable} direction="inline" gap="small">
            <s-text fontWeight="bold">{variable}</s-text>
            <s-text tone="subdued">{description}</s-text>
          </s-stack>
        ))}
      </s-section>

      <s-section heading="Preview">
        <s-divider />
        {template.headerText && (
          <s-heading>{template.headerText}</s-heading>
        )}
        <s-paragraph>{previewBody}</s-paragraph>
        {template.footerText && (
          <s-text tone="subdued">{template.footerText}</s-text>
        )}
      </s-section>

      <s-stack direction="inline" gap="base">
        {onCancel && (
          <s-button onClick={onCancel}>Cancel</s-button>
        )}
        <s-button variant="primary" onClick={onSave}>
          Save Template
        </s-button>
      </s-stack>
    </s-stack>
  );
}

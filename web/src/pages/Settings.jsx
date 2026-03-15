import React, { useState, useEffect, useCallback } from "react";
import { useApi } from "../hooks/useApi.js";
import { eventTypeLabel } from "../utils/formatters.js";

export default function Settings() {
  const { get, put, loading, error } = useApi();
  const [settings, setSettings] = useState(null);
  const [waForm, setWaForm] = useState({
    phoneId: "",
    businessId: "",
    accessToken: "",
  });
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");

  const fetchSettings = useCallback(async () => {
    try {
      const data = await get("/settings");
      setSettings(data);
      if (data.shop.whatsappPhoneId) {
        setWaForm((prev) => ({
          ...prev,
          phoneId: data.shop.whatsappPhoneId || "",
        }));
      }
    } catch {
      // error handled by hook
    }
  }, [get]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleSaveWhatsApp = async () => {
    setSaving(true);
    setSuccessMsg("");
    try {
      await put("/settings/whatsapp", waForm);
      setSuccessMsg("WhatsApp credentials saved successfully");
      await fetchSettings();
    } catch {
      // error handled by hook
    } finally {
      setSaving(false);
    }
  };

  const handleToggleNotification = async (eventType, isEnabled, templateId) => {
    try {
      await put(`/settings/notifications/${eventType}`, {
        isEnabled,
        templateId,
      });
      await fetchSettings();
    } catch {
      // error handled by hook
    }
  };

  if (loading && !settings) {
    return (
      <s-page heading="Settings">
        <s-section>
          <s-box padding="large"><s-spinner /></s-box>
        </s-section>
      </s-page>
    );
  }

  return (
    <s-page heading="Settings">
      {error && (
        <s-banner tone="critical">{error}</s-banner>
      )}

      {successMsg && (
        <s-banner tone="success" heading={successMsg} />
      )}

      <s-section heading="WhatsApp Business Account">
        <s-stack direction="inline" gap="base">
          <s-text>Status:</s-text>
          {settings?.shop?.whatsappConfigured ? (
            <s-badge tone="success">Connected</s-badge>
          ) : (
            <s-badge tone="warning">Not Connected</s-badge>
          )}
        </s-stack>

        <s-text-field
          label="Phone Number ID"
          value={waForm.phoneId}
          onInput={(e) => setWaForm({ ...waForm, phoneId: e.currentTarget.value })}
        />
        <s-text tone="subdued">From Meta Business Suite &gt; WhatsApp &gt; API Setup</s-text>

        <s-text-field
          label="WhatsApp Business Account ID"
          value={waForm.businessId}
          onInput={(e) => setWaForm({ ...waForm, businessId: e.currentTarget.value })}
        />

        <s-password-field
          label="Permanent Access Token"
          value={waForm.accessToken}
          onInput={(e) => setWaForm({ ...waForm, accessToken: e.currentTarget.value })}
        />
        <s-text tone="subdued">System user token with whatsapp_business_messaging permission</s-text>

        <s-button variant="primary" onClick={handleSaveWhatsApp}>
          Save WhatsApp Settings
        </s-button>
      </s-section>

      <s-section heading="Notification Events">
        <s-text tone="subdued">
          Toggle which events trigger WhatsApp notifications.
        </s-text>

        <s-divider />

        {settings?.notificationConfigs?.map((config) => (
          <s-stack key={config.id} direction="inline" gap="base">
            <s-stack gap="small">
              <s-text>{eventTypeLabel(config.eventType)}</s-text>
              {config.template ? (
                <s-text tone="subdued">
                  Template: {config.template.name} ({config.template.status})
                </s-text>
              ) : (
                <s-text tone="subdued">No template assigned</s-text>
              )}
            </s-stack>
            <s-switch
              checked={config.isEnabled || undefined}
              onChange={() =>
                handleToggleNotification(
                  config.eventType,
                  !config.isEnabled,
                  config.templateId
                )
              }
            />
          </s-stack>
        ))}

        {(!settings?.notificationConfigs ||
          settings.notificationConfigs.length === 0) && (
          <s-text tone="subdued">No notification events configured yet.</s-text>
        )}
      </s-section>
    </s-page>
  );
}

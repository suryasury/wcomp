import React, { useState, useEffect, useCallback, useRef } from "react";
import { useApi } from "../hooks/useApi.js";
import { formatDate, statusBadgeTone } from "../utils/formatters.js";

export default function Templates() {
  const { get, post, put, del, loading, error } = useApi();
  const [templates, setTemplates] = useState([]);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [formData, setFormData] = useState({
    name: "",
    category: "UTILITY",
    language: "en_US",
    headerText: "",
    bodyText: "",
    footerText: "Reply STOP to unsubscribe",
  });
  const [actionLoading, setActionLoading] = useState(false);
  const modalRef = useRef(null);

  const fetchTemplates = useCallback(async () => {
    try {
      const data = await get("/templates");
      setTemplates(data.templates || []);
    } catch {
      // error handled by hook
    }
  }, [get]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const openCreate = () => {
    setEditingTemplate(null);
    setFormData({
      name: "",
      category: "UTILITY",
      language: "en_US",
      headerText: "",
      bodyText: "",
      footerText: "Reply STOP to unsubscribe",
    });
    modalRef.current?.showOverlay();
  };

  const openEdit = (template) => {
    setEditingTemplate(template);
    setFormData({
      name: template.name,
      category: template.category,
      language: template.language,
      headerText: template.headerText || "",
      bodyText: template.bodyText,
      footerText: template.footerText || "",
    });
    modalRef.current?.showOverlay();
  };

  const handleSave = async () => {
    setActionLoading(true);
    try {
      if (editingTemplate) {
        await put(`/templates/${editingTemplate.id}`, formData);
      } else {
        await post("/templates", formData);
      }
      modalRef.current?.hideOverlay();
      await fetchTemplates();
    } catch {
      // error handled by hook
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitForApproval = async (templateId) => {
    setActionLoading(true);
    try {
      await post(`/templates/${templateId}/submit`);
      await fetchTemplates();
    } catch {
      // error handled by hook
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async (templateId) => {
    if (!window.confirm("Delete this template?")) return;
    setActionLoading(true);
    try {
      await del(`/templates/${templateId}`);
      await fetchTemplates();
    } catch {
      // error handled by hook
    } finally {
      setActionLoading(false);
    }
  };

  const handleSeedDefaults = async () => {
    setActionLoading(true);
    try {
      await post("/templates/seed-defaults");
      await fetchTemplates();
    } catch {
      // error handled by hook
    } finally {
      setActionLoading(false);
    }
  };

  if (loading && templates.length === 0) {
    return (
      <s-page heading="Message Templates">
        <s-section>
          <s-box padding="large"><s-spinner /></s-box>
        </s-section>
      </s-page>
    );
  }

  return (
    <s-page heading="Message Templates">
      <s-button slot="primary-action" variant="primary" onClick={openCreate}>
        Create Template
      </s-button>
      <s-button slot="secondary-actions" onClick={handleSeedDefaults}>
        Load Defaults
      </s-button>

      {error && (
        <s-banner tone="critical">{error}</s-banner>
      )}

      <s-section padding="none">
        {templates.length > 0 ? (
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Name</s-table-header>
              <s-table-header listSlot="inline">Category</s-table-header>
              <s-table-header listSlot="labeled">Language</s-table-header>
              <s-table-header listSlot="inline">Status</s-table-header>
              <s-table-header listSlot="labeled">Updated</s-table-header>
              <s-table-header>Actions</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {templates.map((t) => (
                <s-table-row key={t.id}>
                  <s-table-cell>{t.name}</s-table-cell>
                  <s-table-cell>{t.category}</s-table-cell>
                  <s-table-cell>{t.language}</s-table-cell>
                  <s-table-cell>
                    <s-badge tone={statusBadgeTone(t.status)}>{t.status}</s-badge>
                  </s-table-cell>
                  <s-table-cell>{formatDate(t.updatedAt)}</s-table-cell>
                  <s-table-cell>
                    <s-stack direction="inline" gap="small">
                      <s-button onClick={() => openEdit(t)}>Edit</s-button>
                      {t.status === "PENDING" && (
                        <s-button variant="primary" onClick={() => handleSubmitForApproval(t.id)}>
                          Submit
                        </s-button>
                      )}
                      <s-button tone="critical" onClick={() => handleDelete(t.id)}>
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
            <s-stack gap="base" inlineAlign="center">
              <s-text tone="subdued">No templates yet. Create one or load the defaults.</s-text>
              <s-button onClick={handleSeedDefaults}>Load Default Templates</s-button>
            </s-stack>
          </s-box>
        )}
      </s-section>

      <s-modal
        ref={modalRef}
        id="template-modal"
        heading={editingTemplate ? "Edit Template" : "Create Template"}
        size="large"
      >
        <s-stack gap="base">
          <s-text-field
            label="Template Name"
            value={formData.name}
            onInput={(e) => setFormData({ ...formData, name: e.currentTarget.value })}
            disabled={!!editingTemplate || undefined}
          />
          <s-select
            label="Category"
            value={formData.category}
            onChange={(e) => setFormData({ ...formData, category: e.currentTarget.value })}
          >
            <s-option value="UTILITY">Utility</s-option>
            <s-option value="MARKETING">Marketing</s-option>
            <s-option value="AUTHENTICATION">Authentication</s-option>
          </s-select>
          <s-text-field
            label="Header Text"
            value={formData.headerText}
            onInput={(e) => setFormData({ ...formData, headerText: e.currentTarget.value })}
          />
          <s-text-area
            label="Body Text"
            value={formData.bodyText}
            onInput={(e) => setFormData({ ...formData, bodyText: e.currentTarget.value })}
          />
          <s-text tone="subdued">Use {"{{1}}"}, {"{{2}}"}, etc. for dynamic variables</s-text>
          <s-text-field
            label="Footer Text"
            value={formData.footerText}
            onInput={(e) => setFormData({ ...formData, footerText: e.currentTarget.value })}
          />
        </s-stack>

        <s-button
          slot="primary-action"
          variant="primary"
          onClick={handleSave}
        >
          Save
        </s-button>
        <s-button
          slot="secondary-actions"
          commandFor="template-modal"
          command="--hide"
        >
          Cancel
        </s-button>
      </s-modal>
    </s-page>
  );
}

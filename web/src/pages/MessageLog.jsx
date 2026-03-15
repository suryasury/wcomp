import React, { useState, useEffect, useCallback } from "react";
import { useApi } from "../hooks/useApi.js";
import {
  formatDate,
  formatPhone,
  statusBadgeTone,
  eventTypeLabel,
} from "../utils/formatters.js";

export default function MessageLog() {
  const { get, loading, error } = useApi();
  const [messages, setMessages] = useState([]);
  const [pagination, setPagination] = useState({});
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [eventFilter, setEventFilter] = useState("");

  const fetchMessages = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (statusFilter) params.set("status", statusFilter);
      if (eventFilter) params.set("eventType", eventFilter);

      const data = await get(`/analytics/messages?${params}`);
      setMessages(data.messages || []);
      setPagination(data.pagination || {});
    } catch {
      // error handled by hook
    }
  }, [get, page, statusFilter, eventFilter]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  return (
    <s-page heading="Message Log" inlineSize="large">
      {error && (
        <s-banner tone="critical">{error}</s-banner>
      )}

      <s-section padding="none">
        <s-stack direction="inline" gap="base">
          <s-select
            label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.currentTarget.value);
              setPage(1);
            }}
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
            value={eventFilter}
            onChange={(e) => {
              setEventFilter(e.currentTarget.value);
              setPage(1);
            }}
          >
            <s-option value="">All</s-option>
            <s-option value="ORDER_CONFIRMED">Order Confirmed</s-option>
            <s-option value="ORDER_SHIPPED">Order Shipped</s-option>
            <s-option value="ORDER_CANCELLED">Order Cancelled</s-option>
            <s-option value="REFUND_ISSUED">Refund Issued</s-option>
          </s-select>
        </s-stack>

        {loading && messages.length === 0 ? (
          <s-box padding="large"><s-spinner /></s-box>
        ) : messages.length > 0 ? (
          <s-table
            paginate={pagination.totalPages > 1 || undefined}
            hasPreviousPage={page > 1 || undefined}
            hasNextPage={page < pagination.totalPages || undefined}
            onPreviouspage={() => setPage(page - 1)}
            onNextpage={() => setPage(page + 1)}
          >
            <s-table-header-row>
              <s-table-header listSlot="primary">Event</s-table-header>
              <s-table-header listSlot="secondary">Template</s-table-header>
              <s-table-header listSlot="labeled">Phone</s-table-header>
              <s-table-header listSlot="inline">Status</s-table-header>
              <s-table-header listSlot="labeled">Sent</s-table-header>
              <s-table-header listSlot="labeled">Delivered</s-table-header>
              <s-table-header listSlot="labeled">Read</s-table-header>
              <s-table-header>Error</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {messages.map((m) => (
                <s-table-row key={m.id}>
                  <s-table-cell>{eventTypeLabel(m.eventType)}</s-table-cell>
                  <s-table-cell>{m.templateName}</s-table-cell>
                  <s-table-cell>{formatPhone(m.customer?.phone)}</s-table-cell>
                  <s-table-cell>
                    <s-badge tone={statusBadgeTone(m.status)}>{m.status}</s-badge>
                  </s-table-cell>
                  <s-table-cell>{formatDate(m.sentAt)}</s-table-cell>
                  <s-table-cell>{formatDate(m.deliveredAt)}</s-table-cell>
                  <s-table-cell>{formatDate(m.readAt)}</s-table-cell>
                  <s-table-cell>
                    {m.errorMessage ? (
                      <s-text tone="critical">{m.errorMessage.slice(0, 50)}</s-text>
                    ) : (
                      "—"
                    )}
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        ) : (
          <s-box padding="large">
            <s-text tone="subdued">No messages found</s-text>
          </s-box>
        )}
      </s-section>
    </s-page>
  );
}

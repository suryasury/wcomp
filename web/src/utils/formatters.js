export function formatDate(dateStr) {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatPhone(phone) {
  if (!phone) return "—";
  if (phone.length > 8) {
    return phone.slice(0, 4) + "****" + phone.slice(-4);
  }
  return phone;
}

export function statusBadgeTone(status) {
  const tones = {
    QUEUED: undefined,
    SENT: "info",
    DELIVERED: "success",
    READ: "success",
    FAILED: "critical",
    PENDING: "warning",
    APPROVED: "success",
    REJECTED: "critical",
  };
  return tones[status] || undefined;
}

export function eventTypeLabel(eventType) {
  const labels = {
    ORDER_CONFIRMED: "Order Confirmed",
    ORDER_SHIPPED: "Order Shipped",
    ORDER_DELIVERED: "Order Delivered",
    ORDER_CANCELLED: "Order Cancelled",
    ORDER_UPDATED: "Order Updated",
    FULFILLMENT_UPDATED: "Fulfillment Updated",
    REFUND_ISSUED: "Refund Issued",
  };
  return labels[eventType] || eventType;
}

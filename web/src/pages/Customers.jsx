import React, { useState, useEffect, useCallback, useRef } from "react";
import { useApi } from "../hooks/useApi.js";
import { formatDate, formatPhone } from "../utils/formatters.js";

export default function Customers() {
  const { get, post, put, del, loading, error } = useApi();
  const [customers, setCustomers] = useState([]);
  const [pagination, setPagination] = useState({});
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [addForm, setAddForm] = useState({ shopifyCustomerId: "", phone: "" });
  const [importText, setImportText] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const addModalRef = useRef(null);
  const importModalRef = useRef(null);

  const fetchCustomers = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (search) params.set("search", search);
      const data = await get(`/customers?${params}`);
      setCustomers(data.customers || []);
      setPagination(data.pagination || {});
    } catch {
      // error handled by hook
    }
  }, [get, page, search]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const handleAddCustomer = async () => {
    setActionLoading(true);
    try {
      await post("/customers", addForm);
      addModalRef.current?.hideOverlay();
      setAddForm({ shopifyCustomerId: "", phone: "" });
      await fetchCustomers();
    } catch {
      // error handled by hook
    } finally {
      setActionLoading(false);
    }
  };

  const handleOptIn = async (customerId) => {
    try {
      await put(`/customers/${customerId}/opt-in`);
      await fetchCustomers();
    } catch {
      // error handled by hook
    }
  };

  const handleOptOut = async (customerId) => {
    try {
      await put(`/customers/${customerId}/opt-out`);
      await fetchCustomers();
    } catch {
      // error handled by hook
    }
  };

  const handleDelete = async (customerId) => {
    if (!window.confirm("Delete this customer and all their message logs?")) return;
    try {
      await del(`/customers/${customerId}`);
      await fetchCustomers();
    } catch {
      // error handled by hook
    }
  };

  const handleImport = async () => {
    setActionLoading(true);
    try {
      const lines = importText.trim().split("\n").filter(Boolean);
      const customerList = lines.map((line) => {
        const [shopifyCustomerId, phone] = line.split(",").map((s) => s.trim());
        return { shopifyCustomerId, phone, optedIn: true };
      });

      await post("/customers/import", { customers: customerList });
      importModalRef.current?.hideOverlay();
      setImportText("");
      await fetchCustomers();
    } catch {
      // error handled by hook
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <s-page heading="Customers">
      <s-button slot="primary-action" variant="primary" onClick={() => addModalRef.current?.showOverlay()}>
        Add Customer
      </s-button>
      <s-button slot="secondary-actions" onClick={() => importModalRef.current?.showOverlay()}>
        Import CSV
      </s-button>

      {error && (
        <s-banner tone="critical">{error}</s-banner>
      )}

      <s-section padding="none">
        <s-search-field
          label="Search customers"
          labelAccessibilityVisibility="hidden"
          value={search}
          onInput={(e) => {
            setSearch(e.currentTarget.value);
            setPage(1);
          }}
        />

        {loading && customers.length === 0 ? (
          <s-box padding="large"><s-spinner /></s-box>
        ) : customers.length > 0 ? (
          <s-table
            paginate={pagination.totalPages > 1 || undefined}
            hasPreviousPage={page > 1 || undefined}
            hasNextPage={page < pagination.totalPages || undefined}
            onPreviouspage={() => setPage(page - 1)}
            onNextpage={() => setPage(page + 1)}
          >
            <s-table-header-row>
              <s-table-header listSlot="primary">Customer ID</s-table-header>
              <s-table-header listSlot="secondary">Phone</s-table-header>
              <s-table-header listSlot="inline">Status</s-table-header>
              <s-table-header listSlot="labeled">Date</s-table-header>
              <s-table-header>Actions</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {customers.map((c) => (
                <s-table-row key={c.id}>
                  <s-table-cell>{c.shopifyCustomerId}</s-table-cell>
                  <s-table-cell>{formatPhone(c.phone)}</s-table-cell>
                  <s-table-cell>
                    {c.optedIn ? (
                      <s-badge tone="success">Opted In</s-badge>
                    ) : (
                      <s-badge>Opted Out</s-badge>
                    )}
                  </s-table-cell>
                  <s-table-cell>{formatDate(c.optedInAt || c.createdAt)}</s-table-cell>
                  <s-table-cell>
                    <s-stack direction="inline" gap="small">
                      {c.optedIn ? (
                        <s-button onClick={() => handleOptOut(c.id)}>Opt Out</s-button>
                      ) : (
                        <s-button variant="primary" onClick={() => handleOptIn(c.id)}>Opt In</s-button>
                      )}
                      <s-button tone="critical" onClick={() => handleDelete(c.id)}>Delete</s-button>
                    </s-stack>
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        ) : (
          <s-box padding="large">
            <s-text tone="subdued">No customers found</s-text>
          </s-box>
        )}
      </s-section>

      <s-modal ref={addModalRef} id="add-customer-modal" heading="Add Customer">
        <s-stack gap="base">
          <s-text-field
            label="Shopify Customer ID"
            value={addForm.shopifyCustomerId}
            onInput={(e) => setAddForm({ ...addForm, shopifyCustomerId: e.currentTarget.value })}
          />
          <s-text-field
            label="Phone Number"
            value={addForm.phone}
            onInput={(e) => setAddForm({ ...addForm, phone: e.currentTarget.value })}
          />
          <s-text tone="subdued">Include country code (e.g. +1234567890)</s-text>
        </s-stack>

        <s-button slot="primary-action" variant="primary" onClick={handleAddCustomer}>
          Add
        </s-button>
        <s-button slot="secondary-actions" commandFor="add-customer-modal" command="--hide">
          Cancel
        </s-button>
      </s-modal>

      <s-modal ref={importModalRef} id="import-modal" heading="Import Customers" size="large">
        <s-stack gap="base">
          <s-text>Paste CSV data with one customer per line: shopifyCustomerId,phone</s-text>
          <s-text-area
            label="CSV Data"
            value={importText}
            onInput={(e) => setImportText(e.currentTarget.value)}
          />
        </s-stack>

        <s-button slot="primary-action" variant="primary" onClick={handleImport}>
          Import
        </s-button>
        <s-button slot="secondary-actions" commandFor="import-modal" command="--hide">
          Cancel
        </s-button>
      </s-modal>
    </s-page>
  );
}

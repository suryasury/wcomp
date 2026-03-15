/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef } from "react";
import type { HeadersFunction, LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { useLoaderData, useFetcher, useSearchParams } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import db from "../db.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const page = Math.max(parseInt(url.searchParams.get("page") || "1", 10), 1);
  const search = url.searchParams.get("search") || "";
  const limit = 20;
  const skip = (page - 1) * limit;

  const where: Record<string, unknown> = { shopDomain: session.shop };
  if (search) {
    where.OR = [
      { phone: { contains: search } },
      { shopifyCustomerId: { contains: search } },
    ];
  }

  const [customers, count] = await Promise.all([
    db.customer.findMany({ where, orderBy: { createdAt: "desc" }, take: limit, skip }),
    db.customer.count({ where }),
  ]);

  return {
    customers,
    pagination: { page, limit, total: count, totalPages: Math.ceil(count / limit) },
  };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopDomain = session.shop;
  const formData = await request.formData();
  const intent = formData.get("intent") as string;

  try {
    if (intent === "add") {
      const shopifyCustomerId = (formData.get("shopifyCustomerId") as string).trim();
      const phone = (formData.get("phone") as string).replace(/[^+\d]/g, "");

      if (!shopifyCustomerId || phone.length < 10) {
        return { success: false, message: "Valid customer ID and phone required" };
      }

      await db.customer.upsert({
        where: { shopDomain_shopifyCustomerId: { shopDomain, shopifyCustomerId } },
        update: { phone },
        create: { shopDomain, shopifyCustomerId, phone, optedIn: false },
      });

      return { success: true, message: "Customer added" };
    }

    if (intent === "opt-in") {
      await db.customer.update({
        where: { id: formData.get("customerId") as string },
        data: { optedIn: true, optedInAt: new Date(), optedOutAt: null },
      });
      return { success: true, message: "Customer opted in" };
    }

    if (intent === "opt-out") {
      await db.customer.update({
        where: { id: formData.get("customerId") as string },
        data: { optedIn: false, optedOutAt: new Date() },
      });
      return { success: true, message: "Customer opted out" };
    }

    if (intent === "delete") {
      const customerId = formData.get("customerId") as string;
      await db.messageLog.deleteMany({ where: { customerId } });
      await db.customer.delete({ where: { id: customerId } });
      return { success: true, message: "Customer deleted" };
    }

    if (intent === "import") {
      const csv = formData.get("csv") as string;
      const lines = csv.trim().split("\n").filter(Boolean);
      let created = 0;

      for (const line of lines.slice(0, 500)) {
        const [shopifyCustomerId, phone] = line.split(",").map((s) => s.trim());
        const cleanPhone = phone?.replace(/[^+\d]/g, "");
        if (!shopifyCustomerId || !cleanPhone || cleanPhone.length < 10) continue;

        await db.customer.upsert({
          where: { shopDomain_shopifyCustomerId: { shopDomain, shopifyCustomerId } },
          update: { phone: cleanPhone },
          create: { shopDomain, shopifyCustomerId, phone: cleanPhone, optedIn: true, optedInAt: new Date() },
        });
        created++;
      }

      return { success: true, message: `Imported ${created} customers` };
    }

    return { success: false, message: "Unknown action" };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Action failed";
    return { success: false, message };
  }
};

function formatPhone(phone: string) {
  if (phone.length > 8) return phone.slice(0, 4) + "****" + phone.slice(-4);
  return phone;
}

function formatDate(d: string | Date | null) {
  if (!d) return "—";
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function CustomersPage() {
  const { customers, pagination } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const [searchParams, setSearchParams] = useSearchParams();
  const addModalRef = useRef<any>(null);
  const importModalRef = useRef<any>(null);

  useEffect(() => {
    if (fetcher.data?.message) {
      shopify.toast.show(fetcher.data.message);
      if (fetcher.data.success) {
        addModalRef.current?.hideOverlay();
        importModalRef.current?.hideOverlay();
      }
    }
  }, [fetcher.data, shopify]);

  return (
    <s-page heading="Customers">
      <s-button
        slot="primary-action"
        variant="primary"
        commandFor="add-modal"
        command="--show"
      >
        Add Customer
      </s-button>
      <s-button
        slot="secondary-actions"
        commandFor="import-modal"
        command="--show"
      >
        Import CSV
      </s-button>

      <s-section padding="none">
        <s-search-field
          label="Search customers"
          labelAccessibilityVisibility="exclusive"
          defaultValue={searchParams.get("search") || ""}
          onChange={(e: Event) => {
            const v = (e.currentTarget as HTMLInputElement).value;
            setSearchParams(v ? { search: v, page: "1" } : {});
          }}
        />

        {customers.length > 0 ? (
          <s-table
            paginate={pagination.totalPages > 1 || undefined}
            hasPreviousPage={pagination.page > 1 || undefined}
            hasNextPage={pagination.page < pagination.totalPages || undefined}
            onPreviousPage={() =>
              setSearchParams((prev) => {
                prev.set("page", String(pagination.page - 1));
                return prev;
              })
            }
            onNextPage={() =>
              setSearchParams((prev) => {
                prev.set("page", String(pagination.page + 1));
                return prev;
              })
            }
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
                    <s-badge tone={c.optedIn ? "success" : undefined}>
                      {c.optedIn ? "Opted In" : "Opted Out"}
                    </s-badge>
                  </s-table-cell>
                  <s-table-cell>{formatDate(c.optedInAt || c.createdAt)}</s-table-cell>
                  <s-table-cell>
                    <s-stack direction="inline" gap="small">
                      {c.optedIn ? (
                        <s-button
                          onClick={() =>
                            fetcher.submit(
                              { intent: "opt-out", customerId: c.id },
                              { method: "POST" }
                            )
                          }
                        >
                          Opt Out
                        </s-button>
                      ) : (
                        <s-button
                          variant="primary"
                          onClick={() =>
                            fetcher.submit(
                              { intent: "opt-in", customerId: c.id },
                              { method: "POST" }
                            )
                          }
                        >
                          Opt In
                        </s-button>
                      )}
                      <s-button
                        tone="critical"
                        onClick={() =>
                          fetcher.submit(
                            { intent: "delete", customerId: c.id },
                            { method: "POST" }
                          )
                        }
                      >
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
            <s-text tone="neutral">No customers found</s-text>
          </s-box>
        )}
      </s-section>

      <s-modal ref={addModalRef} id="add-modal" heading="Add Customer">
        <fetcher.Form method="POST">
          <input type="hidden" name="intent" value="add" />
          <s-stack gap="base">
            <s-text-field label="Shopify Customer ID" name="shopifyCustomerId" required />
            <s-text-field label="Phone Number" name="phone" required />
            <s-text tone="neutral">Include country code (e.g. +1234567890)</s-text>
          </s-stack>
          <s-button slot="primary-action" variant="primary" type="submit">Add</s-button>
          <s-button slot="secondary-actions" commandFor="add-modal" command="--hide">Cancel</s-button>
        </fetcher.Form>
      </s-modal>

      <s-modal ref={importModalRef} id="import-modal" heading="Import Customers" size="large">
        <fetcher.Form method="POST">
          <input type="hidden" name="intent" value="import" />
          <s-stack gap="base">
            <s-text>Paste CSV: shopifyCustomerId,phone (one per line)</s-text>
            <s-text-area label="CSV Data" name="csv" required />
          </s-stack>
          <s-button slot="primary-action" variant="primary" type="submit">Import</s-button>
          <s-button slot="secondary-actions" commandFor="import-modal" command="--hide">Cancel</s-button>
        </fetcher.Form>
      </s-modal>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

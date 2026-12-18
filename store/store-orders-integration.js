/* NEMORIS Orders panel integration for the supplied store.js.
   Merge these additions into the existing store.js; do not replace the file.
   1) Add ORDERS_FUNCTION_NAME beside ADMIN_FUNCTION_NAME.
   2) Add loadStoreOrders() after loadAdminDashboard().
   3) Call loadStoreOrders() from the existing ADMIN tab click handler.
*/

const ORDERS_FUNCTION_NAME = "ir-store-admin";

let ordersPanelCreated = false;

function createOrdersPanel() {
  if (!adminView || ordersPanelCreated) return;

  const panel = document.createElement("section");
  panel.className = "admin-panel";
  panel.style.marginTop = "22px";

  const heading = document.createElement("div");
  heading.style.cssText =
    "display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;";

  const title = adminNode("h2", "", "NEMORIS ORDERS");
  title.style.margin = "0";

  const refresh = adminNode("button", "admin-refresh", "↻ REFRESH ORDERS");
  refresh.type = "button";
  refresh.addEventListener("click", loadStoreOrders);

  heading.append(title, refresh);

  const status = adminNode("p", "admin-note", "Your order records will appear here.");
  status.id = "storeOrdersStatus";
  const list = adminNode("div", "admin-list", "");
  list.id = "storeOrdersList";

  panel.append(heading, status, list);
  adminView.appendChild(panel);
  ordersPanelCreated = true;
}

async function loadStoreOrders() {
  if (!ownerVerified) return;

  createOrdersPanel();

  const status = byId("storeOrdersStatus");
  const list = byId("storeOrdersList");
  status.classList.remove("error");
  status.textContent = "Loading NEMORIS orders…";
  list.replaceChildren();

  try {
    const { data, error } = await client.functions.invoke(
      ORDERS_FUNCTION_NAME,
      { body: { action: "list" } }
    );

    if (error) {
      let message = error.message || "Could not load orders.";
      if (error.context && typeof error.context.json === "function") {
        try {
          const detail = await error.context.json();
          if (detail?.error) message = detail.error;
        } catch (_) {}
      }
      throw new Error(message);
    }

    if (!data || data.success === false) {
      throw new Error(data?.error || "Order access was denied.");
    }

    const orders = Array.isArray(data.orders) ? data.orders : [];
    if (!orders.length) {
      status.textContent = "No NEMORIS orders recorded yet.";
      return;
    }

    status.textContent = `${orders.length} recent order(s)`;
    orders.forEach(order => {
      const card = document.createElement("article");
      card.className = "admin-panel";
      card.style.cssText = "padding:15px;margin-top:10px;background:#f8f5ef;color:#292720;border-color:#ded6c9;";

      const heading = adminNode("h3", "", `Order ${order.order_number || "—"}`);
      heading.style.cssText = "font:600 18px Georgia,serif;margin:0 0 10px;";

      const details = document.createElement("div");
      details.style.cssText = "display:grid;gap:6px;font:13px/1.5 Arial,sans-serif;overflow-wrap:anywhere;";

      const addDetail = (label, value) => {
        details.appendChild(adminNode(
          "div",
          "",
          `${label}: ${value == null || value === "" ? "—" : value}`
        ));
      };

      addDetail("Qikink ID", order.qikink_order_id);
      addDetail("Status", order.order_status);
      addDetail("Gateway", order.gateway);
      addDetail("Total", `₹${Number(order.total_order_value || 0).toFixed(2)}`);
      addDetail("Customer", order.customer_name);
      addDetail("Phone", order.customer_phone);
      addDetail("Email", order.customer_email);
      addDetail(
        "Date",
        order.created_at ? new Date(order.created_at).toLocaleString("en-IN") : "—"
      );

      const items = Array.isArray(order.line_items) ? order.line_items : [];
      const itemText = items.map(item =>
        `${item.name || item.product_name || "Product"} · ${item.sku || ""} · Qty ${item.quantity || 1}`
      ).join(" | ");
      addDetail("Items", itemText || "—");

      const address = order.shipping_address;
      if (address && typeof address === "object") {
        addDetail("Shipping address", Object.values(address).filter(Boolean).join(", "));
      }

      card.append(heading, details);
      list.appendChild(card);
    });
  } catch (error) {
    status.classList.add("error");
    status.textContent = error.message || "Could not load orders.";
  }
}

/* In the existing adminTab click listener, after loadAdminDashboard(), add:
       loadStoreOrders();
*/

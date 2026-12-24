/* NEMORIS storefront + existing IR AI shopping assistant.
   Product suggestions and colour/style advice come from the existing ir-ai function.
   Pixabay images are temporary visual inspiration, NOT verified product listings.
   Pixabay API calls stay server-side in the ir-pixabay-search Edge Function. */
(() => {
  "use strict";

  const SUPABASE_URL = "https://qfkxvflyzucvkeyucbzn.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Se88Rw_onDUYfnMHxogs2g_q6WGY_3T";
  const FUNCTION_NAME = "ir-ai";
  const PIXABAY_FUNCTION_NAME = "ir-pixabay-search";

  const byId = (id) => document.getElementById(id);
  const statusEl = byId("status");
  const button = byId("searchButton");
  const resultsEl = byId("productResults");
  const emptyEl = byId("emptyState");
  const countEl = byId("count");
  const analysisEl = byId("analysisBox");

  if (!window.supabase?.createClient) {
    status("Could not load the secure connection library. Refresh the page and try again.", true);
    return;
  }

  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

  const ADMIN_FUNCTION_NAME = "ir-ai-admin";
  const ORDERS_FUNCTION_NAME = "ir-store-admin";
  const storeTab = byId("storeTab");
  const adminTab = byId("adminTab");
  const adminView = byId("adminView");
  const adminStatus = byId("adminStatus");
  const adminRefresh = byId("adminRefresh");
  let ownerVerified = false;

  function showSection(section) {
    const showAdmin = section === "admin" && ownerVerified;
    document.querySelectorAll(".page-shell > .hero, .page-shell > .catalog-section, .page-shell > .search-panel, .page-shell > .results-section, .page-shell > .stylist-panel")
      .forEach((node) => node.classList.toggle("hidden", showAdmin));
    adminView?.classList.toggle("hidden", !showAdmin);
    byId("stylistLaunch")?.classList.toggle("hidden", showAdmin);
    storeTab?.classList.toggle("active", !showAdmin);
    adminTab?.classList.toggle("active", showAdmin);
  }

  function setAdminStatus(message, isError = false) {
    if (!adminStatus) return;
    adminStatus.textContent = message;
    adminStatus.classList.toggle("error", isError);
  }

  function adminNode(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = text == null ? "" : String(text);
    return node;
  }

  function renderAdminRows(targetId, rows, emptyText) {
    const target = byId(targetId);
    if (!target) return;
    target.replaceChildren();
    if (!Array.isArray(rows) || !rows.length) {
      target.appendChild(adminNode("div", "admin-empty", emptyText));
      return;
    }
    const max = Math.max(1, ...rows.map((row) => Number(row.value) || 0));
    rows.forEach((row) => {
      const wrap = document.createElement("div");
      const line = adminNode("div", "admin-row");
      line.append(adminNode("span", "admin-row-label", row.label), adminNode("strong", "admin-row-value", row.value));
      const bar = document.createElement("div");
      bar.className = "admin-bar";
      const fill = document.createElement("span");
      fill.style.width = `${Math.max(0, Math.min(100, (Number(row.value) / max) * 100))}%`;
      bar.appendChild(fill);
      wrap.append(line, bar);
      target.appendChild(wrap);
    });
  }

  function renderAdmin(data) {
    const metrics = byId("adminMetrics");
    if (metrics) {
      const values = [
        ["UNIQUE MEMBERS", data.unique_members ?? 0, "Last 30 days"],
        ["AI REQUESTS", data.total_requests ?? 0, "Last 30 days"],
        ["REQUESTS TODAY", data.requests_today ?? 0, "Current day (UTC)"],
        ["SUCCESS RATE", `${Number(data.success_rate ?? 0).toFixed(1)}%`, `${data.failed_requests ?? 0} failed requests`]
      ];
      metrics.replaceChildren();
      values.forEach(([label, value, sub]) => {
        const card = adminNode("div", "admin-card", "");
        card.append(adminNode("div", "metric-label", label), adminNode("div", "metric-value", value), adminNode("div", "metric-sub", sub));
        metrics.appendChild(card);
      });
    }
    renderAdminRows("adminFeatures", data.by_feature, "No feature usage recorded yet.");
    renderAdminRows("adminCategories", data.by_category, "No category usage recorded yet.");
    renderAdminRows("adminDaily", data.daily_activity, "No daily activity recorded yet.");
    const perf = byId("adminPerformance");
    if (perf) {
      perf.replaceChildren();
      [
        ["Successful requests", data.successful_requests ?? 0],
        ["Failed requests", data.failed_requests ?? 0],
        ["Average response time", `${Math.round(data.average_duration_ms ?? 0)} ms`],
        ["Tracked period", "Last 30 days"]
      ].forEach(([label, value]) => {
        const row = adminNode("div", "admin-row");
        row.append(adminNode("span", "admin-row-label", label), adminNode("strong", "admin-row-value", value));
        perf.appendChild(row);
      });
    }
  }

  async function callAdmin(action) {
    const { data, error } = await client.functions.invoke(ADMIN_FUNCTION_NAME, { body: { action } });
    if (error) {
      let message = error.message || "Could not load the private admin dashboard.";
      if (error.context && typeof error.context.json === "function") {
        try { const detail = await error.context.json(); if (detail?.error) message = detail.error; } catch (_) {}
      }
      throw new Error(message);
    }
    if (!data || data.success === false) throw new Error(data?.error || "Admin request was rejected.");
    return data;
  }

  async function verifyAdminAccess() {
    if (!adminTab) return;
    try {
      const result = await callAdmin("check");
      ownerVerified = result.is_owner === true;
      adminTab.classList.toggle("hidden", !ownerVerified);
      if (ownerVerified) renderOwnerProducts();
    } catch (_) {
      ownerVerified = false;
      adminTab.classList.add("hidden");
    }
  }

  async function loadAdminDashboard() {
    if (!ownerVerified) return;
    adminRefresh && (adminRefresh.disabled = true);
    setAdminStatus("Loading your latest usage analytics…");
    try {
      const result = await callAdmin("overview");
      renderAdmin(result.analytics || {});
      setAdminStatus("Analytics updated. Data reflects recorded IR AI requests from the last 30 days.");
    } catch (error) {
      setAdminStatus(error.message || "Analytics could not be loaded.", true);
    } finally {
      if (adminRefresh) adminRefresh.disabled = false;
    }
  }

  // NEMORIS order management. The separate Edge Function verifies the owner
  // session server-side before returning any customer/order records.
  let ordersPanelCreated = false;

  function createOrdersPanel() {
    if (!adminView || ordersPanelCreated) return;

    const panel = document.createElement("section");
    panel.className = "admin-orders-panel";
    panel.style.cssText = "margin-top:28px;padding:22px;border:1px solid #ded8cc;background:#fff;";

    const heading = document.createElement("div");
    heading.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;";

    const title = adminNode("h2", "", "NEMORIS ORDERS");
    title.style.margin = "0";

    const refresh = adminNode("button", "", "REFRESH ORDERS");
    refresh.type = "button";
    refresh.addEventListener("click", loadStoreOrders);
    heading.append(title, refresh);

    const status = adminNode("p", "", "Your order records will appear here.");
    status.id = "storeOrdersStatus";

    const list = document.createElement("div");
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
    if (!status || !list) return;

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
      orders.forEach((order) => {
        const card = document.createElement("article");
        card.style.cssText = "padding:16px;margin-top:12px;border:1px solid #e5e0d7;background:#faf9f6;";

        const heading = adminNode("h3", "", `Order ${order.order_number || "—"}`);
        const details = document.createElement("div");
        details.style.cssText = "display:grid;gap:6px;font-size:14px;overflow-wrap:anywhere;";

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
        addDetail("Date", order.created_at
          ? new Date(order.created_at).toLocaleString("en-IN")
          : "—");

        const items = Array.isArray(order.line_items) ? order.line_items : [];
        const itemText = items.map((item) =>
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
      status.textContent = error.message || "Could not load orders.";
      status.classList.add("error");
    }
  }

  storeTab?.addEventListener("click", () => showSection("store"));
  adminTab?.addEventListener("click", () => {
    if (!ownerVerified) return;
    showSection("admin");
    loadAdminDashboard();
    loadStoreOrders();
  });
  adminRefresh?.addEventListener("click", loadAdminDashboard);

  function status(message, isError = false) {
    statusEl.textContent = message;
    statusEl.classList.toggle("error", isError);
  }

  function safeHttpUrl(value) {
    if (typeof value !== "string" || !value.trim()) return "";
    try {
      const url = new URL(value.trim());
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch { return ""; }
  }

  function textElement(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value == null ? "" : String(value);
    return node;
  }

  function cleanQuery(value) {
    return String(value || "")
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/[^\p{L}\p{N}\s-]/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 100);
  }

  function pixabayCategoryFor(product) {
    const raw = String(product?.category || byId("category")?.value || "").toLowerCase();
    const map = {
      fashion: "fashion",
      footwear: "fashion",
      accessories: "fashion",
      beauty: "fashion",
      electronics: "computer",
      "home & living": "buildings",
      "sports & fitness": "sports",
      books: "education",
      education: "education",
      sports: "sports",
      food: "food",
      travel: "travel",
      business: "business",
      computer: "computer",
      nature: "nature",
      people: "people"
    };
    return map[raw] || "";
  }

  async function findIllustration(query, product) {
    const q = cleanQuery(query);
    if (!q) return null;

    try {
      const { data, error } = await client.functions.invoke(PIXABAY_FUNCTION_NAME, {
        body: {
          query: q,
          category: pixabayCategoryFor(product),
          per_page: 6,
          page: 1
        }
      });
      if (error) {
        let message = error.message || "Pixabay image search failed.";
        if (error.context && typeof error.context.json === "function") {
          try { const detail = await error.context.json(); if (detail?.error) message = detail.error; } catch (_) {}
        }
        throw new Error(message);
      }
      if (!data || data.success !== true || !Array.isArray(data.images)) return null;

      const item = data.images.find((row) => safeHttpUrl(row.image_url) && safeHttpUrl(row.source_url));
      if (!item) return null;
      return {
        imageUrl: safeHttpUrl(item.image_url),
        sourceUrl: safeHttpUrl(item.source_url),
        title: String(item.title || "Pixabay image"),
        creator: String(item.creator || "Pixabay contributor"),
        source: "Pixabay",
        attribution: String(data.attribution || "Images provided by Pixabay"),
        cached: data.cached === true
      };
    } catch (error) {
      console.warn("IR AI Pixabay lookup skipped:", error);
      return null;
    }
  }

  function productImageQuery(product) {
    const name = product.name || product.title || "";
    const colour = product.color || product.colour || product.suggested_color || "";
    const style = product.style || "";
    const category = product.category || "";
    return [colour, style, name, category].filter(Boolean).join(" ");
  }

  const detailsModal = byId("detailsModal");
  const detailsBody = byId("detailsBody");
  const detailsClose = byId("detailsClose");
  let lastDetailsTrigger = null;

  function openProductDetails(product, illustration, trigger) {
    lastDetailsTrigger = trigger || null;
    detailsBody.replaceChildren();

    const category = product.category || "AI SUGGESTION";
    const title = product.name || product.title || "IR AI suggestion";
    detailsBody.appendChild(textElement("div", "product-category", category));
    detailsBody.appendChild(textElement("h2", "", title));

    if (illustration?.imageUrl) {
      const image = document.createElement("img");
      image.className = "details-image";
      image.src = illustration.imageUrl;
      image.alt = illustration.title || `Visual inspiration for ${title}`;
      image.referrerPolicy = "no-referrer";
      detailsBody.appendChild(image);
    }

    if (product.brand) detailsBody.appendChild(textElement("p", "product-brand", product.brand));
    if (product.description) detailsBody.appendChild(textElement("p", "details-description", product.description));

    const meta = document.createElement("div");
    meta.className = "details-meta";
    const colour = product.color || product.colour || product.suggested_color;
    if (colour) meta.appendChild(textElement("div", "", `Colour suggestion: ${colour}`));
    if (product.style) meta.appendChild(textElement("div", "", `Style: ${product.style}`));
    const reason = product.match_reason || product.reason;
    if (reason) meta.appendChild(textElement("div", "", `Why IR AI suggested it: ${reason}`));
    if (product.features) {
      const features = Array.isArray(product.features) ? product.features.join(" · ") : String(product.features);
      if (features) meta.appendChild(textElement("div", "", `Features: ${features}`));
    }
    if (meta.childElementCount) detailsBody.appendChild(meta);

    // Only show a price and direct Buy Now CTA for a product explicitly marked
    // as a verified listing with a valid product URL. AI-generated estimates
    // and Pixabay inspiration are not treated as real listings.
    const verifiedUrl = product.is_verified_listing === true
      ? safeHttpUrl(product.product_url || product.buy_url || product.url)
      : "";
    const numericPrice = Number(product.price);
    const hasVerifiedPrice = verifiedUrl && product.price != null && product.price !== "" && Number.isFinite(numericPrice) && numericPrice >= 0;

    if (hasVerifiedPrice) {
      detailsBody.appendChild(textElement("div", "price", `₹${numericPrice.toLocaleString("en-IN")}`));
    }

    if (verifiedUrl) {
      const buy = document.createElement("a");
      buy.className = "details-buy";
      buy.href = verifiedUrl;
      buy.target = "_blank";
      buy.rel = "noopener noreferrer";
      buy.textContent = "BUY NOW ↗";
      detailsBody.appendChild(buy);
      if (!hasVerifiedPrice) detailsBody.appendChild(textElement("p", "details-note", "Open the seller page to check the current price and availability."));
    } else {
      const searchUrl = `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(title + (colour ? ` ${colour}` : ""))}`;
      const explore = document.createElement("a");
      explore.className = "details-buy";
      explore.href = searchUrl;
      explore.target = "_blank";
      explore.rel = "noopener noreferrer";
      explore.textContent = "FIND BUYING OPTIONS ↗";
      detailsBody.appendChild(explore);
      detailsBody.appendChild(textElement("p", "details-note", "This is an AI idea with an illustrative image, not a verified store listing. Compare the seller, exact item, price and availability before buying."));
    }

    if (illustration?.sourceUrl) {
      const credit = textElement("p", "image-credit", `${illustration.attribution || "Images provided by Pixabay"} · by ${illustration.creator} via Pixabay`);
      const source = document.createElement("a");
      source.href = illustration.sourceUrl;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      source.textContent = "View image on Pixabay";
      credit.append(" · ", source);
      detailsBody.appendChild(credit);
    }

    detailsModal.classList.add("open");
    detailsModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    detailsClose.focus();
  }

  function closeProductDetails() {
    detailsModal.classList.remove("open");
    detailsModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    lastDetailsTrigger?.focus();
  }

  function createProductCard(product, index, illustration) {
    const card = document.createElement("article");
    card.className = "product-card";

    const media = document.createElement("div");
    media.className = "product-media";
    if (illustration?.imageUrl) {
      const image = document.createElement("img");
      image.src = illustration.imageUrl;
      image.alt = illustration.title || `Visual inspiration for ${product.name || "this suggestion"}`;
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => media.replaceChildren(textElement("span", "image-fallback", "IR")), { once: true });
      media.appendChild(image);
    } else {
      media.appendChild(textElement("span", "image-fallback", "IR"));
    }

    let imageCredit = null;
    if (illustration?.sourceUrl) {
      imageCredit = document.createElement("div");
      imageCredit.className = "image-credit";
      const label = document.createElement("span");
      label.textContent = "Image: Pixabay · ";
      const source = document.createElement("a");
      source.href = illustration.sourceUrl;
      source.target = "_blank";
      source.rel = "noopener noreferrer";
      source.textContent = illustration.creator || "Contributor";
      imageCredit.append(label, source);
    }

    const content = document.createElement("div");
    content.className = "product-content";
    content.appendChild(textElement("div", "product-category", product.category || "AI SUGGESTION"));
    content.appendChild(textElement("h3", "product-title", product.name || product.title || `Suggestion ${index + 1}`));

    const shortText = product.short_description || product.tagline || product.match_reason || product.reason || "An idea selected by IR AI for your requirements.";
    content.appendChild(textElement("p", "product-description", shortText));

    const view = document.createElement("button");
    view.type = "button";
    view.className = "details-button";
    view.textContent = "VIEW DETAILS  ↗";
    view.addEventListener("click", () => openProductDetails(product, illustration, view));
    content.appendChild(view);

    if (imageCredit) card.append(media, imageCredit, content);
    else card.append(media, content);
    return card;
  }

  function normalizeSuggestions(data) {
    const source = Array.isArray(data?.products) ? data.products
      : Array.isArray(data?.recommendations) ? data.recommendations
      : Array.isArray(data?.suggestions) ? data.suggestions : [];
    return source.filter((item) => item && typeof item === "object").slice(0, 9);
  }

  async function renderSuggestions(suggestions, analysis) {
    resultsEl.replaceChildren();
    countEl.textContent = `${suggestions.length} IDEA${suggestions.length === 1 ? "" : "S"}`;
    emptyEl.classList.toggle("hidden", suggestions.length > 0);
    if (analysis) {
      analysisEl.textContent = String(analysis);
      analysisEl.classList.remove("hidden");
    } else {
      analysisEl.textContent = "";
      analysisEl.classList.add("hidden");
    }

    // Search Pixabay concurrently, but keep the AI suggestions even if image search fails.
    // Pixabay search-result image URLs are temporary; persistent image hosting will use
    // our own Supabase catalogue/storage phase rather than permanent hotlinking.
    const illustrations = await Promise.all(suggestions.map((item) => findIllustration(productImageQuery(item), item)));
    suggestions.forEach((item, index) => resultsEl.appendChild(createProductCard(item, index, illustrations[index])));
  }

  // Render genuine NEMORIS catalogue matches inside the original IR AI results.
  // These are separate from Google Shopping ideas and use the store's real variants/cart.
  function appendNemorisAssistantProducts(products) {
    if (!Array.isArray(products) || !products.length) return 0;

    const section = document.createElement("section");
    section.className = "nemoris-ai-matches";
    section.style.cssText = "grid-column:1/-1;margin-top:24px;";
    const heading = textElement("h2", "", "MATCHED FROM THE NEMORIS COLLECTION");
    heading.style.cssText = "font-size:1.05rem;letter-spacing:.08em;margin:0 0 14px;";
    section.appendChild(heading);

    const grid = document.createElement("div");
    grid.className = "stylist-results";
    products.forEach((item) => {
      if (!item || typeof item !== "object" || !item.id) return;

      // Prefer the already-loaded official row; the server response is the fallback.
      const official = catalogProducts.find((row) => String(row.id) === String(item.id));
      const product = official ? { ...item, ...official } : item;
      const card = document.createElement("article");
      card.className = "stylist-product";

      const imageUrl = safeHttpUrl(product.image_url);
      if (imageUrl) {
        const img = document.createElement("img");
        img.src = imageUrl;
        img.alt = product.name || "NEMORIS product";
        img.loading = "lazy";
        img.referrerPolicy = "no-referrer";
        img.addEventListener("error", () => img.remove(), { once: true });
        card.appendChild(img);
      }

      card.appendChild(textElement("small", "", storeCategory(product)));
      card.appendChild(textElement("h3", "", product.name || "NEMORIS product"));
      if (product.description) {
        card.appendChild(textElement("p", "store-note", product.description));
      }
      const price = Number(product.price);
      if (Number.isFinite(price) && price >= 0) {
        card.appendChild(textElement("div", "stylist-price",
          `₹${price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`));
      }

      const variants = Array.isArray(product.variants) ? product.variants : [];
      if (variants.length) {
        const select = document.createElement("select");
        select.setAttribute("aria-label", `Choose colour and size for ${product.name || "this product"}`);
        select.appendChild(new Option("Choose colour & size", ""));
        variants.forEach((variant, index) => {
          const label = [variant.color, variant.size].filter(Boolean).join(" · ") || `Option ${index + 1}`;
          select.appendChild(new Option(label, String(index)));
        });

        const add = document.createElement("button");
        add.type = "button";
        add.textContent = "ADD TO BAG";
        add.addEventListener("click", () => {
          if (!select.value) {
            select.focus();
            status("Choose a colour and size before adding this NEMORIS product.", true);
            return;
          }
          if (addProductVariantToCart(product, variants[Number(select.value)])) {
            status(`${product.name} added to your bag.`);
          }
        });
        card.append(select, add);
      } else {
        card.appendChild(textElement("p", "store-note", "Options are not listed for this item yet."));
      }
      grid.appendChild(card);
    });

    if (!grid.childElementCount) return 0;
    section.appendChild(grid);
    resultsEl.appendChild(section);
    return grid.childElementCount;
  }

  async function findProducts() {
    const requirements = (byId("needInput").value || "").trim();
    if (!requirements) {
      status("Please describe what you are looking for first.", true);
      byId("needInput").focus();
      return;
    }
    const budgetValue = (byId("budget").value || "").trim();
    const budget = budgetValue ? Number(budgetValue) : null;
    if (budgetValue && (!Number.isFinite(budget) || budget < 0)) {
      status("Please enter a valid maximum budget.", true);
      byId("budget").focus();
      return;
    }

    const brief = {
      requirements,
      category: byId("category").value || "any",
      max_budget: budget,
      priority: byId("priority").value || "balanced"
    };

    button.disabled = true;
    button.textContent = "✦  ANALYSING YOUR REQUIREMENTS...";
    status("IR AI is understanding your needs and preparing visual inspiration.");
    resultsEl.replaceChildren();
    analysisEl.classList.add("hidden");
    emptyEl.classList.remove("hidden");
    countEl.textContent = "THINKING...";

    try {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData?.session?.access_token) throw new Error("Please sign in to INTER RIVALRY first, then return to IR AI Store.");

      // Existing Groq-powered function remains the only AI shopping backend.
      const { data: aiData, error: aiError } = await client.functions.invoke(FUNCTION_NAME, { body: { brief } });
      if (aiError) {
        let message = aiError.message || "The AI request could not be completed.";
        if (aiError.context && typeof aiError.context.json === "function") {
          try { const detail = await aiError.context.json(); if (detail?.error) message = detail.error; } catch (_) {}
        }
        throw new Error(message);
      }
      if (!aiData || aiData.success === false) throw new Error(aiData?.error || "IR AI could not prepare recommendations.");

      const suggestions = normalizeSuggestions(aiData);
      const nemorisMatches = Array.isArray(aiData.nemoris_products) ? aiData.nemoris_products : [];
      await renderSuggestions(suggestions, aiData.analysis || aiData.explanation || "");
      const nemorisCount = appendNemorisAssistantProducts(nemorisMatches);
      emptyEl.classList.toggle("hidden", suggestions.length > 0 || nemorisCount > 0);
      countEl.textContent = `${suggestions.length} IDEA${suggestions.length === 1 ? "" : "S"} · ${nemorisCount} NEMORIS ITEM${nemorisCount === 1 ? "" : "S"}`;
      if (suggestions.length || nemorisCount) {
        if (aiData.recommendation_history_enabled === false) {
          status("Your suggestions are ready. Run the IR AI recommendation-history SQL setup to enable repeat prevention across searches.", true);
        } else {
          status("Your IR AI ideas and matching NEMORIS catalogue products are ready. Google Shopping ideas remain separate from official NEMORIS listings.");
        }
      } else {
        status("No matching items were returned. Try describing the item, use, style or occasion in more detail.", true);
      }
    } catch (error) {
      console.error("IR AI Store error:", error);
      resultsEl.replaceChildren();
      renderSuggestions([], "");
      status(error.message || "Something went wrong. Please try again.", true);
      countEl.textContent = "0 IDEAS";
    } finally {
      button.disabled = false;
      button.textContent = "✦  FIND MY IDEAS  ↗";
    }
  }

  detailsClose?.addEventListener("click", closeProductDetails);
  detailsModal?.addEventListener("click", (event) => {
    if (event.target === detailsModal) closeProductDetails();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && detailsModal?.classList.contains("open")) closeProductDetails();
  });


  // Official NEMORIS catalogue. Database RLS is the security boundary; this UI is not.
  const catalogGrid = byId("catalogGrid");
  const catalogStatus = byId("catalogStatus");
  const catalogCount = byId("catalogCount");
  const ownerProductForm = byId("ownerProductForm");
  const ownerProductList = byId("ownerProductList");
  let catalogProducts = [];
  let activeStoreCategory = "all";
  let cartItems = [];
  const cartModal = byId("cartModal");
  const checkoutModal = byId("checkoutModal");

  function storeCategory(product) {
    const value = String(product?.category || "").toLowerCase();
    if (/footwear|shoe|sneaker|sandal|slipper|boot/.test(value)) return "Footwear";
    if (/home|decor|wall art|cushion|living|mug|poster/.test(value)) return "Home & Decor";
    if (/event|occasion|party|birthday|wedding|celebration|gift/.test(value)) return "Events & Occasions";
    if (/fashion|polo|t-shirt|tshirt|shirt|hoodie|clothing|apparel|jacket|wear/.test(value)) return "Fashion";
    return "Fashion";
  }

  function setActiveCategory(category) {
    activeStoreCategory = category;
    document.querySelectorAll("[data-category]").forEach((node) => {
      if (node.classList.contains("active")) node.classList.remove("active");
      if (node.dataset.category === category) node.classList.add("active");
    });
    const filtered = category === "all" ? catalogProducts : catalogProducts.filter(p => storeCategory(p) === category);
    renderCatalog(filtered);
    setCatalogStatus(filtered.length ? `Showing ${category === "all" ? "all collections" : category}. Select a size and colour to add an item to your bag.` : `No products in ${category} yet. New pieces will appear here when published.`);
  }

  function cartSubtotal() {
    return cartItems.reduce((sum, item) => sum + (Number(item.price) * item.quantity), 0);
  }

  function updateCartUI() {
    const count = cartItems.reduce((sum, item) => sum + item.quantity, 0);
    byId("cartCount").textContent = String(count);
    const lines = byId("cartLines");
    lines.replaceChildren();
    if (!cartItems.length) lines.appendChild(textElement("p", "store-note", "Your bag is empty. Explore a category to find something you love."));
    cartItems.forEach((item, index) => {
      const line = document.createElement("div"); line.className = "cart-line";
      const info = document.createElement("div");
      info.appendChild(textElement("strong", "", item.name));
      info.appendChild(textElement("small", "", `${item.color} · ${item.size} · Qty ${item.quantity}`));
      const price = document.createElement("div");
      price.appendChild(textElement("strong", "", `₹${(item.price * item.quantity).toFixed(2)}`));
      const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "Remove";
      remove.addEventListener("click", () => { cartItems.splice(index, 1); updateCartUI(); });
      price.appendChild(remove); line.append(info, price); lines.appendChild(line);
    });
    byId("cartTotal").textContent = `Subtotal: ₹${cartSubtotal().toFixed(2)}`;
  }

  function addProductVariantToCart(product, variant) {
    if (!product || !variant?.sku || !variant?.qikink_store_sku) {
      setCatalogStatus("This option is missing its Qikink variant SKU. Please contact the store owner.", true);
      return false;
    }
    const existing = cartItems.find(item => item.productId === product.id && item.sku === variant.sku);
    if (existing) existing.quantity = Math.min(10, existing.quantity + 1);
    else cartItems.push({productId:product.id,name:product.name,price:Number(product.price),color:String(variant.color||""),size:String(variant.size||""),sku:String(variant.sku),qikink_store_sku:String(variant.qikink_store_sku),quantity:1});
    updateCartUI();
    setCatalogStatus(`${product.name} added to your bag.`);
    return true;
  }

  function openCart() { updateCartUI(); cartModal.classList.add("open"); }
  function closeStoreModal(modal) { modal?.classList.remove("open"); }

  byId("openCart")?.addEventListener("click", openCart);
  byId("continueShopping")?.addEventListener("click", () => closeStoreModal(cartModal));
  byId("goCheckout")?.addEventListener("click", () => {
    if (!cartItems.length) return;
    closeStoreModal(cartModal);
    byId("checkoutSummary").textContent = `${cartItems.reduce((n,i)=>n+i.quantity,0)} item(s) · Subtotal ₹${cartSubtotal().toFixed(2)} · Cash on Delivery sandbox test`;
    checkoutModal.classList.add("open");
  });
  byId("backToCart")?.addEventListener("click", () => { closeStoreModal(checkoutModal); openCart(); });
  [cartModal, checkoutModal].forEach(modal => modal?.addEventListener("click", event => { if (event.target === modal) closeStoreModal(modal); }));
  byId("checkoutForm")?.addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!cartItems.length || !form.reportValidity()) return;
    const submitButton = byId("placeSandboxOrder");
    const originalLabel = submitButton.textContent;
    submitButton.disabled = true;
    submitButton.textContent = "SUBMITTING ORDER…";
    setCatalogStatus("Sending your COD order securely to Qikink Sandbox…");
    try {
      const values = Object.fromEntries(new FormData(form).entries());
      const { data, error } = await client.functions.invoke("qikink-order", {
        body: {
          customer: {
            name: values.name, phone: values.phone, email: values.email,
            address1: values.address1, address2: values.address2,
            city: values.city, state: values.state, pincode: values.pincode,
            country: values.country
          },
          items: cartItems.map(item => ({ product_id: item.productId, sku: item.sku, quantity: item.quantity }))
        }
      });
      if (error) throw new Error(data?.message || error.message || "Order submission failed.");
      if (!data?.success) throw new Error(data?.message || "Qikink did not confirm the order.");
      setCatalogStatus(`Sandbox order created successfully! Qikink order ID: ${data.order_id}. Reference: ${data.order_number}.`);
      cartItems = [];
      updateCartUI();
      form.reset();
      closeStoreModal(checkoutModal);
    } catch (err) {
      setCatalogStatus(err?.message || "Could not submit the order. Please try again.", true);
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = originalLabel;
    }
  });
  document.querySelectorAll("[data-category]").forEach(node => node.addEventListener("click", () => {
    setActiveCategory(node.dataset.category);
    byId("catalogTitle").scrollIntoView({behavior:"smooth", block:"start"});
  }));

  function setCatalogStatus(message, isError = false) {
    if (!catalogStatus) return;
    catalogStatus.textContent = message;
    catalogStatus.classList.toggle("error", isError);
  }

  function renderCatalog(products) {
    if (!catalogGrid) return;
    catalogGrid.replaceChildren();
    catalogCount.textContent = `${products.length} ITEM${products.length === 1 ? "" : "S"}`;
    if (!products.length) {
      catalogGrid.appendChild(textElement("div", "catalog-empty", "The collection is being prepared. Check back soon."));
      return;
    }
    products.forEach((product) => {
      const card = document.createElement("article"); card.className = "catalog-card";
      const img = document.createElement("img"); img.src = safeHttpUrl(product.image_url); img.alt = product.name; img.loading = "lazy"; img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => { img.removeAttribute("src"); img.alt = "Product image unavailable"; }, {once:true});
      const body = document.createElement("div"); body.className = "catalog-card-body";
      body.appendChild(textElement("div", "product-category", storeCategory(product)));
      body.appendChild(textElement("h3", "", product.name));
      if (product.description) {
        const description = textElement("p", "catalog-description is-collapsed", product.description);
        const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "description-toggle"; toggle.textContent = "VIEW MORE"; toggle.setAttribute("aria-expanded", "false");
        toggle.addEventListener("click", () => { const expanded = description.classList.toggle("is-expanded"); description.classList.toggle("is-collapsed", !expanded); toggle.textContent = expanded ? "VIEW LESS" : "VIEW MORE"; toggle.setAttribute("aria-expanded", String(expanded)); });
        body.append(description, toggle);
      }
      body.appendChild(textElement("div", "catalog-price", `₹${Number(product.price).toLocaleString("en-IN", {minimumFractionDigits:2, maximumFractionDigits:2})}`));
      const variants = Array.isArray(product.variants) ? product.variants : [];
      if (variants.length) {
        const select = document.createElement("select"); select.className = "variant-select"; select.setAttribute("aria-label", `Choose colour and size for ${product.name}`);
        select.style.cssText = "width:100%;padding:11px;border:1px solid #d8d0c3;background:#fff;color:#292720;margin-top:10px";
        select.appendChild(new Option("Choose colour & size", ""));
        variants.forEach((variant, index) => {
          const label = [variant.color, variant.size].filter(Boolean).join(" · ") || `Option ${index+1}`;
          select.appendChild(new Option(label, String(index)));
        });
        const add = document.createElement("button"); add.type = "button"; add.className = "catalog-add"; add.textContent = "ADD TO BAG";
        add.addEventListener("click", () => {
          if (!select.value) { select.focus(); setCatalogStatus("Choose a colour and size first.", true); return; }
          addProductVariantToCart(product, variants[Number(select.value)]);
        });
        body.appendChild(select); body.appendChild(add);
      } else {
        body.appendChild(textElement("p", "catalog-variants", "Options coming soon."));
      }
      card.append(img, body); catalogGrid.appendChild(card);
    });
  }

  async function loadStoreCatalog() {
    if (!catalogGrid) return;
    const {data, error} = await client.from("store_products")
      .select("id,name,category,description,image_url,price,variants,created_at")
      .eq("is_active", true).order("created_at", {ascending:false});
    if (error) {
      renderCatalog([]);
      setCatalogStatus("Catalogue database is not set up yet. Run the supplied SQL setup in Supabase, then refresh.", true);
      console.warn("NEMORIS catalogue:", error.message);
      return;
    }
    catalogProducts = data || [];
    setActiveCategory(activeStoreCategory);
    setCatalogStatus(catalogProducts.length ? "Official NEMORIS listings. Prices and options are set by the store owner." : "No products published yet. The owner can add the first item from ADMIN.");
    renderOwnerProducts();
  }

  function renderOwnerProducts() {
    if (!ownerProductList || !ownerVerified) return;
    ownerProductList.replaceChildren();
    catalogProducts.forEach(product => {
      const row = document.createElement("div");
      row.className = "owner-product-row";
      row.appendChild(textElement("span", "", `${product.name} · ₹${Number(product.price).toFixed(2)}`));
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "UNPUBLISH";
      remove.addEventListener("click", async () => {
        if (!confirm(`Unpublish ${product.name}?`)) return;
        const {error} = await client.from("store_products").update({is_active:false}).eq("id", product.id);
        if (error) { setAdminStatus(`Could not unpublish: ${error.message}`, true); return; }
        await loadStoreCatalog();
      });
      row.appendChild(remove);
      ownerProductList.appendChild(row);
    });
    if (!catalogProducts.length) ownerProductList.appendChild(textElement("div", "admin-empty", "No products published yet."));
  }

  // AI Stylist: the existing secure IR AI function supplies the advice; product cards
  // are always selected from the active Supabase catalogue, never invented by the model.
  const stylistButton = byId("stylistButton");
  const stylistStatus = byId("stylistStatus");
  const stylistResults = byId("stylistResults");
  const stylistAnalysis = byId("stylistAnalysis");

  function setStylistStatus(message, isError = false) {
    if (!stylistStatus) return;
    stylistStatus.textContent = message;
    stylistStatus.classList.toggle("error", isError);
  }

  function stylistTokens(value) {
    return String(value || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").split(/\s+/).filter(word => word.length > 2);
  }

  function rankStylistProducts(products, query, aiText, category, budget) {
    const tokens = [...new Set([...stylistTokens(query), ...stylistTokens(aiText)])];
    return products.map(product => {
      const haystack = stylistTokens([product.name, product.category, product.description,
        ...(Array.isArray(product.variants) ? product.variants.flatMap(v => [v.color, v.size]) : [])].join(" "));
      const score = tokens.reduce((total, token) => total + (haystack.includes(token) ? (stylistTokens(product.name).includes(token) ? 4 : 1) : 0), 0);
      return {product, score};
    }).filter(({product}) => (!category || category === "all" || storeCategory(product) === category)
      && (!Number.isFinite(budget) || Number(product.price) <= budget))
      .sort((a,b) => b.score - a.score || Number(b.product.created_at || 0) - Number(a.product.created_at || 0))
      .slice(0, 6).map(row => row.product);
  }

  function renderStylistProducts(products) {
    stylistResults.replaceChildren();
    if (!products.length) {
      stylistResults.appendChild(textElement("p", "store-note", "No active NEMORIS products match those filters yet. Try another category or budget."));
      return;
    }
    products.forEach(product => {
      const card = document.createElement("article"); card.className = "stylist-product";
      const img = document.createElement("img"); img.src = safeHttpUrl(product.image_url); img.alt = product.name; img.loading = "lazy"; img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => img.removeAttribute("src"), {once:true});
      card.appendChild(img);
      card.appendChild(textElement("small", "", storeCategory(product)));
      card.appendChild(textElement("h3", "", product.name));
      card.appendChild(textElement("div", "stylist-price", `₹${Number(product.price).toLocaleString("en-IN", {maximumFractionDigits:2})}`));
      const variants = Array.isArray(product.variants) ? product.variants : [];
      if (variants.length) {
        const select = document.createElement("select"); select.setAttribute("aria-label", `Choose colour and size for ${product.name}`);
        select.appendChild(new Option("Choose colour & size", ""));
        variants.forEach((variant, index) => select.appendChild(new Option([variant.color, variant.size].filter(Boolean).join(" · ") || `Option ${index+1}`, String(index))));
        const add = document.createElement("button"); add.type = "button"; add.textContent = "ADD TO BAG";
        add.addEventListener("click", () => {
          if (!select.value) { select.focus(); setStylistStatus("Choose a colour and size before adding this product.", true); return; }
          if (addProductVariantToCart(product, variants[Number(select.value)])) setStylistStatus(`${product.name} added to your bag.`);
        });
        card.append(select, add);
      } else {
        card.appendChild(textElement("p", "store-note", "Variants are not listed for this item yet."));
      }
      stylistResults.appendChild(card);
    });
  }

  async function runNemorisStylist() {
    const requirements = String(byId("stylistNeed")?.value || "").trim();
    if (!requirements) { setStylistStatus("Tell your stylist what you're looking for first.", true); byId("stylistNeed")?.focus(); return; }
    if (!catalogProducts.length) { setStylistStatus("The NEMORIS catalogue is still loading. Please try again in a moment.", true); return; }
    const sessionResult = await client.auth.getSession();
    if (sessionResult.error) { setStylistStatus("Could not verify your sign-in. Please refresh and try again.", true); return; }
    if (!sessionResult.data?.session?.access_token) {
      setStylistStatus("Please sign in to your INTER RIVALRY account to use personalised AI recommendations.", true);
      return;
    }
    const category = byId("stylistCategory")?.value || "all";
    const budgetMatch = requirements.match(/(?:under|below|within|budget(?: of)?|less than)\s*(?:₹|rs\.?\s*)?([0-9,]+)/i);
    const budget = budgetMatch ? Number(budgetMatch[1].replace(/,/g, "")) : null;
    stylistButton.disabled = true; stylistButton.textContent = "THINKING…";
    stylistResults.replaceChildren(); stylistAnalysis.classList.add("hidden");
    setStylistStatus("Your stylist is analysing your request and matching it with the NEMORIS collection…");
    try {
      const {data, error} = await client.functions.invoke(FUNCTION_NAME, {body:{brief:{
        requirements,
        category: category === "all" ? "any" : category,
        max_budget: budget,
        priority: "balanced"
      }}});
      if (error) {
        let message = error.message || "The AI Stylist could not complete this request.";
        if (error.context && typeof error.context.json === "function") { try { const detail = await error.context.json(); if (detail?.error) message = detail.error; } catch (_) {} }
        throw new Error(message);
      }
      if (!data || data.success === false) throw new Error(data?.error || "The AI Stylist could not prepare advice.");
      const advice = String(data.analysis || data.explanation || "Here are catalogue items to explore based on your request.");
      const suggestions = normalizeSuggestions(data).map(item => [item.name, item.title, item.category, item.style, item.match_reason, item.reason].filter(Boolean).join(" ")).join(" ");
      const matched = rankStylistProducts(catalogProducts, requirements, `${advice} ${suggestions}`, category, budget);
      stylistAnalysis.textContent = advice;
      stylistAnalysis.classList.remove("hidden");
      renderStylistProducts(matched);
      setStylistStatus(matched.length ? `Found ${matched.length} matching product${matched.length === 1 ? "" : "s"} from the official NEMORIS catalogue.` : "The AI responded, but no active catalogue products matched your category or budget. Try widening your request.");
    } catch (error) {
      setStylistStatus(error.message || "The AI Stylist is temporarily unavailable.", true);
    } finally {
      stylistButton.disabled = false; stylistButton.textContent = "✦ FIND MY MATCH";
    }
  }

  stylistButton?.addEventListener("click", runNemorisStylist);
  byId("stylistNeed")?.addEventListener("keydown", event => { if ((event.ctrlKey || event.metaKey) && event.key === "Enter") runNemorisStylist(); });
  byId("stylistLaunch")?.addEventListener("click", () => byId("nemorisStylist")?.scrollIntoView({behavior:"smooth", block:"start"}));

  ownerProductForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!ownerVerified) { setAdminStatus("Owner verification required.", true); return; }
    const form = new FormData(ownerProductForm);
    let variants;
    try { variants = JSON.parse(String(form.get("variants") || "[]")); }
    catch (_) { setAdminStatus("Variants must be valid JSON.", true); return; }
    if (!Array.isArray(variants) || variants.length < 1 || variants.length > 100) {
      setAdminStatus("Add between 1 and 100 variants in the JSON field.", true); return;
    }
    const imageUrl = safeHttpUrl(String(form.get("image_url") || ""));
    const price = Number(form.get("price"));
    if (!imageUrl || !Number.isFinite(price) || price <= 0) { setAdminStatus("Enter a valid HTTPS/HTTP image URL and price.", true); return; }
    const cleanVariants = variants.map(v => ({
      color: String(v.color || "").slice(0,40), size: String(v.size || "").slice(0,20),
      sku: String(v.sku || "").slice(0,50), qikink_store_sku: String(v.qikink_store_sku || "").slice(0,100)
    }));
    if (cleanVariants.some(v => !v.sku || !v.qikink_store_sku)) { setAdminStatus("Every variant needs both sku and qikink_store_sku.", true); return; }
    const submit = ownerProductForm.querySelector("button[type=submit]");
    submit.disabled = true;
    try {
      const {data:{user}} = await client.auth.getUser();
      const {error} = await client.from("store_products").insert({
        name:String(form.get("name") || "").trim(), category:String(form.get("category") || "").trim(),
        description:String(form.get("description") || "").trim(), image_url:imageUrl,
        price, variants:cleanVariants, is_active:true, created_by:user?.id || null
      });
      if (error) throw error;
      ownerProductForm.reset();
      setAdminStatus("Product published to the NEMORIS catalogue.");
      await loadStoreCatalog();
    } catch (error) { setAdminStatus(error.message || "Could not publish product.", true); }
    finally { submit.disabled = false; }
  });

  verifyAdminAccess().then(loadStoreCatalog);
  button?.addEventListener("click", findProducts);
  byId("needInput")?.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") findProducts();
  });
})(); 

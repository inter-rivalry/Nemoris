/* IR AI Store — Groq-powered shopping advice + Pixabay visual inspiration.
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
  const storeTab = byId("storeTab");
  const adminTab = byId("adminTab");
  const adminView = byId("adminView");
  const adminStatus = byId("adminStatus");
  const adminRefresh = byId("adminRefresh");
  let ownerVerified = false;

  function showSection(section) {
    const showAdmin = section === "admin" && ownerVerified;
    document.querySelectorAll(".page-shell > .hero, .page-shell > .catalog-section, .page-shell > .search-panel, .page-shell > .results-section")
      .forEach((node) => node.classList.toggle("hidden", showAdmin));
    adminView?.classList.toggle("hidden", !showAdmin);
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

  storeTab?.addEventListener("click", () => showSection("store"));
  adminTab?.addEventListener("click", () => {
    if (!ownerVerified) return;
    showSection("admin");
    loadAdminDashboard();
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
      await renderSuggestions(suggestions, aiData.analysis || aiData.explanation || "");
      if (suggestions.length) {
        if (aiData.recommendation_history_enabled === false) {
          status("Your suggestions are ready. Run the IR AI recommendation-history SQL setup to enable repeat prevention across searches.", true);
        } else {
          status("Fresh suggestions are ready. IR AI is checking your recent recommendations to reduce repeats. Pixabay images are visual inspiration, not verified shop listings.");
        }
      } else {
        status("IR AI responded, but no suggestion cards were returned. Try describing the item, use, style or occasion in more detail.", true);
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
      const card = document.createElement("article");
      card.className = "catalog-card";
      const img = document.createElement("img");
      img.src = safeHttpUrl(product.image_url);
      img.alt = product.name;
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => { img.removeAttribute("src"); img.alt = "Product image unavailable"; }, {once:true});
      const body = document.createElement("div");
      body.className = "catalog-card-body";
      body.appendChild(textElement("div", "product-category", product.category || "NEMORIS"));
      body.appendChild(textElement("h3", "", product.name));
      if (product.description) body.appendChild(textElement("p", "", product.description));
      body.appendChild(textElement("div", "catalog-price", `₹${Number(product.price).toLocaleString("en-IN", {minimumFractionDigits:2, maximumFractionDigits:2})}`));
      const variants = Array.isArray(product.variants) ? product.variants : [];
      if (variants.length) {
        const labels = variants.map(v => [v.color, v.size].filter(Boolean).join(" / ")).filter(Boolean);
        body.appendChild(textElement("div", "catalog-variants", labels.length ? `Available options: ${labels.join(", ")}` : `${variants.length} variant(s) available`));
      }
      card.append(img, body);
      catalogGrid.appendChild(card);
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
    renderCatalog(catalogProducts);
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

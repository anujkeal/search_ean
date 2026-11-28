const statusEl = document.getElementById("status");
const productEl = document.getElementById("product");
const scanButton = document.getElementById("scan");

function extractProduct() {
  const title = document.querySelector("h1")?.innerText?.trim()
    || document.querySelector('meta[property="og:title"]')?.content
    || document.title
    || "Product page";

  const eans = [];
  const skus = [];
  const seen = new Set();

  function clean(value) {
    if (value == null) return "";
    if (typeof value === "number") return String(value);
    if (typeof value !== "string") return "";
    return value.trim().replace(/[\s-]/g, "");
  }

  function validGtin(value) {
    const code = clean(value);
    if (!/^\d{8}$|^\d{12}$|^\d{13}$|^\d{14}$/.test(code)) return false;
    let sum = 0;
    let weight = 3;
    for (let i = code.length - 2; i >= 0; i--) {
      sum += Number(code[i]) * weight;
      weight = weight === 3 ? 1 : 3;
    }
    return (10 - (sum % 10)) % 10 === Number(code[code.length - 1]);
  }

  function addEan(value, source) {
    const code = clean(value);
    if (validGtin(code) && !seen.has("ean:" + code)) {
      seen.add("ean:" + code);
      eans.push({ value: code, source });
    }
  }

  function addSku(value, source) {
    const code = typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
    if (code && code.length <= 100 && !seen.has("sku:" + code)) {
      seen.add("sku:" + code);
      skus.push({ value: code, source });
    }
  }

  function typeIsProduct(obj) {
    const type = obj && obj["@type"];
    return type === "Product" || (Array.isArray(type) && type.includes("Product"));
  }

  function scanObject(root, source, depth = 0) {
    if (!root || typeof root !== "object" || depth > 14) return;
    if (Array.isArray(root)) {
      for (const item of root.slice(0, 500)) scanObject(item, source, depth + 1);
      return;
    }
    for (const [rawKey, value] of Object.entries(root)) {
      const key = rawKey.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (/^(gtin|gtin8|gtin12|gtin13|gtin14|ean|ean8|ean13|ean14|barcode|barcodenumber|upc|upca|upce)$/.test(key)) {
        if (Array.isArray(value)) value.forEach(v => addEan(v, source + " · " + rawKey));
        else addEan(value, source + " · " + rawKey);
      }
      if (/^(sku|articlenumber|articlecode|itemnumber|mpn|productcode|productid)$/.test(key)) {
        if (Array.isArray(value)) value.forEach(v => addSku(v, source + " · " + rawKey));
        else addSku(value, source + " · " + rawKey);
      }
      if (value && typeof value === "object") scanObject(value, source, depth + 1);
    }
  }

  // JSON-LD: structured product metadata is the highest-confidence source.
  document.querySelectorAll('script[type="application/ld+json"]').forEach(script => {
    try {
      const parsed = JSON.parse(script.textContent);
      scanObject(parsed, "JSON-LD");
    } catch (_) {}
  });

  // Embedded JSON and known framework state containers.
  const stateNames = ["__INITIAL_STATE__", "__NEXT_DATA__", "__NUXT__", "__APOLLO_STATE__", "__PRELOADED_STATE__", "__STATE__"];
  for (const name of stateNames) {
    try {
      if (window[name]) scanObject(window[name], "Page state · " + name);
    } catch (_) {}
  }

  document.querySelectorAll('script[type="application/json"]').forEach(script => {
    try { scanObject(JSON.parse(script.textContent), "Embedded JSON"); } catch (_) {}
  });

  // Labeled page markup fallback. Only accept a GTIN with an EAN/barcode label nearby.
  const html = document.documentElement.innerHTML;
  const labeledEan = /(?:ean(?:\s*[- ]?\s*13)?|gtin(?:\s*[- ]?\s*13)?|barcode)\D{0,80}(\d[\d\s-]{6,20}\d)/ig;
  let match;
  while ((match = labeledEan.exec(html)) !== null) addEan(match[1], "Labeled page markup");

  const labeledSku = /(?:article\s*(?:number|no\.?|code)|sku)\D{0,80}([A-Z0-9][A-Z0-9._/-]{1,39})/ig;
  while ((match = labeledSku.exec(html)) !== null) addSku(match[1], "Labeled page markup");

  // Return candidates with structured sources first; do not guess from arbitrary 13-digit strings.
  return {
    title: title.slice(0, 220),
    url: location.href,
    ean: eans[0] || null,
    eanCandidates: eans.slice(0, 5),
    sku: skus[0] || null,
    skuCandidates: skus.slice(0, 5)
  };
}

async function scan() {
  scanButton.disabled = true;
  productEl.classList.add("hidden");
  statusEl.className = "status";
  statusEl.textContent = "Scanning product data…";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/^https?:/.test(tab.url || "")) {
      throw new Error("Open a product page in a normal browser tab, then scan again.");
    }
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "MAIN",
      func: extractProduct
    });
    const data = results?.[0]?.result;
    if (!data) throw new Error("Could not read product information from this page.");

    document.getElementById("product-name").textContent = data.title || "Product page";
    document.getElementById("ean-value").textContent = data.ean?.value || "Not found";
    document.getElementById("sku-value").textContent = data.sku?.value || "Not found";
    document.getElementById("ean-source").textContent = data.ean?.source || "";
    document.getElementById("sku-source").textContent = data.sku?.source || "";
    document.querySelector('[data-copy="ean"]').disabled = !data.ean;
    document.querySelector('[data-copy="sku"]').disabled = !data.sku;
    const eanCount = data.eanCandidates?.length || 0;
    const skuCount = data.skuCandidates?.length || 0;
    document.getElementById("confidence").textContent =
      (eanCount > 1 || skuCount > 1) ? "Multiple candidates found; first structured match is shown." :
      "EAN is checksum-validated. Product identifiers are read locally in your browser.";
    productEl.classList.remove("hidden");
    const found = Boolean(data.ean || data.sku);
    statusEl.className = "status " + (found ? "success" : "");
    statusEl.textContent = found ? "Product information found." : "No EAN or article number found on this page.";
  } catch (error) {
    statusEl.className = "status error";
    statusEl.textContent = error?.message || "Scan failed. Try refreshing the product page.";
  } finally {
    scanButton.disabled = false;
  }
}

scanButton.addEventListener("click", scan);
document.querySelectorAll("[data-copy]").forEach(button => {
  button.addEventListener("click", async () => {
    const kind = button.dataset.copy;
    const value = document.getElementById(kind + "-value").textContent;
    if (!value || value === "Not found") return;
    try {
      await navigator.clipboard.writeText(value);
      const previous = button.textContent;
      button.textContent = "Copied";
      setTimeout(() => button.textContent = previous, 900);
    } catch (_) {
      button.textContent = "Copy failed";
    }
  });
});
scan();


// Search by a known EAN or article number and open the store's search page in a new tab.
const lookupForm = document.getElementById("lookup-form");
const lookupInput = document.getElementById("lookup-query");
lookupForm.addEventListener("submit", async event => {
  event.preventDefault();
  const query = lookupInput.value.trim();
  if (!query) {
    lookupInput.focus();
    return;
  }
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let baseUrl;
  try {
    baseUrl = new URL(tab?.url || "https://hamleys.in/");
    if (!/^https?:$/.test(baseUrl.protocol)) throw new Error("Unsupported page");
  } catch (_) {
    baseUrl = new URL("https://hamleys.in/");
  }

  // Hamleys/Fynd storefront search uses the search route with a q query parameter.
  const searchPath = /^\/en\//i.test(baseUrl.pathname) ? "/en/search" : "/search";
  const searchUrl = new URL(searchPath, baseUrl.origin);
  searchUrl.searchParams.set("q", query);
  searchUrl.searchParams.set("ean_lookup", "1");
  await chrome.tabs.create({ url: searchUrl.href, active: true });
});

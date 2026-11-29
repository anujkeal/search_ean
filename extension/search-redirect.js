(() => {
  const current = new URL(location.href);
  const requested = current.searchParams.get("lookup");
  const marker = current.searchParams.get("ean_lookup") === "1";
  const key = "__search_ean_lookup";
  if (marker && requested) {
    try {
      sessionStorage.setItem(key, requested);
    } catch (_) {}
    current.searchParams.delete("lookup");
    current.searchParams.delete("ean_lookup");
    history.replaceState(history.state, "", current.pathname + (current.search ? current.search : "") + current.hash);
    try { sessionStorage.setItem(key + "_startUrl", current.pathname + current.search); } catch (_) {}
  }

  let query = "";
  try { query = sessionStorage.getItem(key) || ""; } catch (_) {}
  if (!query) return;

  const visible = el => !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== "hidden");
  const setNativeValue = (input, value) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (setter) setter.call(input, value); else input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };

  let submitted = false;
  const locateSearch = () => {
    const inputs = [...document.querySelectorAll('input[type="search"], input[placeholder], input[aria-label]')];
    return inputs.find(input => visible(input) &&
      /search|find product/i.test((input.placeholder || "") + " " + (input.getAttribute("aria-label") || "")));
  };

  const submitNativeSearch = () => {
    if (submitted) return;
    const input = locateSearch();
    if (!input) return;
    submitted = true;
    try { sessionStorage.setItem(key + "_submitted", "1"); } catch (_) {}
    setNativeValue(input, query);
    const form = input.closest("form");
    if (form && typeof form.requestSubmit === "function") {
      form.requestSubmit();
    } else {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true }));
      input.dispatchEvent(new KeyboardEvent("keypress", { key: "Enter", code: "Enter", bubbles: true }));
      input.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", code: "Enter", bubbles: true }));
    }
  };

  const productLink = href => {
    try {
      const url = new URL(href, location.origin);
      return url.origin === location.origin && /\/(?:product|products)\/[^/?#]+/i.test(url.pathname);
    } catch (_) { return false; }
  };

  let redirected = false;
  const openFirstResult = () => {
    if (redirected) return;
    let didSubmit = false, startUrl = "";
    try {
      didSubmit = sessionStorage.getItem(key + "_submitted") === "1";
      startUrl = sessionStorage.getItem(key + "_startUrl") || "";
    } catch (_) {}
    if (!didSubmit || (startUrl && location.pathname + location.search === startUrl)) return;
    const result = [...document.querySelectorAll("a[href]")].find(a =>
      productLink(a.href) && visible(a) &&
      (a.innerText || a.getAttribute("aria-label") || "").trim()
    );
    if (!result) return;
    redirected = true;
    try {
      sessionStorage.removeItem(key);
      sessionStorage.removeItem(key + "_submitted");
      sessionStorage.removeItem(key + "_startUrl");
    } catch (_) {}
    location.assign(result.href);
    observer.disconnect();
  };

  const observer = new MutationObserver(() => {
    submitNativeSearch();
    openFirstResult();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
  submitNativeSearch();
  setTimeout(openFirstResult, 2200);
  setTimeout(() => observer.disconnect(), 20000);
})();

(() => {
  // Only act on search tabs explicitly opened by Search EAN.
  const params = new URLSearchParams(location.search);
  if (params.get("ean_lookup") !== "1") return;
  if (!/\/(?:en\/)?search\/?$/i.test(location.pathname)) return;

  // Remove the one-shot marker so manual refresh does not trigger another redirect.
  params.delete("ean_lookup");
  const cleanQuery = params.toString();
  history.replaceState(history.state, "", location.pathname + (cleanQuery ? "?" + cleanQuery : "") + location.hash);

  const productPath = href => {
    try {
      const url = new URL(href, location.origin);
      if (url.origin !== location.origin) return false;
      return /\/(?:product|products)\/[^/?#]+/i.test(url.pathname)
        && !/^\/(?:en\/)?products\/?$/i.test(url.pathname);
    } catch (_) { return false; }
  };

  let redirected = false;
  const tryOpenProduct = () => {
    if (redirected) return true;
    const links = [...document.querySelectorAll("a[href]")];
    const candidate = links.find(link =>
      productPath(link.href) &&
      link.getClientRects().length &&
      (link.innerText || link.getAttribute("aria-label") || "").trim().length > 0
    );
    if (!candidate) return false;
    redirected = true;
    location.assign(candidate.href);
    observer.disconnect();
    return true;
  };

  const observer = new MutationObserver(() => tryOpenProduct());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  tryOpenProduct();
  setTimeout(() => observer.disconnect(), 12000);
})();

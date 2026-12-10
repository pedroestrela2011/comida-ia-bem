/**
 * Opens a payment page (Stripe checkout/portal). Stripe refuses to load inside
 * iframes (e.g. the editor preview), so never navigate the current frame.
 */
export function openExternalUrl(url: string) {
  const win = window.open(url, "_blank");
  if (win) {
    try { win.opener = null; } catch { /* ignore */ }
    return;
  }
  try {
    if (window.top && window.top !== window.self) {
      window.top.location.href = url;
      return;
    }
  } catch { /* cross-origin top: fall through */ }
  window.location.href = url;
}

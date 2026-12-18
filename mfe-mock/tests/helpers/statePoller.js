// Custom async state poller (no sleep, no visibility wait).
// 1) An init script injects a MutationObserver that records every UI state TRANSITION
//    with performance.now() timestamps into window.__st.log.
// 2) StatePoller.waitForState() polls that recorded state machine on every animation frame
//    (polling: 'raf'), so even a transition that lasts 5 ms is never missed.
const INIT_SCRIPT = () => {
  const log = [];
  window.__st = { log };
  let last = null;
  const evaluate = () => {
    const list = document.querySelector('[data-testid="product-list"]');
    if (!list) return;
    const busy = list.getAttribute('aria-busy');
    const skeletons = list.querySelectorAll('[data-testid="skeleton"]').length;
    const items = list.querySelectorAll('[data-testid="product-card"]').length;
    let s = null;
    if (busy === 'true' && skeletons > 0) s = 'LOADING_SKELETON';
    else if (busy === 'false' && items > 0 && skeletons === 0) s = 'READY_ITEMS';
    if (s && s !== last) { last = s; log.push({ state: s, t: performance.now(), skeletons, items, busy }); }
    if (document.querySelector('[data-testid="promo"]') && !log.some((e) => e.state === 'HYDRATED'))
      log.push({ state: 'HYDRATED', t: performance.now(), skeletons, items, busy });
  };
  new MutationObserver(evaluate).observe(document, {
    subtree: true, childList: true, attributes: true, attributeFilter: ['aria-busy'],
  });
  document.addEventListener('DOMContentLoaded', evaluate);
};

class StatePoller {
  constructor(page) { this.page = page; }
  static async install(page) { await page.addInitScript(INIT_SCRIPT); return new StatePoller(page); }

  /** Resolves with the recorded transition entry once `state` has been observed. */
  async waitForState(state, timeout = 20_000) {
    const h = await this.page.waitForFunction(
      (s) => (window.__st ? window.__st.log.find((e) => e.state === s) || null : null),
      state, { polling: 'raf', timeout });
    return h.jsonValue();
  }
  async log() { return this.page.evaluate(() => window.__st.log); }
}
module.exports = { StatePoller };

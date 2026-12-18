// Q1 (b)+(c): latency injection, custom aria-busy state poll, double-click flakiness trap, circuit breaker.
const { test, expect } = require('@playwright/test');
const { StatePoller } = require('./helpers/statePoller');
const { CircuitBreaker } = require('./helpers/circuitBreaker');

const ts = () => new Date().toISOString();
const randInt = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const SIZE_M = '[data-testid="product-card"][data-product-id="1"] [data-testid="size-selector"] [data-size="M"]';

test.beforeEach(async ({ request }) => { await request.delete('/api/cart'); });

test('Q1-b/c: 3-6s latency, aria-busy transition poll, double-click trap + circuit breaker', async ({ page }) => {
  const poller = await StatePoller.install(page);
  const injectedDelay = randInt(3000, 6000);

  // ---- (b) Latency injection: fetch the real response, hold it, THEN fulfil ----
  await page.route('**/api/products', async (route) => {
    const response = await route.fetch();
    console.log(`[${ts()}] ROUTE intercepted GET /api/products -> holding response for ${injectedDelay} ms`);
    await new Promise((r) => setTimeout(r, injectedDelay));           // latency injection (not a UI wait)
    console.log(`[${ts()}] ROUTE fulfilling /api/products`);
    await route.fulfill({ response });
  });

  await page.goto('/');

  // ---- (b) State poll: LOADING_SKELETON (aria-busy=true) must be observed BEFORE READY_ITEMS ----
  const loading = await poller.waitForState('LOADING_SKELETON');
  console.log(`[state] LOADING_SKELETON  t=${loading.t.toFixed(0)} ms  aria-busy=${loading.busy} skeletons=${loading.skeletons}`);
  const ready = await poller.waitForState('READY_ITEMS');
  console.log(`[state] READY_ITEMS       t=${ready.t.toFixed(0)} ms  aria-busy=${ready.busy} items=${ready.items}`);
  // ---- (c) Flakiness trap: FIRE FIRST (inside the 100 ms window), assert afterwards ----
  const breaker = new CircuitBreaker({ name: 'size-dblclick', failureThreshold: 3, maxRetries: 4, baseBackoffMs: 100, resetTimeoutMs: 500 });
  const staleHandle = await page.$(SIZE_M);                 // ElementHandle ~ Selenium WebElement (can go stale)
  const gapMs = await page.evaluate((t) => { window.hydrate(); return performance.now() - t; }, ready.t); // fast-forward the 120 ms re-mount => handle detached
  const clickRun = breaker.execute(async (attempt) => {      // starts immediately, runs while we assert below
    const el = attempt === 0 ? staleHandle : await page.$(SIZE_M);   // retries re-resolve a FRESH element
    await el.dblclick({ timeout: 1500 });
  });

  const skeletonWindow = ready.t - loading.t;
  console.log(`[state] skeleton was on screen for ${skeletonWindow.toFixed(0)} ms (injected ${injectedDelay} ms)`);
  console.log(`[trap ] double-click launched ${gapMs.toFixed(0)} ms after skeleton disappeared (limit 100 ms)`);
  const order = (await poller.log()).map((e) => e.state);
  expect(order.slice(0, 2)).toEqual(['LOADING_SKELETON', 'READY_ITEMS']);   // both states seen, in order
  expect(loading.busy).toBe('true');
  expect(ready.busy).toBe('false');
  expect(ready.t).toBeGreaterThan(loading.t);
  expect(skeletonWindow).toBeGreaterThanOrEqual(injectedDelay);
  expect(gapMs).toBeLessThanOrEqual(100);

  await clickRun;
  expect(breaker.state).toBe('CLOSED');
  expect(breaker.history.some((l) => l.includes('StaleElementReference'))).toBe(true);   // the trap really fired
  expect(await page.locator(SIZE_M).getAttribute('aria-pressed')).toBe('true');          // and we recovered
  console.log('[trap ] size M selected after recovery -> aria-pressed="true"');
});

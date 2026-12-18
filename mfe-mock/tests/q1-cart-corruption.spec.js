// Q1 (d): corrupt the quantity-update response and classify the client's reaction.
const { test, expect } = require('@playwright/test');
const { StatePoller } = require('./helpers/statePoller');

const ts = () => new Date().toISOString();
const VARIANTS = [
  { name: 'ROBUST (error boundary on)', path: '/cart.html', expected: 'SECURE_ERROR_BOUNDARY_FALLBACK' },
  { name: 'FRAGILE (validation off)', path: '/cart.html?boundary=off', expected: 'HIGH_RISK_SILENT_CLIENT_FAILURE' },
];

function classify(o) {
  const corruptRendered = /1\.5|NaN|abc/.test(o.visibleText);
  if (o.boundary && o.boundaryText.includes('Something went wrong') && o.telemetry && !corruptRendered)
    return 'SECURE_ERROR_BOUNDARY_FALLBACK';
  if (!o.boundary && corruptRendered && !o.telemetry) return 'HIGH_RISK_SILENT_CLIENT_FAILURE';
  return 'INCONCLUSIVE';
}

for (const v of VARIANTS) {
  test(`Q1-d: payload corruption -> ${v.name}`, async ({ page, request }) => {
    await request.delete('/api/cart');
    const poller = await StatePoller.install(page);
    // Spy inside the page: records what the APPLICATION THREAD actually received from fetch().
    await page.addInitScript(() => {
      window.__fetchLog = [];
      const orig = window.fetch;
      window.fetch = async (...args) => {
        const res = await orig(...args);
        if (String(args[0]).includes('/api/cart/quantity'))
          window.__fetchLog.push({ status: res.status, body: await res.clone().text(), t: performance.now() });
        return res;
      };
    });
    const consoleErrors = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push('PAGEERROR ' + e.message));

    // 1) add the first item through the real UI
    await page.goto('/');
    await poller.waitForState('READY_ITEMS');
    await page.locator('[data-product-id="1"] [data-size="M"]').click();
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/cart/add') && r.status() === 201),
      page.locator('[data-product-id="1"] [data-testid="add-to-cart"]').click(),
    ]);

    // 2) corrupt the quantity-update response at the network proxy
    let injection = null;
    await page.route('**/api/cart/quantity', async (route) => {
      const res = await route.fetch();
      const original = await res.json();
      const mutated = { ...original, quantity: 1.5, total: '₹abc' };
      injection = { at: ts(), original, mutated };
      console.log(`[${ts()}] INJECT original = ${JSON.stringify(original)}`);
      console.log(`[${ts()}] INJECT mutated  = ${JSON.stringify(mutated)}`);
      await route.fulfill({ response: res, json: mutated });
    });

    // 3) go to the cart, press "+", wait for the client to react (boundary OR changed quantity)
    await page.goto(v.path);
    await page.waitForFunction(() => document.getElementById('cart-root').getAttribute('aria-busy') === 'false', null, { polling: 'raf' });
    await page.locator('[data-act="inc"]').click();
    await page.waitForFunction(
      () => document.querySelector('[data-testid="error-boundary"]') ||
            document.querySelector('[data-testid="qty"]')?.textContent !== '1',
      null, { polling: 'raf', timeout: 5000 });

    // ---- (a) detection integrity ----
    const fetchLog = await page.evaluate(() => window.__fetchLog);
    const received = JSON.parse(fetchLog[fetchLog.length - 1].body);
    console.log(`[${ts()}] APP RECEIVED  (t=${fetchLog[fetchLog.length - 1].t.toFixed(0)} ms) = ${JSON.stringify(received)}`);
    expect(injection).not.toBeNull();
    expect(received).toEqual(injection.mutated);
    expect(received).not.toEqual(injection.original);

    // ---- (b) behavioural capture ----
    const boundary = (await page.locator('[data-testid="error-boundary"]').count()) > 0;
    const obs = {
      boundary,
      boundaryText: boundary ? await page.locator('[data-testid="error-boundary"]').innerText() : '',
      visibleText: (await page.locator('#cart-root').innerText()).replace(/\s+/g, ' '),
      telemetry: consoleErrors.some((e) => e.includes('[telemetry]') && e.includes('error_boundary_mounted')),
    };
    console.log(`[observe] boundaryMounted=${obs.boundary} telemetry=${obs.telemetry} visibleText="${obs.visibleText}"`);
    console.log(`[observe] console.error count=${consoleErrors.length}`);

    // ---- (c) classification + explicit assertions ----
    const verdict = classify(obs);
    console.log(`CLASSIFICATION [${v.name}] => ${verdict}`);
    if (verdict === 'HIGH_RISK_SILENT_CLIENT_FAILURE')
      console.log('  !! corrupted data rendered to the user with NO error UI and NO telemetry');
    expect(verdict).toBe(v.expected);
    if (verdict === 'SECURE_ERROR_BOUNDARY_FALLBACK') {
      expect(obs.visibleText).not.toMatch(/1\.5|NaN|abc/);
    } else {
      expect(obs.visibleText).toContain('1.5');
      expect(obs.visibleText).toContain('NaN');
      expect(consoleErrors.filter((e) => e.includes('[telemetry]'))).toHaveLength(0);
    }
  });
}

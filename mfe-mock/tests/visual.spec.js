// Q1 (e): visual regression. First run creates BASELINES ("before"); later runs compare ("after").
const { test, expect } = require('@playwright/test');
const { StatePoller } = require('./helpers/statePoller');

test.beforeEach(async ({ request }) => { await request.delete('/api/cart'); });

async function openProductPage(page) {
  const poller = await StatePoller.install(page);
  await page.goto('/');
  await poller.waitForState('READY_ITEMS');
  await poller.waitForState('HYDRATED');            // promo banner + re-mount finished -> layout is stable
}
const shot = (page) => ({ fullPage: true, mask: [page.locator('[data-testid="cart-badge"]')] });

test('visual: product page matches baseline', async ({ page }) => {
  await openProductPage(page);
  await expect(page).toHaveScreenshot('product-page.png', shot(page));
});

test('visual: cart page matches baseline', async ({ page, request }) => {
  await request.post('/api/cart/add', { data: { productId: 1, size: 'M' } });
  await page.goto('/cart.html');
  await page.waitForFunction(() => document.getElementById('cart-root').getAttribute('aria-busy') === 'false', null, { polling: 'raf' });
  await expect(page).toHaveScreenshot('cart-page.png', shot(page));
});

test('visual: detector catches deliberate CSS drift', async ({ page }) => {
  await openProductPage(page);
  await page.addStyleTag({ content: '.price{color:#d00;font-size:30px}.card{padding:28px}' });   // simulated regression
  await expect(page).not.toHaveScreenshot('product-page.png', shot(page));                    // must DIFFER from baseline
  console.log('[visual] CSS drift detected as expected (screenshot differs from baseline)');
});

const root = document.getElementById('cart-root');
const eb = new ErrorBoundary(root, 'cart');
// ?boundary=off disables validation -> shows what a SILENT client-side failure looks like.
const strict = new URLSearchParams(location.search).get('boundary') !== 'off';
let lines = [];

function check(l) {
  if (!Number.isInteger(l.quantity) || l.quantity < 1) throw new Error('invalid quantity: ' + l.quantity);
  if (typeof l.unitPrice !== 'number' || typeof l.total !== 'number') throw new Error('price type mismatch');
  if (Math.abs(l.unitPrice * l.quantity - l.total) > 0.001) throw new Error('total does not equal unitPrice x quantity');
}
const row = (l) => `<div class="line" data-testid="cart-line" data-product-id="${l.productId}" data-size="${l.size}">
  <span>${l.name} (${l.size})</span>
  <button data-act="dec" aria-label="Decrease quantity">−</button>
  <span data-testid="qty">${l.quantity}</span>
  <button data-act="inc" aria-label="Increase quantity">+</button>
  <span data-testid="line-total">${fmt(l.total)}</span></div>`;
function render() {
  root.innerHTML = lines.length ? lines.map(row).join('') : '<p data-testid="cart-empty">Your cart is empty</p>';
  root.setAttribute('aria-busy', 'false');
}

async function load() {
  const d = await (await fetch('/api/cart')).json();
  eb.run(() => { if (strict) d.items.forEach(check); lines = d.items; render(); });
}
root.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const el = b.closest('[data-testid="cart-line"]');
  const cur = lines.find((l) => String(l.productId) === el.dataset.productId && l.size === el.dataset.size);
  const quantity = Math.max(1, cur.quantity + (b.dataset.act === 'inc' ? 1 : -1));
  const r = await fetch('/api/cart/quantity', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: cur.productId, size: cur.size, quantity }) });
  const upd = await r.json();
  eb.run(() => {
    if (!r.ok) throw new Error('quantity update failed: HTTP ' + r.status);
    if (strict) check(upd);
    lines = lines.map((l) => (l === cur ? upd : l));
    render();
    window.dispatchEvent(new CustomEvent('cart:changed'));
  });
});
load().catch((e) => eb.fail(e));

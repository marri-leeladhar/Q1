// Micro-frontend #1 (catalog)
const list = document.getElementById('product-list');
const statusEl = document.getElementById('status');
const eb = new ErrorBoundary(list, 'catalog');
const selected = {};
let products = [];

const sizeSelector = (p) => `<div class="sizes" role="group" aria-label="Select size" data-testid="size-selector">` +
  p.sizes.map((s) => `<button class="size-btn" data-size="${s}" aria-pressed="${selected[p.id] === s}">${s}</button>`).join('') + `</div>`;
const card = (p) => `<article class="card" data-testid="product-card" data-product-id="${p.id}">
  <h2>${p.name}</h2><p class="price" data-testid="price">${fmt(p.price)}</p>${sizeSelector(p)}
  <button class="add" data-testid="add-to-cart">Add to cart</button></article>`;

function render(items) {
  products = items;
  list.innerHTML = items.map(card).join('');   // skeleton removed + real items in ONE step
  list.setAttribute('aria-busy', 'false');
  setTimeout(hydrate, 120);                    // late "hydration" = structural drift
}
// Drift: promo banner pushes the list down (layout shift) and the first size selector is re-mounted,
// so any element handle grabbed earlier becomes stale/detached.
function hydrate() {
  document.getElementById('promo-slot').innerHTML = '<div class="promo" data-testid="promo">Free shipping above ₹999</div>';
  const old = list.querySelector('[data-testid="size-selector"]');
  const tmp = document.createElement('div');
  tmp.innerHTML = sizeSelector(products[0]);
  old.replaceWith(tmp.firstElementChild);
}

list.addEventListener('click', async (e) => {   // delegated, so re-mounted buttons keep working
  const c = e.target.closest('[data-product-id]'); if (!c) return;
  const id = Number(c.dataset.productId);
  const sb = e.target.closest('.size-btn');
  if (sb) {
    selected[id] = sb.dataset.size;
    c.querySelectorAll('.size-btn').forEach((b) => b.setAttribute('aria-pressed', String(b === sb)));
    return;
  }
  if (e.target.closest('.add')) {
    if (!selected[id]) { statusEl.textContent = 'Select a size first'; return; }
    const r = await fetch('/api/cart/add', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: id, size: selected[id] }) });
    statusEl.textContent = r.ok ? 'Added to cart' : 'Could not add to cart';
    if (r.ok) window.dispatchEvent(new CustomEvent('cart:changed'));
  }
});

fetch('/api/products').then((r) => r.json()).then((d) => eb.run(() => {
  if (!d || !Array.isArray(d.products) || d.products.length !== 5) throw new Error('invalid products payload');
  render(d.products);
})).catch((e) => eb.fail(e));

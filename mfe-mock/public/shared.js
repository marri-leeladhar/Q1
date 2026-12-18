const fmt = (n) => '₹' + Number(n).toLocaleString('en-IN');

// Error boundary: any throw inside run() mounts a fallback UI + emits console.error telemetry.
class ErrorBoundary {
  constructor(el, name) { this.el = el; this.name = name; }
  run(fn) { try { fn(); } catch (err) { this.fail(err); } }
  fail(err) {
    console.error('[telemetry] ' + JSON.stringify({ event: 'error_boundary_mounted', component: this.name, message: err.message, ts: Date.now() }));
    this.el.innerHTML = '<div role="alert" data-testid="error-boundary">Something went wrong</div>';
    this.el.setAttribute('aria-busy', 'false');
  }
}

// Micro-frontend #2 (cart badge): syncs 700 ms AFTER a cart change -> state-synchronization lag.
(function badgeMFE() {
  const b = document.getElementById('badge');
  const sync = async () => {
    const d = await (await fetch('/api/cart')).json();
    b.textContent = d.items.reduce((s, i) => s + i.quantity, 0);
    b.dataset.sync = 'synced';
  };
  window.addEventListener('cart:changed', () => { b.dataset.sync = 'stale'; setTimeout(sync, 700); });
  sync();
})();

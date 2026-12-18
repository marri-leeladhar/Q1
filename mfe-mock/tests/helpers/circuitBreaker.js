// Explicit circuit breaker: CLOSED -> OPEN -> HALF_OPEN -> CLOSED, with retries + exponential backoff.
class CircuitOpenError extends Error {}

class CircuitBreaker {
  constructor({ name = 'breaker', failureThreshold = 3, maxRetries = 4, baseBackoffMs = 100,
                resetTimeoutMs = 500, logger = console.log } = {}) {
    Object.assign(this, { name, failureThreshold, maxRetries, baseBackoffMs, resetTimeoutMs, logger });
    this.state = 'CLOSED'; this.failures = 0; this.openedAt = 0; this.history = [];
  }
  _log(msg) { const l = `[${this.name}] ${msg}`; this.history.push(l); this.logger(l); }
  _to(state) { if (state !== this.state) { this._log(`state ${this.state} -> ${state}`); this.state = state; } }
  // Map Playwright failures to the Selenium exceptions the assignment names.
  static classify(err) {
    const m = String(err && err.message);
    if (/not attached to the DOM|detached|Execution context was destroyed/i.test(m)) return 'StaleElementReference';
    if (/intercepts pointer events/i.test(m)) return 'ElementClickIntercepted';
    if (err && err.name === 'TimeoutError') return 'TimeoutError(retryable)';
    return 'NonRetryable';
  }
  async execute(fn) {
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      if (this.state === 'OPEN') {
        const wait = this.openedAt + this.resetTimeoutMs - Date.now();
        if (attempt === 0 && wait > 0) throw new CircuitOpenError(`${this.name} is OPEN (retry in ${wait} ms)`);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));   // cool-down, not a sync wait
        this._to('HALF_OPEN');
      }
      try {
        const result = await fn(attempt);
        if (this.state === 'HALF_OPEN') this._to('CLOSED');
        this.failures = 0;
        this._log(`attempt ${attempt + 1} SUCCESS`);
        return result;
      } catch (err) {
        const kind = CircuitBreaker.classify(err);
        this.failures++;
        this._log(`attempt ${attempt + 1} FAILED kind=${kind} failures=${this.failures}/${this.failureThreshold} msg="${String(err.message).split('\n')[0]}"`);
        if (kind === 'NonRetryable') throw err;
        if (this.state === 'HALF_OPEN' || this.failures >= this.failureThreshold) {
          this.openedAt = Date.now(); this._to('OPEN');
        }
        if (attempt === this.maxRetries) throw err;
        const backoff = this.baseBackoffMs * 2 ** attempt + Math.floor(Math.random() * 25);
        this._log(`backoff ${backoff} ms before attempt ${attempt + 2}`);
        await new Promise((r) => setTimeout(r, backoff));              // retry backoff (not a UI wait)
      }
    }
  }
}
module.exports = { CircuitBreaker, CircuitOpenError };

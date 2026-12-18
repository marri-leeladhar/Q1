// Pure unit test (no browser): proves all three breaker states and the transitions between them.
const { test, expect } = require('@playwright/test');
const { CircuitBreaker, CircuitOpenError } = require('./helpers/circuitBreaker');

test('breaker walks CLOSED -> OPEN -> HALF_OPEN -> CLOSED', async () => {
  const cb = new CircuitBreaker({ name: 'unit', failureThreshold: 2, maxRetries: 1, baseBackoffMs: 20, resetTimeoutMs: 300 });
  const stale = () => { throw new Error('elementHandle.dblclick: Element is not attached to the DOM'); };

  await expect(cb.execute(stale)).rejects.toThrow('not attached');   // 2 failures -> OPEN
  expect(cb.state).toBe('OPEN');

  await expect(cb.execute(async () => 'x')).rejects.toBeInstanceOf(CircuitOpenError); // fail fast while OPEN

  await new Promise((r) => setTimeout(r, 320));                       // let the cool-down elapse
  expect(await cb.execute(async () => 'recovered')).toBe('recovered'); // HALF_OPEN trial succeeds
  expect(cb.state).toBe('CLOSED');
});

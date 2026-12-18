# Q1 - UI Race Conditions & Visual Regression (Playwright + Node.js)

Target: local Express mock shop (micro-frontend with state-sync lag). No live site, no anti-bot risk.

## Setup (Windows PowerShell or Mac terminal)
```
node -v                      # must be v20+
cd mfe-mock
npm install
npx playwright install chromium
```

## Run everything (one command)
```
npm run all
```
This creates visual baselines on first run (the "before"), then runs all 7 tests (the "after"). The server starts automatically.
`npm run report` opens the HTML report. `npm start` runs the site alone at http://localhost:3000.

## Folder structure
```
mfe-mock/
|-- server.js                     Express API (products, cart, quantity PUT/POST)
|-- playwright.config.js          serial workers, auto-start server, screenshot tolerance
|-- public/                       mock site (index, cart, catalog.js, cart.js, shared.js)
`-- tests/
    |-- helpers/statePoller.js    MutationObserver + rAF state poller
    |-- helpers/circuitBreaker.js CLOSED / OPEN / HALF_OPEN, retries, backoff, logging
    |-- circuit-breaker.spec.js   unit test of all 3 breaker states
    |-- q1-race.spec.js           latency injection + aria-busy poll + double-click trap
    |-- q1-cart-corruption.spec.js  payload corruption, robust vs fragile cart
    `-- visual.spec.js            screenshot regression (product + cart + drift detector)
```

## Requirement -> where it is satisfied
| Requirement | File |
|---|---|
| Random 3000-6000 ms delay on product listing | q1-race.spec.js (page.route) |
| No sleeps / visibility waits; aria-busy="true" + skeleton -> false + items | helpers/statePoller.js |
| Double click within 100 ms of skeleton removal | q1-race.spec.js (asserts gap <= 100 ms) |
| Stale / intercepted handling with circuit breaker | helpers/circuitBreaker.js |
| Payload corruption (qty 1.5, total "NaN-causing" string) | q1-cart-corruption.spec.js |
| Detection integrity, behavioural capture, classification | q1-cart-corruption.spec.js |
| Visual regression | visual.spec.js |

## Selenium -> Playwright exception mapping
| Selenium | Playwright signal | breaker label |
|---|---|---|
| StaleElementReferenceException | `Element is not attached to the DOM` (ElementHandle) | StaleElementReference |
| ElementClickInterceptedException | `<x> intercepts pointer events` (retried, then TimeoutError) | ElementClickIntercepted |
| (generic wait failure) | `TimeoutError` | TimeoutError(retryable) |
Anything else is NonRetryable and is re-thrown immediately.

## Notes
- Baselines are OS-specific (`-win32.png`, `-darwin.png`, `-linux.png`). Re-create with `npm run baseline` after deleting `tests/visual.spec.js-snapshots`.
- The trap calls the app's own `hydrate()` right after READY to guarantee the handle goes stale; delete that call to rely on the natural 120 ms race.
- Cart is in-memory; tests reset it with `DELETE /api/cart`.
- Troubleshooting: port 3000 busy -> stop the other process; "snapshot doesn't exist ... writing actual" on first run is normal.

## Technical justification (cart mutation, 150 words max)
See JUSTIFICATION.txt.

# 2-minute screen-recording script (Q1)
Say it in your own words. Rehearse once, then record. Total about 280 words.

**Before recording:** run `npm run all` once so logs are fresh. Open: terminal, VS Code with the project, and your AI chat with all 5 Q1 prompts visible.

**0:00-0:20 - Intro and target justification**
"This is Q1. My target is a local Express mock shop I designed as a micro-frontend. The catalog and cart badge are separate scripts, the badge syncs 700 ms late, the list shows an aria-busy skeleton, and 120 ms after render a banner shifts the layout and re-mounts the size selector. That gives me latency, MFE complexity and structural drift."

**0:20-0:55 - CHECKPOINT 1: Output window** (terminal, run `npm run all`)
"7 tests pass. Here the route holds /api/products for a random 3 to 6 seconds. The poller logged LOADING_SKELETON with aria-busy true, then READY_ITEMS with false, in order. The double click fired about 50 ms after the skeleton vanished, the stale handle failed, the breaker backed off and recovered. Here is the injected payload and what the app received. The robust cart shows the error boundary; the fragile cart renders 1.5 and NaN silently, classified as high-risk."

**0:55-1:30 - CHECKPOINT 2: Source code** (scroll everything, slowly)
"statePoller.js injects a MutationObserver and polls on animation frames, no sleeps. circuitBreaker.js has CLOSED, OPEN and HALF_OPEN with exponential backoff and logging. q1-race.spec.js is the latency and trap test. q1-cart-corruption.spec.js proves detection, captures behaviour, then classifies. visual.spec.js compares screenshots and checks the detector catches CSS drift. Finally server.js and the public folder."

**1:30-2:00 - CHECKPOINT 3: GenAI prompt history** (switch to chat)
"I used Claude as a mentor. Prompt 1 built the mock site, 2 the poller, 3 the circuit breaker, 4 the corruption test, 5 the visual regression and packaging. When the double-click timing was 80 ms, too close to the 100 ms limit, I asked for a fix, and we moved the click before the assertions. I reviewed and ran every piece myself."

**Be ready to explain (examiners may ask):** why rAF polling beats a visibility wait; why ElementHandle is used on purpose; what makes a failure "silent".

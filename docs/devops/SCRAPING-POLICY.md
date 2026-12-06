# Scraping and Data-Collection Policy

This repository collects public market data from Screener.in, Yahoo Finance,
TradingView, NSE/BSE, Google News RSS and similar public sources.

## Hard rules

1. **No user profile, no cookies, no logged-in session.** Every scraper must use
   unauthenticated, incognito-equivalent HTTP requests. Never drive the owner's
   browser, reuse its cookies, or attach a session token.
2. **No credential reuse.** Scraping code must not read browser storage,
   `~/.config`, password managers, or saved sessions.
3. **Respect the source.** Use a normal user agent, serialise or cap concurrency,
   honour 429/Retry-After, and stop on repeated failures.
4. **No paywall or auth bypass.** If a field requires a login or a paid plan,
   do not scrape it. Ask for a licensed source instead.
5. **Provenance always.** Store `source`, `fetchedAt` and a confidence value with
   each field. A value without provenance is not production data.

## Implementation notes

- `scripts/ci/*` already use `fetch` with a desktop user agent and no cookies.
- `frontend/api/*` relays are anonymous by design. Keep them that way.
- `frontend/scripts/split-signals.mjs` fetches the build input from
  `raw.githubusercontent.com` with no cookies; `SIGNALS_URL` can override it for
  testing.
- If a source starts requiring a session, disable that collector and surface the
  field as missing rather than scraping a logged-in page.

## Why

Using the owner's profile would make results non-reproducible, leak personal
state into builds, and make CI depend on a human browser. Incognito-equivalent
requests are the only defensible default for a public data pipeline.

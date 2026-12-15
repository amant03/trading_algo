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

## X (Twitter)

Major business channels break stories on X first, so `scripts/ci/x-news.ts`
collects posts from a curated list of news handles (CNBC-TV18, ET NOW,
Moneycontrol, …) into `frontend/public/x-news.json`, matched into
`news.json`'s per-symbol buckets by `scripts/ci/news.ts`.

Hard rules for this source, on top of the ones above:

1. **No logged-in X session, ever.** No `auth_token`/`ct0` cookies, no
   browser profile, no guest-token harvesting from `x.com`. The `x.com`
   site itself is login-walled and is never fetched.
2. **Preference order:** the official X API v2 recent search when
   `X_BEARER_TOKEN` is set (pay-per-use), then X's public
   syndication/embed endpoints (the unauthenticated payload behind embedded
   timelines), then a rotating pool of public Nitter RSS mirrors
   (`X_NITTER_INSTANCES`, defaulting to ruf.st, xcopy.uk, nitter.netbub.com,
   teapawt.org, nitter.mizuki.st). Mirrors flap between healthy, 429 and
   bot-check minute to minute, so they are tried per handle in rotated
   order with consecutive-failure health tracking (three strikes retire a
   mirror for the run; one 429 never does) plus one paced retry per handle.
   Every path is a plain `fetch` with a desktop user agent and no cookies.
3. **Paced and capped:** curated handles only, serial requests with a gap,
   per-handle caps, 429/circuit-breaker behaviour — a failing source yields
   an empty result for that run, never a retry storm.
4. **Provenance:** every item carries `source` (`X · <channel> (@handle)`),
   the canonical `https://x.com/<handle>/status/<id>` URL, and
   `publishedAt`. The expanded article URL, when the post links one, is
   kept separately as `sourceUrl`/`expandedUrl`.
5. If X gates the public endpoints behind a session, the collector returns
   nothing and the site shows Google News only — that degradation is the
   designed behaviour, not a bug to work around with credentials.

## Implementation notes

- `scripts/ci/*` already use `fetch` with a desktop user agent and no cookies.
- `frontend/api/*` relays are anonymous by design. Keep them that way.
- `frontend/scripts/split-signals.mjs` fetches the build input from
  `raw.githubusercontent.com` with no cookies; `SIGNALS_URL` can override it for
  testing.
- If a source starts requiring a session, disable that collector and surface the
  field as missing rather than scraping a logged-in page.

## Datacenter IPs (GitHub Actions)

Screener.in returns **403 to GitHub-hosted runners** even with a browser user
agent, no cookies, and a curl fallback. This is an IP/reputation block, not a
parsing bug.

Do not work around it with a logged-in session, the owner's cookies, or a proxy
that violates the source's terms. The supported paths are:

1. Run `npm run shareholding` from the AWS VM or a local machine, then publish
   `frontend/public/shareholding.json` to `automation-data`. The UI reads that
   artifact first.
2. Use official NSE/BSE shareholding XBRL as the CI-safe source, with Screener as
   the reconciliation authority when it is reachable.

The nightly workflow keeps a small verified set and reconciles it. It logs
`updated=0 failed=N` when the runner is blocked; that is expected, not a crash.

## Why

Using the owner's profile would make results non-reproducible, leak personal
state into builds, and make CI depend on a human browser. Incognito-equivalent
requests are the only defensible default for a public data pipeline.

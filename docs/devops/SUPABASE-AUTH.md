# Supabase auth — superseded

**Do not use this.** The project moved to a self-hosted PostgreSQL + Fastify
auth/watchlist API on AWS Lightsail, with no third-party app SaaS (Supabase,
Neon, etc.).

See [`LIGHTSAIL-SETUP.md`](./LIGHTSAIL-SETUP.md) for the current setup.

## Current auth design

- `services/api/src/web.ts` registers `/auth/*` routes from
  `services/api/src/auth.ts` (scrypt password hashing, HS256 JWT, rate limiting).
- Users live in PostgreSQL `users`; watchlists in `watchlists(user_id, symbol)`;
  each user also gets a paper account row.
- The frontend uses server accounts automatically when built with
  `VITE_API_URL=https://yourdomain.com` (the deploy workflow bakes this in).
- Without a backend (local dev / static preview), device-local profiles in
  `frontend/src/lib/localAccounts.ts` remain as the offline fallback.

This file is kept only to record why the earlier Supabase plan was dropped.

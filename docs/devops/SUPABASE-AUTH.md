# Cross-device accounts with Supabase (free, no card)

## Current state

The live static site has **device-local profiles**: signup/login, display name,
password change, profile switching and a separate watchlist per profile all work
in this browser. They do **not** sync to another browser or device because there
is no hosted auth backend running.

To make accounts work across devices for **₹0 with a hard free limit**, use
Supabase's free plan (Auth + Postgres + Row Level Security). It requires **no
credit card**, and the free plan limits usage instead of billing overages.

## What you do once (about 10 minutes)

1. Go to <https://supabase.com>, sign in, and **New project**.
   - Plan: **Free** (do not add a payment method).
   - Region: **Mumbai / Singapore** (closest to India).
2. Open **SQL Editor**, paste the SQL below, and click **Run**.
3. Open **Authentication → Providers → Email**:
   - Enable Email.
   - For the portfolio demo, turn **Confirm email** off so signup logs in
     immediately. Turn it on later if you add custom SMTP.
4. Open **Authentication → URL Configuration**:
   - Site URL: `https://frontend-amantiwari201608gmailcoms-projects.vercel.app`
   - Add redirect URL: `http://localhost:5173/**`
5. Open **Project Settings → API** and copy:
   - **Project URL**
   - **anon public** key
   - Do **not** copy the `service_role` key into the frontend or any `VITE_*` var.
6. In Vercel → Project → Settings → Environment Variables, add for
   Production and Preview:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
7. Tell me when those two variables are added. I will wire the frontend auth
   store to Supabase (with the current local profiles kept as offline fallback)
   and verify signup/login/profile/watchlist across two browsers.

Until step 7, the site keeps working exactly as it does now with device-local
profiles.

## SQL to run in Supabase

```sql
-- Profiles: one row per auth user.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Per-profile watchlist.
create table if not exists public.watchlists (
  user_id uuid not null references auth.users(id) on delete cascade,
  symbol text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, symbol)
);

alter table public.profiles enable row level security;
alter table public.watchlists enable row level security;

create policy "profiles read own" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles insert own" on public.profiles
  for insert with check (auth.uid() = id);
create policy "profiles update own" on public.profiles
  for update using (auth.uid() = id);

create policy "watchlists read own" on public.watchlists
  for select using (auth.uid() = user_id);
create policy "watchlists insert own" on public.watchlists
  for insert with check (auth.uid() = user_id);
create policy "watchlists delete own" on public.watchlists
  for delete using (auth.uid() = user_id);

-- Create a profile row automatically on signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
```

## Free-plan hard limits

| Resource | Free limit | What happens at the limit |
|---|---|---|
| Monthly active users | 50,000 | Auth is blocked; no charge |
| Database | 500 MB | Writes fail; no charge |
| Egress | 5 GB/month | Requests fail; no charge |
| Projects | 2 active | Cannot create more |
| Inactivity | 7 days | Project pauses; resume manually |

No payment method = no overage bill. Do not upgrade to Pro unless you decide to.

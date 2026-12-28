// Merge remote automation-data artifacts into the local run's output before
// committing. The automation branch is force-pushed (last-writer-wins) so any
// commit that lands between this run's pre-stage and its commit step — most
// importantly a user-triggered `Import Symbol` — would otherwise be orphaned.
//
// This unions them in instead:
//   * analysis.json — remote entries we don't have are carried in (never drop
//     a freshly imported symbol), ours win on a symbol conflict.
//   * news.json — every symbol's item list is merged (ours wins per title).
//   * signals.json — remote symbols we don't have are carried in (a run with
//     partial Yahoo failures never drops a symbol a previous run had).
//   * dependencies.json — remote per-symbol entries we don't have (or that are
//     fresher upstream) are carried in; the engine is incremental so a run
//     must never drop another run's freshly checked symbols.
//   * paper/daily.json — MERGED by day (see unionDaily): every archived day survives; `today` keeps the newer side by updatedAt.
//   * coverage.json / fills.json — the weekly coverage audit's outputs; the
//     newer generatedAt wins wholesale for coverage, while fills merge
//     per-symbol (newer asOf wins) so a partial weekly run never drops a
//     previous run's filled symbols.
//   * snapshot.json / paper/latest.json / paper/state.json / reports/* — local (generated this run) wins.
//
// Reads the branch via raw.githubusercontent.com (public repo, no auth). No deps.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { execSync } from 'child_process';

const REPO = 'amant03/trading_algo';
const BRANCH = 'automation-data';
const PUBLIC = join(process.cwd(), 'frontend', 'public');

function readJson(rel) {
  const p = join(PUBLIC, rel);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

async function fetchRemote(rel) {
  const url = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/frontend/public/${rel}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) return null;
    const text = await res.text();
    return text.startsWith('{') || text.startsWith('[') ? text : null;
  } catch {
    return null;
  }
}

async function unionAnalysis() {
  const local = readJson('analysis.json');
  const remoteRaw = await fetchRemote('analysis.json');
  if (!local) return;
  if (!remoteRaw) return;
  let remote;
  try {
    remote = JSON.parse(remoteRaw);
  } catch {
    return;
  }
  if (!remote?.stocks) return;
  const stocks = local.stocks ?? {};
  let added = 0;
  for (const [sym, entry] of Object.entries(remote.stocks)) {
    if (!(sym in stocks)) {
      stocks[sym] = entry;
      added += 1;
    }
  }
  const count = Object.keys(stocks).length;
  local.stocks = stocks;
  local.universe = count;
  local.carried = count - (local.seed ?? 0) - (local.batch ?? 0);
  writeFileSync(join(PUBLIC, 'analysis.json'), JSON.stringify(local));
  console.log(`merge-artifacts: analysis union +${added} remote symbols -> ${count} total`);
}

async function unionNews() {
  const local = readJson('news.json');
  const remoteRaw = await fetchRemote('news.json');
  if (!local) return;
  if (!remoteRaw) return;
  let remote;
  try {
    remote = JSON.parse(remoteRaw);
  } catch {
    return;
  }
  if (!remote?.items) return;
  const KEEP_MS = 7 * 86_400_000;
  const PER_SYMBOL = 12;
  const cutoff = Date.now() - KEEP_MS;
  const keyOf = (a) => String(a?.title ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
  const fresh = (a) => {
    const t = Date.parse(a?.publishedAt ?? '');
    return Number.isFinite(t) && t >= cutoff;
  };
  const mergeList = (primary, secondary) => {
    const byKey = new Map();
    for (const a of Array.isArray(primary) ? primary : []) {
      if (!a || !fresh(a)) continue;
      const key = keyOf(a);
      if (key.length < 12) continue;
      const prev = byKey.get(key);
      if (!prev || Date.parse(a.publishedAt) > Date.parse(prev.publishedAt)) byKey.set(key, a);
    }
    for (const a of Array.isArray(secondary) ? secondary : []) {
      if (!a || !fresh(a)) continue;
      const key = keyOf(a);
      if (key.length < 12 || byKey.has(key)) continue; // ours wins per title
      byKey.set(key, a);
    }
    return [...byKey.values()]
      .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, PER_SYMBOL);
  };
  const items = {};
  let added = 0;
  for (const [sym, list] of Object.entries(local.items ?? {})) {
    const rows = mergeList(list, remote.items?.[sym]);
    if (rows.length) items[sym] = rows;
  }
  for (const [sym, list] of Object.entries(remote.items ?? {})) {
    if (sym in items) continue;
    const rows = mergeList([], list);
    if (!rows.length) continue;
    items[sym] = rows;
    added += 1;
  }
  local.items = items;
  local.symbols = Object.keys(items).length;
  if (local.meta && typeof local.meta === 'object') local.meta.symbolsWithNews = local.symbols;
  writeFileSync(join(PUBLIC, 'news.json'), JSON.stringify(local));
  console.log(`merge-artifacts: news union +${added} remote symbols -> ${local.symbols} total (7-day window)`);
}

async function unionSignals() {
  const local = readJson('signals.json');
  const remoteRaw = await fetchRemote('signals.json');
  if (!local) return;
  if (!remoteRaw) return;
  let remote;
  try {
    remote = JSON.parse(remoteRaw);
  } catch {
    return;
  }
  if (!remote?.data) return;
  // A market-hours run never regenerates signals.json; its checkout copy from
  // main can be days older than automation-data. If upstream is newer, start
  // from upstream wholesale so stale local symbols cannot overwrite fresh ones.
  const lt = Date.parse(local.generatedAt ?? '') || 0;
  const rt = Date.parse(remote.generatedAt ?? '') || 0;
  if (rt > lt) {
    writeFileSync(join(PUBLIC, 'signals.json'), JSON.stringify(remote));
    console.log(`merge-artifacts: signals.json <- newer upstream snapshot (${remote.symbols ?? Object.keys(remote.data).length} symbols)`);
    return;
  }
  const data = local.data ?? {};
  let addedSyms = 0;
  let addedSigs = 0;
  for (const [sym, list] of Object.entries(remote.data)) {
    if (!(sym in data)) {
      data[sym] = list;
      addedSyms += 1;
      addedSigs += Array.isArray(list) ? list.length : 0;
    }
  }
  local.data = data;
  local.symbols = Object.keys(data).length;
  local.totalSignals = Object.values(data).reduce((a, l) => a + (Array.isArray(l) ? l.length : 0), 0);
  writeFileSync(join(PUBLIC, 'signals.json'), JSON.stringify(local));
  console.log(`merge-artifacts: signals union +${addedSyms} remote symbols (+${addedSigs} signals) -> ${local.symbols} total`);
}

async function unionDependencies() {
  const local = readJson('dependencies.json');
  const remoteRaw = await fetchRemote('dependencies.json');
  if (!local) return;
  if (!remoteRaw) return;
  let remote;
  try {
    remote = JSON.parse(remoteRaw);
  } catch {
    return;
  }
  if (!remote?.data) return;
  const data = local.data ?? {};
  let added = 0;
  for (const [sym, entry] of Object.entries(remote.data)) {
    const mine = data[sym];
    if (!mine) {
      data[sym] = entry;
      added += 1;
    } else if ((entry?.checkedAt ?? '') > (mine?.checkedAt ?? '') && (entry?.suppliers?.length || entry?.customers?.length)) {
      // upstream checked this symbol more recently — take the fresher entry
      data[sym] = entry;
      added += 1;
    }
  }
  local.data = data;
  local.coverage = Object.values(data).filter((d) => (d?.suppliers?.length || 0) + (d?.customers?.length || 0) > 0).length;
  // The merge itself is a fresh published state; leaving main's old
  // generatedAt made the weekly deep refresh show up as 11 days stale.
  local.generatedAt = new Date().toISOString();
  if (remote.engineVersion && (!local.engineVersion || remote.engineVersion > local.engineVersion)) {
    local.engineVersion = remote.engineVersion;
  } else if (!local.engineVersion) {
    local.engineVersion = 4;
  }
  writeFileSync(join(PUBLIC, 'dependencies.json'), JSON.stringify(local));
  console.log(`merge-artifacts: dependencies union +${added} remote entries -> ${local.coverage} covered`);
}

function dayScore(d) {
  if (!d || typeof d !== 'object') return -1;
  const trades = Array.isArray(d.trades) ? d.trades.length : 0;
  const pnl = typeof d.realizedPnl === 'number' ? Math.abs(d.realizedPnl) : 0;
  const upd = Date.parse(d.updatedAt ?? '') || 0;
  return trades * 1e12 + pnl + upd / 1e9;
}

function writeConcallFiles(store) {
  const dir = join(PUBLIC, 'cc');
  mkdirSync(dir, { recursive: true });
  const generatedAt = store.generatedAt || new Date().toISOString();
  for (const [sym, entry] of Object.entries(store.data ?? {})) {
    writeFileSync(join(dir, `${encodeURIComponent(sym)}.json`), JSON.stringify({ generatedAt, ...entry }));
  }
}

// ---- concall merge (mirrors scripts/ci/concall-merge.ts) -------------------
// StockAnalysis (Quartr) and OpenRouter reads outrank Screener extracts when
// two sides name the same quarter; calls from both sides are unioned so a
// nightly force-push never drops the richer read.

const CONCALL_ORIGIN_RANK = { stockanalysis: 3, openrouter: 2, ai: 2, screener: 1 };

function concallPeriodTime(period) {
  if (!period) return 0;
  const m = String(period).match(/([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (!m) return 0;
  const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const month = months.indexOf(m[1].toLowerCase());
  if (month < 0) return 0;
  return Date.UTC(Number(m[2]), month, 15);
}

function concallCallTime(c) {
  const event = c?.eventDate ? Date.parse(c.eventDate) : NaN;
  return Number.isFinite(event) ? event : concallPeriodTime(c?.period);
}

function concallCallRank(c) {
  let score = (CONCALL_ORIGIN_RANK[c?.origin ?? c?.source] ?? 1) * 1000;
  if (Array.isArray(c?.sections) && c.sections.length) {
    score += 300 + c.sections.reduce((n, s) => n + (Array.isArray(s?.points) ? s.points.length : 0), 0) * 2;
  }
  if (Array.isArray(c?.highlights)) score += c.highlights.length * 5;
  if (c?.summary) score += Math.min(120, Math.floor(String(c.summary).length / 20));
  for (const key of ['financials', 'outlook', 'risks']) {
    if (Array.isArray(c?.[key])) score += c[key].length * 3;
  }
  return score;
}

function concallSameQuarter(a, b) {
  if (a?.saId && b?.saId && a.saId === b.saId) return true;
  if (a?.url && b?.url && a.url === b.url) return true;
  const ta = concallCallTime(a);
  const tb = concallCallTime(b);
  if (ta > 0 && tb > 0 && Math.abs(ta - tb) <= 40 * 86_400_000 && (a?.eventDate || b?.eventDate)) return true;
  const pa = String(a?.period ?? '').trim().toLowerCase();
  const pb = String(b?.period ?? '').trim().toLowerCase();
  return Boolean(pa && pa === pb);
}

function mergeConcallCalls(...lists) {
  const out = [];
  for (const list of lists) {
    for (const call of list ?? []) {
      if (!call || typeof call !== 'object' || !call.url) continue;
      const idx = out.findIndex((existing) => concallSameQuarter(existing, call));
      if (idx < 0) { out.push({ ...call }); continue; }
      const existing = out[idx];
      const winner = concallCallRank(call) > concallCallRank(existing) ? call : existing;
      const loser = winner === call ? existing : call;
      const merged = { ...loser, ...winner };
      for (const key of ['pptUrl', 'recUrl', 'eventDate', 'period', 'slidesUrl', 'reportUrl']) {
        if (!merged[key] && (existing[key] || call[key])) merged[key] = existing[key] ?? call[key] ?? null;
      }
      const winnerOrigin = winner.origin ?? winner.source;
      if (winnerOrigin === 'stockanalysis' || winnerOrigin === 'openrouter' || winnerOrigin === 'ai') merged.origin = winnerOrigin;
      out[idx] = merged;
    }
  }
  out.sort((a, b) => concallCallTime(b) - concallCallTime(a));
  const seen = new Set();
  return out.filter((call) => {
    const key = call.saId ? `id:${call.saId}` : `${call.period ?? ''}|${call.url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function mergeConcallEntry(prev, next) {
  const a = prev ?? { symbol: next?.symbol ?? '' };
  const b = next ?? { symbol: a.symbol };
  const prevCalls = Array.isArray(a.calls) && a.calls.length
    ? a.calls
    : [a.latest, a.prior].filter((c) => c && c.url);
  const nextCalls = Array.isArray(b.calls) && b.calls.length
    ? b.calls
    : [b.latest, b.prior].filter((c) => c && c.url);
  const calls = mergeConcallCalls(prevCalls, nextCalls);
  const usable = (c) => Boolean(c?.summary && String(c.summary).trim().length >= 40);
  // Only a call with a real summary can be the lead brief; placeholder calls
  // stay in `calls` and never trip the validator with an empty latest.summary.
  const latest = calls.find(usable) ?? null;
  const prior = latest ? calls.find((c) => c !== latest && usable(c)) ?? calls.find((c) => c !== latest) ?? null : null;
  const pickVal = (x, y) => {
    if (x !== undefined && x !== null && !(Array.isArray(x) && x.length === 0)) return x;
    return y ?? null;
  };
  const origins = [a.origin, b.origin, ...calls.map((c) => c?.origin ?? c?.source)];
  const origin = origins.includes('stockanalysis') ? 'stockanalysis'
    : origins.includes('openrouter') ? 'openrouter'
      : origins.includes('ai') ? 'ai'
        : 'screener';
  return {
    ...a,
    ...b,
    symbol: b.symbol || a.symbol,
    name: b.name || a.name || b.symbol || a.symbol,
    checkedAt: b.checkedAt || a.checkedAt || new Date().toISOString(),
    readAt: latest && usable(latest) ? (b.readAt || a.readAt || new Date().toISOString()) : (a.readAt ?? b.readAt ?? null),
    engineVersion: Math.max(Number(a.engineVersion ?? 0), Number(b.engineVersion ?? 0)) || b.engineVersion,
    latest,
    prior,
    calls,
    annual: pickVal(b.annual, a.annual),
    rating: pickVal(b.rating, a.rating),
    announcements: Array.isArray(b.announcements) && b.announcements.length ? b.announcements : a.announcements ?? [],
    impacts: Array.isArray(b.impacts) && b.impacts.length ? b.impacts : a.impacts ?? [],
    newsMatches: Array.isArray(b.newsMatches) && b.newsMatches.length ? b.newsMatches : a.newsMatches ?? [],
    quarterly: pickVal(b.quarterly, a.quarterly),
    transcriptUrl: b.transcriptUrl ?? a.transcriptUrl ?? null,
    origin,
    saCheckedAt: b.saCheckedAt ?? a.saCheckedAt ?? null,
    aiCheckedAt: b.aiCheckedAt ?? a.aiCheckedAt ?? null,
  };
}

async function unionConcalls() {
  const local = readJson('concalls.json');
  const remoteRaw = await fetchRemote('concalls.json');
  if (!local?.data) return;
  if (!remoteRaw) {
    writeConcallFiles(local);
    return;
  }
  let remote;
  try {
    remote = JSON.parse(remoteRaw);
  } catch {
    return;
  }
  if (!remote?.data) return;
  const data = { ...remote.data, ...local.data };
  let mergedCount = 0;
  for (const [sym, remoteEntry] of Object.entries(remote.data)) {
    const mine = local.data[sym];
    if (!mine) continue;
    const merged = mergeConcallEntry(remoteEntry, mine);
    if (JSON.stringify(merged.calls ?? []) !== JSON.stringify(mine.calls ?? []) || (merged.saCheckedAt ?? '') !== (mine.saCheckedAt ?? '')) mergedCount += 1;
    data[sym] = merged;
  }
  // A local store generated purely from main (news runs) may have only 200
  // entries; remote carries the deep-read book, so its entries above won.
  const aiChecked = { ...(remote.aiChecked ?? {}) };
  for (const [sym, ts] of Object.entries(local.aiChecked ?? {})) {
    if (!aiChecked[sym] || String(ts) > String(aiChecked[sym])) aiChecked[sym] = ts;
  }
  const saFailed = { ...(remote.saFailed ?? {}) };
  for (const [sym, ids] of Object.entries(local.saFailed ?? {})) {
    const cur = { ...(saFailed[sym] ?? {}) };
    for (const [id, ts] of Object.entries(ids ?? {})) {
      if (!cur[id] || String(ts) > String(cur[id])) cur[id] = ts;
    }
    saFailed[sym] = cur;
  }
  local.data = data;
  local.aiChecked = aiChecked;
  local.saFailed = saFailed;
  local.generatedAt = new Date().toISOString();
  local.coverage = Object.values(data).filter((d) => d?.latest).length;
  writeFileSync(join(PUBLIC, 'concalls.json'), JSON.stringify(local));
  writeConcallFiles(local);
  console.log(`merge-artifacts: concalls merged (${Object.keys(data).length} entries, ${mergedCount} combined) -> ${local.coverage} with a transcript`);
}

async function unionDaily() {
  const local = readJson('paper/daily.json');
  const remoteRaw = await fetchRemote('paper/daily.json');
  if (!local || !remoteRaw) return;
  let remote;
  try {
    remote = JSON.parse(remoteRaw);
  } catch {
    return;
  }
  if (!remote || typeof remote !== 'object') return;
  const byDate = new Map();
  for (const d of [...(remote.days ?? []), ...(local.days ?? [])]) {
    if (!d || !d.date) continue;
    const cur = byDate.get(d.date);
    if (!cur || dayScore(d) > dayScore(cur)) byDate.set(d.date, d);
  }
  local.days = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  const lt = Date.parse(local.today?.updatedAt ?? '') || 0;
  const rt = Date.parse(remote.today?.updatedAt ?? '') || 0;
  if (remote.today && rt > lt) local.today = remote.today;
  writeFileSync(join(PUBLIC, 'paper/daily.json'), JSON.stringify(local));
  console.log(`merge-artifacts: paper/daily union -> ${local.days.length} archived days`);
}

async function unionSectorNews() {
  const local = readJson('sector-news.json');
  const remoteRaw = await fetchRemote('sector-news.json');
  if (remoteRaw) {
    let remote = null;
    try {
      remote = JSON.parse(remoteRaw);
    } catch {
      remote = null;
    }
    if (remote && typeof remote === 'object' && remote.sectors) {
      if (!local) {
        writeFileSync(join(PUBLIC, 'sector-news.json'), JSON.stringify(remote));
        console.log('merge-artifacts: sector-news.json <- upstream snapshot (was missing locally)');
      } else {
        const sectors = local.sectors ?? {};
        // 90 days matches sector-news.ts KEEP_DAYS — the union must not prune
        // back to a week and strand the stock page's 3-month window on ~7 days.
        const cutoff = Date.now() - 90 * 86_400_000;
        const fresh = (item) => {
          const t = Date.parse(item?.publishedAt ?? '');
          return Number.isFinite(t) && t >= cutoff;
        };
        let added = 0;
        for (const [sector, list] of Object.entries(remote.sectors)) {
          if (!Array.isArray(list)) continue;
          const mine = (Array.isArray(sectors[sector]) ? sectors[sector] : []).filter(fresh);
          const seen = new Set(mine.map((x) => x?.title));
          for (const item of list) {
            if (item?.title && fresh(item) && !seen.has(item.title)) {
              mine.push(item);
              seen.add(item.title);
              added += 1;
            }
          }
          mine.sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));
          sectors[sector] = mine.slice(0, 60);
        }
        local.sectors = sectors;
        writeFileSync(join(PUBLIC, 'sector-news.json'), JSON.stringify(local));
        console.log(`merge-artifacts: sector-news union +${added} upstream items`);
      }
      return;
    }
  }
}

async function unionFiiDii() {
  const local = readJson('fii-dii.json');
  const remoteRaw = await fetchRemote('fii-dii.json');
  if (remoteRaw) {
    let remote = null;
    try {
      remote = JSON.parse(remoteRaw);
    } catch {
      remote = null;
    }
    if (remote && Array.isArray(remote.days)) {
      if (!local) {
        writeFileSync(join(PUBLIC, 'fii-dii.json'), JSON.stringify(remote));
        console.log('merge-artifacts: fii-dii.json <- upstream snapshot (was missing locally)');
        return;
      }
      const byDate = new Map((local.days ?? []).map((d) => [d?.date, d]));
      let added = 0;
      for (const d of remote.days) {
        if (!d?.date) continue;
        if (!byDate.has(d.date)) {
          byDate.set(d.date, d);
          added += 1;
        }
      }
      local.days = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-30);
      writeFileSync(join(PUBLIC, 'fii-dii.json'), JSON.stringify(local));
      console.log(`merge-artifacts: fii-dii union +${added} upstream sessions`);
      return;
    }
  }
}

async function unionCoverage() {
  const local = readJson('coverage.json');
  const remoteRaw = await fetchRemote('coverage.json');
  if (remoteRaw) {
    let remote = null;
    try {
      remote = JSON.parse(remoteRaw);
    } catch {
      remote = null;
    }
    if (remote && typeof remote === 'object') {
      const lt = Date.parse(local?.generatedAt ?? '') || 0;
      const rt = Date.parse(remote.generatedAt ?? '') || 0;
      if (!local || rt > lt) {
        writeFileSync(join(PUBLIC, 'coverage.json'), JSON.stringify(remote));
        console.log('merge-artifacts: coverage.json <- newer upstream snapshot');
      }
    }
  }
  const localFills = readJson('fills.json');
  const remoteFillsRaw = await fetchRemote('fills.json');
  if (!localFills || !remoteFillsRaw) return;
  let remoteFills = null;
  try {
    remoteFills = JSON.parse(remoteFillsRaw);
  } catch {
    return;
  }
  if (!remoteFills || typeof remoteFills !== 'object') return;
  let added = 0;
  for (const section of ['fundamentals', 'quotes']) {
    const mine = localFills[section] ?? {};
    for (const [sym, entry] of Object.entries(remoteFills[section] ?? {})) {
      const cur = mine[sym];
      if (!cur || Date.parse(entry?.asOf ?? '') > Date.parse(cur?.asOf ?? '')) {
        mine[sym] = entry;
        added += 1;
      }
    }
    localFills[section] = mine;
  }
  writeFileSync(join(PUBLIC, 'fills.json'), JSON.stringify(localFills));
  console.log(`merge-artifacts: fills.json union +${added} upstream entries`);
}

async function main() {
  await unionAnalysis();
  await unionNews();
  await unionSignals();
  await unionDependencies();
  await unionConcalls();
  await unionDaily();
  await unionCoverage();
  await unionSectorNews();
  await unionFiiDii();
  // sanity: refresh any gating artifact that was only present upstream
  for (const rel of ['snapshot.json', 'paper/latest.json', 'paper/state.json', 'paper/daily.json', 'paper/longterm.json', 'signals.json', 'dependencies.json', 'commodity-map.json', 'concalls.json', 'coverage.json', 'fills.json', 'sector-news.json', 'sectors.json', 'fii-dii.json', 'institutional-activity.json']) {
    if (!existsSync(join(PUBLIC, rel))) {
      const remote = await fetchRemote(rel);
      if (remote) {
        writeFileSync(join(PUBLIC, rel), remote);
        console.log(`merge-artifacts: seeded missing ${rel} from automation-data`);
      }
    }
  }
  const concalls = readJson('concalls.json');
  if (concalls?.data) writeConcallFiles(concalls);
  // keep git porcelain quiet if we wrote files (avoids CRLF warnings on Windows)
  execSync('git add frontend/public 2>/dev/null || true', { stdio: 'ignore' });
}

main().catch((e) => {
  console.error('merge-artifacts failed (continuing):', e instanceof Error ? e.message : e);
  process.exitCode = 0;
});
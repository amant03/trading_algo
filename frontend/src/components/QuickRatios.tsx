import { useEffect, useState } from 'react';
import type { SectorRatioCard, StockAnalysis } from '../types';
import { formatRatio, loadRatios, type RatioEssential, type RatiosSnapshot } from '../lib/ratios';
import { loadOwnership, type OwnershipSnapshot } from '../lib/shareholding';
import { deriveKeyRatios, type RsiSource } from '../lib/keyRatios';
import { useBasis } from '../lib/basisContext';
import { analysisForView } from '../lib/consolidation';
import { loadRevenueGeography, type RevenueGeographyEntry } from '../lib/revenueGeography';

function num(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return value.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function pct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${num(value, 2)}%`;
}

function signedPct(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}%`;
}

function money(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Pattern promoter % wins over the quote-feed proxy (0/missing for Lupin
 *  while the pattern reports 46.84%). When the pattern has loaded, the latest
 *  promoter cell is authoritative even if it is nil (HDFC Bank has no
 *  promoter bucket). Before it loads, tiny quote-feed values (<5) are known
 *  Yahoo insiders noise (CGCL showed 1% against a real 51.42%) and stay blank
 *  rather than printing a wrong number. */
function promoterHolding(
  ownership: OwnershipSnapshot | null | undefined,
  metrics: number | null | undefined,
  verified: boolean,
): number | null {
  if (ownership && ownership.rows.length) {
    const row = ownership.rows.find((item) => item.key === 'promoter');
    const v = row?.values[row.values.length - 1];
    return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
  }
  const v = metrics;
  if (v == null || !Number.isFinite(v) || v <= 0) return null;
  if (!verified && v < 5) return null;
  return v;
}

function cr(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  // Some entries carry market cap in rupees, others in crore. Normalise the
  // rupee form before printing.
  const crore = Math.abs(value) >= 1e7 ? value / 1e7 : value;
  return `${crore.toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr`;
}

// Finology swaps these generic rows for sector rows on banks and NBFCs:
// Enterprise Value / Cash / Debt become Advances, NII, CASA, CAR and so on.
const MONEY_LABEL =
  /market cap|enterprise value|\bcash\b|\bdebt\b|advances|operating revenue|net profit|net interest income|no\.? of shares/i;
const EMPTY_VALUE = /^(?:—|-|--|na|n\/a)$/i;
const EXPLICIT_BASIS = /\([^)]*(?:ttm|fy\s*\d|yoy|quarter|annual|month|latest|avg)[^)]*\)/i;

interface Row {
  label: string;
  value: string;
  basis?: string;
}

function metricKey(label: string): string {
  return label
    .toLowerCase()
    .replace(/%/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Period/source basis for Finology Company Essentials labels. */
function finologyBasis(label: string): string | undefined {
  const key = metricKey(label);
  if (/^(sales|profit|income) growth$|^(revenue|earnings) growth$/.test(key)) return '1Y YoY';
  if (/^eps growth$/.test(key)) return '1Y YoY';
  if (/^p e$|^pe$|^price to earning/.test(key)) return 'TTM';
  if (/^p b$|^pb$|^price to book/.test(key)) return 'TTM book value';
  if (/dividend|div yield/.test(key)) return 'TTM';
  if (/^eps$|earnings per share/.test(key)) return 'TTM';
  if (/^(roe|roce|roa)$/.test(key)) return 'TTM';
  if (/promoter/.test(key)) return 'Latest quarter';
  if (/debt.*equity|\bd e\b/.test(key)) return 'Latest FY';
  if (/^(debt|borrowings?)$/.test(key)) return 'Latest FY';
  if (/market cap|current price/.test(key)) return 'Current';
  if (/enterprise value|no of shares|face value/.test(key)) return 'Latest';
  if (/^(cash|advances|operating revenue|net profit|net interest income)$/.test(key)) return 'Latest FY';
  return undefined;
}

function storedEssential(card: SectorRatioCard): Row {
  const label = card.label.replace(/\s+/g, ' ').trim();
  if (card.value == null || !Number.isFinite(card.value)) return { label, value: '—' };
  if (MONEY_LABEL.test(label)) {
    return {
      label,
      value: `${card.value.toLocaleString('en-IN', { maximumFractionDigits: 2 })} Cr.`,
    };
  }
  return { label, value: formatRatio(card.value, card.unit) };
}

/** Prefer the live Company Essentials; fall back to the same block stored in
 *  the analysis. Rows are rendered in source order, so a bank shows its own
 *  metrics instead of three permanently empty generic cells. */
function finologyRows(live?: RatioEssential[], stored?: SectorRatioCard[]): Row[] | null {
  const rows: Row[] = [];
  const seen = new Set<string>();
  const add = (label: string, value: string): void => {
    const cleanLabel = label.replace(/\s+/g, ' ').trim();
    const cleanValue = value.replace(/\s+/g, ' ').trim();
    if (!cleanLabel || !cleanValue || EMPTY_VALUE.test(cleanValue)) return;
    const key = cleanLabel.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const basis = EXPLICIT_BASIS.test(cleanLabel) ? undefined : finologyBasis(cleanLabel);
    rows.push({ label: cleanLabel, value: cleanValue, basis });
  };

  if (live?.length) {
    for (const entry of live) add(entry.label, entry.value);
  } else if (stored?.length) {
    for (const card of stored) {
      const row = storedEssential(card);
      add(row.label, row.value);
    }
  }

  return rows.length >= 8 ? rows : null;
}

function sameMetric(a: string, b: string): boolean {
  const ak = metricKey(a);
  const bk = metricKey(b);
  if (ak === bk) return true;
  return /debt.*equity/.test(ak) && /debt.*equity/.test(bk);
}

function mergeExtra(rows: Row[], extra: Row): void {
  const existing = rows.find((row) => sameMetric(row.label, extra.label));
  if (!existing) {
    rows.push(extra);
    return;
  }
  if (!existing.basis && !EXPLICIT_BASIS.test(existing.label)) existing.basis = extra.basis;
  if (existing.value === '—' && extra.value !== '—') existing.value = extra.value;
}

/** The compact fields on the right of a company page: market cap, price,
 *  valuation, book value, yield, returns, face value and the 52-week range.
 *  Values come from the live Company Essentials block when available, with
 *  the stored analysis as the fallback. */
export default function QuickRatios({
  symbol,
  analysis,
  tech,
}: {
  symbol: string;
  analysis?: StockAnalysis;
  tech?: RsiSource | null;
}) {
  const basis = useBasis();
  const basisView =
    basis.resolution.available.length > 0
      ? basis.view
      : (analysis?.financials?.defaultView ?? 'consolidated');
  const [ratios, setRatios] = useState<RatiosSnapshot | null>(null);
  const [ownership, setOwnership] = useState<OwnershipSnapshot | null>(null);
  const [revenueGeo, setRevenueGeo] = useState<RevenueGeographyEntry | null>(null);

  useEffect(() => {
    let live = true;
    setRatios(null);
    setOwnership(null);
    setRevenueGeo(null);
    loadRatios(symbol, basisView)
      .then((data) => {
        if (live) setRatios(data);
      })
      .catch(() => {
        if (live) setRatios(null);
      });
    loadOwnership(symbol)
      .then((row) => {
        if (live) setOwnership(row);
      })
      .catch(() => {
        /* verified metrics remain as fallback */
      });
    loadRevenueGeography(symbol)
      .then((entry) => {
        if (live) setRevenueGeo(entry);
      })
      .catch(() => {
        if (live) setRevenueGeo(null);
      });
    return () => {
      live = false;
    };
  }, [symbol, basisView]);

  const scoped = analysis ? analysisForView(analysis, basisView) ?? analysis : undefined;
  if (!scoped && !ratios) return null;
  const ratiosMatch = !ratios?.view || ratios.view === basisView;
  const activeRatios = ratiosMatch ? ratios : null;
  const view =
    scoped?.financials?.views[basisView] ??
    scoped?.financials?.views[scoped.financials?.defaultView ?? 'consolidated'] ??
    null;
  const snap = view?.snapshot ?? null;
  const m = scoped?.metrics;
  const pick = (a: number | null | undefined, b: number | null | undefined = null): number | null =>
    a ?? b ?? null;
  const ctx = scoped ? deriveKeyRatios(scoped, tech, basisView) : null;
  const ranges = view?.ranges ?? [];
  const rangeTtm = (pattern: RegExp): number | null =>
    ranges.find((range) => pattern.test(range.label))?.ttm ?? null;
  const cardTtm = (key: string): number | null => activeRatios?.cards.find((card) => card.key === key)?.ttm ?? null;
  // One canonical growth number per view: Screener's TTM row wins, matching
  // the value used by the screen scores. Finology/Screener card TTM and the
  // annual derived fallback only apply when the view has no TTM row.
  const salesGrowthTtm = rangeTtm(/sales growth/i) ?? cardTtm('sales growth');
  const profitGrowthTtm = rangeTtm(/profit growth/i) ?? cardTtm('profit growth');
  const ttmRow = view?.derived?.byYear?.find((row) => row.year === 'TTM') ?? null;
  const ttmEps = ttmRow?.eps ?? null;

  const fallback: Row[] =
    ctx && scoped
      ? [
          { label: 'Market Cap', basis: 'Current', value: cr(pick(snap?.marketCap, scoped.marketCap)) },
          { label: 'Enterprise Value', basis: 'Latest FY', value: '—' },
          { label: 'No. of Shares', basis: 'Latest', value: '—' },
          { label: 'P/E', basis: 'TTM', value: num(pick(snap?.pe, m?.pe)) },
          { label: 'P/B', basis: ctx.bookValueBasis, value: num(pick(snap?.pb, m?.pb)) },
          { label: 'Face Value', basis: 'Latest', value: num(snap?.faceValue) },
          { label: 'Div. Yield', basis: 'TTM', value: pct(pick(snap?.dividendYield, m?.dividendYield)) },
          { label: 'Book Value', basis: ctx.bookValueBasis, value: num(pick(snap?.bookValue, m?.bookValue)) },
          { label: 'CASH', basis: 'Latest FY', value: '—' },
          { label: 'DEBT', basis: 'Latest FY', value: '—' },
          { label: 'Promoter Holding', basis: 'Latest quarter', value: pct(promoterHolding(ownership, m?.promoterHolding, Boolean(scoped.screener))) },
          { label: 'EPS', basis: ttmEps != null ? 'TTM' : ctx.epsBasis, value: num(ttmEps ?? m?.eps) },
          {
            label: 'Sales Growth',
            basis: salesGrowthTtm != null ? 'TTM' : ctx.growthBasis,
            value: signedPct(salesGrowthTtm ?? m?.revenueGrowth),
          },
          { label: 'ROE', basis: ctx.returnBasis, value: pct(pick(snap?.roe, m?.roe)) },
          { label: 'ROCE', basis: ctx.returnBasis, value: pct(pick(snap?.roce, m?.roce)) },
          {
            label: 'Profit Growth',
            basis: profitGrowthTtm != null ? 'TTM' : ctx.growthBasis,
            value: signedPct(profitGrowthTtm ?? m?.earningsGrowth),
          },
        ]
      : [];

  const storedFino = scoped?.financials?.finology?.view === basisView ? scoped.financials.finology : null;
  const finologyRowsLive = activeRatios ? finologyRows(activeRatios.essentials, storedFino?.essentials) : null;
  const baseRows =
    finologyRowsLive ??
    fallback.filter((row) => row.value !== '—');

  // Finology is a same-view gap filler only. A consolidated Finology card is
  // never shown on the standalone view (and vice versa).
  const selectedAnalysis = Boolean(scoped?.financials?.views?.[basisView]);
  const overrides: Record<string, { value: string; basis?: string }> = {};
  const offer = (label: string, value: string, basis?: string) => {
    if (!value || value === '—' || value === '-') return;
    // Canonical selected-view value always overrides the Finology card for
    // core ratios so the tile and the screen score show the same number.
    overrides[metricKey(label)] = { value, ...(basis ? { basis } : {}) };
  };
  offer('P/E', num(pick(m?.pe, snap?.pe)), 'TTM');
  offer('P/B', num(pick(m?.pb, snap?.pb)), ctx?.bookValueBasis);
  offer('Face Value', num(snap?.faceValue));
  offer('Div. Yield', pct(pick(m?.dividendYield, snap?.dividendYield)), 'TTM');
  offer('Book Value (TTM)', num(pick(m?.bookValue, snap?.bookValue)), ctx?.bookValueBasis);
  offer('Book Value', num(pick(m?.bookValue, snap?.bookValue)), ctx?.bookValueBasis);
  if (ttmEps != null && selectedAnalysis) offer('EPS (TTM)', num(ttmEps), 'TTM');
  if (ttmEps != null && selectedAnalysis) offer('EPS', num(ttmEps), 'TTM');
  if (selectedAnalysis) {
    offer('Sales Growth', signedPct(m?.revenueGrowth ?? salesGrowthTtm), salesGrowthTtm != null ? 'TTM' : ctx?.growthBasis);
    offer('Profit Growth', signedPct(m?.earningsGrowth ?? profitGrowthTtm), profitGrowthTtm != null ? 'TTM' : ctx?.growthBasis);
  }
  offer('ROE', pct(pick(m?.roe, snap?.roe)), 'TTM');
  offer('ROCE', pct(pick(m?.roce, snap?.roce)), 'TTM');
  if (ctx?.debtToEquity != null) offer('Debt to Equity', num(ctx.debtToEquity), ctx.debtToEquityBasis);

  // Finology Company Essentials can trail the latest filed quarter (CGCL
  // showed 59.92% there while the Dec shareholding pattern reported 51.42%).
  // Once the authoritative shareholding pattern is available, keep the row on
  // the same figure as the ownership panel; a nil bucket hides the row.
  const effectivePromoter = promoterHolding(ownership, m?.promoterHolding, Boolean(scoped?.screener));
  const authoritativePromoter = Boolean((ownership && ownership.rows.length) || scoped?.screener);
  if (authoritativePromoter && effectivePromoter != null) offer('Promoter Holding', pct(effectivePromoter), 'Latest quarter');

  const rows = baseRows.map((row) => {
    const override = overrides[metricKey(row.label)];
    if (!override) return row;
    return { ...row, value: override.value, ...(override.basis ? { basis: override.basis } : {}) };
  });
  if (selectedAnalysis && !rows.some((row) => metricKey(row.label) === 'sales growth')) {
    rows.push({
      label: 'Sales Growth',
      basis: salesGrowthTtm != null ? 'TTM' : ctx?.growthBasis,
      value: signedPct(m?.revenueGrowth ?? salesGrowthTtm),
    });
  }
  if (selectedAnalysis && !rows.some((row) => metricKey(row.label) === 'profit growth')) {
    rows.push({
      label: 'Profit Growth',
      basis: profitGrowthTtm != null ? 'TTM' : ctx?.growthBasis,
      value: signedPct(m?.earningsGrowth ?? profitGrowthTtm),
    });
  }
  if (authoritativePromoter) {
    if (effectivePromoter == null) {
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (/promoter/i.test(rows[i].label)) rows.splice(i, 1);
      }
    } else if (!rows.some((row) => /promoter/i.test(row.label))) {
      rows.push({ label: 'Promoter Holding', basis: 'Latest quarter', value: pct(effectivePromoter) });
    }
  }

  if (ctx) {
    const revenueBasis = revenueGeo?.indiaPct != null ? (revenueGeo.period ?? 'Latest') : 'Not disclosed';
    const extras: Row[] = [
      { label: 'Revenue in India', basis: revenueBasis, value: pct(revenueGeo?.indiaPct) },
      { label: 'Revenue Outside India', basis: revenueBasis, value: pct(revenueGeo?.outsidePct) },
      { label: 'EPS Growth', basis: ctx.epsGrowthBasis, value: signedPct(ctx.epsGrowth) },
      { label: 'Graham Number', basis: ctx.grahamBasis, value: money(ctx.grahamNumber) },
      { label: 'Debt to Equity', basis: ctx.debtToEquityBasis, value: num(ctx.debtToEquity) },
      { label: 'RSI', basis: ctx.rsiBasis, value: ctx.rsi14 != null ? ctx.rsi14.toFixed(1) : '—' },
    ];
    for (const extra of extras) mergeExtra(rows, extra);
  }

  const finiteOrNull = (value: unknown): number | null =>
    typeof value === 'number' && Number.isFinite(value) ? value : null;
  const finoCardValue = (pattern: RegExp): number | null =>
    finiteOrNull(activeRatios?.cards.find((card) => pattern.test(card.label))?.value) ??
    finiteOrNull(storedFino?.ratios?.find((card) => pattern.test(card.label))?.value);
  const derived = view?.derived as Record<string, unknown> | null | undefined;
  const grossMargin =
    finiteOrNull(m?.grossMargin) ??
    finiteOrNull(derived?.grossMargin) ??
    finoCardValue(/gross\s*(?:profit\s*)?margin/i);
  const netMargin =
    finiteOrNull(m?.netMargin) ??
    finiteOrNull(derived?.netMargin) ??
    finoCardValue(/net\s*(?:profit\s*)?margin|pat\s*margin|npm/i);
  const marginRows: Row[] = [
    {
      label: 'Gross Profit Margin',
      basis: grossMargin != null ? 'Latest reported' : undefined,
      value: grossMargin != null ? `${grossMargin.toFixed(1)}%` : '—',
    },
    {
      label: 'Net Profit Margin',
      basis: netMargin != null ? 'Latest reported' : undefined,
      value: netMargin != null ? `${netMargin.toFixed(1)}%` : '—',
    },
  ];
  const ordinaryRows = rows.filter(
    (row) => !/^(gross|net)\s+profit\s+margin$/i.test(row.label.trim()),
  );

  return (
    <div className="quick-ratios">
      <div className="quick-ratios-head">
        <span className="section-kicker">Key ratios</span>
        <span className="hint">TTM / latest reported · period in brackets</span>
      </div>
      <dl className="quick-ratios-grid">
        {marginRows.map((row, index) => (
          <div key={`${row.label}-${index}`} className="qr-margin-highlight">
            <dt>
              {row.label}
              {row.basis && <span className="ratio-basis"> ({row.basis})</span>}
            </dt>
            <dd>{row.value}</dd>
          </div>
        ))}
        {ordinaryRows.map((row, index) => (
          <div key={`${row.label}-${index}`}>
            <dt>
              {row.label}
              {row.basis && <span className="ratio-basis"> ({row.basis})</span>}
            </dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

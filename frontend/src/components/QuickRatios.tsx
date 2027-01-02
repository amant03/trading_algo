import { useEffect, useState } from 'react';
import type { SectorRatioCard, StockAnalysis } from '../types';
import { formatRatio, loadRatios, type RatioEssential, type RatiosSnapshot } from '../lib/ratios';
import { loadOwnership, type OwnershipSnapshot } from '../lib/shareholding';
import { deriveKeyRatios, type RsiSource } from '../lib/keyRatios';
import { useBasis } from '../lib/basisContext';
import { analysisForView } from '../lib/consolidation';
import {
  formatRatioCrore,
  formatRatioNumber,
  formatRatioPercent,
  formatRatioRupee,
  normalizeBasisText,
  normalizeEssentialRow,
  ratioMetricKey,
} from '../lib/keyRatioText';

const num = (value: number | null | undefined, digits = 2): string =>
  formatRatioNumber(value, digits);

const pct = (value: number | null | undefined): string => formatRatioPercent(value);

const signedPct = (value: number | null | undefined): string =>
  formatRatioPercent(value, { signed: true });

const money = (value: number | null | undefined): string => formatRatioRupee(value);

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
  return formatRatioCrore(crore);
}

// Finology swaps these generic rows for sector rows on banks and NBFCs:
// Enterprise Value / Cash / Debt become Advances, NII, CASA, CAR and so on.
const MONEY_LABEL =
  /market cap|enterprise value|\bcash\b|\bdebt\b|advances|operating revenue|net profit|net interest income|no\.? of shares/i;

interface Row {
  label: string;
  value: string;
  basis?: string;
}

function metricKey(label: string): string {
  return ratioMetricKey(label);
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
function finologyRows(
  live?: RatioEssential[],
  stored?: SectorRatioCard[],
  growthBasis = '1Y YoY',
): Row[] | null {
  const rows: Row[] = [];
  const seen = new Set<string>();
  const add = (label: string, value: string): void => {
    const normalized = normalizeEssentialRow(label, value, growthBasis);
    if (!normalized) return;
    const key = metricKey(normalized.label);
    if (seen.has(key)) return;
    seen.add(key);
    rows.push(normalized);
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
  if (!existing.basis) existing.basis = extra.basis;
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
  const basisView: 'consolidated' | 'standalone' =
    basis.resolution.available.length > 0
      ? basis.view
      : (analysis?.financials?.defaultView ?? 'consolidated');
  const [ratios, setRatios] = useState<RatiosSnapshot | null>(null);
  const [ownership, setOwnership] = useState<OwnershipSnapshot | null>(null);

  useEffect(() => {
    let live = true;
    setRatios(null);
    setOwnership(null);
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
  // the value used by the screen scores.
  const salesGrowthTtm = rangeTtm(/sales growth/i) ?? cardTtm('sales growth');
  const profitGrowthTtm = rangeTtm(/profit growth/i) ?? cardTtm('profit growth');
  const ttmRow = view?.derived?.byYear?.find((row) => row.year === 'TTM') ?? null;
  const ttmEps = ttmRow?.eps ?? null;
  const ratiosAsOfYear = activeRatios?.asOf?.match(/(?:19|20)\d{2}/)?.[0] ?? null;
  const finologyGrowthBasis = ratiosAsOfYear ? `FY${ratiosAsOfYear.slice(-2)} YoY` : '1Y YoY';

  const fallback: Row[] =
    ctx && scoped
      ? [
          { label: 'Market cap', basis: 'Current', value: cr(pick(snap?.marketCap, scoped.marketCap)) },
          { label: 'Enterprise value', basis: 'Latest', value: '—' },
          { label: 'No. of shares', basis: 'Latest', value: '—' },
          { label: 'P/E', basis: 'TTM', value: num(pick(snap?.pe, m?.pe)) },
          { label: 'P/B', basis: ctx.bookValueBasis, value: num(pick(snap?.pb, m?.pb)) },
          { label: 'Face value', basis: 'Latest', value: money(snap?.faceValue) },
          { label: 'Dividend yield', basis: 'TTM', value: pct(pick(snap?.dividendYield, m?.dividendYield)) },
          { label: 'Book value', basis: ctx.bookValueBasis, value: money(pick(snap?.bookValue, m?.bookValue)) },
          { label: 'Cash', basis: 'Latest FY', value: '—' },
          { label: 'Debt', basis: 'Latest FY', value: '—' },
          { label: 'Promoter holding', basis: 'Latest quarter', value: pct(promoterHolding(ownership, m?.promoterHolding, Boolean(scoped.screener))) },
          { label: 'EPS', basis: ttmEps != null ? 'TTM' : ctx.epsBasis, value: money(ttmEps ?? m?.eps) },
          {
            label: 'Sales growth',
            basis: salesGrowthTtm != null ? 'TTM' : ctx.growthBasis,
            value: signedPct(salesGrowthTtm ?? m?.revenueGrowth),
          },
          { label: 'ROE', basis: ctx.returnBasis, value: pct(pick(snap?.roe, m?.roe)) },
          { label: 'ROCE', basis: ctx.returnBasis, value: pct(pick(snap?.roce, m?.roce)) },
          {
            label: 'Profit growth',
            basis: profitGrowthTtm != null ? 'TTM' : ctx.growthBasis,
            value: signedPct(profitGrowthTtm ?? m?.earningsGrowth),
          },
        ]
      : [];

  const storedFino = scoped?.financials?.finology?.view === basisView ? scoped.financials.finology : null;
  const finologyRowsLive = activeRatios
    ? finologyRows(activeRatios.essentials, storedFino?.essentials, finologyGrowthBasis)
    : null;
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
  offer('Face value', money(snap?.faceValue));
  offer('Dividend yield', pct(pick(m?.dividendYield, snap?.dividendYield)), 'TTM');
  offer('Book value', money(pick(m?.bookValue, snap?.bookValue)), ctx?.bookValueBasis);
  if (ttmEps != null && selectedAnalysis) offer('EPS', money(ttmEps), 'TTM');
  if (selectedAnalysis) {
    offer('Sales growth', signedPct(m?.revenueGrowth ?? salesGrowthTtm), salesGrowthTtm != null ? 'TTM' : ctx?.growthBasis);
    offer('Profit growth', signedPct(m?.earningsGrowth ?? profitGrowthTtm), profitGrowthTtm != null ? 'TTM' : ctx?.growthBasis);
  }
  offer('ROE', pct(pick(m?.roe, snap?.roe)), 'TTM');
  offer('ROCE', pct(pick(m?.roce, snap?.roce)), 'TTM');
  if (ctx?.debtToEquity != null) offer('Debt to equity', num(ctx.debtToEquity), ctx.debtToEquityBasis);

  // Finology Company Essentials can trail the latest filed quarter (CGCL
  // showed 59.92% there while the Dec shareholding pattern reported 51.42%).
  // Once the authoritative shareholding pattern is available, keep the row on
  // the same figure as the ownership panel; a nil bucket hides the row.
  const effectivePromoter = promoterHolding(ownership, m?.promoterHolding, Boolean(scoped?.screener));
  const authoritativePromoter = Boolean((ownership && ownership.rows.length) || scoped?.screener);
  if (authoritativePromoter && effectivePromoter != null) offer('Promoter holding', pct(effectivePromoter), 'Latest quarter');

  const rows = baseRows.map((row) => {
    const override = overrides[metricKey(row.label)];
    if (!override) return row;
    return { ...row, value: override.value, ...(override.basis ? { basis: override.basis } : {}) };
  });
  if (selectedAnalysis && !rows.some((row) => metricKey(row.label) === 'sales growth')) {
    rows.push({
      label: 'Sales growth',
      basis: salesGrowthTtm != null ? 'TTM' : ctx?.growthBasis,
      value: signedPct(m?.revenueGrowth ?? salesGrowthTtm),
    });
  }
  if (selectedAnalysis && !rows.some((row) => metricKey(row.label) === 'profit growth')) {
    rows.push({
      label: 'Profit growth',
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
      rows.push({ label: 'Promoter holding', basis: 'Latest quarter', value: pct(effectivePromoter) });
    }
  }

  if (ctx) {
    const extras: Row[] = [
      { label: 'EPS growth', basis: ctx.epsGrowthBasis, value: signedPct(ctx.epsGrowth) },
      { label: 'Graham number', basis: ctx.grahamBasis, value: money(ctx.grahamNumber) },
      { label: 'Debt to equity', basis: ctx.debtToEquityBasis, value: num(ctx.debtToEquity) },
      { label: 'RSI', basis: ctx.rsiBasis, value: num(ctx.rsi14) },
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
      label: 'Gross profit margin',
      basis: grossMargin != null ? 'Latest reported' : undefined,
      value: pct(grossMargin),
    },
    {
      label: 'Net profit margin',
      basis: netMargin != null ? 'Latest reported' : undefined,
      value: pct(netMargin),
    },
  ];
  const normalizedRows = rows.map((row) => ({
    ...row,
    basis: normalizeBasisText(row.basis),
  }));
  const peRow =
    normalizedRows.find((row) => metricKey(row.label) === 'p e') ?? {
      label: 'P/E',
      basis: 'TTM',
      value: num(pick(m?.pe, snap?.pe)),
    };
  const finoEpsGrowth =
    finiteOrNull(activeRatios?.cards.find((card) => /eps\s*growth/i.test(card.label))?.value) ??
    finiteOrNull(storedFino?.ratios?.find((card) => /eps\s*growth/i.test(card.label))?.value);
  const epsGrowth1 = ctx?.epsGrowth1y ?? finoEpsGrowth;
  const epsGrowth3 = ctx?.epsGrowth3y ?? null;
  const epsGrowth5 = ctx?.epsGrowth5y ?? null;
  const ordinaryRows = normalizedRows.filter((row) => {
    const key = metricKey(row.label);
    return (
      !/^(gross|net)\s+profit\s+margin$/i.test(row.label.trim()) &&
      key !== 'p e' &&
      key !== 'eps growth'
    );
  });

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
        <div className="qr-margin-highlight qr-eps-growth">
          <dt>
            EPS Growth
            <span className="ratio-basis"> (1 / 3 / 5 yrs)</span>
          </dt>
          <dd className="qr-eps-growth-values">
            <span><em>1Y</em> {signedPct(epsGrowth1)}</span>
            <span><em>3Y</em> {signedPct(epsGrowth3)}</span>
            <span><em>5Y</em> {signedPct(epsGrowth5)}</span>
          </dd>
        </div>
        <div className="qr-pe-tile">
          <dt>
            {peRow.label}
            {peRow.basis && <span className="ratio-basis"> ({peRow.basis})</span>}
          </dt>
          <dd>{peRow.value}</dd>
        </div>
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

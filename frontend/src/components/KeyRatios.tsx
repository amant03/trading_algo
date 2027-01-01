import { useEffect, useState } from 'react';
import type { RatioUnit, SectorRatioCard, StockAnalysis } from '../types';
import { fmtCompact } from '../format';
import InfoTip from './InfoTip';
import { deriveKeyRatios, type KeyRatioContext, type RsiSource } from '../lib/keyRatios';
import { withRatioDirection } from '../lib/ratioDirection';
import { loadRatios, type RatiosSnapshot } from '../lib/ratios';
import { useBasis } from '../lib/basisContext';
import { analysisForView } from '../lib/consolidation';
import { loadRevenueGeography, type RevenueGeographyEntry } from '../lib/revenueGeography';

interface Tile {
  key: string;
  k: string;
  v: string;
  basis?: string;
  sub?: string;
  info?: string;
}

const RATIO_INFO: Record<string, string> = {
  'p/e': 'Price divided by earnings per share. It shows how many rupees the market pays for one rupee of annual profit. Compare with the stock’s own history and its industry; a low P/E can mean cheap or a business in trouble.',
  'p/b': 'Price divided by book value per share. Most useful for banks and asset-heavy businesses. A high P/B can reflect high returns on equity rather than simple expensiveness.',
  'p/s': 'Market capitalisation divided by annual sales. Useful when profits are volatile or negative. It ignores debt and margins, so read it with EV/EBITDA and the margin trend.',
  peg: 'P/E divided by expected earnings growth. A PEG near or below 1 is often treated as cheap relative to growth, but the result is only as good as the growth estimate.',
  'div yld': 'Annual dividend per share divided by the share price. It is a cash return, not a promise that the dividend will stay the same.',
  'mkt cap': 'Share price multiplied by shares outstanding. It is the market’s current price for the whole company.',
  roe: 'Net profit divided by shareholders’ equity. It shows how much profit the business generates on the money owners have left in it.',
  roce: 'Operating profit divided by capital employed (equity + debt). It shows how efficiently the business uses all long-term capital, before financing choices.',
  roa: 'Net profit divided by total assets. It shows how much profit the business generates from its asset base.',
  growth: 'The change in earnings over the period shown. A single year can be noisy; look at the multi-year trend.',
  'rev gth': 'The change in revenue over the period shown. Revenue growth without margin expansion may not reach profit.',
  'net mar': 'Net profit divided by sales. It is what the business keeps after every cost, including interest and tax.',
  'op mar': 'Operating profit divided by sales. It shows the profitability of the core business before interest and tax.',
  'gross mar': 'Gross profit divided by sales. It shows the direct cost of producing the goods or services sold.',
  'd/e': 'Total debt divided by shareholders’ equity. Higher leverage magnifies both returns and risk.',
  'debt to equity': 'Total debt divided by shareholders’ equity. Higher leverage magnifies both returns and risk.',
  'cur ratio': 'Current assets divided by current liabilities. It is a short-term liquidity check; a very high number can also mean idle cash or inventory.',
  'qk ratio': 'Current assets excluding inventory, divided by current liabilities. A stricter liquidity check than the current ratio.',
  eps: 'Net profit divided by shares outstanding. It is the profit attributable to each share.',
  'eps growth': 'The change in earnings per share between the two latest annual filings when statements are available. Otherwise it uses the available earnings-growth feed, labelled accordingly.',
  'graham number': 'Benjamin Graham’s defensive value estimate: square root of 22.5 × EPS × book value per share. A price below the Graham number is treated as a margin of safety by value screens.',
  rsi: 'Relative Strength Index over 14 daily bars. Above 70 is overbought, below 30 is oversold, and 30–70 is the neutral zone.',
  'bv/sh': 'Shareholders’ equity divided by shares outstanding. It is the accounting book value of one share.',
  beta: 'How much the stock has moved relative to the market. A beta above 1 means it has tended to move more than the index.',
  'gross npa': 'Gross non-performing assets as a share of gross advances. Lower is better for a bank.',
  'net npa': 'Net non-performing assets after provisions, as a share of net advances. Lower is better for a bank.',
  'sales growth': 'The change in net sales over the period shown. Look at the trend, not one year.',
  'profit growth': 'The change in net profit over the period shown. Compare it with sales growth to see whether margins are helping.',
  'debt/equity': 'Total debt divided by shareholders’ equity. Higher leverage magnifies both returns and risk.',
  'interest cover ratio': 'Operating profit divided by interest expense. It shows how easily the company can service its debt.',
  'price to cash flow': 'Market capitalisation divided by operating cash flow. It is an alternative valuation check when accounting earnings are noisy.',
  'cfo pat 5 yr avg': 'Average operating cash flow divided by net profit over five years. A ratio near or above 1 means profits are being converted into cash.',
};

const infoFor = (label: string): string | undefined => {
  const key = label
    .toLowerCase()
    .replace(/%/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const base = RATIO_INFO[key] ?? RATIO_INFO[key.replace(/\s+/g, '')]
    ?? `${label.replace(/\s+/g, ' ').trim()} as reported by the company. Compare it with the company's own history and same-industry peers.`;
  return withRatioDirection(base, label);
};

const cr2 = (v: number | null | undefined): string => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(2));
const cr1 = (v: number | null | undefined): string => (v == null || !Number.isFinite(v) ? '—' : v.toFixed(1));
const pctVal = (v: number | null | undefined, digits = 1): string =>
  v == null || !Number.isFinite(v) ? '—' : `${v.toFixed(digits)}%`;
const signedPct = (v: number | null | undefined, digits = 1): string =>
  v == null || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(digits)}%`;
const money = (v: number | null | undefined): string =>
  v == null || !Number.isFinite(v)
    ? '—'
    : `₹${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function fmtUnit(v: number | null | undefined, unit: RatioUnit): string {
  if (v == null || !Number.isFinite(v)) return '—';
  if (unit === 'pct') return `${cr1(v)}%`;
  if (unit === 'days') return `${Math.round(v)} d`;
  if (unit === 'x') return cr2(v);
  if (unit === 'rs') return cr2(v);
  if (unit === 'cr') return `${v.toLocaleString('en-IN')} Cr`;
  return cr2(v);
}

function n(a: number | null | undefined, b?: number | null): number | null {
  if (a != null && Number.isFinite(a)) return a;
  if (b != null && Number.isFinite(b)) return b;
  return null;
}

function periods(c: SectorRatioCard, ttm?: number | null): string | undefined {
  const bits: string[] = [];
  if (ttm != null) bits.push(`TTM ${fmtUnit(ttm, c.unit)}`);
  if (c.y1 != null) bits.push(`1Y ${fmtUnit(c.y1, c.unit)}`);
  if (c.y3 != null) bits.push(`3Y ${fmtUnit(c.y3, c.unit)}`);
  if (c.y5 != null) bits.push(`5Y ${fmtUnit(c.y5, c.unit)}`);
  return bits.length > 1 ? bits.join(' · ') : undefined;
}

function tileKey(label: string): string {
  const key = label
    .toLowerCase()
    .replace(/%/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (key === 'debt equity' || key === 'd e') return 'debt to equity';
  return key;
}

function skipSectorLabel(label: string): boolean {
  const k = tileKey(label);
  return (
    k === 'peg' ||
    k === 'peg ratio' ||
    k === 'p e' ||
    k === 'p b' ||
    k === 'p s' ||
    k === 'debt to equity' ||
    k === 'eps growth' ||
    k === 'graham number' ||
    k === 'rsi'
  );
}

function sectorBasis(label: string): string | undefined {
  const k = tileKey(label);
  if (/(sales|profit|income) growth|revenue growth|earnings growth/.test(k)) return '1Y CAGR';
  if (/^(roe|roce|roa|net margin|operating margin|opm|npm)\b/.test(k)) return 'Latest FY';
  if (/interest cover|price to cash flow/.test(k)) return 'Latest FY';
  if (/cfo pat/.test(k)) return '5Y avg';
  return undefined;
}

function fallbackTiles(analysis: StockAnalysis, ctx: KeyRatioContext, basisView: 'consolidated' | 'standalone'): Tile[] {
  const m = analysis.metrics;
  const view = analysis.financials?.views[basisView] ?? analysis.financials?.views[analysis.financials.defaultView];
  const d = view?.derived;
  const ranges = view?.ranges ?? [];
  const ttmOf = (pattern: RegExp): number | null => ranges.find((range) => pattern.test(range.label))?.ttm ?? null;
  const profitGrowthTtm = ttmOf(/profit growth/i);
  const salesGrowthTtm = ttmOf(/sales growth/i);
  return [
    { key: 'roe', k: 'ROE', v: pctVal(n(m.roe, d?.roe)), basis: ctx.returnBasis },
    { key: 'roce', k: 'ROCE', v: pctVal(n(m.roce, d?.roce)), basis: ctx.returnBasis },
    { key: 'roa', k: 'ROA', v: pctVal(n(m.roa, d?.roa)), basis: ctx.statementBasis },
    {
      key: 'profit growth',
      k: 'Profit Growth',
      v: signedPct(profitGrowthTtm ?? n(m.earningsGrowth, d?.earningsGrowth)),
      basis: profitGrowthTtm != null ? 'TTM' : ctx.growthBasis,
    },
    {
      key: 'sales growth',
      k: 'Sales Growth',
      v: signedPct(salesGrowthTtm ?? n(m.revenueGrowth, d?.revenueGrowth)),
      basis: salesGrowthTtm != null ? 'TTM' : ctx.growthBasis,
    },
    { key: 'net mar', k: 'Net Mar', v: pctVal(n(m.netMargin, d?.netMargin)), basis: ctx.statementBasis },
    { key: 'op mar', k: 'Op Mar', v: pctVal(n(m.operatingMargin, d?.operatingMargin)), basis: ctx.statementBasis },
    { key: 'gross mar', k: 'Gross Mar', v: pctVal(m.grossMargin), basis: ctx.statementBasis },
    { key: 'cur ratio', k: 'Cur Ratio', v: cr2(n(m.currentRatio, d?.currentRatio)), basis: ctx.debtToEquityBasis },
    { key: 'qk ratio', k: 'Qk Ratio', v: cr2(n(m.quickRatio, d?.quickRatio)), basis: ctx.debtToEquityBasis },
    { key: 'eps', k: 'EPS', v: cr2(n(m.eps, d?.eps)), basis: ctx.epsBasis },
    { key: 'bv/sh', k: 'BV/Sh', v: cr2(m.bookValue), basis: ctx.bookValueBasis },
    { key: 'beta', k: 'Beta', v: cr2(m.beta), basis: '5Y monthly' },
  ];
}

type FinoCard = SectorRatioCard & { ttm?: number | null; noTtm?: boolean };

export default function KeyRatios({ analysis, tech }: { analysis: StockAnalysis; tech?: RsiSource | null }) {
  const basis = useBasis();
  const basisView: 'consolidated' | 'standalone' =
    basis.resolution.available.length > 0
      ? basis.view
      : (analysis.financials?.defaultView ?? 'consolidated');
  const scoped = analysisForView(analysis, basisView) ?? analysis;
  const m = scoped.metrics;
  const view = scoped.financials?.views[basisView] ?? scoped.financials?.views[scoped.financials?.defaultView ?? 'consolidated'];
  const d = view?.derived;
  const kind = scoped.financials?.sectorKind ?? 'generic';
  const ctx = deriveKeyRatios(scoped, tech, basisView);
  const basisLabel = basisView === 'consolidated' ? 'Consolidated' : 'Standalone';
  const [liveRatios, setLiveRatios] = useState<RatiosSnapshot | null>(null);
  const [revenueGeo, setRevenueGeo] = useState<RevenueGeographyEntry | null>(null);
  useEffect(() => {
    let alive = true;
    loadRatios(analysis.symbol, basisView)
      .then((snapshot) => {
        if (alive) setLiveRatios(snapshot);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [analysis.symbol, basisView]);
  useEffect(() => {
    let alive = true;
    loadRevenueGeography(analysis.symbol)
      .then((entry) => {
        if (alive) setRevenueGeo(entry);
      })
      .catch(() => {
        if (alive) setRevenueGeo(null);
      });
    return () => {
      alive = false;
    };
  }, [analysis.symbol]);

  // Finology is only used when it is on the SAME statement view as the page.
  const liveMatches = !liveRatios?.view || liveRatios.view === basisView;
  const live = liveMatches ? liveRatios : null;
  const fino = scoped.financials?.finology?.view === basisView ? scoped.financials.finology : null;
  const finoRatios: FinoCard[] = live?.cards?.length
    ? live.cards.map((card) => ({
        key: tileKey(card.label),
        label: card.label,
        value: card.value,
        unit: card.unit,
        y1: card.y1,
        y3: card.y3,
        y5: card.y5,
        ttm: card.noTtm ? null : (card.ttm ?? null),
        noTtm: card.noTtm,
      }))
    : (fino?.ratios ?? []);
  const essential = (pattern: RegExp): string | null => {
    const row = live?.essentials?.find((item) => pattern.test(tileKey(item.label)));
    const value = row?.value?.trim();
    if (!value || value === '-' || value === '—') return null;
    if (!/yield/.test(pattern.source) && /^[+-]?0(?:\.0+)?%?$/.test(value.replace(/,/g, ''))) return null;
    return value;
  };
  const cardValue = (label: string): number | null => {
    const k = tileKey(label);
    const hit = finoRatios.find((r) => tileKey(r.label) === k || r.key === k);
    return hit?.value ?? null;
  };
  const ranges = view?.ranges ?? [];
  const ttmOf = (pattern: RegExp): number | null => ranges.find((range) => pattern.test(range.label))?.ttm ?? null;
  const ttmForRatio = (label: string): number | null => {
    const k = tileKey(label);
    if (/\broe\b/.test(k)) return null;
    if (/\broce\b/.test(k)) return null;
    if (/sales growth/.test(k)) return ttmOf(/sales growth/i);
    if (/profit growth/.test(k)) return ttmOf(/profit growth/i);
    return null;
  };

  const pegCard = finoRatios.find((r) => tileKey(r.label) === 'peg' || tileKey(r.label) === 'peg ratio');
  const largeCap = /market cap/.test(tileKey(essential(/market cap/) ?? ''));
  const peEssential = essential(/^p e$|^pe$|price to earning/);
  const pbEssential = essential(/^p b$|price to book/);
  const divEssential = essential(/div yield|dividend yield/);
  const peg = n(m.peg, d?.peg ?? fino?.peg ?? pegCard?.value ?? null);
  const debtToEquityFino = n(cardValue('Debt/Equity'), null);
  const core: Tile[] = [
    { key: 'p/e', k: 'P/E', v: m.pe != null ? cr1(m.pe) : peEssential ?? cr1(m.pe), basis: m.pe != null ? 'TTM' : peEssential ? basisLabel : 'TTM' },
    { key: 'p/b', k: 'P/B', v: m.pb != null ? cr1(m.pb) : pbEssential ?? cr1(m.pb), basis: m.pb != null ? ctx.bookValueBasis : pbEssential ? basisLabel : ctx.bookValueBasis },
    { key: 'p/s', k: 'P/S', v: cr2(m.ps), basis: 'TTM' },
    { key: 'peg', k: 'PEG', v: cr2(peg), basis: m.peg != null ? 'TTM P/E / growth' : pegCard ? basisLabel : 'TTM P/E / growth' },
    { key: 'div yld', k: 'Div Yld', v: m.dividendYield != null ? pctVal(m.dividendYield, 2) : divEssential ?? pctVal(m.dividendYield, 2), basis: m.dividendYield != null ? 'TTM' : divEssential ? basisLabel : 'TTM' },
    { key: 'mkt cap', k: 'Mkt Cap', v: analysis.marketCap ? fmtCompact(analysis.marketCap) : (largeCap ? essential(/market cap/) ?? '—' : '—'), basis: 'Current' },
    {
      key: 'rev india',
      k: 'Revenue - India',
      v: pctVal(revenueGeo?.indiaPct, 1),
      basis: revenueGeo?.indiaPct != null ? (revenueGeo.period ?? 'Latest') : 'Not disclosed',
      info: 'Share of revenue earned in India from the latest geographic segment disclosure (Ind AS 108). Missing where the company does not disclose an India split.',
    },
    {
      key: 'rev outside',
      k: 'Revenue - Outside India',
      v: pctVal(revenueGeo?.outsidePct, 1),
      basis: revenueGeo?.outsidePct != null ? (revenueGeo.period ?? 'Latest') : 'Not disclosed',
      info: 'Share of revenue earned outside India from the latest geographic segment disclosure (Ind AS 108). Missing where the company does not disclose an India split.',
    },
    { key: 'eps growth', k: 'EPS Growth', v: signedPct(ctx.epsGrowth), basis: ctx.epsGrowthBasis },
    { key: 'graham number', k: 'Graham Number', v: money(ctx.grahamNumber), basis: ctx.grahamBasis },
    {
      key: 'debt to equity',
      k: 'Debt to Equity',
      v: cr2(n(ctx.debtToEquity, debtToEquityFino)),
      basis: ctx.debtToEquity != null ? ctx.debtToEquityBasis : debtToEquityFino != null ? basisLabel : ctx.debtToEquityBasis,
    },
    { key: 'rsi', k: 'RSI', v: cr1(ctx.rsi14), basis: ctx.rsiBasis },
  ];

  const canonicalFor = (label: string): number | null => {
    const k = tileKey(label);
    if (/sales growth|revenue growth/.test(k)) return m.revenueGrowth;
    if (/profit growth|earnings growth/.test(k)) return m.earningsGrowth;
    if (/^(?:roe\b|return on equity)/.test(k)) return m.roe;
    if (/^(?:roce\b|return on capital)/.test(k)) return m.roce;
    if (/^(?:roa\b|return on assets)/.test(k)) return m.roa;
    if (/(?:net margin|^npm\b|pat margin)/.test(k)) return m.netMargin;
    if (/(?:operating margin|^opm\b)/.test(k)) return m.operatingMargin;
    if (/^(?:eps\b|earnings per share)/.test(k)) return m.eps;
    if (/book value/.test(k)) return m.bookValue;
    if (/dividend yield|div yield/.test(k)) return m.dividendYield;
    if (/debt.*equity|debt equity/.test(k)) return ctx.debtToEquity;
    if (/interest cover/.test(k)) return d?.interestCoverage ?? null;
    if (/current ratio/.test(k)) return m.currentRatio;
    if (/quick ratio/.test(k)) return m.quickRatio;
    return null;
  };
  const sector: Tile[] = (finoRatios.length
    ? finoRatios
        .filter((r) => !skipSectorLabel(r.label))
        .map((r) => {
          const ttm = r.noTtm ? null : (r.ttm ?? ttmForRatio(r.label));
          const canonical = canonicalFor(r.label);
          const value = canonical ?? r.value ?? ttm;
          return {
            key: tileKey(r.label),
            k: r.label.replace(/\s+/g, ' ').trim(),
            v: fmtUnit(value, r.unit),
            basis: canonical != null ? (ttmForRatio(r.label) != null ? 'TTM' : 'Latest') : r.value != null ? basisLabel : ttm != null ? 'TTM' : sectorBasis(r.label),
            sub: periods(r, ttm),
          };
        })
    : fallbackTiles(scoped, ctx, basisView)
  ).filter((tile) => !core.some((item) => item.key === tile.key));

  const extras: Tile[] = [];
  if (kind === 'bank' || kind === 'nbfc') {
    const b = scoped.financials?.bank ?? fino?.bank;
    if (b?.grossNpa != null && !sector.some((t) => /gross npa/i.test(t.k))) {
      extras.push({ key: 'gross npa', k: 'Gross NPA', v: `${cr2(b.grossNpa)}%`, basis: 'Latest quarter' });
    }
    if (b?.netNpa != null && !sector.some((t) => /net npa/i.test(t.k))) {
      extras.push({ key: 'net npa', k: 'Net NPA', v: `${cr2(b.netNpa)}%`, basis: 'Latest quarter' });
    }
  }

  const tiles = [...core, ...extras, ...sector];

  return (
    <div className="ratio-grid ratio-grid-key" style={{ marginBottom: 14 }}>
      {tiles.map((t) => (
        <div className="ratio" key={t.key}>
          <div className="k">
            <span>{t.k}</span>
            {t.basis && <span className="ratio-basis">({t.basis})</span>}
            {(t.info ?? infoFor(t.k)) && <InfoTip text={(t.info ?? infoFor(t.k))!} />}
          </div>
          <div className="v">{t.v}</div>
          {t.sub && <div className="sub">{t.sub}</div>}
        </div>
      ))}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation, useNavigationType, useParams, useSearchParams } from 'react-router-dom';
import { fetchWithTimeout, get } from '../api';
import { useLive, refreshSymbols, fetchRelayNews, ensureFundamentals, ensureSymbolAnalysis, reloadFundamentals, CAP_LABEL } from '../ws';
import { fmt, fmtPct, fmtMoney, fmtSessionStamp, cls, decodeEntities } from '../format';
import LivePrice from '../components/LivePrice';
import { useToast } from '../components/Toasts';
import { DirectionBadge, GradeBadge } from '../components/Badge';
import AdvChart, { ADV_RANGES, type AdvRangeId } from '../components/charts/AdvChart';
import { STRAT_LABEL } from '../components/SignalFeed';
import CompetitionPanel from '../components/CompetitionPanel';
import ManagementRisk from '../components/ManagementRisk';
import FundamentalsFinancials from '../components/FundamentalsFinancials';
import KeyRatios from '../components/KeyRatios';
import AIAnalyst from '../components/AIAnalyst';
import DependenciesPanel from '../components/DependenciesPanel';
import ConcallPanel from '../components/ConcallPanel';
import StockInsights from '../components/StockInsights';
import OverviewScores from '../components/OverviewScores';
import ModelChecksTop from '../components/ModelChecksTop';
import PatternPlan from '../components/PatternPlan';
import OwnershipPanel from '../components/OwnershipPanel';
import CompanyBrief from '../components/CompanyBrief';
import CompanyNewsCard from '../components/CompanyNewsCard';
import NotablePriceMovement from '../components/NotablePriceMovement';
import KeyIssues from '../components/KeyIssues';
import NamedDeals from '../components/NamedDeals';
import DocumentsPanel from '../components/DocumentsPanel';
import QuickRatios from '../components/QuickRatios';
import RatioCharts from '../components/RatioCharts';
import FundamentalCharts from '../components/FundamentalCharts';
import CommodityLinkagePanel from '../components/CommodityLinkagePanel';
import ExpenseBreakupPanel from '../components/ExpenseBreakupPanel';
import MarginSharePricePanel from '../components/MarginSharePricePanel';
import RevenueByCountryPanel from '../components/RevenueByCountryPanel';
import { useMediaQuery } from '../lib/useMediaQuery';
import StockStickyBar, { type StockStickyNavItem } from '../components/StockStickyBar';
import PeerSnapshot from '../components/PeerSnapshot';
import RatingGauge from '../components/RatingGauge';
import InfoTip from '../components/InfoTip';
import { techInfoFor } from '../lib/techInfo';
import { analystRating, technicalRating } from '../lib/ratings';
import { filterRelevantNews, mergeNewsFeeds } from '../lib/newsRelevance';
import { loadOwnership, type OwnershipSnapshot } from '../lib/shareholding';
import { reconcileAnalysisHoldings } from '../lib/holdingsReconcile';
import OverviewFinance, { RevenueToProfitPanel } from '../components/OverviewFinance';
import BasisToggle from '../components/BasisToggle';
import { BasisProvider, useBasis } from '../lib/basisContext';
import { analysisForView } from '../lib/consolidation';
import FinancialStatementsPanel from '../components/FinancialStatementsPanel';
import FillFundaStrip from '../components/FillFundaStrip';
import SectorNews from '../components/SectorNews';
import {
  sma,
  rsi,
  macd,
  bollinger,
  atr,
  stochastic,
  supertrend,
  vwap,
  rsiBias,
  macdBias,
  trendBias,
} from '../indicators';
import { computeTech, type TechComputation } from '../ai';
import { usePageMeta } from '../seo';
import type {
  Instrument,
  Snapshot,
  Signal,
  NewsArticle,
  StockAnalysis,
  ScreenResult,
  HistoryRow,
  MgmtAnalysis,
  PeerInfo,
} from '../types';

type DetailTab = 'fundamentals' | 'dependencies' | 'technical' | 'news' | 'concalls' | 'ai';
type Tab = 'insights' | 'overview' | 'explore' | DetailTab;

function plain(value: string | null | undefined): string {
  if (!value) return '';
  return decodeEntities(value)
    .replace(/[—–]/g, '-')
    .replace(/[·•]/g, ' - ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/₹/g, 'Rs ')
    .replace(/\s+/g, ' ')
    .trim();
}

const DETAIL_TABS: { id: DetailTab; label: string }[] = [
  { id: 'fundamentals', label: 'Fundamentals' },
  { id: 'technical', label: 'Technical' },
  { id: 'news', label: 'News' },
  { id: 'dependencies', label: 'Supply chain' },
  { id: 'concalls', label: 'Earnings calls' },
  { id: 'ai', label: 'Analyst Q&A' },
];

const RATING_COLOR: Record<string, string> = {
  'Strong Buy': 'var(--up)',
  Buy: 'var(--up)',
  Hold: 'var(--amber)',
  Sell: 'var(--down)',
  'Strong Sell': 'var(--down)',
};

/** Primary views in CONTEXT.md vocabulary; Overview leads. */
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'insights', label: 'Stock insights' },
  { id: 'explore', label: 'Analysis detail' },
];

/** In-page navigation inside the Overview tab (also shown in the sticky bar). */
const OVERVIEW_SECTIONS: StockStickyNavItem[] = [
  { id: 'overview-price-history', label: 'Price history' },
  { id: 'overview-key-ratios', label: 'Key ratios' },
  { id: 'overview-notable-movement', label: 'Notable movement' },
  { id: 'overview-about', label: 'About' },
  { id: 'overview-company-news', label: 'Company news' },
  { id: 'overview-financial-statements', label: 'Financial statements' },
  { id: 'overview-financial-ratios', label: 'Financial ratios' },
  { id: 'overview-valuation', label: 'Valuation' },
  { id: 'overview-peers', label: 'Peers' },
  { id: 'overview-ownership', label: 'Ownership' },
];

/** Home-page indices open the stock chart route. They have a price history
 *  and no company statements, so the page is the chart plus technicals. */
const INDEX_PAGE: Record<string, { name: string; exchange: 'NSE' | 'BSE' }> = {
  NIFTY: { name: 'NIFTY 50', exchange: 'NSE' },
  NIFTY50: { name: 'NIFTY 50', exchange: 'NSE' },
  SENSEX: { name: 'SENSEX', exchange: 'BSE' },
  BANKNIFTY: { name: 'BANK NIFTY', exchange: 'NSE' },
  NIFTYIT: { name: 'NIFTY IT', exchange: 'NSE' },
  NIFTYMIDCAP: { name: 'NIFTY MIDCAP 50', exchange: 'NSE' },
};

const signalsCache = new Map<string, Signal[]>();
const signalsInflight = new Map<string, Promise<Signal[]>>();

/** One symbol file (~tens of KB). Never the full signals.json - parsing that
 *  11MB document on the main thread is what was crashing the tab. */
async function loadSignalsFromJson(symbol: string): Promise<Signal[]> {
  const key = symbol.trim().toUpperCase();
  if (!key) return [];
  const hit = signalsCache.get(key);
  if (hit) return hit;
  const pending = signalsInflight.get(key);
  if (pending) return pending;
  const task = (async () => {
    const file = `${encodeURIComponent(key)}.json`;
    try {
      const res = await fetchWithTimeout(`/sig/${file}`, {}, 8000);
      if (!res.ok) return [];
      const ct = res.headers.get('content-type') ?? '';
      if (ct.includes('text/html')) return [];
      const json = (await res.json()) as { signals?: Signal[] };
      const rows = Array.isArray(json?.signals) ? json.signals : [];
      signalsCache.set(key, rows);
      return rows;
    } catch {
      return [];
    }
  })().finally(() => {
    signalsInflight.delete(key);
  });
  signalsInflight.set(key, task);
  return task;
}

function VerdictBar({ mid, low, high, price }: { mid: number | null; low: number | null; high: number | null; price: number }) {
  // The engine nulls the band when no usable estimator exists - say so rather
  // than inventing a range from the current price (issues.md C5).
  if (mid == null || low == null || high == null) {
    return (
      <div style={{ margin: '10px 0 2px' }}>
        <div className="empty" style={{ padding: '10px 12px', fontSize: 12 }}>
          Fair-value range unavailable - no usable estimator for this name. It is not estimated from the
          current price, so there is nothing honest to plot here.
        </div>
      </div>
    );
  }
  const lo = Math.min(low, high, mid, price) - 1;
  const hi = Math.max(low, high, mid, price) + 1;
  const pos = (v: number) => `${(((v - lo) / (hi - lo)) * 100).toFixed(1)}%`;
  return (
    <div style={{ margin: '10px 0 2px' }}>
      <div style={{ position: 'relative', height: 8, borderRadius: 4, background: 'var(--panel3)' }}>
        <div
          style={{ position: 'absolute', left: pos(low), width: `calc(${pos(high)} - ${pos(low)})`, top: 0, bottom: 0, borderRadius: 4, background: 'color-mix(in srgb, var(--accent) 18%, transparent)' }}
          title={`Fair range ${fmt(low)} - ${fmt(high)}`}
        />
        <div style={{ position: 'absolute', left: pos(low), top: -2, height: 12, width: 2, background: 'var(--text)', opacity: 0.55 }} title={`Fair low ${fmt(low)}`} />
        <div style={{ position: 'absolute', left: pos(high), top: -2, height: 12, width: 2, background: 'var(--text)', opacity: 0.55 }} title={`Fair high ${fmt(high)}`} />
        <div
          style={{ position: 'absolute', left: `calc(${pos(price)} - 5px)`, top: -4, width: 10, height: 10, borderRadius: 10, background: 'var(--panel)', border: '2px solid var(--text)' }}
          title={`Current ${fmt(price)}`}
        />
        <div style={{ position: 'absolute', left: pos(mid), top: -4, height: 16, width: 2, background: 'var(--accent)' }} title={`Fair mid ${fmt(mid)}`} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginTop: 4, color: 'var(--dim)' }}>
        <span>Fair low {fmt(low)}</span>
        <span>Fair mid {fmt(mid)}</span>
        <span>Fair high {fmt(high)}</span>
      </div>
    </div>
  );
}

function ScreenBox({ title, result }: { title: string; result?: ScreenResult }) {
  if (!result)
    return (
      <div className="panel" style={{ padding: 12 }}>
        <div className="dim" style={{ fontSize: 11, letterSpacing: '0.1em' }}>{title}</div>
        <div className="empty" style={{ marginTop: 8 }}>No data yet.</div>
      </div>
    );
  return (
    <div className="panel" style={{ padding: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span className="muted" style={{ fontSize: 12, fontWeight: 600 }}>{title}</span>
        <GradeBadge grade={result.grade} />
      </div>
      <div className="muted" style={{ fontSize: 12, lineHeight: 1.5 }}>{result.thesis}</div>
      {result.flags.length > 0 && (
        <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
          {result.flags.map((f, i) => (
            <span key={i} className="rel-chip" style={{ fontSize: 10.5 }}>{f}</span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Verdict gauge + key ratios for the selected statement basis. */
function BasisVerdictPanel({
  analysis,
  tech,
  instrument,
  symbol,
}: {
  analysis: StockAnalysis;
  tech: TechComputation | null;
  instrument: Instrument | undefined;
  symbol: string;
}) {
  const { view } = useBasis();
  const scoped = analysisForView(analysis, view) ?? analysis;
  const verdict = scoped.verdict;
  return (
    <div className="panel">
      <div className="panel-title">
        <h3>Fundamentals &amp; fair value</h3>
        <span className="hint">
          Reported fundamentals + market data - rule-based ratings, not advice
        </span>
      </div>
      <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <svg width="150" height="150" className="gauge" style={{ width: 150, height: 150 }}>
          <circle className="ring-bg" cx="75" cy="75" r="62" fill="none" strokeWidth="12" />
          <circle
            className="ring-fg"
            cx="75" cy="75" r="62" fill="none" strokeWidth="12"
            style={{ stroke: (verdict?.score ?? 0) >= 60 ? 'var(--up)' : (verdict?.score ?? 0) >= 40 ? 'var(--amber)' : 'var(--down)' }}
            strokeDasharray={`${2 * Math.PI * 62}`}
            strokeDashoffset={`${2 * Math.PI * 62 * (1 - Math.min(100, verdict?.score ?? 0) / 100)}`}
          />
          <text x="75" y="86" textAnchor="middle" fill="var(--text)" style={{ font: "600 34px 'IBM Plex Mono', monospace", letterSpacing: -1 }}>
            {verdict?.score}
          </text>
          <text x="75" y="104" textAnchor="middle" fill="var(--dim)" style={{ font: "600 11px Archivo, sans-serif" }}>
            {verdict?.grade ?? '-'}
          </text>
        </svg>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <span className="dim" style={{ fontSize: 12 }}>Fundamental model</span>
            <span className="mono" style={{ fontSize: 13, fontWeight: 700, color: RATING_COLOR[verdict?.rating ?? 'Hold'] }}>{verdict?.rating}</span>
            <GradeBadge grade={verdict?.grade ?? 'C'} />
          </div>
          <div className="muted" style={{ fontSize: 12, lineHeight: 1.55, marginBottom: 4 }}>{plain(verdict?.summary)}</div>
          {verdict?.targetMean != null && (
            <div className="dim" style={{ fontSize: 11, marginBottom: 2 }}>
              Street target {fmt(verdict.targetMean)}{verdict.analysts ? ` from ${verdict.analysts} analysts` : ''} - Fair value {fmtMoney(verdict.fairValueMid)} - MoS {verdict.marginOfSafety > 0 ? '+' : ''}{verdict.marginOfSafety}%
            </div>
          )}
          {verdict && <VerdictBar mid={verdict.fairValueMid} low={verdict.fairValueLow} high={verdict.fairValueHigh} price={scoped.price} />}
        </div>
      </div>

      <KeyRatios analysis={analysis} tech={tech} />
      <div className="dim" style={{ fontSize: 11, lineHeight: 1.8, marginBottom: 4 }}>
        {instrument?.isin && <span>ISIN <span className="mono">{instrument.isin}</span> - </span>}
        {instrument?.exchange && <span>listed on {instrument.exchange}</span>}
        <span> - 52-wk {fmt(scoped.metrics.fiftyTwoWeekLow)}-{fmt(scoped.metrics.fiftyTwoWeekHigh)}</span>
        {scoped.metrics.targetMean != null && (
          <span> - Street target {fmt(scoped.metrics.targetMean)} ({scoped.metrics.analysts ?? 0} analysts)</span>
        )}
        <span> - {symbol} {view} accounts</span>
      </div>
    </div>
  );
}

function BasisScreenBreakdown({ analysis }: { analysis: StockAnalysis }) {
  const { view } = useBasis();
  const scoped = analysisForView(analysis, view) ?? analysis;
  return (
    <div className="panel">
      <div className="panel-title">
        <h3>Screen breakdown - why the score</h3>
        <span className="hint">quality (Buffett) - growth at a fair price (Lynch) - margin of safety (Graham) - {view} accounts</span>
      </div>
      <div className="grid-3">
        <ScreenBox title="Warren Buffett" result={scoped.screens.buffett} />
        <ScreenBox title="Peter Lynch" result={scoped.screens.lynch} />
        <ScreenBox title="Benjamin Graham" result={scoped.screens.graham} />
      </div>
    </div>
  );
}

/** One short plain sentence only when the active account basis departs from the
 *  sector default (override or fallback). Normal single-basis stocks already say
 *  "Consolidated only" inside BasisToggle, so no banner or extra lecture is shown. */
function StockBasisNote() {
  const { resolution, view, isOverride, fallbackUsed } = useBasis();
  const { available, preferred } = resolution;
  if (!available.length) return null;
  const label = (v: 'consolidated' | 'standalone') => (v === 'consolidated' ? 'Consolidated' : 'Standalone');
  if (isOverride) {
    return (
      <p className="stock-basis-note is-warn" role="status">
        Viewing {label(view).toLowerCase()} accounts instead of the {label(preferred).toLowerCase()} sector default.
      </p>
    );
  }
  if (fallbackUsed) {
    return (
      <p className="stock-basis-note is-warn" role="status">
        {label(preferred)} accounts are not published; showing {label(view).toLowerCase()} accounts.
      </p>
    );
  }
  return null;
}

function BasisAnalystGauge({
  analysis,
  onMore,
}: {
  analysis: StockAnalysis | undefined;
  onMore?: () => void;
}) {
  const { view } = useBasis();
  if (!analysis) return null;
  const scoped = analysisForView(analysis, view) ?? analysis;
  const anRating = analystRating(scoped);
  return (
    <RatingGauge
      title="Analyst rating"
      label={anRating.label}
      score={anRating.score}
      caption={anRating.covered ? `${anRating.rating} - ${anRating.scoreOutOf100}/100${anRating.analysts ? ` - ${anRating.analysts} analysts` : ''}` : 'no analyst coverage yet'}
      targetLabel={anRating.targetLabel}
      targetValue={anRating.target != null ? fmt(anRating.target) : undefined}
      upside={anRating.upside}
      onMore={onMore}
      moreLabel="See forecast"
    />
  );
}

function BasisAnalystCount({ analysis }: { analysis: StockAnalysis | undefined }) {
  const { view } = useBasis();
  if (!analysis) return <span>No analyst coverage</span>;
  const scoped = analysisForView(analysis, view) ?? analysis;
  const anRating = analystRating(scoped);
  return <span>{anRating.covered ? `Analyst ${anRating.rating}` : 'No analyst coverage'}</span>;
}

function ManagementLegalRiskPanel({ mgmt }: { mgmt: MgmtAnalysis | null }) {
  return (
    <div className="panel">
      <div className="panel-title">
        <h3>Management &amp; legal risk</h3>
        <span className="hint">officers + criminal/civil/regulatory scans</span>
      </div>
      <ManagementRisk mgmt={mgmt} />
    </div>
  );
}

function BiasPill({ bias, label }: { bias: 'bullish' | 'bearish' | 'neutral'; label?: string }) {
  return <span className={`pill-bias ${bias}`}>{label ?? bias}</span>;
}

function IndCard({ name, value, bias, why }: { name: string; value: string; bias: 'bullish' | 'bearish' | 'neutral'; why: string }) {
  const info = techInfoFor(name);
  return (
    <div className="ind-card">
      <div className="ind-head">
        <span className="ind-name-group">
          <span className="ind-name">{name}</span>
          {info && <InfoTip above text={info} label={`What ${name} means`} />}
        </span>
        <BiasPill bias={bias} />
      </div>
      <div className="ind-val">{value}</div>
      <div className="ind-why">{why}</div>
    </div>
  );
}

/** Which bar size each range actually loads (mirrors api/chart.ts RANGES). */
const BAR_LABEL: Record<AdvRangeId, string> = {
  '1d': '1-minute',
  '5d': '15-minute',
  '1mo': 'hourly',
  '6mo': 'daily',
  '1y': 'daily',
  '3y': 'daily',
  '5y': 'weekly',
  '10y': 'monthly',
  max: 'monthly',
};

/** Deck grouping: plain-language sections so nine cards aren't one wall. */
const IND_GROUPS = ['Momentum', 'Trend', 'Volatility', 'Volume'] as const;
const GROUP_OF: Record<string, (typeof IND_GROUPS)[number]> = {
  'RSI (14)': 'Momentum',
  'MACD (12,26,9)': 'Momentum',
  'Stochastic (14,3,3)': 'Momentum',
  'Trend (SMA50/200)': 'Trend',
  'Supertrend (14,3)': 'Trend',
  'Anchored VWAP (range)': 'Trend',
  'Bollinger %B (20,2)': 'Volatility',
  'ATR (14)': 'Volatility',
  'Volume': 'Volume',
};

function TechnicalTab({ upper, livePrice, liveTs, marketLabel = 'NSE' }: { upper: string; livePrice?: number | null; liveTs?: number | null; marketLabel?: string }) {
  // Daily bars by default: the indicator deck (SMA50/200, ATR, trend) is
  // calibrated for daily data, not 1-minute noise.
  const [range, setRange] = useState<AdvRangeId>('1y');
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = (initial: boolean) => {
      if (initial) {
        setLoading(true);
        setErr(null);
      }
      get<{ rows: HistoryRow[] }>(`/api/chart?symbol=${encodeURIComponent(upper)}&range=${range}`)
        .then((r) => {
          if (!live) return;
          if (Array.isArray(r.rows) && r.rows.length) setRows(r.rows);
          else if (initial) setRows([]);
        })
        .catch(() => {
          if (live && initial) {
            setRows([]);
            setErr('Chart unavailable - try again in a moment, or check the symbol.');
          }
        })
        .finally(() => {
          if (live && initial) setLoading(false);
        });
    };
    load(true);
    const ms = range === '1d' ? 25_000 : range === '5d' || range === '1mo' ? 60_000 : 0;
    const timer = ms ? window.setInterval(() => load(false), ms) : 0;
    return () => {
      live = false;
      if (timer) window.clearInterval(timer);
    };
  }, [upper, range]);

  const ind = useMemo(() => {
    if (!rows.length) return null;
    const closes = rows.map((r) => r.c);
    const r14 = rsi(closes, 14);
    const macdR = macd(closes, 12, 26, 9);
    const st = stochastic(rows, 14, 3, 3);
    const bb = bollinger(closes, 20, 2);
    const a = atr(rows, 14);
    const stx = supertrend(rows, 14, 3);
    const s50 = sma(closes, 50);
    const s200 = sma(closes, 200);
    const vw = vwap(rows);
    return { closes, r14, macdR, st, bb, a, stx, s50, s200, vw };
  }, [rows]);

  const last = (s: (number | null)[]) => (s.length ? s[s.length - 1] : null);
  const lastValid = (s: (number | null)[]) => {
    for (let i = s.length - 1; i >= 0; i--) if (s[i] != null) return s[i]!;
    return null;
  };

  const price = livePrice ?? rows[rows.length - 1]?.c;
  const techRating = useMemo(() => technicalRating(computeTech(rows)), [rows]);

  const cards: { name: string; value: string; bias: 'bullish' | 'bearish' | 'neutral'; why: string }[] = [];
  if (ind) {
    const rv = lastValid(ind.r14);
    if (rv != null) {
      const b = rsiBias(rv);
      cards.push({
        name: 'RSI (14)',
        value: rv.toFixed(1),
        bias: b,
        why:
          b === 'bullish'
            ? rv >= 70
              ? `Momentum ${rv.toFixed(0)} - overheated, pullback risk.`
              : `Momentum ${rv.toFixed(0)} - strong uptrend, buyers in control.`
            : b === 'bearish'
              ? rv <= 30
                ? `Momentum ${rv.toFixed(0)} - oversold, possible bounce.`
                : `Momentum ${rv.toFixed(0)} - sellers in control.`
              : `Momentum ${rv.toFixed(0)} - balanced, no extreme.`,
      });
    }
    const macdLine = lastValid(ind.macdR.line);
    const macdSig = lastValid(ind.macdR.signal);
    if (macdLine != null) {
      const b = macdBias(macdLine, macdSig);
      const cross = macdLine > (macdSig ?? 0) ? 'above' : macdLine < (macdSig ?? 0) ? 'below' : 'at';
      cards.push({
        name: 'MACD (12,26,9)',
        value: `${macdLine.toFixed(2)}`,
        bias: b,
        why: `MACD ${cross} signal line - ${b === 'bullish' ? 'bullish momentum confirmed' : b === 'bearish' ? 'bearish momentum building' : 'flat'}.`,
      });
    }
    const kv = last(ind.st.k);
    const dv = last(ind.st.d);
    if (kv != null && dv != null) {
      const b = kv > dv ? 'bullish' : kv < dv ? 'bearish' : 'neutral';
      cards.push({
        name: 'Stochastic (14,3,3)',
        value: `K ${kv.toFixed(0)} / D ${dv.toFixed(0)}`,
        bias: b,
        why: b === 'bullish' ? `${kv >= 80 ? 'Overbought zone but' : ''} K above D - buying pressure.` : b === 'bearish' ? `${kv <= 20 ? 'Oversold zone but' : ''} K below D - selling pressure.` : 'Bands crossed - no edge.',
      });
    }
    const bbUp = lastValid(ind.bb.upper);
    const bbLo = lastValid(ind.bb.lower);
    if (price != null && bbUp != null && bbLo != null) {
      const pctB = ((price - bbLo) / Math.max(bbUp - bbLo, 0.0001)) * 100;
      const b = pctB > 80 ? 'bearish' : pctB < 20 ? 'bullish' : 'neutral';
      cards.push({
        name: 'Bollinger %B (20,2)',
        value: `${pctB.toFixed(0)}%`,
        bias: b,
        why: b === 'bullish' ? `Price at the ${pctB < -5 ? 'lower band break' : 'lower band'} - stretched down, mean-reversion candidate.` : b === 'bearish' ? `Price riding the ${pctB > 105 ? 'upper band break' : 'upper band'} - stretched up.` : 'Price mid-band - ordinary range.',
      });
    }
    const aVal = lastValid(ind.a);
    if (aVal != null) {
      // Daily bars: >4% typical range is high volatility. Intraday bars are
      // far smaller, so scale the threshold to the bar size.
      const hotThreshold = (price ?? 0) * (range === '6mo' || range === '1y' || range === '3y' || range === '5y' ? 0.04 : 0.005);
      const hot = aVal > hotThreshold && (price ?? 0) > 0;
      cards.push({
        name: 'ATR (14)',
        value: fmt(aVal),
        bias: hot ? 'bearish' : 'neutral',
        why: hot
          ? `Volatility high for ${BAR_LABEL[range]} bars - wider swings, size positions smaller.`
          : `Volatility normal for ${BAR_LABEL[range]} bars - calmer trade, tighter stops work.`,
      });
    }
    const stv = last(ind.stx.line);
    const stdir = last(ind.stx.dir);
    if (stv != null && stdir != null) {
      const b = stdir === 1 ? 'bullish' : 'bearish';
      cards.push({
        name: 'Supertrend (14,3)',
        value: `${stdir === 1 ? 'UP' : 'DOWN'} @ ${fmt(stv)}`,
        bias: b,
        why: b === 'bullish' ? `Supertrend flips bullish when price closes above the band - trend filter is ON for longs.` : `Supertrend bearish - avoid longs until a close back above the band.`,
      });
    }
    const st50 = lastValid(ind.s50);
    const st200 = lastValid(ind.s200);
    if (price != null && (st50 != null || st200 != null)) {
      const b = trendBias(price, st50, st200);
      cards.push({
        name: 'Trend (SMA50/200)',
        value: `SMA50 ${st50 != null ? fmt(st50) : '-'} - SMA200 ${st200 != null ? fmt(st200) : '-'}`,
        bias: b,
        why: b === 'bullish'
          ? 'Price is above both moving averages - uptrend intact.'
          : b === 'bearish'
            ? 'Price is below both moving averages - downtrend intact.'
            : 'The averages disagree - no clear trend; wait for them to align.',
      });
    }
    if (price != null && ind.vw > 0) {
      const b = price > ind.vw ? 'bullish' : price < ind.vw ? 'bearish' : 'neutral';
      cards.push({
        name: 'Anchored VWAP (range)',
        value: fmt(ind.vw),
        bias: b,
        why: `Price ${b === 'bullish' ? 'above' : b === 'bearish' ? 'below' : 'at'} the volume-weighted average price paid over this range.`,
      });
    } else if (ind && ind.vw <= 0) {
      cards.push({
        name: 'Anchored VWAP (range)',
        value: '-',
        bias: 'neutral',
        why: 'No volume in this range - VWAP unavailable.',
      });
    }
    const vol = rows[rows.length - 1]?.v;
    const avgVol = rows.length > 1 ? rows.reduce((a, r) => a + r.v, 0) / rows.length : 0;
    if (vol != null && avgVol > 0) {
      const ratio = vol / avgVol;
      const upBar = (rows[rows.length - 1]?.c ?? 0) >= (rows[rows.length - 1]?.o ?? 0);
      // Volume is a confirmation signal, never a stance on its own: heavy
      // participation confirms the bar's direction; thin volume is just thin.
      const heavy = ratio >= 1.5;
      const thin = ratio <= 0.6;
      cards.push({
        name: 'Volume',
        value: `${ratio.toFixed(2)}x avg`,
        bias: heavy ? (upBar ? 'bullish' : 'bearish') : 'neutral',
        why: heavy
          ? `Last bar trades at ${ratio.toFixed(1)}x average volume - heavy participation confirms the ${upBar ? 'up' : 'down'} move.`
          : thin
            ? `Thin volume (${ratio.toFixed(1)}x average) - low conviction, moves are easier to reverse.`
            : 'Volume in line with the average - normal participation.',
      });
    }
  }

  const up = cards.filter((c) => c.bias === 'bullish').length;
  const down = cards.filter((c) => c.bias === 'bearish').length;
  const flat = cards.length - up - down;

  return (
    <div>
      <AdvChart symbol={upper} rows={rows} livePrice={livePrice} liveTs={liveTs} range={range} onRangeChange={setRange} marketLabel={marketLabel} />
      {loading && <div className="stock-tab-loading" style={{ fontSize: 12, marginTop: 8, textAlign: 'center' }}>Loading price bars…</div>}
      {!loading && err && <div className="empty">{err}</div>}

      <PatternPlan symbol={upper} livePrice={price} />

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-title">
          <h3>Technical rating</h3>
          <span className="hint">oscillators + moving averages - {BAR_LABEL[range]} bars</span>
        </div>
        <div className="tech-rating-panel">
          <RatingGauge
            title="Technicals"
            label={techRating.label}
            score={techRating.score}
            caption={`${techRating.buy} buy - ${techRating.neutral} neutral - ${techRating.sell} sell`}
          />
          <div className="rating-breakdown">
            <div>
              <h4>Oscillators</h4>
              <ul>
                {(techRating.oscillators.length ? techRating.oscillators : [{ name: 'Waiting for candles', value: '-', signal: 'neutral' as const }]).map((item) => (
                  <li key={item.name} className={item.signal}>
                    <span className="rating-item-name">
                      <span>{item.name}</span>
                      {techInfoFor(item.name) && <InfoTip above text={techInfoFor(item.name)!} label={`What ${item.name} means`} />}
                    </span>
                    <b>{item.value}</b>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4>Moving averages</h4>
              <ul>
                {(techRating.movingAverages.length ? techRating.movingAverages : [{ name: 'Waiting for candles', value: '-', signal: 'neutral' as const }]).map((item) => (
                  <li key={item.name} className={item.signal}>
                    <span className="rating-item-name">
                      <span>{item.name}</span>
                      {techInfoFor(item.name) && <InfoTip above text={techInfoFor(item.name)!} label={`What ${item.name} means`} />}
                    </span>
                    <b>{item.value}</b>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 16 }}>
        <div className="panel-title">
          <h3>Indicator readings</h3>
          <span className="hint">Calculated from {BAR_LABEL[range]} price bars</span>
        </div>
        {cards.length ? (
          <>
            <div className="ind-summary">
              <span className="up">{up} bullish</span>
              <span className="dim"> - </span>
              <span className="muted">{flat} neutral</span>
              <span className="dim"> - </span>
              <span className="down">{down} bearish</span>
              <span className="dim"> - across {cards.length} indicators</span>
            </div>
            <div className="ind-grid">
              {IND_GROUPS.flatMap((g) => {
                const items = cards.filter((c) => GROUP_OF[c.name] === g);
                if (!items.length) return [];
                return [
                  <div key={`${g}-h`} className="ind-group-h">{g}</div>,
                  ...items.map((c) => <IndCard key={c.name} {...c} />),
                ];
              })}
            </div>
          </>
        ) : (
          <div className="empty">No indicators yet - need at least ~30 candles for this range.</div>
        )}
      </div>
    </div>
  );
}

function signalWhen(ts: number): { day: string; time: string } {
  const d = new Date(ts);
  return {
    day: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    time: d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }),
  };
}

function SignalFeed({ signals, empty }: { signals: Signal[]; empty: string }) {
  if (!signals.length) return <div className="empty">{empty}</div>;
  return (
    <div className="sig-grid">
      {signals.map((s) => {
        const when = signalWhen(s.ts);
        return (
          <div key={s.id} className="sig-card">
            <div className="sig-top">
              <DirectionBadge dir={s.direction} />
              <span className="sig-day">{when.day}</span>
            </div>
            <div className="feed-reason">{s.reason}</div>
            <div className="feed-meta">
              <span className="strat" title={`Strategy id: ${s.strategy}`}>{STRAT_LABEL[s.strategy] ?? s.strategy}</span>
              <span className="px">@{fmt(s.price)}</span>
              <span className="sig-time">{when.time}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function Stock() {
  const { symbol = '' } = useParams();
  const upper = symbol.toUpperCase();
  const indexPage = INDEX_PAGE[upper];
  const wideTopbar = useMediaQuery('(min-width: 1180px)');
  const [topbarSlot, setTopbarSlot] = useState<HTMLElement | null>(null);

  // On desktop the stock identity moves into the masthead line with search,
  // More and the account control; narrow screens keep it in the stock header.
  useEffect(() => {
    if (!wideTopbar) {
      setTopbarSlot(null);
      return;
    }
    const find = () => setTopbarSlot(document.getElementById('topbar-stock-slot'));
    find();
    const timer = window.setTimeout(find, 0);
    return () => window.clearTimeout(timer);
  }, [wideTopbar, upper]);
  const toast = useToast();

  const snapshots = useLive((s) => s.snapshots);
  const storeInstruments = useLive((s) => s.instruments);
  const universe = useLive((s) => s.universe);
  const fundamentals = useLive((s) => s.fundamentals);
  const newsBySymbol = useLive((s) => s.newsBySymbol);
  const watchlist = useLive((s) => s.watchlist);

  const [instrument, setInstrument] = useState<Instrument | null>(null);
  // Tabs live in the URL so views stay shareable. Old detail URLs like
  // ?tab=technical still open the matching panel inside Explore research.
  const [searchParams, setSearchParams] = useSearchParams();
  const navigationType = useNavigationType();
  const tabParam = searchParams.get('tab');
  const sectionParam = searchParams.get('section');
  const isDetailParam = DETAIL_TABS.some((t) => t.id === tabParam);
  const tab: Tab =
    tabParam === 'insights'
      ? 'insights'
      : tabParam === 'explore' || isDetailParam
        ? 'explore'
        : 'overview';
  const exploreSection: DetailTab = isDetailParam
    ? (tabParam as DetailTab)
    : DETAIL_TABS.some((t) => t.id === sectionParam)
      ? (sectionParam as DetailTab)
      : 'fundamentals';
  const view: Tab = tab === 'explore' ? exploreSection : tab;
  const setTab = (next: Tab, replace = false) => {
    if (next === tab) return;
    if (next === 'overview') setSearchParams({}, { replace });
    else if (next === 'insights') setSearchParams({ tab: 'insights' }, { replace });
    else if (next === 'explore') setSearchParams({ tab: 'explore', section: exploreSection }, { replace });
    else setSearchParams({ tab: 'explore', section: next }, { replace });
  };
  const [signals, setSignals] = useState<Signal[]>([]);
  const [stockNewsArt, setStockNewsArt] = useState<NewsArticle[]>([]);
  const [ovRange, setOvRange] = useState<AdvRangeId>('1y');
  const [dayRows, setDayRows] = useState<HistoryRow[]>([]);
  const [dayLoading, setDayLoading] = useState(true);
  const [aiPrompt, setAiPrompt] = useState<string | null>(null);
  const [peerDetailed, setPeerDetailed] = useState(false);
  const peerScrollPending = useRef(false);
  const headerRef = useRef<HTMLElement>(null);
  const pendingSection = useRef<string | null>(null);
  const skipNextTopScroll = useRef(false);
  const [showSticky, setShowSticky] = useState(false);
  const [activeSection, setActiveSection] = useState(OVERVIEW_SECTIONS[0].id);
  const [modelAttempted, setModelAttempted] = useState(false);
  const [modelBusy, setModelBusy] = useState(false);
  const [modelRetryFailed, setModelRetryFailed] = useState(false);
  const [ownership, setOwnership] = useState<OwnershipSnapshot | null>(null);

  // Authoritative shareholding pattern (Screener/NSE): overrides the quote
  // feed's insiders proxy before any insight/management/promoter surface
  // reads analysis.metrics.promoterHolding.
  useEffect(() => {
    let alive = true;
    setOwnership(null);
    loadOwnership(upper)
      .then((row) => {
        if (alive) setOwnership(row);
      })
      .catch(() => { /* keep published metrics when the pattern is unavailable */ });
    return () => {
      alive = false;
    };
  }, [upper]);

  const retryModel = async () => {
    setModelBusy(true);
    setModelRetryFailed(false);
    try {
      const ok = await reloadFundamentals(upper);
      if (!ok) setModelRetryFailed(true);
    } catch {
      setModelRetryFailed(true);
    } finally {
      setModelBusy(false);
      setModelAttempted(true);
    }
  };

  const [importState, setImportState] = useState<'idle' | 'busy' | 'queued' | 'error'>('idle');
  const requestImport = async () => {
    if (importState === 'busy' || importState === 'queued') return;
    setImportState('busy');
    try {
      // The relay fails closed without a key (IMPORT_KEY). Deployments that
      // opt in embed VITE_IMPORT_KEY at build time; everyone else gets the
      // honest "nightly batch will cover it" path below.
      const key = (import.meta.env.VITE_IMPORT_KEY as string | undefined) ?? '';
      const qs = new URLSearchParams({ symbol: upper });
      if (key) qs.set('key', key);
      const r = await fetch(`/api/import?${qs.toString()}`, { cache: 'no-store' });
      const j = (await r.json().catch(() => null)) as { queued?: boolean; deduped?: boolean; error?: string; detail?: string } | null;
      if (r.ok && j?.queued) {
        setImportState('queued');
        toast(j.deduped ? `Import for ${upper} is already queued` : `Import queued - ${upper} will be fully covered in ~2 minutes`, 'ok');
      } else if (r.status === 503 || r.status === 403 || j?.error === 'import disabled') {
        setImportState('error');
        toast(`Import is ${r.status === 503 ? 'off' : 'protected'} on this deployment - the nightly coverage batch will reach ${upper}.`, 'err');
      } else {
        setImportState('error');
        toast(j?.error ?? `Import failed${j?.detail ? `: ${j.detail}` : ''}`, 'err');
      }
    } catch {
      setImportState('error');
      toast('Import request failed - is the deployed relay reachable?', 'err');
    }
  };

  const snap: Snapshot | undefined = snapshots[upper];
  const rawAnalysis: StockAnalysis | undefined = fundamentals[upper];
  const analysis: StockAnalysis | undefined = useMemo(
    () => reconcileAnalysisHoldings(rawAnalysis, ownership),
    [rawAnalysis, ownership],
  );
  const watch = watchlist.includes(upper);
  const importAvailable = Boolean(import.meta.env.VITE_IMPORT_KEY);

  useEffect(() => {
    setInstrument((prev) => {
      const listed = INDEX_PAGE[upper];
      const s = snapshots[upper];
      if (listed) {
        return {
          id: 0,
          symbol: upper,
          name: listed.name,
          sector: 'Index',
          isin: '',
          exchange: listed.exchange,
          marketCap: 0,
          basePrice: s?.price ?? 0,
        };
      }
      const fromStore = storeInstruments.find((i) => i.symbol === upper);
      if (fromStore) return fromStore;
      const a = fundamentals[upper];
      if (a) return { id: 0, symbol: upper, name: a.name ?? upper, sector: a.sector ?? '', isin: '', exchange: 'NSE', marketCap: a.marketCap ?? 0, basePrice: a.price };
      const fromUni = universe.find((u) => u.symbol === upper);
      if (fromUni) {
        // No industry on the universe row itself; the store carries one, and
        // this branch only runs before it is populated.
        return { id: 0, symbol: upper, name: fromUni.name, sector: '', isin: fromUni.isin, exchange: fromUni.exchange, marketCap: fromUni.mktCap ?? 0, basePrice: s?.price ?? 0 };
      }
      if (/^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(upper)) {
        return { id: 0, symbol: upper, name: upper, sector: 'NSE/BSE', isin: '', exchange: 'NSE', marketCap: 0, basePrice: s?.price ?? 0 };
      }
      return prev;
    });
  }, [upper, storeInstruments, snapshots, fundamentals, universe]);

  // Distinguishes a genuine symbol change (reset to Overview) from the initial
  // mount, so a shared deep link like /stock/X?tab=fundamentals survives reload.
  const prevUpper = useRef<string | null>(null);

  useEffect(() => {
    const symbolChanged = prevUpper.current !== null && prevUpper.current !== upper;
    prevUpper.current = upper;
    setSignals([]);
    setStockNewsArt([]);
    setPeerDetailed(false);
    setShowSticky(false);
    setActiveSection(OVERVIEW_SECTIONS[0].id);
    if (symbolChanged) setTab('overview', true);
    setOvRange('1y');
    setDayRows([]);
    setModelAttempted(false);
    setModelBusy(false);
    setModelRetryFailed(false);
    void refreshSymbols([upper]);
    // Indices are a price series. Company fundamentals, filings and news
    // relays do not apply, and a failed model fetch would sit beside the chart.
    if (INDEX_PAGE[upper]) {
      setModelAttempted(true);
    } else {
      // Fetch just this symbol's analysis (~10-25 KB) before letting the
      // on-demand fundamentals relay fill any gaps.
      void ensureSymbolAnalysis(upper)
        .catch(() => false)
        .then(() => ensureFundamentals([upper]))
        .finally(() => setModelAttempted(true));
      void fetchRelayNews(upper).then((arts) => {
        if (!arts.length) return;
        const instruments = useLive.getState().instruments;
        const published = filterRelevantNews(useLive.getState().newsBySymbol[upper] ?? [], upper, instruments);
        const relay = filterRelevantNews(arts, upper, instruments);
        setStockNewsArt(mergeNewsFeeds(published, relay));
      });
      // One symbol file (~tens of KB) — no pointless 404 to the full backend.
      loadSignalsFromJson(upper).then(setSignals).catch(() => {});
    }

    // Keep this stock's own quote warm while the page is open: the bulk relay
    // only carries the top names, so a mid-cap would otherwise stay frozen at
    // its mount-time price.
    const quoteTimer = setInterval(() => {
      void refreshSymbols([upper]);
    }, 12_000);
    // Show the in-place retry only after the on-demand fetch has had its
    // chance (or a slow relay has clearly stalled), never as a flash.
    const modelTimer = setTimeout(() => setModelAttempted(true), 12_000);
    return () => {
      clearInterval(quoteTimer);
      clearTimeout(modelTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upper]);

  useEffect(() => {
    const rawArt = newsBySymbol[upper];
    if (!rawArt?.length) return;
    const art = filterRelevantNews(rawArt, upper, storeInstruments);
    if (!art.length) return;
    setStockNewsArt((prev) =>
      // Keep both the published bucket (Google News + X + direct feeds) and
      // any live relay headlines; dedupe by headline, newest first.
      mergeNewsFeeds(art, prev.filter((a) => a.symbol === upper)),
    );
  }, [newsBySymbol, upper, storeInstruments]);

  useEffect(() => {
    let live = true;
    const load = (initial: boolean) => {
      if (initial) setDayLoading(true);
      get<{ rows: HistoryRow[] }>(`/api/chart?symbol=${encodeURIComponent(upper)}&range=${ovRange}`)
        .then((r) => {
          if (!live) return;
          if (Array.isArray(r.rows) && r.rows.length) setDayRows(r.rows);
          else if (initial) setDayRows([]);
        })
        .catch(() => {
          if (live && initial) setDayRows([]);
        })
        .finally(() => {
          if (live && initial) setDayLoading(false);
        });
    };
    load(true);
    // Intraday bars need a fresh fetch; daily ranges move from the live quote alone.
    const ms = ovRange === '1d' ? 25_000 : ovRange === '5d' || ovRange === '1mo' ? 60_000 : 0;
    const timer = ms ? window.setInterval(() => load(false), ms) : 0;
    return () => {
      live = false;
      if (timer) window.clearInterval(timer);
    };
  }, [upper, ovRange]);

  const changePct = snap?.changePct;
  const tech = useMemo(() => computeTech(dayRows), [dayRows]);
  const techRating = useMemo(() => technicalRating(tech), [tech]);
  const showOverviewScores = !indexPage && Boolean(analysis?.verdict?.rating);

  const toggleWatch = () => {
    const added = useLive.getState().toggleWatch(upper);
    toast(added ? `Added ${upper} to watchlist` : `Removed ${upper} from watchlist`, 'ok');
  };

  const openPeerComparison = () => {
    peerScrollPending.current = true;
    setTab('fundamentals');
  };

  const scrollToSection = (id: string) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  };

  // Sticky identity/price bar appears once the main header scrolls out, and
  // tracks which Overview section is on screen for the horizontal nav.
  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const header = headerRef.current;
      if (!header) return;
      const topOffset = document.querySelector<HTMLElement>('.topbar')?.getBoundingClientRect().bottom ?? 46;
      setShowSticky(header.getBoundingClientRect().bottom <= topOffset + 2);
      if (tab !== 'overview' || indexPage) return;
      const probe = topOffset + 130;
      let current = OVERVIEW_SECTIONS[0].id;
      for (const item of OVERVIEW_SECTIONS) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= probe) current = item.id;
      }
      setActiveSection((prev) => (prev === current ? prev : current));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [upper, tab, indexPage]);

  const openOverviewSection = (id: string) => {
    if (indexPage) return;
    if (tab !== 'overview') {
      pendingSection.current = id;
      skipNextTopScroll.current = true;
      setSearchParams({});
      return;
    }
    setActiveSection(id);
    scrollToSection(id);
  };

  useEffect(() => {
    if (tab !== 'overview' || indexPage) return;
    const id = pendingSection.current;
    if (!id) return;
    pendingSection.current = null;
    setActiveSection(id);
    scrollToSection(id);
  }, [tab, indexPage]);

  const openDetailedComparison = () => {
    setPeerDetailed(true);
    scrollToSection('peer-comparison-detailed');
  };

  const closeDetailedComparison = () => {
    setPeerDetailed(false);
    scrollToSection('peer-comparison-section');
  };

  useEffect(() => {
    if (view !== 'fundamentals' || !peerScrollPending.current) return;
    peerScrollPending.current = false;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById('peer-comparison')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }, [view]);

  // Switching tabs renders a shorter page; the browser clamps the old scroll
  // position, which can leave the new section hidden under the topbar.
  const prevView = useRef(view);
  useEffect(() => {
    if (prevView.current === view) return;
    prevView.current = view;
    if (peerScrollPending.current) return;
    if (skipNextTopScroll.current) {
      skipNextTopScroll.current = false;
      return;
    }
    // Back/Forward restores the tab's own scroll position via RouteScroll;
    // only a fresh tab choice should jump to the top.
    if (navigationType === 'POP') return;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [view, navigationType]);

  const { pathname } = useLocation();
  const listedShape = /^[A-Z0-9][A-Z0-9&-]{0,19}$/.test(upper);
  const seoName = instrument?.name && instrument.name !== upper
    ? instrument.name
    : analysis?.name && analysis.name !== upper
      ? analysis.name
      : upper;
  usePageMeta({
    title: indexPage
      ? `${indexPage.name} chart | TradeAlgo`
      : `${upper} Share Price, Chart & Peers | TradeAlgo`,
    description: indexPage
      ? `${indexPage.name} price chart, ranges and technical read on TradeAlgo.`
      : seoName === upper
        ? `${upper} share price, candlestick chart, peer comparison, fundamentals, news sentiment, and paper trading on TradeAlgo.`
        : `${seoName} (${upper}) share price, chart, peer comparison, fundamentals, news, and paper trading on TradeAlgo.`,
    path: pathname,
    noindex: !listedShape,
  });

  if (!instrument) {
    return <div className="empty">Instrument {upper} is not a listed NSE/BSE ticker.</div>;
  }

  const name = decodeEntities(instrument?.name ?? analysis?.name ?? upper);
  // Screener's wording when we have it (analysis.json), the TradingView map
  // otherwise. `sectorKey` is what the peer fallback matches on: it has to come
  // from the same map as the rows it is compared against, or the filter matches
  // nothing - or, as before, matched on the cap band and returned banks.
  const sectorLabel = decodeEntities(analysis?.sector || instrument?.sector || '') || null;
  const sectorKey = instrument?.sector || analysis?.sector || null;
  const capLabel = (() => {
    const u = universe.find((row) => row.symbol === upper);
    return u ? (CAP_LABEL[u.cap] ?? null) : null;
  })();
  const exchangeLabel = instrument?.exchange ?? indexPage?.exchange ?? 'NSE';
  const metaLine = (indexPage
    ? ['Index', indexPage.exchange]
    : [capLabel, sectorLabel, instrument?.exchange]
  )
    .filter((item): item is string => Boolean(item))
    .map((item) => decodeEntities(item).replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join(' · ');
  const mainTabItems: { id: Tab; label: string }[] = indexPage
    ? [
        { id: 'overview' as Tab, label: 'Chart' },
        { id: 'technical' as Tab, label: 'Technical' },
      ]
    : TABS;
  const activeMainTab: Tab = indexPage ? view : tab;
  const mgmt = analysis?.management ?? null;
  const quotePrice = snap && snap.price > 0 ? snap.price : null;
  const peerList: PeerInfo[] = analysis?.peers?.length
    ? analysis.peers
    : storeInstruments
        .filter((i) => i.symbol !== upper && sectorKey && i.sector === sectorKey)
        .slice(0, 8)
        .map((i) => ({ symbol: i.symbol, name: i.name, industry: null, sector: i.sector }));
  const coverageMessage =
    !analysis && tab === 'insights' && modelAttempted
      ? {
          title: 'The company checks are not ready yet',
          body: 'The stock profile can still show published company notes. Financial checks and peer coverage appear as verified data becomes available.',
        }
      : view === 'fundamentals' && !analysis?.financials
        ? {
            title: 'Detailed financial statements are not available yet',
            body: 'We will show the reported tables here when verified statements are published.',
          }
        : view === 'technical' && !dayLoading && !dayRows.length
            ? {
                title: `No recent price history for ${upper}`,
                body: 'The chart and indicators will appear when daily price data is available.',
              }
            : null;

  const headingRow = (
    <div className="stock-heading-row">
      <h1 className="stock-name">{name}</h1>
      <span className="stock-ticker-inline mono">{exchangeLabel}: {upper}</span>
      <button
        type="button"
        className={cls('btn', 'stock-watch-btn', watch && 'is-added')}
        aria-pressed={watch}
        onClick={toggleWatch}
      >
        {watch ? 'In watchlist' : 'Add to watchlist'}
      </button>
    </div>
  );
  const headerInTopbar = Boolean(wideTopbar && topbarSlot);

  return (
    <BasisProvider symbol={upper} analysis={analysis}>
    <div className="stock-page">
      {headerInTopbar ? createPortal(headingRow, topbarSlot as HTMLElement) : null}
      <div className="stock-topline">
        <nav className="crumb stock-crumb" aria-label="Breadcrumb">
          <Link to="/insights">Market insights</Link>
          <span className="crumb-sep" aria-hidden="true">/</span>
          <span aria-current="page">{upper}</span>
        </nav>
        {!indexPage && (
          <div className="stock-basis-slot">
            <BasisToggle />
          </div>
        )}
      </div>
      <header className="stock-header" ref={headerRef}>
        <div className="stock-title">
          {!headerInTopbar && headingRow}
          {metaLine && <p className="stock-meta-line">{metaLine}</p>}
          {!indexPage && <StockBasisNote />}
        </div>
        <div className="stock-price-block">
          <div className="stock-price-line">
            <LivePrice
              quoteKey={upper}
              price={snap?.price ?? analysis?.price ?? instrument?.basePrice}
              live={snap != null && snap.price > 0}
              prefix="₹"
              className="stock-price"
            />
          </div>
          <div className="stock-change-row">
            <div className={cls('stock-change', (changePct ?? 0) >= 0 ? 'up' : 'down')}>
              {changePct != null && snap?.change != null
                ? `${snap.change >= 0 ? '+' : ''}${fmt(snap.change, 2)} (${fmtPct(changePct)})`
                : changePct != null
                  ? fmtPct(changePct)
                  : '—'}
            </div>
            <div
              className="stock-updated"
              title={snap?.ts ? `Last quote ${new Date(snap.ts).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour12: false })} IST` : 'Published price on file'}
            >
              {exchangeLabel} · {snap?.ts ? `${fmtSessionStamp(snap.ts)} IST` : 'published price'}
            </div>
          </div>
        </div>
      </header>

      <StockStickyBar
        symbol={upper}
        name={name}
        price={snap?.price ?? analysis?.price ?? instrument?.basePrice}
        live={snap != null && snap.price > 0}
        changePct={changePct}
        change={snap?.change ?? null}
        navItems={indexPage ? [] : OVERVIEW_SECTIONS}
        activeId={tab === 'overview' ? activeSection : ''}
        onNav={openOverviewSection}
        visible={showSticky}
      />

      <div
        className="tabs stock-main-tabs"
        role="tablist"
        aria-label="Stock views"
        onKeyDown={(event) => {
          if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
          event.preventDefault();
          const idx = mainTabItems.findIndex((item) => item.id === activeMainTab);
          const nextIdx =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? mainTabItems.length - 1
                : (idx + (event.key === 'ArrowRight' ? 1 : -1) + mainTabItems.length) % mainTabItems.length;
          const next = mainTabItems[nextIdx];
          if (!next) return;
          setTab(next.id);
          event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIdx]?.focus();
        }}
      >
        {mainTabItems.map((t) => {
          const selected = activeMainTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              className={selected ? 'active' : ''}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {coverageMessage && (
        <div className="panel" style={{ marginBottom: 14, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>{coverageMessage.title}</div>
            <div className="hint">{coverageMessage.body}</div>
          </div>
          {importAvailable && (
            <button
              className="btn primary"
              disabled={importState === 'busy' || importState === 'queued'}
              onClick={requestImport}
            >
              {importState === 'queued' ? 'Import queued' : importState === 'busy' ? 'Queuing...' : `Request coverage`}
            </button>
          )}
        </div>
      )}

      {tab === 'insights' && (
        !analysis && !modelAttempted ? (
          <div className="panel" style={{ marginBottom: 16 }}>
            <div className="empty">Loading Stock insights…</div>
          </div>
        ) : (
          <div className="stock-insights-page">
            <StockInsights
              symbol={upper}
              companyName={name}
              analysis={analysis}
              snapshot={snap}
              tech={tech}
              headlines={newsBySymbol[upper] ?? []}
              onOpenTab={setTab}
            />
            <OwnershipPanel symbol={upper} />
            <ConcallPanel symbol={upper} compact onOpen={() => setTab('concalls')} />
          </div>
        )
      )}

      {tab === 'overview' && (
        <div className="stock-overview">
          <div className="grid-2-1 stock-overview-top">
            <div className="overview-col">
            <div className="chart-box stock-price-panel" id="overview-price-history">
              <div className="panel-title stock-chart-head">
                <h3>Price history</h3>
              </div>
              {dayRows.length > 1 ? (
                <AdvChart symbol={upper} rows={dayRows} livePrice={quotePrice} liveTs={snap?.ts ?? null} prevClose={snap?.prevClose ?? null} range={ovRange} onRangeChange={setOvRange} marketLabel={indexPage?.exchange ?? 'NSE'} />
              ) : dayLoading ? (
                <div className="empty stock-chart-empty">
                  <p role="status">Loading price history…</p>
                </div>
              ) : (
                <div className="empty stock-chart-empty">
                  <p>No price history for {ovRange.toUpperCase()} yet. Try another range.</p>
                  <div className="range-tabs" role="group" aria-label="Chart range">
                    {ADV_RANGES.map((r) => (
                      <button key={r.id} type="button" aria-pressed={ovRange === r.id} className={ovRange === r.id ? 'active' : ''} onClick={() => setOvRange(r.id)}>{r.label}</button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            {!indexPage && (
              <div id="overview-key-ratios" className="overview-quick-ratios">
                <QuickRatios symbol={upper} analysis={analysis} tech={tech} />
              </div>
            )}
            {!indexPage && (
              <div className="overview-story-main">
                <div id="overview-notable-movement">
                  <NotablePriceMovement symbol={upper} />
                </div>
                <div id="overview-key-issues">
                  <KeyIssues symbol={upper} analysis={analysis} headlines={stockNewsArt} />
                </div>
                <div id="overview-about">
                  <CompanyBrief symbol={upper} />
                </div>
                <div id="overview-company-news">
                  <CompanyNewsCard articles={stockNewsArt} symbol={upper} openLabel="View all news" onOpenAll={() => setTab('news')} />
                </div>
              </div>
            )}
            </div>

            <div className="overview-col">
            <section
              className="panel stock-checks-panel stock-ratings-panel"
              aria-labelledby={indexPage ? 'index-checks-title' : 'stock-checks-title'}
            >
              <div className="stock-checks-head">
                <h2 id={indexPage ? 'index-checks-title' : 'stock-checks-title'}>
                  {indexPage ? 'Technicals' : 'Analyst & technical'}
                </h2>
                {!indexPage && (
                  <p className="stock-checks-sub">Analyst rating, technical read and broker consensus target.</p>
                )}
              </div>
              <div className="rating-gauges">
                <RatingGauge
                  title="Technicals"
                  label={techRating.label}
                  score={techRating.score}
                  caption={tech ? `${techRating.buy} buy · ${techRating.neutral} neutral · ${techRating.sell} sell` : 'waiting on candles'}
                  onMore={() => setTab('technical')}
                  moreLabel="More technicals"
                />
                {!indexPage && (
                  <BasisAnalystGauge
                    analysis={analysis}
                    onMore={analysis ? () => setTab('fundamentals') : undefined}
                  />
                )}
              </div>
              {!showOverviewScores && (
                <div className="rating-counts">
                  <span><b className="buy">{techRating.buy}</b> buy</span>
                  <span><b>{techRating.neutral}</b> neutral</span>
                  <span><b className="sell">{techRating.sell}</b> sell</span>
                  {!indexPage && <BasisAnalystCount analysis={analysis} />}
                </div>
              )}
              {indexPage ? (
                tech ? (
                  <div className="dual-verdict">
                    <div className="dv-card">
                      <div className="dv-k">Technical read · days to weeks</div>
                      <div
                        className="dv-v"
                        style={{ color: tech.verdict.stance === 'BUY' ? 'var(--up)' : tech.verdict.stance === 'SELL' ? 'var(--down)' : 'var(--amber)' }}
                      >
                        {tech.verdict.stance} · {tech.verdict.trend}
                      </div>
                      <div className="dv-why">
                        {plain(tech.verdict.why[0]) || 'Trend read is still forming on daily price bars.'}
                      </div>
                    </div>
                  </div>
                ) : null
              ) : analysis && analysis.verdict?.rating ? (
                <OverviewScores
                  symbol={upper}
                  analysis={analysis}
                  headlines={stockNewsArt}
                  technicalTrend={tech?.verdict.trend ?? null}
                  price={quotePrice}
                  techVotes={techRating}
                  onOpenTab={(next) => setTab(next)}
                  showModelChecks={false}
                />
              ) : null}
            </section>
            {!indexPage && (
              <ModelChecksTop
                symbol={upper}
                analysis={analysis}
                headlines={stockNewsArt}
                technicalTrend={tech?.verdict.trend ?? null}
                techVotes={techRating}
                onOpenTab={(next) => setTab(next)}
                modelAttempted={modelAttempted}
                modelBusy={modelBusy}
                modelRetryFailed={modelRetryFailed}
                onRetry={retryModel}
              />
            )}
            {!indexPage && <ManagementLegalRiskPanel mgmt={mgmt} />}
            {!indexPage && (
              <div className="overview-pair overview-pair-stacked">
                <RevenueByCountryPanel symbol={upper} />
                <RevenueToProfitPanel analysis={analysis ?? null} />
                <ExpenseBreakupPanel symbol={upper} analysis={analysis ?? null} />
                <MarginSharePricePanel symbol={upper} analysis={analysis ?? null} />
                <CommodityLinkagePanel symbol={upper} analysis={analysis ?? null} />
              </div>
            )}
            </div>
          </div>
          {!indexPage && (
            <>
          <FinancialStatementsPanel symbol={upper} analysis={analysis ?? null} />
          <NamedDeals symbol={upper} title="Named FII/DII deals" limit={8} hideWhenEmpty />
          <div id="overview-financial-ratios">
            <RatioCharts symbol={upper} analysis={analysis ?? null} />
          </div>
          <div id="overview-valuation">
            <FundamentalCharts symbol={upper} analysis={analysis ?? null} />
          </div>
          <div id="overview-peers">
            {peerDetailed ? (
              <section id="peer-comparison-detailed" className="peer-detailed" aria-labelledby="peer-detailed-title">
                <div className="panel peer-detailed-head">
                  <button type="button" className="btn slim" onClick={closeDetailedComparison}>
                     Peer comparison
                  </button>
                  <h2 id="peer-detailed-title">Detailed comparison</h2>
                  <span className="hint">Every public ratio, plus your own columns</span>
                </div>
                <CompetitionPanel
                  symbol={upper}
                  peers={peerList}
                  onContext={(q) => { setAiPrompt(q); setTab('ai'); }}
                />
              </section>
            ) : (
              <div id="peer-comparison-section">
                <PeerSnapshot
                  symbol={upper}
                  onDetailedComparison={openDetailedComparison}
                  onOpenResearch={openPeerComparison}
                />
              </div>
            )}
          </div>
          <div id="overview-ownership">
            <OwnershipPanel symbol={upper} compact />
          </div>
          <DocumentsPanel symbol={upper} onOpenConcalls={() => setTab('concalls')} />
            </>
          )}
        </div>
      )}

      {tab === 'explore' && !indexPage && (
        <nav className="explore-tabs" aria-label="Analysis detail sections">
          {DETAIL_TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={exploreSection === item.id ? 'page' : undefined}
              className={exploreSection === item.id ? 'active' : ''}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      )}

      {view === 'technical' && (
        <div>
          <TechnicalTab upper={upper} livePrice={quotePrice} liveTs={snap?.ts ?? null} marketLabel={indexPage?.exchange ?? 'NSE'} />
          {!indexPage && <div className="panel" style={{ marginTop: 16 }}>
            <div className="panel-title">
              <h3>Recent signals · {upper}</h3>
              <span className="hint">Latest strategy signals first</span>
            </div>
            <div className="sig-scroll">
              <SignalFeed signals={signals} empty={`No signals yet for ${upper}.`} />
            </div>
          </div>}
        </div>
      )}

      {view === 'fundamentals' && (
        <div>
          {analysis ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <BasisVerdictPanel analysis={analysis} tech={tech} instrument={instrument} symbol={upper} />

              <FundamentalCharts symbol={upper} analysis={analysis ?? null} />

              <ManagementLegalRiskPanel mgmt={mgmt} />

              <FundamentalsFinancials symbol={upper} financials={analysis.financials ?? null} />

              <OverviewFinance analysis={analysis} />

              <BasisScreenBreakdown analysis={analysis} />

              <div id="peer-comparison">
                <CompetitionPanel symbol={upper} peers={peerList} onContext={(q) => { setAiPrompt(q); setTab('ai'); }} />
              </div>

            </div>
          ) : (
            <div className="panel">
              <div className="empty">
                {upper} does not have fundamental coverage on file yet. You can request it below.
              </div>
              <FillFundaStrip symbol={upper} />
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: '2px 0 16px' }}>
                <button
                  className="btn primary"
                  disabled={importState === 'busy' || importState === 'queued'}
                  onClick={requestImport}
                >
                  {importState === 'queued' ? 'Import queued - refresh in ~2 min' : importState === 'busy' ? 'Queuing...' : `Import ${upper} into coverage`}
                </button>
                <div className="hint">
                  Fetches public filings, fundamentals, peer ratios and the last 7 days of news for {upper}.
                </div>
                {importState === 'error' && (
                  <div className="dim" style={{ color: 'var(--down)', fontSize: 11.5 }}>
                    The last request did not complete. Please try again in a moment.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {view === 'ai' && (
        <AIAnalyst upper={upper} prompt={aiPrompt} onPromptConsumed={() => setAiPrompt(null)} />
      )}

      {view === 'dependencies' && (
        <DependenciesPanel
          symbol={upper}
          name={analysis?.name ?? instrument?.name}
          marketCap={analysis?.marketCap ?? instrument?.marketCap ?? null}
        />
      )}

      {view === 'concalls' && (<ConcallPanel symbol={upper} peers={peerList} industry={analysis?.industry ?? null} sector={sectorKey} />)}

      {view === 'news' && <SectorNews symbol={upper} />}
    </div>
    </BasisProvider>
  );
}


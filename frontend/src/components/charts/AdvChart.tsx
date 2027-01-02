// Google-Finance-style chart over real Yahoo OHLCV from /api/chart.
// Line is the default across ranges. Users can switch to candles and their
// choice is remembered for the next visit.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { HistoryRow, NewsArticle } from '../../types';
import { sma, ema } from '../../indicators';
import { fmtCompact, fmt, timeAgo } from '../../format';
import { loadSymbolEvents, type ChartDiv, type ChartEarn } from '../../lib/chartEvents';
import { formatAxisReturn, returnFromPrice } from '../../lib/priceAxisReturn';
import { applyLiveQuote } from '../../lib/liveSeries';
import { useLive } from '../../ws';
import { filterRelevantNews } from '../../lib/newsRelevance';
import { techInfoFor } from '../../lib/techInfo';
import { chartDateShowsYear, formatChartDateLabel, type ChartRangeId } from '../../lib/chartDates';
import InfoTip from '../InfoTip';

const RANGES = [
  { id: '1d', label: '1D' },
  { id: '5d', label: '5D' },
  { id: '1mo', label: '1M' },
  { id: '6mo', label: '6M' },
  { id: '1y', label: '1Y' },
  { id: '3y', label: '3Y' },
  { id: '5y', label: '5Y' },
  { id: '10y', label: '10Y' },
  { id: 'max', label: 'MAX' },
] as const;

type RangeId = (typeof RANGES)[number]['id'];
type ChartStyle = 'candle' | 'line';

const STYLE_KEY = 'tradealgo.chart.style';
const STYLE_EVENT = 'tradealgo-chart-style';

function readStyle(): ChartStyle | null {
  try {
    const v = localStorage.getItem(STYLE_KEY);
    return v === 'line' || v === 'candle' ? v : null;
  } catch {
    return null;
  }
}

function useChartStyle(): [ChartStyle | null, (next: ChartStyle) => void] {
  const [style, setStyle] = useState<ChartStyle | null>(readStyle);
  useEffect(() => {
    const onStyle = (e: Event) => {
      const next = (e as CustomEvent<ChartStyle>).detail;
      if (next === 'line' || next === 'candle') setStyle(next);
    };
    window.addEventListener(STYLE_EVENT, onStyle);
    return () => window.removeEventListener(STYLE_EVENT, onStyle);
  }, []);
  const choose = (next: ChartStyle) => {
    setStyle(next);
    try { localStorage.setItem(STYLE_KEY, next); } catch { /* private mode */ }
    window.dispatchEvent(new CustomEvent(STYLE_EVENT, { detail: next }));
  };
  return [style, choose];
}

export const ADV_RANGES = RANGES;
export type AdvRangeId = RangeId;

const PAD_L = 8;
const PAD_R = 96;
const PAD_T = 22;
const VOL_H = 52;
const FOOTER = 22;
const AXIS = 13;
const SNAP_SEC = 5 * 86400;

interface ChartMark {
  i: number;
  kind: 'E' | 'D' | 'N';
  upcoming: boolean;
  beat: boolean | null;
  label: string;
  lines: string[];
  /** Full list behind the bar's news marker, used by the pinned reader. */
  articles?: NewsArticle[];
  xNudge: number;
}

function surprisePct(actual: number | null, est: number | null): string | null {
  if (actual == null || est == null || est === 0) return null;
  const p = ((actual - est) / Math.abs(est)) * 100;
  return `${p >= 0 ? '+' : ''}${p.toFixed(1)}%`;
}

function beatOf(actual: number | null, est: number | null): boolean | null {
  if (actual == null || est == null) return null;
  return actual >= est;
}

function earnLines(e: ChartEarn): string[] {
  const epsSurp = surprisePct(e.eps, e.epsEst);
  const revSurp = surprisePct(e.revenue, e.revenueEst);
  const lines = [
    e.upcoming ? `Next earnings${e.period ? ` - ${e.period}` : ''}` : `Earnings${e.period ? ` - ${e.period}` : ''}`,
  ];
  if (e.eps != null || e.epsEst != null) {
    lines.push(`EPS ${e.eps != null ? fmt(e.eps) : '-'} vs ${e.epsEst != null ? fmt(e.epsEst) : '-'}${epsSurp ? ` - ${epsSurp}` : ''}`);
  }
  if (e.revenue != null || e.revenueEst != null) {
    lines.push(`Revenue ${e.revenue != null ? fmtCompact(e.revenue) : '-'} vs ${e.revenueEst != null ? fmtCompact(e.revenueEst) : '-'}${revSurp ? ` - ${revSurp}` : ''}`);
  }
  return lines;
}

function divLines(d: ChartDiv): string[] {
  return [
    d.upcoming ? 'Upcoming dividend' : 'Dividend',
    d.amount != null ? `Rs ${fmt(d.amount)} ex-date` : 'Ex-date',
  ];
}

/** Average volume of the `count` bars ending just before `end`. */
function averageVolume(rows: HistoryRow[], end: number, count: number): number | null {
  const from = Math.max(0, end - count);
  const values = rows
    .slice(from, end)
    .map((row) => row.v)
    .filter((value) => value > 0);
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Daily charts say "daily / weekly"; longer-range charts adjust the word. */
function barUnit(rows: HistoryRow[]): 'day' | 'week' | 'month' {
  const gaps: number[] = [];
  for (let i = Math.max(1, rows.length - 20); i < rows.length; i += 1) {
    const gap = rows[i].t - rows[i - 1].t;
    if (gap > 0) gaps.push(gap);
  }
  gaps.sort((a, b) => a - b);
  const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 86_400;
  if (median >= 20 * 86_400) return 'month';
  if (median >= 4 * 86_400) return 'week';
  return 'day';
}

function volumeRatioText(value: number): string {
  if (!Number.isFinite(value)) return '-';
  return `${value.toFixed(value >= 10 ? 0 : 1)}x`;
}

function nearestBar(rows: HistoryRow[], t: number): number | null {
  if (!rows.length) return null;
  if (t < rows[0].t - SNAP_SEC || t > rows[rows.length - 1].t + SNAP_SEC) return null;
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < rows.length; i++) {
    const d = Math.abs(rows[i].t - t);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function newsTime(article: NewsArticle): number | null {
  const ms = Date.parse(article.publishedAt);
  if (!Number.isFinite(ms)) return null;
  return Math.floor(ms / 1000);
}

function istDate(epochSec: number): Date {
  return new Date(epochSec * 1000);
}

function fmtT(d: Date, range: ChartRangeId): string {
  return formatChartDateLabel(d.getTime() / 1000, range);
}

function ChartStyleTabs({ asLine, onChoose }: { asLine: boolean; onChoose: (next: ChartStyle) => void }) {
  return (
    <div className="range-tabs chart-style-tabs" role="group" aria-label="Chart type">
      <button type="button" aria-pressed={asLine} className={asLine ? 'active' : ''} onClick={() => onChoose('line')}>Line</button>
      <button type="button" aria-pressed={!asLine} className={asLine ? '' : 'active'} onClick={() => onChoose('candle')}>Candle</button>
    </div>
  );
}

function linePath(xs: number[], ys: (number | null)[]): string {
  const pts: string[] = [];
  let started = false;
  for (let i = 0; i < ys.length; i++) {
    if (ys[i] == null) continue;
    pts.push(`${started ? 'L' : 'M'}${xs[i].toFixed(1)},${ys[i]!.toFixed(1)}`);
    started = true;
  }
  return pts.join(' ');
}

export default function AdvChart({
  symbol,
  rows: history,
  livePrice,
  liveTs,
  prevClose,
  range,
  onRangeChange,
  marketLabel = 'NSE',
}: {
  symbol: string;
  rows: HistoryRow[];
  livePrice?: number | null;
  /** Quote time in ms. The last candle moves with this print, and a new bar is added once the current one has elapsed. */
  liveTs?: number | null;
  prevClose?: number | null;
  range: RangeId;
  onRangeChange?: (r: RangeId) => void;
  marketLabel?: string;
}) {
  const allRows = useMemo(
    () => applyLiveQuote(history, livePrice, liveTs, range),
    [history, livePrice, liveTs, range],
  );
  const totalRows = allRows.length;
  const [win, setWin] = useState<{ s: number; e: number } | null>(null);
  const [isFull, setIsFull] = useState(false);
  const [fullH, setFullH] = useState(520);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ x: number; s: number; e: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const pointersRef = useRef<Map<number, number>>(new Map());
  const pinchRef = useRef<{ dist: number; s: number; e: number } | null>(null);
  const winStart = win ? Math.max(0, Math.min(win.s, Math.max(0, totalRows - 1))) : 0;
  const winEnd = win ? Math.max(winStart, Math.min(win.e, Math.max(0, totalRows - 1))) : Math.max(0, totalRows - 1);
  const rows = useMemo(
    () => (totalRows ? allRows.slice(winStart, winEnd + 1) : []),
    [allRows, winStart, winEnd, totalRows],
  );
  const [w, setW] = useState(640);
  const [hoverI, setHoverI] = useState<number | null>(null);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [pinned, setPinned] = useState(false);
  const [newsOpen, setNewsOpen] = useState(false);
  const [events, setEvents] = useState<{ earnings: ChartEarn[]; dividends: ChartDiv[] } | null>(null);
  const rawNews = useLive((s) => s.newsBySymbol[symbol]);
  const instruments = useLive((s) => s.instruments);
  // The bucket is filtered at ingestion too; filtering again here also covers
  // articles that arrived before the instrument list did.
  const news = useMemo(
    () => filterRelevantNews(rawNews ?? [], symbol, instruments),
    [rawNews, symbol, instruments],
  );
  const [style, chooseStyle] = useChartStyle();
  const areaGradId = `adv-area-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const apply = () => {
      const next = Math.max(280, Math.floor(el.clientWidth));
      setW((prev) => (Math.abs(prev - next) < 2 ? prev : next));
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [rows.length, isFull]);

  useEffect(() => {
    let cancelled = false;
    setEvents(null);
    loadSymbolEvents(symbol).then((ev) => {
      if (!cancelled) setEvents(ev);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  // A pinned tooltip belongs to one bar/range. Clear it when either changes.
  useEffect(() => {
    setPinned(false);
    setNewsOpen(false);
    setHoverI(null);
    setHoverX(null);
    setWin(null);
    dragRef.current = null;
    pinchRef.current = null;
    pointersRef.current.clear();
  }, [symbol, range]);

  // Keep the zoomed window valid as live bars arrive.
  useEffect(() => {
    setWin((prev) => {
      if (!prev) return prev;
      const max = Math.max(0, totalRows - 1);
      const s = Math.max(0, Math.min(prev.s, max));
      const e = Math.max(s, Math.min(prev.e, max));
      if (s === prev.s && e === prev.e) return prev;
      return e - s >= 4 ? { s, e } : null;
    });
  }, [totalRows]);

  useEffect(() => {
    const onChange = () => setIsFull(document.fullscreenElement === containerRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    if (!isFull) return;
    const size = () => setFullH(Math.max(420, window.innerHeight - 190));
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.fullscreenElement) setIsFull(false);
    };
    size();
    window.addEventListener('resize', size);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', size);
      window.removeEventListener('keydown', onKey);
    };
  }, [isFull]);

  const setZoomWindow = (s: number, e: number) => {
    if (totalRows <= 1) return;
    const span = Math.max(5, Math.min(totalRows, e - s + 1));
    if (span >= totalRows) {
      setWin(null);
      return;
    }
    const start = Math.max(0, Math.min(s, totalRows - span));
    setWin({ s: start, e: start + span - 1 });
  };

  const zoomAt = (factor: number, anchorFrac = 0.5) => {
    if (totalRows <= 1) return;
    const curSpan = winEnd - winStart + 1;
    const newSpan = Math.max(5, Math.min(totalRows, Math.round(curSpan * factor)));
    if (newSpan >= totalRows) {
      setWin(null);
      return;
    }
    const anchor = winStart + Math.max(0, Math.min(1, anchorFrac)) * Math.max(0, curSpan - 1);
    const s = Math.round(anchor - Math.max(0, Math.min(1, anchorFrac)) * (newSpan - 1));
    setZoomWindow(s, s + newSpan - 1);
  };

  // Wheel / trackpad zoom around the cursor (TradingView-style).
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || totalRows <= 5) return;
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) < 1) return;
      event.preventDefault();
      const rect = event.currentTarget instanceof Element ? event.currentTarget.getBoundingClientRect() : el.getBoundingClientRect();
      const frac = rect.width > 0 ? Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)) : 0.5;
      const curSpan = winEnd - winStart + 1;
      const factor = event.deltaY < 0 ? 0.8 : 1.25;
      const newSpan = Math.max(5, Math.min(totalRows, Math.round(curSpan * factor)));
      if (newSpan >= totalRows) {
        setWin(null);
        return;
      }
      const anchor = winStart + frac * Math.max(0, curSpan - 1);
      const s = Math.round(anchor - frac * (newSpan - 1));
      setZoomWindow(s, s + newSpan - 1);
      setPinned(false);
      setHoverI(null);
      setHoverX(null);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
      return;
    }
    if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => setIsFull((v) => !v));
    } else {
      setIsFull((v) => !v);
    }
  };

  // Clicking anywhere outside the chart closes the pinned card.
  useEffect(() => {
    if (!pinned) return;
    const onOutside = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setPinned(false);
        setNewsOpen(false);
        setHoverI(null);
        setHoverX(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [pinned]);

  const isDay = range === '1d';
  const asLine = style ? style === 'line' : true;
  const closes = useMemo(() => rows.map((r) => r.c), [rows]);
  // Indicators are computed on the full series so zooming into a sub-window
  // keeps SMA200 / EMA21 values identical to the full chart.
  const allCloses = useMemo(() => allRows.map((r) => r.c), [allRows]);
  const sma20All = useMemo(() => sma(allCloses, 20), [allCloses]);
  const sma50All = useMemo(() => sma(allCloses, 50), [allCloses]);
  const sma200All = useMemo(() => sma(allCloses, 200), [allCloses]);
  const ema21All = useMemo(() => ema(allCloses, 21), [allCloses]);
  const sma20 = useMemo(() => sma20All.slice(winStart, winEnd + 1), [sma20All, winStart, winEnd]);
  const sma50 = useMemo(() => sma50All.slice(winStart, winEnd + 1), [sma50All, winStart, winEnd]);
  const sma200 = useMemo(() => sma200All.slice(winStart, winEnd + 1), [sma200All, winStart, winEnd]);
  const ema21 = useMemo(() => ema21All.slice(winStart, winEnd + 1), [ema21All, winStart, winEnd]);

  const h = isFull ? fullH : isDay ? 360 : 400;
  const plotW = Math.max(1, w - PAD_L - PAD_R);
  const CHART_H = h - PAD_T - VOL_H - FOOTER;

  if (!rows.length) {
    return (
      <div className="advchart">
        <div className="advchart-head">
          <span className="advchart-title">{symbol} - {RANGES.find((r) => r.id === range)?.label}</span>
          <span className="advchart-sub">no data for this range yet</span>
        </div>
        <div className="advchart-controls" style={{ marginTop: 8 }}>
          <ChartStyleTabs asLine={asLine} onChoose={chooseStyle} />
          {onRangeChange && (
            <div className="range-tabs">
              {RANGES.map((r) => (
                <button key={r.id} type="button" aria-pressed={range === r.id} className={range === r.id ? 'active' : ''} onClick={() => onRangeChange(r.id)}>
                  {r.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const minP = Math.min(...rows.map((r) => (asLine ? r.c : r.l)));
  const maxP = Math.max(...rows.map((r) => (asLine ? r.c : r.h)));
  const sessionRefClose = rows[0].o;
  const pad = (maxP - minP || 1) * 0.08;
  const low = Math.min(minP, isDay ? sessionRefClose : minP) - pad;
  const high = Math.max(maxP, isDay ? sessionRefClose : maxP) + pad;
  const maxV = Math.max(...rows.map((r) => r.v), 1);

  const x = (i: number): number => PAD_L + (rows.length <= 1 ? plotW / 2 : (i / (rows.length - 1)) * plotW);
  const y = (v: number): number => PAD_T + ((high - v) / (high - low || 1)) * CHART_H;
  const sv = (i: number): number => h - FOOTER - (rows[i].v / maxV) * VOL_H;
  const xs = rows.map((_, i) => x(i));

  const cw = Math.max(1, Math.min(8, (plotW / rows.length) * 0.62));
  const gridLines = 4;
  const priceTicks = Array.from({ length: gridLines + 1 }, (_, k) => low + ((high - low) / gridLines) * k);

  const last = rows[rows.length - 1];
  const first = rows[0];
  const ref = isDay ? sessionRefClose : first.o;
  const end = livePrice && livePrice > 0 ? livePrice : last.c;
  const upG = end >= ref;

  const marks = (() => {
    const out: ChartMark[] = [];
    const used = new Set<string>();
    const push = (mark: ChartMark) => {
      const key = `${mark.kind}:${mark.i}`;
      if (used.has(key)) return;
      used.add(key);
      out.push(mark);
    };
    for (const e of events?.earnings ?? []) {
      const i = nearestBar(rows, e.t);
      if (i == null) continue;
      const beat = e.upcoming ? null : beatOf(e.eps, e.epsEst) ?? beatOf(e.revenue, e.revenueEst);
      push({ i, kind: 'E', upcoming: Boolean(e.upcoming), beat, label: 'E', lines: earnLines(e), xNudge: 0 });
    }
    for (const d of events?.dividends ?? []) {
      const i = nearestBar(rows, d.t);
      if (i == null) continue;
      push({ i, kind: 'D', upcoming: Boolean(d.upcoming), beat: null, label: 'D', lines: divLines(d), xNudge: 0 });
    }
    // News only marks a bar it actually belongs to. Snapping by nearest bar
    // alone (within 5 days) piled a week of stories onto the first bar.
    const gaps: number[] = [];
    for (let i = 1; i < rows.length; i++) {
      const gap = rows[i].t - rows[i - 1].t;
      if (gap > 0) gaps.push(gap);
    }
    gaps.sort((a, b) => a - b);
    const barSpan = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 86400;
    const istDay = (sec: number): string =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(sec * 1000));
    const newsBarFor = (t: number): number | null => {
      const i = nearestBar(rows, t);
      if (i == null) return null;
      if (Math.abs(rows[i].t - t) <= barSpan) return i;
      // Pre-open / after-hours stories still belong to that day's edge bar.
      if (i === 0 && istDay(t) === istDay(rows[0].t)) return i;
      if (i === rows.length - 1 && istDay(t) === istDay(rows[rows.length - 1].t)) return i;
      return null;
    };
    const newsByBar = new Map<number, NewsArticle[]>();
    for (const article of news ?? []) {
      const t = newsTime(article);
      if (t == null) continue;
      const i = newsBarFor(t);
      if (i == null) continue;
      const list = newsByBar.get(i) ?? [];
      list.push(article);
      newsByBar.set(i, list);
    }
    for (const [i, articles] of newsByBar) {
      const titles = articles.slice(0, 3).map((a) => a.title);
      const extra = articles.length > 3 ? [`+${articles.length - 3} more`] : [];
      push({
        i,
        kind: 'N',
        upcoming: false,
        beat: null,
        label: String(articles.length),
        lines: [`News - ${articles.length}`, ...titles, ...extra],
        articles,
        xNudge: used.has(`E:${i}`) ? 16 : 0,
      });
    }
    return out;
  })();

  const hrow = hoverI != null ? rows[hoverI] : null;
  const hoverReturn = hrow ? returnFromPrice(hrow.c, end) : null;
  const hoverReturnText = formatAxisReturn(hoverReturn);
  const hoverReturnTitle = hrow
    ? `Return if bought at ${fmt(hrow.c)}, held to latest ${fmt(end)}`
    : undefined;
  const hoverMarks = hoverI == null ? [] : marks.filter((m) => m.i === hoverI);
  const volumeCompare = (() => {
    if (!hrow || hoverI == null || isDay || range === '5d') return null;
    const unit = barUnit(rows);
    const near = averageVolume(rows, hoverI, 5);
    const far = averageVolume(rows, hoverI, 20);
    if (near == null && far == null) return null;
    const farLabel = unit === 'day' ? 'daily avg' : `20-${unit} avg`;
    const nearLabel = unit === 'day' ? 'weekly avg' : `5-${unit} avg`;
    const title =
      unit === 'day'
        ? 'Volume versus the previous 20 sessions (daily avg) and 5 sessions (weekly avg)'
        : `Volume versus the previous 20 ${unit}s and 5 ${unit}s`;
    return { near, far, farLabel, nearLabel, title };
  })();
  const lastSma20 = sma20[sma20.length - 1];
  const lastSma50 = sma50[sma50.length - 1];
  const lastSma200 = sma200[sma200.length - 1];
  const lastEma21 = ema21[ema21.length - 1];

  const tickIdx = (n: number, steps = gridLines): number =>
    Math.max(0, Math.min(rows.length - 1, Math.round((rows.length - 1) * (n / steps))));
  // Long-range labels include the year; use fewer ticks on narrow charts so
  // they do not collide.
  const timeGridLines = chartDateShowsYear(range) && w < 560 ? 2 : gridLines;
  const timeTicks = Array.from({ length: timeGridLines + 1 }, (_, k) => tickIdx(k, timeGridLines));

  const lineYs = closes.map((c) => y(c));
  const areaD = `${linePath(xs, lineYs)} L${xs[xs.length - 1].toFixed(1)},${(PAD_T + CHART_H).toFixed(1)} L${xs[0].toFixed(1)},${(PAD_T + CHART_H).toFixed(1)} Z`;
  const stroke = upG ? 'var(--up)' : 'var(--down)';

  return (
    <div className={`advchart${isFull ? ' is-full' : ''}`} ref={containerRef}>
      <div className="advchart-head">
        <div>
          <div className="advchart-title">{symbol} · {RANGES.find((r) => r.id === range)?.label} · {marketLabel}</div>
          <div className="advchart-sub">
            <span className="advchart-ret-lbl">{isDay ? 'Session change' : 'Range change'}</span>{' '}
            <span className={upG ? 'up' : 'down'}>
              {(end - ref) >= 0 ? '+' : ''}{fmt(end - ref)} ({ref > 0 ? `${end >= ref ? '+' : ''}${(((end - ref) / ref) * 100).toFixed(2)}` : '0'}%)
            </span>
          </div>
        </div>
        <div className="advchart-controls">
          <ChartStyleTabs asLine={asLine} onChoose={chooseStyle} />
          <div className="range-tabs" role="group" aria-label="Chart range">
            {onRangeChange
              ? RANGES.map((r) => (
                  <button key={r.id} type="button" aria-pressed={range === r.id} className={range === r.id ? 'active' : ''} onClick={() => onRangeChange(r.id)}>
                    {r.label}
                  </button>
                ))
              : (
                <span className="dim" style={{ fontSize: 12.5, fontFamily: "'IBM Plex Mono', monospace" }}>
                  {RANGES.find((r) => r.id === range)?.label} - {marketLabel}
                </span>
              )}
          </div>
          <div className="advchart-tools" role="group" aria-label="Chart zoom and view controls">
            <button type="button" onClick={() => zoomAt(0.75)} title="Zoom in" aria-label="Zoom in">+</button>
            <button type="button" onClick={() => zoomAt(1.33)} title="Zoom out" aria-label="Zoom out">−</button>
            <button type="button" onClick={() => setWin(null)} disabled={!win} title="Show the full range" aria-label="Reset zoom">Reset</button>
            <button
              type="button"
              className="advchart-icon-btn"
              onClick={toggleFullscreen}
              title={isFull ? 'Exit full screen' : 'Open chart full screen'}
              aria-label={isFull ? 'Exit full screen' : 'Full screen'}
            >
              <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                {isFull ? (
                  <>
                    <path d="M6 2v4H2" />
                    <path d="M10 2v4h4" />
                    <path d="M14 10h-4v4" />
                    <path d="M2 10h4v4" />
                  </>
                ) : (
                  <>
                    <path d="M2 6V2h4" />
                    <path d="M10 2h4v4" />
                    <path d="M14 10v4h-4" />
                    <path d="M6 14H2v-4" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>

      <div
        className="advchart-body"
        ref={wrapRef}
        onMouseLeave={() => {
          if (pinned) return;
          setHoverI(null);
          setHoverX(null);
        }}
      >
        <svg
          width="100%"
          height={h}
          viewBox={`0 0 ${Math.max(w, 1)} ${h}`}
          preserveAspectRatio="xMidYMid meet"
          style={{ width: '100%', height: h, display: 'block' }}
          onPointerDown={(e) => {
            const svg = e.currentTarget as SVGSVGElement;
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            pointersRef.current.set(e.pointerId, e.clientX);
            if (pointersRef.current.size === 2) {
              const xs2 = [...pointersRef.current.values()];
              pinchRef.current = { dist: Math.abs(xs2[0] - xs2[1]), s: winStart, e: winEnd };
              dragRef.current = null;
              return;
            }
            if (pinned || totalRows < 2) return;
            dragRef.current = { x: e.clientX, s: winStart, e: winEnd, moved: false };
            try {
              svg.setPointerCapture(e.pointerId);
            } catch {
              // pointer capture unavailable
            }
          }}
          onPointerMove={(e) => {
            const svg = e.currentTarget as SVGSVGElement;
            if (pointersRef.current.has(e.pointerId)) {
              pointersRef.current.set(e.pointerId, e.clientX);
            }
            if (pinchRef.current && pointersRef.current.size === 2) {
              const [a, b] = [...pointersRef.current.values()];
              const rect = svg.getBoundingClientRect();
              const p = pinchRef.current;
              const ratio = Math.abs(a - b) / Math.max(1, p.dist);
              const span = p.e - p.s + 1;
              const newSpan = Math.max(5, Math.min(totalRows, Math.round(span / Math.max(0.05, ratio))));
              if (newSpan >= totalRows) {
                setWin(null);
              } else {
                const mid = rect.width > 0 ? Math.max(0, Math.min(1, ((a + b) / 2 - rect.left) / rect.width)) : 0.5;
                const anchor = p.s + mid * Math.max(0, span - 1);
                const ns = Math.round(anchor - mid * (newSpan - 1));
                setZoomWindow(ns, ns + newSpan - 1);
              }
              setPinned(false);
              setHoverI(null);
              setHoverX(null);
              return;
            }
            const drag = dragRef.current;
            if (drag) {
              const dx = e.clientX - drag.x;
              if (Math.abs(dx) > 3) drag.moved = true;
              if (drag.moved) {
                const rect = svg.getBoundingClientRect();
                const span = drag.e - drag.s;
                if (span < totalRows - 1) {
                  const frac = dx / Math.max(1, rect.width);
                  const shift = -Math.round(frac * span);
                  const ns = Math.max(0, Math.min(totalRows - 1 - span, drag.s + shift));
                  setWin({ s: ns, e: ns + span });
                }
                suppressClickRef.current = true;
                setHoverI(null);
                setHoverX(null);
                return;
              }
            }
            if (pinned) return;
            const rect = svg.getBoundingClientRect();
            if (rect.width <= 0 || rows.length <= 0) return;
            // Map CSS pixels into viewBox space so the crosshair matches the
            // candle under the cursor even when the SVG is stretched (preserveAspectRatio=none).
            const viewX = ((e.clientX - rect.left) / rect.width) * Math.max(w, 1);
            const t = (viewX - PAD_L) / plotW;
            const i = Math.round(t * Math.max(rows.length - 1, 1));
            setHoverI(i >= 0 && i < rows.length ? i : null);
            setHoverX(e.clientX - rect.left);
          }}
          onPointerUp={(e) => {
            pointersRef.current.delete(e.pointerId);
            if (pointersRef.current.size < 2) pinchRef.current = null;
            dragRef.current = null;
            try {
              (e.currentTarget as SVGSVGElement).releasePointerCapture(e.pointerId);
            } catch {
              // not captured
            }
            if (suppressClickRef.current) {
              window.setTimeout(() => {
                suppressClickRef.current = false;
              }, 0);
            }
          }}
          onPointerCancel={(e) => {
            pointersRef.current.delete(e.pointerId);
            if (pointersRef.current.size < 2) pinchRef.current = null;
            dragRef.current = null;
          }}
          onDoubleClick={(e) => {
            e.preventDefault();
            setWin(null);
            setPinned(false);
            setHoverI(null);
            setHoverX(null);
          }}
          onClick={(e) => {
            if (suppressClickRef.current || pinned) return;
            const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
            if (rect.width <= 0 || rows.length <= 0) return;
            const viewX = ((e.clientX - rect.left) / rect.width) * Math.max(w, 1);
            const i = Math.round(((viewX - PAD_L) / plotW) * Math.max(rows.length - 1, 1));
            if (i < 0 || i >= rows.length) return;
            setHoverI(i);
            setHoverX(e.clientX - rect.left);
            setPinned(true);
            setNewsOpen(false);
          }}
      >
          <title>
            {symbol} price chart. Hover or tap a bar for its price and the return from that price to the latest price ({fmt(end)}).
          </title>
          {asLine && (
            <defs>
              <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
                <stop offset="55%" stopColor={stroke} stopOpacity="0.07" />
                <stop offset="100%" stopColor={stroke} stopOpacity="0" />
              </linearGradient>
            </defs>
          )}

          {priceTicks.map((p, k) => {
            const ty = y(p);
            return (
              <g key={k}>
                <line className="adv-grid" x1={PAD_L} y1={ty} x2={w - PAD_R} y2={ty} stroke="var(--line)" strokeWidth="1" />
                <text className="adv-axis-label" x={w - 8} y={ty} fill="var(--dim)" textAnchor="end" dominantBaseline="middle" style={{ fontSize: AXIS, fontFamily: 'var(--font-mono)' }}>
                  {fmt(p)}
                </text>
              </g>
            );
          })}
          {timeTicks.map((ti, k) => {
            const edge = k === 0 ? 'start' : k === timeTicks.length - 1 ? 'end' : 'middle';
            const tx = k === 0 ? PAD_L : k === timeTicks.length - 1 ? w - PAD_R : x(ti);
            return (
              <text key={k} className="adv-axis-label" x={tx} y={h - 6} fill="var(--dim)" textAnchor={edge} style={{ fontSize: AXIS, fontFamily: 'var(--font-mono)' }}>
                {fmtT(istDate(rows[ti].t), range)}
              </text>
            );
          })}

          {rows.map((r, i) => (
            <rect
              key={`v${i}`}
              className="adv-vol-bar"
              x={x(i) - cw / 2}
              y={sv(i)}
              width={cw}
              height={h - FOOTER - sv(i)}
              rx={1}
              fill={r.c >= r.o ? 'var(--up)' : 'var(--down)'}
              opacity={asLine ? '0.18' : '0.28'}
            />
          ))}

          {isDay && sessionRefClose > low && sessionRefClose < high && (
            <g>
              <line x1={PAD_L} x2={w - PAD_R} y1={y(sessionRefClose)} y2={y(sessionRefClose)} stroke="var(--line2)" strokeWidth="1" strokeDasharray="4 4" />
            </g>
          )}

          {asLine ? (
            <g>
              <path className="adv-line-area" d={areaD} fill={`url(#${areaGradId})`} />
              <path className="adv-line-stroke" d={linePath(xs, lineYs)} fill="none" stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
              {!hrow && (
                <circle
                  className="adv-line-last"
                  cx={xs[xs.length - 1]}
                  cy={y(last.c)}
                  r="3.6"
                  fill={stroke}
                  stroke="var(--panel)"
                  strokeWidth="2"
                />
              )}
            </g>
          ) : (
            <>
              {!isDay && [
                { data: sma20, color: 'var(--amber)', label: 'SMA20' },
                { data: sma50, color: 'var(--violet)', label: 'SMA50' },
                { data: sma200, color: 'var(--muted)', label: 'SMA200' },
                { data: ema21, color: 'var(--text)', label: 'EMA21' },
              ]
                .filter((s) => s.data.some((v) => v != null))
                .map((s) => {
                  const d = linePath(xs, s.data.map((v) => (v == null ? null : y(v))));
                  if (!d) return null;
                  return <path key={s.label} d={d} fill="none" stroke={s.color} strokeWidth="1.1" strokeDasharray={s.label === 'EMA21' ? '3 3' : undefined} opacity="0.85" />;
                })}
              {rows.map((r, i) => {
                const up = r.c >= r.o;
                const cl = up ? 'var(--up)' : 'var(--down)';
                return (
                  <g key={i}>
                    {r.h !== r.l && <line x1={x(i)} x2={x(i)} y1={y(r.h)} y2={y(r.l)} stroke={cl} strokeWidth="1" />}
                    <rect x={x(i) - cw / 2} y={Math.min(y(r.o), y(r.c))} width={cw} height={Math.max(1, Math.abs(y(r.o) - y(r.c)))} fill={cl} />
                  </g>
                );
              })}
            </>
          )}

          {marks.map((m, n) => {
            const cx = x(m.i) + m.xNudge;
            const onPrice = m.kind === 'D';
            const cy = onPrice
              ? Math.max(PAD_T + 10, y(rows[m.i].h) - 12)
              : h - FOOTER - VOL_H + 10;
            const fill = m.kind === 'D' ? 'var(--amber)' : m.kind === 'N' ? 'var(--violet)' : m.upcoming ? 'var(--panel)' : m.beat === false ? 'var(--down)' : 'var(--up)';
            const ink = m.upcoming && m.kind === 'E' ? 'var(--amber)' : 'var(--text)';
            if (m.kind === 'N') {
              return (
                <g key={`${m.kind}-${m.i}-${n}`} className="adv-event adv-event-news">
                  <title>{m.lines[0]}</title>
                  <circle cx={cx} cy={cy} r="3.2" fill="var(--violet)" stroke="var(--panel)" strokeWidth="1.2" />
                </g>
              );
            }
            return (
              <g key={`${m.kind}-${m.i}-${n}`} className="adv-event">
                <title>{m.lines[0]}</title>
                <circle cx={cx} cy={cy} r="6.6" fill={fill} stroke={m.upcoming ? 'var(--amber)' : 'var(--panel)'} strokeWidth="1.8" />
                <text x={cx} y={cy + 3.6} textAnchor="middle" fill={ink} style={{ fontSize: 10.5, fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                  {m.label}
                </text>
              </g>
            );
          })}

          {hrow && hoverI != null && (
            <g>
              <line className="adv-cross" x1={x(hoverI)} x2={x(hoverI)} y1={PAD_T} y2={h - FOOTER} stroke="var(--muted)" strokeWidth="1" />
              <circle cx={x(hoverI)} cy={y(hrow.c)} r="8" fill={stroke} opacity="0.14" />
              <circle className="adv-hover-dot" cx={x(hoverI)} cy={y(hrow.c)} r="3.6" fill={stroke} stroke="var(--panel)" strokeWidth="2" />
            </g>
          )}
        </svg>
        {hrow && hoverX != null && (
          <div
            className={`advchart-tip${pinned ? ' pinned' : ''}${newsOpen ? ' expanded' : ''}`}
            style={{ left: Math.min(Math.max(hoverX, 128), Math.max(w - 128, 128)) }}
          >
            {pinned && (
              <button
                type="button"
                className="advchart-tip-close"
                aria-label="Close chart details"
                onClick={() => {
                  setPinned(false);
                  setNewsOpen(false);
                  setHoverI(null);
                  setHoverX(null);
                }}
              >
                x
              </button>
            )}
            <div className="advchart-tip-time">{fmtT(istDate(hrow.t), range)}</div>
            {asLine ? (
              <div className="advchart-tip-price-row">
                <span className="advchart-tip-price">{fmt(hrow.c)}</span>
                {hoverReturnText && hoverReturn != null && (
                  <span
                    className={`advchart-tip-return ${hoverReturn >= 0 ? 'up' : 'down'}`}
                    title={hoverReturnTitle}
                  >
                    {hoverReturnText}
                  </span>
                )}
              </div>
            ) : (
              <div className="advchart-tip-ohlc">
                <span>O <b>{fmt(hrow.o)}</b></span>
                <span>H <b className="up">{fmt(hrow.h)}</b></span>
                <span>L <b className="down">{fmt(hrow.l)}</b></span>
                <span>
                  C <b>{fmt(hrow.c)}</b>
                  {hoverReturnText && hoverReturn != null && (
                    <b
                      className={`advchart-tip-return ${hoverReturn >= 0 ? 'up' : 'down'}`}
                      title={hoverReturnTitle}
                    >
                      {' '}{hoverReturnText}
                    </b>
                  )}
                </span>
              </div>
            )}
            <div className="advchart-tip-vol">
              Vol <b>{hrow.v.toLocaleString('en-IN')}</b>
              <span className="dim">({fmtCompact(hrow.v)})</span>
              {volumeCompare && (
                <div className="advchart-tip-vol-avg" title={volumeCompare.title}>
                  {volumeCompare.far != null && (
                    <span>
                      <b>{volumeRatioText(hrow.v / volumeCompare.far)}</b> {volumeCompare.farLabel}
                    </span>
                  )}
                  {volumeCompare.near != null && (
                    <span>
                      <b>{volumeRatioText(hrow.v / volumeCompare.near)}</b> {volumeCompare.nearLabel}
                    </span>
                  )}
                </div>
              )}
            </div>
            {hoverMarks.map((m, n) => (
              <div key={n} className={`advchart-tip-event${m.kind === 'N' ? ' advchart-tip-news' : ''}`}>
                {m.kind === 'N' && m.articles?.length ? (
                  <>
                    <div className="advchart-tip-news-head">
                      <span>News - {m.articles.length}</span>
                      <button
                        type="button"
                        className="advchart-tip-more"
                        onClick={() => {
                          setPinned(true);
                          setNewsOpen((open) => !open);
                        }}
                      >
                        {newsOpen ? 'Show less' : 'Read more'}
                      </button>
                    </div>
                    {newsOpen ? (
                      <div className="advchart-tip-news-full">
                        {m.articles.map((article, ai) => {
                          const ts = Date.parse(article.publishedAt);
                          return (
                            <a
                              key={`${article.url}-${ai}`}
                              href={article.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {article.title}
                              <span className="advchart-tip-news-meta">
                                {Number.isFinite(ts) ? timeAgo(ts) : ''}
                              </span>
                            </a>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="advchart-tip-news-title">{m.articles[0].title}</div>
                    )}
                  </>
                ) : (
                  m.lines.map((line, li) => (
                    <div key={li} className={li === 0 ? 'advchart-tip-event-title' : ''}>{line}</div>
                  ))
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="advchart-footer">
        <span>O {fmt(hrow?.o ?? last.o)}</span>
        <span>H <span className="up">{fmt(hrow?.h ?? last.h)}</span></span>
        <span>L <span className="down">{fmt(hrow?.l ?? last.l)}</span></span>
        <span>C {fmt(hrow?.c ?? last.c)}</span>
        <span>Prev {fmt(prevClose ?? rows[rows.length - 2]?.c ?? last.c)}</span>
        <span>Vol {fmtCompact(hrow?.v ?? last.v)}</span>
        <span className="advchart-legend">
          <i className="mk e" /> Earnings
          <i className="mk d" /> Dividend
          <i className="mk n" /> News
        </span>
        <span className="advchart-nav-hint">Scroll to zoom · Drag to pan</span>
        {!asLine && !isDay && (
          <span className="advchart-foot-stats">
            {[['SMA20', lastSma20], ['SMA50', lastSma50], ['SMA200', lastSma200], ['EMA21', lastEma21]]
              .filter(([, v]) => v != null)
              .map(([lab, v], i) => (
                <span key={String(lab)}>
                  {i > 0 ? ' - ' : ''}
                  {lab} {fmt(v as number)}{' '}
                  <InfoTip above="right" text={techInfoFor(String(lab))!} label={`What ${String(lab)} means`} />
                </span>
              ))}
          </span>
        )}
      </div>
    </div>
  );
}

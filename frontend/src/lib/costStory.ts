// Pure maths for the stock overview cost story:
// revenue -> expenses -> expense split -> commodity what-if -> margin history.
// Every figure here is derived from reported statements or the filed cost
// schedule; nothing is a forecast.

import type { HistoryRow, StockAnalysis } from '../types';
import type { FlowStep } from './overviewModel';

export interface CostSplitRow {
  label: string;
  pct: number;
}

export interface ExpenseLine {
  label: string;
  /** Share of the reported expense pool. */
  sharePct: number;
  /** Rupees spent out of every ₹100 of expenses. */
  per100Expense: number;
  /** Rupees spent out of every ₹100 of revenue. */
  per100Revenue: number;
  crore: number;
  isRawMaterial: boolean;
  isResidual: boolean;
  /** True when this line is the raw-material bucket for a linked commodity. */
  linked: boolean;
}

export interface ExpenseStory {
  revenue: number;
  expenses: number;
  operatingProfit: number;
  expensePer100: number;
  profitPer100: number;
  opMarginPct: number;
  lines: ExpenseLine[];
  rawMaterialSharePct: number | null;
  rawMaterialPer100: number | null;
  rawMaterialLabel: string | null;
  linkedLineLabel: string | null;
  /** True when the raw-material share is estimated from the reported gross margin. */
  estimated: boolean;
}

export interface ProfitBridgeContext {
  revenue: number;
  expenses: number;
  operatingProfit: number;
  netProfit: number | null;
  taxRate: number | null;
}

export interface MarginScenario {
  driver: 'cost' | 'revenue';
  changePct: number;
  revenueBasePer100: number;
  revenueScenarioPer100: number;
  expenseBasePer100: number;
  expenseScenarioPer100: number;
  materialBasePer100: number | null;
  materialScenarioPer100: number | null;
  profitBasePer100: number;
  profitScenarioPer100: number;
  marginBasePct: number;
  marginScenarioPct: number;
  costDeltaPer100: number;
  profitDeltaPer100: number;
  profitChangePct: number | null;
  revenue: number;
  expenses: number;
  profit: number;
  revenueScenario: number;
  expenseScenario: number;
  profitScenario: number;
}

export interface EarningsImpact {
  taxRatePct: number;
  netBaseCr: number;
  netScenarioCr: number;
  netChangePct: number | null;
}

export interface MarginReactionPoint {
  label: string;
  opm: number;
  opmDelta: number | null;
  stockClose: number;
  stockIndex: number;
  stockReturnPct: number | null;
}

export interface MarginHistoryPoint {
  label: string;
  opm: number;
  /** Fiscal period end as unix seconds, when the source carries a full date. */
  endTs: number | null;
}

const RAW_MATERIAL = /raw\s*material|cost\s+of\s+material/i;
const TTM = /ttm/i;

function cleanCostSplit(rows: CostSplitRow[] | null | undefined): CostSplitRow[] {
  return (rows ?? []).filter(
    (row) => row && typeof row.label === 'string' && row.label.trim() && Number.isFinite(row.pct) && row.pct > 0,
  );
}

function isRawMaterialLabel(label: string): boolean {
  return RAW_MATERIAL.test(label);
}

/** Minimal story with only the reported revenue/expense ratio (no split). */
export function baseExpenseStory(revenue: number, expenses: number): ExpenseStory | null {
  if (!(revenue > 0) || !(expenses > 0)) return null;
  const expensePer100 = (expenses / revenue) * 100;
  const profitPer100 = 100 - expensePer100;
  return {
    revenue,
    expenses,
    operatingProfit: revenue - expenses,
    expensePer100,
    profitPer100,
    opMarginPct: profitPer100,
    lines: [],
    rawMaterialSharePct: null,
    rawMaterialPer100: null,
    rawMaterialLabel: null,
    linkedLineLabel: null,
    estimated: false,
  };
}

/**
 * Split reported expenses per ₹100 of revenue and per ₹100 spent.
 * The filed schedule is treated as a cost-pool schedule: when it covers most of
 * the reported expense it is scaled to the reported expense total; when it only
 * covers a small part, the uncovered balance is shown as an explicit residual
 * instead of silently inflating the listed buckets.
 */
export function buildExpenseStory(input: {
  revenue: number;
  expenses: number;
  costSplit: CostSplitRow[] | null | undefined;
  costLink?: boolean;
  estimated?: boolean;
}): ExpenseStory | null {
  const { revenue, expenses } = input;
  if (!(revenue > 0) || !(expenses > 0)) return null;
  const rows = cleanCostSplit(input.costSplit);
  if (!rows.length) return null;

  const expensePer100 = (expenses / revenue) * 100;
  const profitPer100 = 100 - expensePer100;
  const sumPct = rows.reduce((sum, row) => sum + row.pct, 0);
  if (!(sumPct > 0)) return null;

  const complete = sumPct > expensePer100 * 0.85;
  const entries: { label: string; per100Revenue: number; isRawMaterial: boolean; isResidual: boolean }[] = complete
    ? rows.map((row) => ({
        label: row.label,
        per100Revenue: (row.pct * expensePer100) / sumPct,
        isRawMaterial: isRawMaterialLabel(row.label),
        isResidual: false,
      }))
    : rows.map((row) => ({
        label: row.label,
        per100Revenue: row.pct,
        isRawMaterial: isRawMaterialLabel(row.label),
        isResidual: false,
      }));

  if (!complete) {
    const residual = expensePer100 - sumPct;
    if (residual > 0.05) {
      entries.push({
        label: 'Not itemised in filed split',
        per100Revenue: residual,
        isRawMaterial: false,
        isResidual: true,
      });
    }
  }

  const rawEntry = entries.find((entry) => entry.isRawMaterial) ?? null;
  const lines: ExpenseLine[] = entries.map((entry) => {
    const sharePct = expensePer100 > 0 ? (entry.per100Revenue / expensePer100) * 100 : 0;
    return {
      label: entry.label,
      sharePct,
      per100Expense: sharePct,
      per100Revenue: entry.per100Revenue,
      crore: (entry.per100Revenue / 100) * revenue,
      isRawMaterial: entry.isRawMaterial,
      isResidual: entry.isResidual,
      linked: Boolean(input.costLink) && entry.isRawMaterial,
    };
  });

  const rawShare = rawEntry && expensePer100 > 0 ? (rawEntry.per100Revenue / expensePer100) * 100 : null;

  return {
    revenue,
    expenses,
    operatingProfit: revenue - expenses,
    expensePer100,
    profitPer100,
    opMarginPct: profitPer100,
    lines,
    rawMaterialSharePct: rawShare,
    rawMaterialPer100: rawEntry ? rawEntry.per100Revenue : null,
    rawMaterialLabel: rawEntry ? rawEntry.label : null,
    linkedLineLabel: input.costLink && rawEntry ? rawEntry.label : null,
    estimated: Boolean(input.estimated),
  };
}

/**
 * Fallback expense split when a stock has no itemised filed cost schedule.
 * The reported gross margin implies the cost-of-goods share of revenue; the
 * remainder of reported operating expenses is grouped as other costs. The
 * caller labels this as an estimate, never as a filed split.
 */
export function fallbackCostSplit(input: {
  revenue: number;
  expenses: number;
  grossMarginPct?: number | null;
}): { rows: CostSplitRow[]; estimated: boolean } | null {
  const { revenue, expenses } = input;
  if (!(revenue > 0) || !(expenses > 0)) return null;
  const expensePer100 = (expenses / revenue) * 100;
  const gm = input.grossMarginPct;
  if (gm != null && Number.isFinite(gm) && gm > 0 && gm < 100) {
    // A gross margin below the operating margin implies inconsistent inputs;
    // do not turn that into a raw-material estimate.
    const impliedMaterial = Math.max(0, 100 - gm);
    if (impliedMaterial <= expensePer100 * 1.05) {
      const material = Math.min(impliedMaterial, expensePer100);
      const other = expensePer100 - material;
      const rows: CostSplitRow[] = [];
      if (material > 0.05) rows.push({ label: 'Raw materials (estimated from gross margin)', pct: material });
      if (other > 0.05) rows.push({ label: 'Other operating expenses', pct: other });
      if (rows.length) return { rows, estimated: true };
    }
  }
  return {
    rows: [{ label: 'Operating expenses (reported)', pct: expensePer100 }],
    estimated: false,
  };
}

/** Pull the reported profit-bridge anchors out of the overview waterfall. */
export function profitBridgeContext(flow: FlowStep[] | null | undefined): ProfitBridgeContext | null {
  if (!flow?.length) return null;
  const step = (label: string) => flow.find((item) => item.label === label);
  const revenue = step('Revenue')?.value;
  const rawExpenses = step('Expenses')?.value;
  const operatingProfit = step('Op. profit')?.value;
  if (revenue == null || rawExpenses == null || !Number.isFinite(revenue) || !Number.isFinite(rawExpenses)) return null;
  const expenses = Math.abs(rawExpenses);
  const op = operatingProfit != null && Number.isFinite(operatingProfit) ? operatingProfit : revenue - expenses;
  const netProfit = step('Net income')?.value;
  const net = netProfit != null && Number.isFinite(netProfit) ? netProfit : null;

  let taxRate: number | null = null;
  if (net != null && net > 0) {
    const other = step('Other inc.')?.value ?? 0;
    const interest = step('Interest')?.value ?? 0;
    const depreciation = step('Deprec.')?.value ?? 0;
    const pbt = op + other + interest + depreciation;
    if (pbt > 0) {
      const rate = 1 - net / pbt;
      if (rate > 0 && rate < 0.8) taxRate = rate;
    }
  }

  return { revenue, expenses, operatingProfit: op, netProfit: net, taxRate };
}

/**
 * Illustrative margin what-if. For a cost commodity, the linked raw-material
 * bucket moves with the commodity and revenue is held flat. For a revenue
 * commodity, realisations move 1:1 with the commodity and costs are held flat.
 */
export function buildScenario(
  story: ExpenseStory,
  driver: 'cost' | 'revenue',
  changePct: number,
): MarginScenario | null {
  if (!Number.isFinite(changePct) || changePct <= -100) return null;
  const factor = 1 + changePct / 100;
  const expenseBase = story.expensePer100;
  const profitBase = story.profitPer100;

  if (driver === 'revenue') {
    const revenueScenarioPer100 = 100 * factor;
    const profitScenarioPer100 = revenueScenarioPer100 - expenseBase;
    const marginBasePct = story.opMarginPct;
    const marginScenarioPct = revenueScenarioPer100 > 0 ? (profitScenarioPer100 / revenueScenarioPer100) * 100 : 0;
    const revenueScenario = story.revenue * factor;
    const profitScenario = revenueScenario - story.expenses;
    const profitChangePct = profitBase !== 0 ? ((profitScenarioPer100 - profitBase) / Math.abs(profitBase)) * 100 : null;
    return {
      driver,
      changePct,
      revenueBasePer100: 100,
      revenueScenarioPer100,
      expenseBasePer100: expenseBase,
      expenseScenarioPer100: expenseBase,
      materialBasePer100: story.rawMaterialPer100,
      materialScenarioPer100: story.rawMaterialPer100,
      profitBasePer100: profitBase,
      profitScenarioPer100,
      marginBasePct,
      marginScenarioPct,
      costDeltaPer100: 0,
      profitDeltaPer100: profitScenarioPer100 - profitBase,
      profitChangePct,
      revenue: story.revenue,
      expenses: story.expenses,
      profit: story.operatingProfit,
      revenueScenario,
      expenseScenario: story.expenses,
      profitScenario,
    };
  }

  if (story.rawMaterialPer100 == null || !(story.rawMaterialPer100 > 0)) return null;
  const materialBase = story.rawMaterialPer100;
  const materialScenario = materialBase * factor;
  const costDelta = materialScenario - materialBase;
  const expenseScenario = expenseBase + costDelta;
  const profitScenario = 100 - expenseScenario;
  const profitChangePct = profitBase !== 0 ? ((profitScenario - profitBase) / Math.abs(profitBase)) * 100 : null;
  const expenseScenarioCr = story.expenses + (costDelta / 100) * story.revenue;
  return {
    driver,
    changePct,
    revenueBasePer100: 100,
    revenueScenarioPer100: 100,
    expenseBasePer100: expenseBase,
    expenseScenarioPer100: expenseScenario,
    materialBasePer100: materialBase,
    materialScenarioPer100: materialScenario,
    profitBasePer100: profitBase,
    profitScenarioPer100: profitScenario,
    marginBasePct: profitBase,
    marginScenarioPct: profitScenario,
    costDeltaPer100: costDelta,
    profitDeltaPer100: profitScenario - profitBase,
    profitChangePct,
    revenue: story.revenue,
    expenses: story.expenses,
    profit: story.operatingProfit,
    revenueScenario: story.revenue,
    expenseScenario: expenseScenarioCr,
    profitScenario: story.revenue - expenseScenarioCr,
  };
}

export function buildEarningsImpact(
  scenario: MarginScenario,
  netBaseCr: number | null | undefined,
  taxRate: number | null | undefined,
): EarningsImpact | null {
  if (netBaseCr == null || !(netBaseCr > 0) || taxRate == null || taxRate < 0 || taxRate >= 0.8) return null;
  const deltaOperating = scenario.profitScenario - scenario.profit;
  const netScenarioCr = netBaseCr + deltaOperating * (1 - taxRate);
  return {
    taxRatePct: taxRate * 100,
    netBaseCr,
    netScenarioCr,
    netChangePct: (netScenarioCr / netBaseCr - 1) * 100,
  };
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function periodFromLabel(label: string): { label: string; endTs: number | null } {
  const date = label.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (date) {
    const year = Number(date[1]);
    const month = Number(date[2]);
    const day = Number(date[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        label: `${MONTH_LABELS[month - 1]} ${year}`,
        endTs: Date.UTC(year, month - 1, day) / 1000,
      };
    }
  }
  const year = label.match(/(19|20)\d{2}/)?.[0];
  if (year) {
    return { label: `Mar ${year}`, endTs: Date.UTC(Number(year), 2, 31) / 1000 };
  }
  return { label, endTs: null };
}

/** Annual reported operating margin series from the Screener statements. */
export function marginHistory(
  analysis: StockAnalysis | null | undefined,
  basisView?: 'consolidated' | 'standalone',
): MarginHistoryPoint[] {
  const f = analysis?.financials;
  if (!f) return [];
  const view = f.views[basisView ?? f.defaultView] ?? f.views[f.defaultView];
  const byYear = view?.derived?.byYear ?? [];
  const out: MarginHistoryPoint[] = [];
  const seen = new Set<string>();
  for (const row of byYear) {
    if (!row || TTM.test(row.year)) continue;
    if (row.operatingMargin == null || !Number.isFinite(row.operatingMargin)) continue;
    if (row.sales != null && !(row.sales > 0)) continue;
    const period = periodFromLabel(row.year);
    if (seen.has(period.label)) continue;
    seen.add(period.label);
    out.push({ label: period.label, opm: row.operatingMargin, endTs: period.endTs });
  }
  // Fall back to the P&L OPM row when the derived series is missing.
  if (!out.length && view?.pl) {
    const opmRow = view.pl.rows.find((row) => /^opm\s*%?$/i.test(row.label.trim()));
    if (opmRow) {
      view.pl.years.forEach((yearLabel, index) => {
        if (TTM.test(yearLabel)) return;
        const value = opmRow.values[index];
        if (value == null || !Number.isFinite(value)) return;
        const period = periodFromLabel(yearLabel);
        if (seen.has(period.label)) return;
        seen.add(period.label);
        out.push({ label: period.label, opm: value, endTs: period.endTs });
      });
    }
  }
  return out;
}

function priceAtPeriodEnd(rows: { t: number; c: number }[], targetTs: number): number | null {
  const tolerance = 50 * 86_400;
  let best: { t: number; c: number; diff: number } | null = null;
  for (const row of rows) {
    if (!(row.c > 0) || !Number.isFinite(row.t)) continue;
    const diff = Math.abs(row.t - targetTs);
    if (!best || diff < best.diff) best = { t: row.t, c: row.c, diff };
  }
  return best && best.diff <= tolerance ? best.c : null;
}

/**
 * Pair each fiscal year's reported operating margin with the share price at
 * that year end. The stock line is indexed to 100 at the first matched year.
 */
export function buildMarginReaction(
  series: (MarginHistoryPoint | { label: string; opm: number })[],
  priceRows: HistoryRow[],
): MarginReactionPoint[] {
  const rows = (priceRows ?? [])
    .filter((row) => row && Number.isFinite(row.t) && Number.isFinite(row.c) && row.c > 0)
    .map((row) => ({ t: row.t, c: row.c }))
    .sort((a, b) => a.t - b.t);
  if (rows.length < 2 || !series.length) return [];

  type Candidate = { label: string; opm: number; opmDelta: number | null; close: number };
  const candidates: Candidate[] = [];
  series.forEach((item, index) => {
    const endTs = 'endTs' in item && typeof item.endTs === 'number' ? item.endTs : null;
    const target = endTs ?? periodFromLabel(item.label).endTs;
    if (target == null) return;
    const close = priceAtPeriodEnd(rows, target);
    if (close == null) return;
    candidates.push({
      label: item.label,
      opm: item.opm,
      opmDelta: index > 0 ? item.opm - series[index - 1].opm : null,
      close,
    });
  });
  if (candidates.length < 1) return [];
  const recent = candidates.slice(-8);
  const base = recent[0].close;
  if (!(base > 0)) return [];
  return recent.map((item, index) => ({
    label: item.label,
    opm: item.opm,
    opmDelta: item.opmDelta,
    stockClose: item.close,
    stockIndex: (item.close / base) * 100,
    stockReturnPct:
      index === 0 ? null : ((item.close / recent[index - 1].close - 1) * 100),
  }));
}

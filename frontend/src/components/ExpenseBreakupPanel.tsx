import { useMemo } from 'react';
import type { StockAnalysis } from '../types';
import { overviewModel } from '../lib/overviewModel';
import { buildExpenseStory, fallbackCostSplit, profitBridgeContext } from '../lib/costStory';
import { useStockCostProfile } from '../lib/useStockCostProfile';
import { useBasis } from '../lib/basisContext';
import { analysisForView } from '../lib/consolidation';

const LINE_COLORS = ['var(--accent)', 'var(--accent2)', 'var(--muted)', 'var(--dim)'];
const PROFIT_COLOR = 'var(--up)';

function inrCr(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')} Cr`;
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

/** Expense bifurcation under the revenue-to-profit waterfall. */
export default function ExpenseBreakupPanel({
  symbol,
  analysis,
}: {
  symbol: string;
  analysis: StockAnalysis | null | undefined;
}) {
  const basis = useBasis();
  const basisView = basis.resolution.available.length > 0 ? basis.view : (analysis?.financials?.defaultView ?? 'consolidated');
  const profile = useStockCostProfile(symbol);
  const model = useMemo(() => overviewModel(analysis, basisView), [analysis, basisView]);
  const context = useMemo(() => profitBridgeContext(model?.flow), [model]);
  const latest = model?.years[model.years.length - 1];
  const scoped = useMemo(() => analysisForView(analysis, basisView) ?? analysis, [analysis, basisView]);
  const costLinks = profile.links.filter((link) => link.role === 'cost' || link.role === 'input');

  const split = useMemo(() => {
    if (profile.costSplit?.length) return { rows: profile.costSplit, estimated: false };
    if (!context) return null;
    return fallbackCostSplit({
      revenue: context.revenue,
      expenses: context.expenses,
      grossMarginPct: scoped?.metrics.grossMargin ?? analysis?.metrics.grossMargin ?? null,
    });
  }, [profile.costSplit, context, scoped, analysis]);

  const story = useMemo(() => {
    if (!context || !split?.rows?.length) return null;
    return buildExpenseStory({
      revenue: context.revenue,
      expenses: context.expenses,
      costSplit: split.rows,
      costLink: costLinks.length > 0,
      estimated: split.estimated,
    });
  }, [context, split, costLinks.length]);

  if (!story) {
    return (
      <section className="panel ov-cost-panel" aria-label="Where the expenses go">
        <div className="panel-title">
          <h3>Where the expenses go</h3>
          <span className="hint">reported statements</span>
        </div>
        <p className="exp-lead">
          {context
            ? 'The reported expense total is available, but a cost split could not be derived for this stock yet.'
            : 'Reported revenue and expense rows are not available for this stock yet. They appear when the financial statements are published.'}
        </p>
      </section>
    );
  }

  const expenseColor = (index: number) => LINE_COLORS[index % LINE_COLORS.length];
  const splitLabel = story.lines
    .map((line) => `${line.label} ${line.per100Expense.toFixed(1)} of every ₹100 spent`)
    .join(', ');
  const linkedNames = joinNames(costLinks.map((link) => link.name.toLowerCase()));

  return (
    <section className="panel ov-cost-panel" aria-label="Where the expenses go">
      <div className="panel-title">
        <h3>Where the expenses go</h3>
        <span className="hint">{latest?.label ? `FY${latest.label} · ₹ Cr` : 'latest reported year · ₹ Cr'}</span>
      </div>

      <p className="exp-lead">
        Out of every <b>₹100</b> of revenue, <b>₹{story.expensePer100.toFixed(1)}</b> goes to expenses and{' '}
        <b>₹{story.profitPer100.toFixed(1)}</b> stays as operating profit. Of every <b>₹100 spent</b>, the{' '}
        {story.estimated ? 'reported gross margin implies this split' : 'filed cost schedule breaks down as'}:
      </p>

      <div
        className="exp-bar"
        role="img"
        aria-label={`Per ₹100 revenue: ${splitLabel}, operating profit ${story.profitPer100.toFixed(1)}`}
      >
        {story.lines.map((line, index) => (
          <span
            key={line.label}
            style={{ width: `${line.per100Revenue}%`, background: expenseColor(index) }}
            title={`${line.label}: ₹${line.per100Revenue.toFixed(1)} per ₹100 revenue`}
          />
        ))}
        <span
          className="exp-bar-profit"
          style={{ width: `${story.profitPer100}%`, background: PROFIT_COLOR }}
          title={`Operating profit: ₹${story.profitPer100.toFixed(1)} per ₹100 revenue`}
        />
      </div>
      <div className="exp-bar-scale" aria-hidden="true">
        <span>₹0</span>
        <span>₹100 revenue</span>
      </div>

      <ul className="exp-rows">
        {story.lines.map((line, index) => (
          <li key={line.label}>
            <i style={{ background: expenseColor(index) }} />
            <div className="exp-row-name">
              <span>
                {line.label}
                {line.linked && costLinks.length > 0 ? (
                  <em className="exp-link-tag">linked to {linkedNames}</em>
                ) : null}
                {line.isRawMaterial && story.estimated ? (
                  <em className="exp-link-tag exp-est-tag">estimated</em>
                ) : null}
              </span>
              <small>{inrCr(line.crore)}</small>
            </div>
            <div className="exp-row-value">
              <b>₹{line.per100Expense.toFixed(1)}</b>
              <small>per ₹100 spent</small>
            </div>
          </li>
        ))}
        <li className="exp-row-profit">
          <i style={{ background: PROFIT_COLOR }} />
          <div className="exp-row-name">
            <span>Operating profit</span>
            <small>{inrCr(story.operatingProfit)}</small>
          </div>
          <div className="exp-row-value">
            <b>₹{story.profitPer100.toFixed(1)}</b>
            <small>{story.opMarginPct.toFixed(1)}% margin</small>
          </div>
        </li>
      </ul>

      <p className="exp-note">
        Latest reported revenue {inrCr(story.revenue)} and expenses {inrCr(story.expenses)}.{' '}
        {story.estimated
          ? 'The itemised filed cost schedule is not available for this company, so the raw-material share is estimated from its reported gross margin and the balance is grouped as other operating expenses.'
          : `The filed cost schedule covers ${
              story.lines.some((line) => line.isResidual)
                ? 'most of the expense pool; the balance is shown separately.'
                : 'the reported expense pool.'
            }`}
      </p>
    </section>
  );
}

import { useMemo } from 'react';
import type { StockAnalysis } from '../types';
import { overviewModel } from '../lib/overviewModel';
import { buildExpenseStory, profitBridgeContext } from '../lib/costStory';
import { useStockCostProfile } from '../lib/useStockCostProfile';
import { useBasis } from '../lib/basisContext';

const LINE_COLORS = ['var(--accent)', 'var(--accent2)', 'var(--muted)', 'var(--dim)'];
const PROFIT_COLOR = 'var(--up)';

function inrCr(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')} Cr`;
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
  const costLink = profile.links.find((link) => link.role === 'cost' || link.role === 'input') ?? null;

  const story = useMemo(() => {
    if (!context || !profile.costSplit?.length) return null;
    return buildExpenseStory({
      revenue: context.revenue,
      expenses: context.expenses,
      costSplit: profile.costSplit,
      costLink: Boolean(costLink),
    });
  }, [context, profile.costSplit, costLink]);

  if (profile.loading || !story) return null;

  const expenseColor = (index: number) => LINE_COLORS[index % LINE_COLORS.length];
  const splitLabel = story.lines
    .map((line) => `${line.label} ${line.per100Expense.toFixed(1)} of every ₹100 spent`)
    .join(', ');

  return (
    <section className="panel ov-cost-panel" aria-label="Where the expenses go">
      <div className="panel-title">
        <h3>Where the expenses go</h3>
        <span className="hint">{latest?.label ? `FY${latest.label} · ₹ Cr` : 'latest reported year · ₹ Cr'}</span>
      </div>

      <p className="exp-lead">
        Out of every <b>₹100</b> of revenue, <b>₹{story.expensePer100.toFixed(1)}</b> goes to expenses and{' '}
        <b>₹{story.profitPer100.toFixed(1)}</b> stays as operating profit. Of every <b>₹100 spent</b>, the filed cost
        schedule breaks down as:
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
                {line.linked && costLink ? (
                  <em className="exp-link-tag">linked to {costLink.name.toLowerCase()}</em>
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
        Latest reported revenue {inrCr(story.revenue)} and expenses {inrCr(story.expenses)}. The filed cost schedule
        covers {story.lines.some((line) => line.isResidual) ? 'most of the expense pool; the balance is shown separately.' : 'the reported expense pool.'}
      </p>
    </section>
  );
}

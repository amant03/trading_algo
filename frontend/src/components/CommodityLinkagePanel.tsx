import { useEffect, useMemo, useState } from 'react';
import ComparisonChart from './ComparisonChart';
import InfoTip from './InfoTip';
import type { CommodityLink } from '../lib/commodityLinks';
import { overviewModel } from '../lib/overviewModel';
import {
  buildEarningsImpact,
  buildExpenseStory,
  buildScenario,
  fallbackCostSplit,
  profitBridgeContext,
} from '../lib/costStory';
import { useStockCostProfile } from '../lib/useStockCostProfile';
import { useBasis } from '../lib/basisContext';
import { analysisForView } from '../lib/consolidation';
import type { StockAnalysis } from '../types';

const ROLE_LABEL: Record<CommodityLink['role'], string> = {
  cost: 'Input cost',
  input: 'Input',
  revenue: 'Revenue',
};

const SCENARIOS = [-20, -10, 0, 10, 20];

function pctLabel(value: number): string {
  if (value === 0) return 'Base';
  return `${value > 0 ? '+' : '−'}${Math.abs(value)}%`;
}

function inr(v: number, digits = 1): string {
  return `₹${v.toFixed(digits)}`;
}

function inrCr(value: number): string {
  const rounded = Math.round(value);
  if (rounded < 0) return `−₹${Math.abs(rounded).toLocaleString('en-IN')} Cr`;
  return `₹${rounded.toLocaleString('en-IN')} Cr`;
}

function roleSentence(link: CommodityLink, symbol: string): string {
  if (link.role === 'revenue') {
    return `${link.name} drives ${symbol}'s revenue. Higher prices usually lift realisations and margin.`;
  }
  return `${link.name} is a cost input for ${symbol}. Higher prices raise the bill and squeeze margin unless the company can pass them on.`;
}

function driverOf(link: CommodityLink): 'cost' | 'revenue' {
  return link.role === 'revenue' ? 'revenue' : 'cost';
}

/** Commodity cost link, margin what-if, and per-commodity sensitivity. */
export default function CommodityLinkagePanel({
  symbol,
  analysis,
}: {
  symbol: string;
  analysis: StockAnalysis | null | undefined;
}) {
  const basis = useBasis();
  const basisView = basis.resolution.available.length > 0 ? basis.view : (analysis?.financials?.defaultView ?? 'consolidated');
  const profile = useStockCostProfile(symbol);
  const [changePct, setChangePct] = useState(10);
  const [activeId, setActiveId] = useState<string | null>(null);
  const model = useMemo(() => overviewModel(analysis, basisView), [analysis, basisView]);
  const context = useMemo(() => profitBridgeContext(model?.flow), [model]);
  const scoped = useMemo(() => analysisForView(analysis, basisView) ?? analysis, [analysis, basisView]);

  useEffect(() => {
    setChangePct(10);
    setActiveId(null);
  }, [symbol]);

  const links = profile.links;
  useEffect(() => {
    setActiveId((prev) => (prev && links.some((link) => link.id === prev) ? prev : null));
  }, [links]);

  if (!links.length) return null;

  const costLinks = links.filter((link) => link.role === 'cost' || link.role === 'input');
  const defaultLink = costLinks[0] ?? links[0];
  const primary = links.find((link) => link.id === activeId) ?? defaultLink;
  const driver = driverOf(primary);
  const linkedInputsLabel = costLinks.length > 1 ? 'the linked inputs' : primary.name.toLowerCase();

  const split = profile.costSplit?.length
    ? { rows: profile.costSplit, estimated: false }
    : context
      ? fallbackCostSplit({
          revenue: context.revenue,
          expenses: context.expenses,
          grossMarginPct: scoped?.metrics.grossMargin ?? analysis?.metrics.grossMargin ?? null,
        })
      : null;
  const story = split?.rows?.length
    ? context
      ? buildExpenseStory({
          revenue: context.revenue,
          expenses: context.expenses,
          costSplit: split.rows,
          costLink: costLinks.length > 0,
          estimated: split.estimated,
        })
      : null
    : null;
  const scenario = story ? buildScenario(story, driverOf(primary), changePct) : null;
  const earnings = scenario ? buildEarningsImpact(scenario, context?.netProfit, context?.taxRate) : null;

  const reason = links
    .map(
      (item) => `${item.name} (${ROLE_LABEL[item.role].toLowerCase()}): ${item.note}${
        item.evidence ? ` Evidence: ${item.evidence}` : ''
      }`,
    )
    .join(' ');

  const scenarioAvailable = Boolean(scenario && story);
  const statementYear = model?.years[model.years.length - 1]?.label;
  const maxTotal = scenario ? Math.max(100, scenario.revenueScenarioPer100) : 100;
  const baseRow = story
    ? {
        label: 'Today',
        expense: story.expensePer100,
        profit: story.profitPer100,
        margin: story.opMarginPct,
        revenue: 100,
        expenseWidth: (story.expensePer100 / maxTotal) * 100,
        profitWidth: (Math.max(0, story.profitPer100) / maxTotal) * 100,
      }
    : null;
  const scenarioRow = scenario
    ? {
        label: `${pctLabel(changePct)} · ${primary.name}`,
        expense: scenario.expenseScenarioPer100,
        profit: scenario.profitScenarioPer100,
        margin: scenario.marginScenarioPct,
        revenue: scenario.revenueScenarioPer100,
        expenseWidth: (Math.max(0, scenario.expenseScenarioPer100) / maxTotal) * 100,
        profitWidth: (Math.max(0, scenario.profitScenarioPer100) / maxTotal) * 100,
      }
    : null;

  const sensitivities = links.map((link) => {
    const result = story ? buildScenario(story, driverOf(link), 10) : null;
    return { link, result };
  });

  return (
    <section className="panel cm-panel" aria-label="Commodity linkage">
      <div className="panel-title cm-head">
        <div className="cm-title">
          <h3>Commodity linkage</h3>
          <InfoTip above text={reason} label="Why this commodity is linked" />
        </div>
        <span className="hint">
          {primary.name} · {ROLE_LABEL[primary.role].toLowerCase()}
        </span>
      </div>

      {links.length > 1 && (
        <div className="cm-link-chips" role="group" aria-label="Linked commodity">
          {links.map((link) => (
            <button
              key={link.id}
              type="button"
              className={primary.id === link.id ? 'active' : ''}
              aria-pressed={primary.id === link.id}
              onClick={() => setActiveId(link.id)}
            >
              {link.name}
              <small>{ROLE_LABEL[link.role].toLowerCase()}</small>
            </button>
          ))}
        </div>
      )}

      <p className="cm-role">{roleSentence(primary, symbol)}</p>
      {links.length > 1 && (
        <p className="cm-role cm-role-all">
          Linked commodities: {links.map((link) => `${link.name} (${ROLE_LABEL[link.role].toLowerCase()})`).join(', ')}.
        </p>
      )}

      {links.length > 1 && (
        <div className="cm-sens">
          <div className="cm-subhead">
            <h4>Impact per commodity · +10% move</h4>
          </div>
          <ul>
            {sensitivities.map(({ link, result }) => (
              <li key={link.id}>
                <button
                  type="button"
                  className={primary.id === link.id ? 'active' : ''}
                  onClick={() => setActiveId(link.id)}
                >
                  <span className="cm-sens-name">{link.name}</span>
                  <span className="cm-sens-value">
                    {result
                      ? `margin ${result.marginBasePct.toFixed(1)}% → ${result.marginScenarioPct.toFixed(1)}% · op. profit ${
                          result.profitDeltaPer100 >= 0 ? '+' : '−'
                        }${Math.abs(result.profitDeltaPer100).toFixed(1)} per ₹100 revenue`
                      : 'raw-material split not available'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="cm-assume">
            Each row assumes the whole raw-material bill moves with that commodity. Filings name the inputs; they do not
            always split each commodity’s share of the bill.
          </p>
        </div>
      )}

      {scenarioAvailable && scenario && baseRow && scenarioRow ? (
        <div className="cm-whatif">
          <div className="cm-subhead">
            <h4>If {primary.name} moves</h4>
            <div className="cm-chips" role="group" aria-label="Commodity price change scenario">
              {SCENARIOS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={changePct === value ? 'active' : ''}
                  aria-pressed={changePct === value}
                  onClick={() => setChangePct(value)}
                >
                  {pctLabel(value)}
                </button>
              ))}
            </div>
          </div>

          {driver === 'cost' ? (
            changePct === 0 ? (
              <p className="cm-if-lead">
                Base case for {statementYear ? `FY${statementYear}` : 'the latest year'}: raw material is{' '}
                <b>{inr(story!.rawMaterialPer100 ?? 0)}</b> of every ₹100 revenue, total expense{' '}
                <b>{inr(story!.expensePer100)}</b>, and operating profit <b>{inr(story!.profitPer100)}</b> (
                {story!.opMarginPct.toFixed(1)}% margin).
              </p>
            ) : (
              <p className="cm-if-lead" aria-live="polite">
                If {primary.name} is {Math.abs(changePct)}%{' '}
                {changePct > 0 ? 'more expensive' : 'cheaper'}, the raw-material bill moves from{' '}
                <b>{inr(scenario.materialBasePer100 ?? 0)}</b> to <b>{inr(scenario.materialScenarioPer100 ?? 0)}</b>{' '}
                per ₹100 revenue. Total expense goes from <b>{inr(scenario.expenseBasePer100)}</b> to{' '}
                <b>{inr(scenario.expenseScenarioPer100)}</b>, so operating profit{' '}
                {scenario.profitDeltaPer100 >= 0 ? 'rises' : 'falls'} from <b>{inr(scenario.profitBasePer100)}</b> to{' '}
                <b>{inr(scenario.profitScenarioPer100)}</b> (margin {scenario.marginBasePct.toFixed(1)}% to{' '}
                {scenario.marginScenarioPct.toFixed(1)}%).
                {story?.estimated ? (
                  <span className="cm-est-note">
                    {' '}
                    Raw-material share is estimated from the reported gross margin.
                  </span>
                ) : null}
              </p>
            )
          ) : (
            <p className="cm-if-lead" aria-live="polite">
              If {primary.name} is {Math.abs(changePct)}%{' '}
              {changePct > 0 ? 'higher' : 'lower'}, revenue moves from <b>₹100</b> to{' '}
              <b>₹{scenario.revenueScenarioPer100.toFixed(1)}</b> per ₹100 base with costs held flat. Operating profit
              goes from <b>{inr(scenario.profitBasePer100)}</b> to <b>{inr(scenario.profitScenarioPer100)}</b> (margin{' '}
              {scenario.marginBasePct.toFixed(1)}% to {scenario.marginScenarioPct.toFixed(1)}%).
            </p>
          )}

          <div
            className="cm-if-bars"
            role="img"
            aria-label={`Revenue split before and after: today operating profit ${inr(baseRow.profit)}, scenario ${inr(scenarioRow.profit)}`}
          >
            {[baseRow, scenarioRow].map((row) => (
              <div className="cm-if-row" key={row.label}>
                <div className="cm-if-row-head">
                  <span>{row.label}</span>
                  <b>{row.margin.toFixed(1)}% margin</b>
                </div>
                <div className="cm-if-track" aria-hidden="true">
                  <i
                    className="exp"
                    style={{ width: `${Math.min(100, row.expenseWidth)}%` }}
                    title={`Expense ${inr(row.expense)} per ₹100 revenue`}
                  />
                  <i
                    className={row.profit < 0 ? 'profit down' : 'profit'}
                    style={{ width: `${Math.min(100, row.profitWidth)}%` }}
                    title={`Operating profit ${inr(row.profit)} per ₹100 revenue`}
                  />
                </div>
                <small>
                  Expense {inr(row.expense)} · Op. profit {inr(row.profit)}
                </small>
              </div>
            ))}
            <div className="cm-if-legend">
              <span><i className="exp" />Expense</span>
              <span><i className="profit" />Operating profit</span>
              <span className="cm-if-scale">per ₹100 revenue</span>
            </div>
          </div>

          {earnings && (
            <p className="cm-earn">
              <b>Earnings check:</b> if the change flows straight through and tax stays at ~
              {earnings.taxRatePct.toFixed(0)}%, net profit moves from <b>{inrCr(earnings.netBaseCr)}</b> to{' '}
              <b>{inrCr(earnings.netScenarioCr)}</b>
              {earnings.netChangePct != null
                ? ` (${Math.abs(earnings.netChangePct).toFixed(0)}% ${earnings.netChangePct >= 0 ? 'higher' : 'lower'})`
                : ''}
              . With the P/E unchanged, the share price would follow earnings —{' '}
              {scenario.profitDeltaPer100 >= 0
                ? 'the upside the market rewards when margins expand.'
                : 'the downside the market worries about when margins fall.'}
            </p>
          )}

          <p className="cm-assume">
            Illustrative only: assumes{' '}
            {driver === 'cost'
              ? `the whole raw-material bill moves with ${linkedInputsLabel}; revenue, other costs, pass-through and tax are held constant.`
              : `revenue moves 1:1 with ${primary.name}; costs and tax are held constant.`}
          </p>
        </div>
      ) : (
        driver === 'cost' && story && (
          <p className="cm-assume">
            The filed cost schedule and reported gross margin do not isolate the raw-material bill for this company, so
            a numeric what-if is not shown.
          </p>
        )
      )}

      <div className="cm-compare">
        <h4>Share price vs {primary.name} price</h4>
        <p className="cm-sub">
          Both lines start at 100. A rising cost input usually pressures margin; a rising revenue driver usually helps.
          Correlation below is price co-movement, not cause.
        </p>
        <ComparisonChart
          primary={{ name: symbol, symbol, global: false }}
          secondaries={links.map((item) => ({ name: item.name, symbol: item.ticker, global: true }))}
          initialRange="1y"
          compact
        />
      </div>
    </section>
  );
}

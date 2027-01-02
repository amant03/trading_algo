import { Link } from 'react-router-dom';
import type { Block, CalloutTone } from '../learn/types';

const CALLOUT_LABEL: Record<CalloutTone, string> = {
  key: 'Key idea',
  try: 'Try it',
  warn: 'Watch out',
  note: 'Note',
};

function PayoffChart({ block }: { block: Extract<Block, { kind: 'payoff' }> }) {
  if (block.points.length < 2) return null;
  const width = 640;
  const height = 240;
  const pad = { top: 16, right: 16, bottom: 34, left: 14 };
  const xs = block.points.map((point) => point.x);
  const ys = block.points.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(0, ...ys);
  const maxY = Math.max(0, ...ys);
  const xSpan = maxX - minX || 1;
  const ySpan = maxY - minY || 1;
  const xOf = (x: number) => pad.left + ((x - minX) / xSpan) * (width - pad.left - pad.right);
  const yOf = (y: number) => pad.top + (1 - (y - minY) / ySpan) * (height - pad.top - pad.bottom);
  const line = block.points.map((point) => `${xOf(point.x).toFixed(1)},${yOf(point.y).toFixed(1)}`).join(' ');
  const fmtAxis = (value: number) => value.toLocaleString('en-IN', { maximumFractionDigits: 0 });

  return (
    <figure className="learn-chart">
      <figcaption>{block.title}</figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${block.title}. ${block.xLabel} from ${fmtAxis(minX)} to ${fmtAxis(maxX)}; ${block.yLabel} from ₹${fmtAxis(minY)} to ₹${fmtAxis(maxY)}.`}>
        <line x1={pad.left} x2={width - pad.right} y1={yOf(0)} y2={yOf(0)} className="learn-axis" />
        <polyline points={line} className="learn-payoff-line" fill="none" />
        {block.points.map((point, i) => (
          <circle key={i} cx={xOf(point.x)} cy={yOf(point.y)} r="3" className="learn-payoff-dot" />
        ))}
        <text x={pad.left} y={height - 10} className="learn-axis-label">{fmtAxis(minX)}</text>
        <text x={width - pad.right} y={height - 10} textAnchor="end" className="learn-axis-label">{fmtAxis(maxX)} · {block.xLabel}</text>
        <text x={pad.left} y={pad.top + 4} className="learn-axis-label">{block.yLabel}</text>
      </svg>
      {block.note && <p className="learn-chart-note">{block.note}</p>}
    </figure>
  );
}

function CandleChart({ block }: { block: Extract<Block, { kind: 'candles' }> }) {
  if (block.candles.length === 0) return null;
  const width = Math.max(320, block.candles.length * 54 + 40);
  const height = 220;
  const pad = { top: 14, right: 14, bottom: 14, left: 14 };
  const values = block.candles.flatMap((candle) => [candle.high, candle.low]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const slot = (width - pad.left - pad.right) / Math.max(1, block.candles.length);
  const yOf = (value: number) => pad.top + (1 - (value - min) / span) * (height - pad.top - pad.bottom);

  return (
    <figure className="learn-chart">
      <figcaption>{block.title}</figcaption>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${block.title}: ${block.candles.length} candles from ${block.candles[0]?.open} to ${block.candles[block.candles.length - 1]?.close}.`}>
        {block.candles.map((candle, i) => {
          const up = candle.close >= candle.open;
          const cx = pad.left + slot * i + slot / 2;
          const bodyTop = yOf(Math.max(candle.open, candle.close));
          const bodyBottom = yOf(Math.min(candle.open, candle.close));
          return (
            <g key={i} className={up ? 'learn-candle up' : 'learn-candle down'}>
              <line x1={cx} x2={cx} y1={yOf(candle.high)} y2={yOf(candle.low)} />
              <rect x={cx - slot * 0.28} y={bodyTop} width={slot * 0.56} height={Math.max(2, bodyBottom - bodyTop)} />
            </g>
          );
        })}
      </svg>
      {block.note && <p className="learn-chart-note">{block.note}</p>}
    </figure>
  );
}

function Bars({ block }: { block: Extract<Block, { kind: 'bars' }> }) {
  const max = Math.max(1, ...block.bars.map((bar) => Math.abs(bar.value)));
  return (
    <figure className="learn-bars">
      <figcaption>
        {block.title}
        {block.unit ? <span className="learn-bars-unit"> · {block.unit}</span> : null}
      </figcaption>
      <div className="learn-bars-rows">
        {block.bars.map((bar, bi) => {
          const tone = bar.tone ?? (bar.value >= 0 ? 'up' : 'down');
          return (
            <div className="learn-bar-row" key={`${bar.label}-${bi}`}>
              <span className="learn-bar-label">{bar.label}</span>
              <span className="learn-bar-track" aria-hidden="true">
                <i className={`is-${tone}`} style={{ width: `${(Math.abs(bar.value) / max) * 100}%` }} />
              </span>
              <b className="mono">{bar.display ?? bar.value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</b>
            </div>
          );
        })}
      </div>
    </figure>
  );
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="learn-prose">
      {blocks.map((block, i) => {
        if (block.kind === 'p') return <p key={i}>{block.text}</p>;
        if (block.kind === 'h') return <h2 key={i}>{block.text}</h2>;
        if (block.kind === 'ul') {
          return (
            <ul key={i}>
              {block.items.map((item, n) => (
                <li key={n}>{item}</li>
              ))}
            </ul>
          );
        }
        if (block.kind === 'note') {
          return (
            <aside key={i} className="learn-note learn-callout is-note">
              <span className="learn-callout-k">{CALLOUT_LABEL.note}</span>
              <p>{block.text}</p>
            </aside>
          );
        }
        if (block.kind === 'callout') {
          return (
            <aside key={i} className={`learn-note learn-callout is-${block.tone}`}>
              <span className="learn-callout-k">{block.title || CALLOUT_LABEL[block.tone]}</span>
              <p>{block.text}</p>
            </aside>
          );
        }
        if (block.kind === 'example') {
          return (
            <figure key={i} className="learn-example">
              <figcaption>{block.title}</figcaption>
              {block.lines.map((line, n) => (
                <div key={n}>{line}</div>
              ))}
            </figure>
          );
        }
        if (block.kind === 'formula') {
          return (
            <figure key={i} className="learn-formula">
              {block.title && <figcaption>{block.title}</figcaption>}
              {block.lines.map((line, n) => (
                <div key={n} className="mono">{line}</div>
              ))}
            </figure>
          );
        }
        if (block.kind === 'table') {
          return (
            <figure key={i} className="learn-table-wrap">
              {block.title && <figcaption>{block.title}</figcaption>}
              <div className="learn-table-scroll">
                <table>
                  <thead>
                    <tr>{block.headers.map((header, hi) => <th key={`${header}-${hi}`}>{header}</th>)}</tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r}>{row.map((cell, c) => <td key={c}>{cell}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </figure>
          );
        }
        if (block.kind === 'steps') {
          return (
            <div key={i} className="learn-steps">
              {block.title && <h3>{block.title}</h3>}
              <ol>
                {block.items.map((item, n) => (
                  <li key={n}>{item}</li>
                ))}
              </ol>
            </div>
          );
        }
        if (block.kind === 'checklist') {
          return (
            <div key={i} className="learn-checklist">
              {block.title && <h3>{block.title}</h3>}
              <ul>
                {block.items.map((item, n) => (
                  <li key={n}>{item}</li>
                ))}
              </ul>
            </div>
          );
        }
        if (block.kind === 'bars') return <Bars key={i} block={block} />;
        if (block.kind === 'payoff') return <PayoffChart key={i} block={block} />;
        return <CandleChart key={i} block={block} />;
      })}
    </div>
  );
}

export function LearnBar({ done, total, label }: { done: number; total: number; label?: string }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div
      className="learn-bar"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-label={label ?? `${done} of ${total} chapters passed`}
    >
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Missing({ what }: { what: string }) {
  return (
    <div className="learn">
      <h1>That {what} is not in the curriculum.</h1>
      <p className="learn-lead">Choose a module from the full catalogue to continue learning.</p>
      <Link to="/learn" className="btn learn-primary learn-missing-back">
        Back to modules
      </Link>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useLive } from '../ws';
import {
  DIMENSION_LABELS,
  DIMENSION_NOTES,
  ageText,
  ageTone,
  loadDataHealth,
  type DataHealth,
  type DataHealthCheck,
  type DataHealthDimension,
  type DataHealthDimensionSummary,
} from '../lib/dataHealth';
import { usePageMeta } from '../seo';

interface Probe {
  label: string;
  url: string;
  status: number | null;
  ms: number | null;
}

function when(value: string | number | null | undefined): string {
  if (value == null) return '—';
  const date = typeof value === 'number' ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function day(value: string | number | null | undefined): string {
  if (value == null) return '—';
  const date = typeof value === 'number' ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

const FILE_ALIASES: Record<string, string> = {
  'tv-rank.json': 'market-rank.json',
  'finology-ratios.json': 'ratio-cards.json',
  'perplexity-finance.json': 'company-notes.json',
};

function publicFile(file: string): string {
  return FILE_ALIASES[file] ?? file
    .replace(/tv-rank/g, 'market-rank')
    .replace(/finology-ratios/g, 'ratio-cards')
    .replace(/perplexity-finance/g, 'company-notes');
}

function publicSource(text: string | null | undefined): string {
  if (!text) return text ?? '';
  return text
    .replace(/Perplexity sections/gi, 'Company notes')
    .replace(/Finology ratios/gi, 'Ratio cards')
    .replace(/Screener\.in/gi, 'company data')
    .replace(/\b(?:Yahoo(?: Finance)?|TradingView|Perplexity(?: Finance)?|Finology|Quartr|StockAnalysis|Moneycontrol|OpenRouter|Tigzig|tvscreener|mfapi\.in)\b/gi, 'market data');
}

function statusLabel(status: DataHealthCheck['status']): string {
  if (status === 'pass') return 'Pass';
  if (status === 'warn') return 'Review';
  if (status === 'fail') return 'Fail';
  return 'Skipped';
}

function CheckRow({ check }: { check: DataHealthCheck }) {
  return (
    <article className={`dh-check ${check.status}`}>
      <div className="dh-check-head">
        <div>
          <h3>{check.label}</h3>
          <div className="dh-check-meta">
            {publicSource(check.id)} · {DIMENSION_LABELS[check.dimension] ?? check.dimension}
          </div>
        </div>
        <span className={`dh-status ${check.status}`}>{statusLabel(check.status)}</span>
      </div>
      <p className="dh-check-desc">{publicSource(check.description)}</p>
      <p className="dh-check-method">
        <b>Check</b> {publicSource(check.method)} <b>Authority</b> {publicSource(check.authority)}
      </p>
      <div className="dh-check-counts">
        <span><b>{check.passed}</b> / {check.evaluated} passed</span>
        {check.errors > 0 && <span className="down"><b>{check.errors}</b> errors</span>}
        {check.warnings > 0 && <span className="amber"><b>{check.warnings}</b> warnings</span>}
        {check.note && <span className="dim">{check.note}</span>}
      </div>
      {check.examples.length > 0 && (
        <details className="dh-check-examples">
          <summary>Show examples ({check.examples.length}{check.failed > check.examples.length ? ` of ${check.failed}` : ''})</summary>
          <ul>
            {check.examples.map((example, index) => (
              <li key={`${example.symbol ?? 'all'}-${example.field}-${index}`}>
                <span className={`dh-sev ${example.severity}`}>{example.severity}</span>
                {example.symbol && <b className="mono">{example.symbol}</b>}
                <span className="dh-ex-field">{example.field}</span>
                <span>{publicSource(example.message)}</span>
                {(example.observed != null || example.expected != null) && (
                  <span className="dh-ex-values">
                    {example.observed != null && <>observed <code>{String(example.observed)}</code></>}
                    {example.expected != null && <> expected <code>{String(example.expected)}</code></>}
                  </span>
                )}
                {example.source && <span className="dh-ex-src">{publicSource(example.source)}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

export default function DataHealthPage() {
  const [data, setData] = useState<DataHealth | null>(null);
  const [loading, setLoading] = useState(true);
  const [probes, setProbes] = useState<Probe[]>([]);
  const snapshots = useLive((state) => state.snapshots);
  const snapshotAt = useLive((state) => state.snapshotAt);
  const [nav, setNav] = useState<{ load: number | null; ttfb: number | null; dom: number | null }>({
    load: null,
    ttfb: null,
    dom: null,
  });

  usePageMeta({
    title: 'Data accuracy, health and latency | TradeAlgo',
    description: 'Automated accuracy, consistency, validity, freshness and provenance checks on the data shown on TradeAlgo.',
    path: '/data-health',
  });

  useEffect(() => {
    let live = true;
    loadDataHealth().then((health) => {
      if (!live) return;
      setData(health);
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (entry) {
      setNav({
        load: Math.round(entry.loadEventEnd || entry.duration || 0),
        ttfb: Math.round(Math.max(0, entry.responseStart - entry.requestStart)),
        dom: Math.round(entry.domContentLoadedEventEnd || 0),
      });
    }
  }, []);

  useEffect(() => {
    if (!data) return;
    let live = true;
    const timed = async (label: string, url: string): Promise<Probe> => {
      const start = performance.now();
      try {
        const res = await fetch(url, { cache: 'no-store' });
        await res.arrayBuffer();
        return { label, url, status: res.status, ms: Math.round(performance.now() - start) };
      } catch {
        return { label, url, status: null, ms: null };
      }
    };
    Promise.all(data.latencyEndpoints.map((endpoint) => timed(endpoint.label, endpoint.url))).then((rows) => {
      if (live) setProbes(rows);
    });
    return () => {
      live = false;
    };
  }, [data]);

  const stale = useMemo(
    () =>
      data
        ? data.freshness.filter((row) => (row.ageSeconds ?? 0) > (row.maxAgeSeconds ?? 3600))
        : [],
    [data],
  );
  const liveTs = useMemo(() => {
    const stamps = Object.values(snapshots)
      .map((snapshot) => snapshot.ts)
      .filter((value) => Number.isFinite(value) && value > 0);
    return stamps.length ? Math.max(...stamps) : snapshotAt;
  }, [snapshots, snapshotAt]);
  const liveAge = liveTs ? Math.max(0, Math.round((Date.now() - liveTs) / 1000)) : null;
  const quoteAge = data?.freshness.find((row) => row.key === 'quote');
  const displayQuoteAge = liveAge ?? quoteAge?.ageSeconds ?? null;
  const avgProbe = probes.filter((probe) => probe.ms != null).map((probe) => probe.ms as number);
  const avgMs = avgProbe.length ? Math.round(avgProbe.reduce((sum, ms) => sum + ms, 0) / avgProbe.length) : null;

  if (loading) {
    return <div className="empty">Running data-accuracy checks…</div>;
  }
  if (!data) {
    return <div className="empty">The data-health report is not available yet.</div>;
  }

  const checks = data.checks ?? [];
  const passedChecks = checks.filter((check) => check.status === 'pass').length;
  const failedChecks = checks.filter((check) => check.status === 'fail');
  const warnedChecks = checks.filter((check) => check.status === 'warn');
  const skippedChecks = checks.filter((check) => check.status === 'skip');
  const score = data.summary.score ?? (checks.length
    ? Math.round((passedChecks / Math.max(1, checks.length - skippedChecks.length)) * 100)
    : 100);
  const hasErrors = data.summary.errors > 0 || failedChecks.length > 0 || data.quotes.failed > 0;
  const needsReview = warnedChecks.length > 0 || stale.length > 0 || data.summary.warnings > 0;
  const tone = hasErrors ? 'bad' : needsReview ? 'watch' : 'good';
  const badge = hasErrors
    ? 'Accuracy checks failed'
    : needsReview
      ? 'Checks need review'
      : 'All checks passed';
  const dimensions: [DataHealthDimension, DataHealthDimensionSummary][] = [];
  if (data.dimensions) {
    for (const [key, row] of Object.entries(data.dimensions)) {
      if (row && row.checks > 0) dimensions.push([key as DataHealthDimension, row]);
    }
  }
  const provenance = data.provenance;

  return (
    <div className="data-health">
      <header className="dh-head">
        <div>
          <h1>Data accuracy and health</h1>
          <p>
            Automated checks recompute and cross-reconcile the numbers shown across ~{data.coverage.analysis.toLocaleString('en-IN')} stocks.
            Report generated {when(data.generatedAt)}.
          </p>
        </div>
        <span className={`dh-badge ${tone}`}>{badge}</span>
      </header>

      <nav className="dh-jump" aria-label="Data health sections">
        <a href="#dh-accuracy">Accuracy</a>
        <a href="#dh-checks">All checks</a>
        <a href="#dh-provenance">Provenance</a>
        <a href="#dh-freshness">Freshness</a>
        <a href="#dh-latency">Latency</a>
        <a href="#dh-coverage">Coverage</a>
      </nav>

      <section className="dh-kpis" aria-label="Data health summary">
        <article className={`dh-kpi ${tone}`}>
          <span>Data quality score</span>
          <b>{score}/100</b>
          <small>{checks.length ? `${passedChecks}/${checks.length - skippedChecks.length} checks passing` : 'Legacy report'}</small>
        </article>
        <article className={`dh-kpi ${failedChecks.length ? 'bad' : warnedChecks.length ? 'watch' : 'good'}`}>
          <span>Accuracy checks</span>
          <b>{failedChecks.length ? `${failedChecks.length} failing` : warnedChecks.length ? `${warnedChecks.length} to review` : 'Clean'}</b>
          <small>{passedChecks} pass · {warnedChecks.length} warn · {failedChecks.length} fail · {skippedChecks.length} skipped</small>
        </article>
        <article className={`dh-kpi ${data.quotes.failed ? 'bad' : 'good'}`}>
          <span>Quote arithmetic</span>
          <b>{data.quotes.passed}/{data.quotes.sampled}</b>
          <small>{data.quotes.failed ? `${data.quotes.failed} quotes need attention` : 'Price, range and change % agree'}</small>
        </article>
        <article className={`dh-kpi ${ageTone(displayQuoteAge)}`}>
          <span>Quote age</span>
          <b>{ageText(displayQuoteAge)}</b>
          <small>{liveAge != null ? 'Live relay feed' : publicSource(quoteAge?.source) || 'NSE quote overlay'}</small>
        </article>
      </section>

      {stale.length ? (
        <div className="dh-warning">
          <b>{stale.length} feeds are past their expected refresh window.</b>
          <span>{stale.map((row) => `${row.label} ${ageText(row.ageSeconds)}`).join(' · ')}</span>
        </div>
      ) : null}

      <section id="dh-accuracy" className="dh-section">
        <div className="dh-section-head">
          <h2>Accuracy checks by dimension</h2>
          <span>Rule pass rate, not a statistical probability of correctness</span>
        </div>
        {dimensions.length > 0 ? (
          <div className="dh-dimensions">
            {dimensions.map(([key, row]) => (
              <article key={key} className={`dh-dimension ${row.errors ? 'bad' : row.warnings ? 'watch' : 'good'}`} title={DIMENSION_NOTES[key]}>
                <div className="dh-dimension-top">
                  <span>{DIMENSION_LABELS[key]}</span>
                  <b>{row.score}</b>
                </div>
                <small>
                  {row.passed}/{row.checks} checks pass · {row.errors} errors · {row.warnings} warnings
                </small>
              </article>
            ))}
          </div>
        ) : (
          <p className="dh-note">The next nightly data-health run adds the accuracy-check breakdown.</p>
        )}
        <p className="dh-note">
          Errors mean a value is impossible or internally contradictory. Warnings mean it is unverified, stale, legacy or disagrees with another provider.
          {data.note ? ` ${data.note}` : ''}
        </p>
      </section>

      <section id="dh-checks" className="dh-section">
        <div className="dh-section-head">
          <h2>All accuracy checks</h2>
          <span>{checks.length} deterministic checks · recomputed offline from the published artifacts</span>
        </div>
        {checks.length ? (
          <div className="dh-check-list">
            {[...checks]
              .sort((a, b) => {
                const rank = (s: DataHealthCheck['status']) => (s === 'fail' ? 0 : s === 'warn' ? 1 : s === 'pass' ? 2 : 3);
                return rank(a.status) - rank(b.status) || a.label.localeCompare(b.label);
              })
              .map((check) => <CheckRow key={check.id} check={check} />)}
          </div>
        ) : (
          <div className="dh-table-wrap">
            <table className="dh-table">
              <thead>
                <tr>
                  <th>Artifact</th>
                  <th>Present</th>
                  <th className="num">Records</th>
                  <th className="num">Bytes</th>
                  <th className="num">Errors</th>
                  <th className="num">Warnings</th>
                </tr>
              </thead>
              <tbody>
                {data.files.map((file) => (
                  <tr key={file.file}>
                    <td className="dh-file">{publicFile(file.file)}</td>
                    <td>{file.present ? 'Yes' : 'No'}</td>
                    <td className="num mono">{file.records?.toLocaleString('en-IN') ?? '—'}</td>
                    <td className="num mono">{(file.bytes / 1024).toFixed(0)} KB</td>
                    <td className={`num mono ${file.errors ? 'down' : 'up'}`}>{file.errors}</td>
                    <td className={`num mono ${file.warnings ? 'amber' : ''}`}>{file.warnings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section id="dh-provenance" className="dh-section">
        <div className="dh-section-head">
          <h2>Provenance and method</h2>
          <span>Where every dataset comes from and how it was verified</span>
        </div>
        <div className="dh-two">
          <div className="dh-table-wrap">
            <table className="dh-table">
              <thead>
                <tr>
                  <th>Dataset</th>
                  <th>Source / authority</th>
                  <th className="num">Records</th>
                  <th>Updated</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(provenance?.artifacts ?? []).map((artifact) => (
                  <tr key={artifact.file}>
                    <td>
                      <div className="dh-file">{publicFile(artifact.file)}</div>
                      <div className="dh-sub">{publicSource(artifact.label)}</div>
                    </td>
                    <td className="dh-sub">{publicSource(artifact.source)}</td>
                    <td className="num mono">{artifact.records?.toLocaleString('en-IN') ?? '—'}</td>
                    <td className="mono">{artifact.generatedAt ? day(artifact.generatedAt) : '—'}</td>
                    <td>
                      <span className={`dh-status ${artifact.status === 'ok' ? 'pass' : artifact.status === 'stale' ? 'warn' : 'skip'}`}>
                        {artifact.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {!provenance && data.freshness.map((row) => (
                  <tr key={row.key}>
                    <td><div className="dh-file">{publicSource(row.label)}</div></td>
                    <td className="dh-sub">{publicFile(publicSource(row.source))}</td>
                    <td className="num mono">—</td>
                    <td className="mono">{when(row.asOf)}</td>
                    <td><span className={`dh-status ${(row.ageSeconds ?? 0) > (row.maxAgeSeconds ?? 3600) ? 'warn' : 'pass'}`}>{(row.ageSeconds ?? 0) > (row.maxAgeSeconds ?? 3600) ? 'stale' : 'ok'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="dh-provenance-side">
            {provenance?.coverage.map((row) => (
              <div key={row.label} className="dh-prov-row">
                <div className="dh-prov-top">
                  <span>{publicSource(row.label)}</span>
                  <b className="mono">{row.present.toLocaleString('en-IN')}/{row.total.toLocaleString('en-IN')}</b>
                </div>
                <div className="dh-prov-bar" aria-hidden="true">
                  <span style={{ width: `${row.total ? Math.min(100, (row.present / row.total) * 100) : 0}%` }} />
                </div>
                <small>{publicSource(row.note)}</small>
              </div>
            ))}
            {data.standards?.length ? (
              <div className="dh-standards">
                <h3>Audit standards</h3>
                <ul>
                  {data.standards.map((line) => <li key={line}>{publicSource(line)}</li>)}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <section id="dh-freshness" className="dh-section">
        <div className="dh-section-head">
          <h2>Freshness</h2>
          <span>Age is measured from the artifact timestamp to the report generation</span>
        </div>
        <div className="dh-table-wrap">
          <table className="dh-table">
            <thead>
              <tr>
                <th>Feed</th>
                <th>As of</th>
                <th>Age</th>
                <th>Refresh limit</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {liveAge != null ? (
                <tr>
                  <td>Live quote feed</td>
                  <td className="mono">{when(liveTs)}</td>
                  <td className={`mono ${ageTone(liveAge)}`}>{ageText(liveAge)}</td>
                  <td className="mono">15m</td>
                  <td className="dim">WebSocket / relay</td>
                </tr>
              ) : null}
              {data.freshness.map((row) => (
                <tr key={row.key}>
                  <td>{publicSource(row.label)}</td>
                  <td className="mono">{when(row.asOf)}</td>
                  <td className={`mono ${ageTone(row.ageSeconds)}`}>{ageText(row.ageSeconds)}</td>
                  <td className="mono">{row.maxAgeSeconds ? (row.maxAgeSeconds >= 86_400 ? `${Math.round(row.maxAgeSeconds / 86_400)}d` : `${Math.round(row.maxAgeSeconds / 60)}m`) : '—'}</td>
                  <td className="dim">{publicFile(publicSource(row.source))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="dh-latency" className="dh-section">
        <div className="dh-section-head">
          <h2>Latency and speed</h2>
          <span>Measured from this browser, not a synthetic uptime monitor</span>
        </div>
        <div className="dh-latency-grid">
          {probes.map((probe) => (
            <article className="dh-probe" key={probe.label}>
              <span>{probe.label}</span>
              <b>{probe.ms == null ? 'failed' : `${probe.ms} ms`}</b>
              <small>
                HTTP {probe.status ?? '—'} · {probe.url}
              </small>
            </article>
          ))}
          <article className="dh-probe">
            <span>Page load</span>
            <b>{nav.load == null ? '—' : `${nav.load} ms`}</b>
            <small>DOM {nav.dom ?? '—'} ms · TTFB {nav.ttfb ?? '—'} ms</small>
          </article>
          <article className="dh-probe">
            <span>Browser probe average</span>
            <b>{avgMs == null ? '—' : `${avgMs} ms`}</b>
            <small>{probes.length} endpoints probed from this browser</small>
          </article>
        </div>
        <p className="dh-note">
          Static artifacts may be CDN-cached; the chart API is the best signal for live server latency. A quote is
          “fresh” if the update stamp is under 15 minutes old, “watch” up to 2 hours, otherwise stale.
        </p>
      </section>

      <section id="dh-coverage" className="dh-section">
        <div className="dh-section-head">
          <h2>Coverage</h2>
          <span>What the datasets actually contain</span>
        </div>
        <div className="dh-coverage-grid">
          <div><span>Live instruments</span><b>{data.coverage.instruments}</b></div>
          <div><span>Fundamental records</span><b>{data.coverage.analysis.toLocaleString('en-IN')}</b></div>
          <div><span>Universe</span><b>{data.coverage.universe.toLocaleString('en-IN')}</b></div>
          <div><span>Signal symbols</span><b>{data.coverage.signalSymbols.toLocaleString('en-IN')}</b></div>
          <div><span>News symbols</span><b>{data.coverage.newsSymbols.toLocaleString('en-IN')}</b></div>
        </div>
      </section>
    </div>
  );
}

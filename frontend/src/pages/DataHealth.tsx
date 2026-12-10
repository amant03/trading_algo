import { useEffect, useMemo, useState } from 'react';
import { useLive } from '../ws';
import {
  ageText,
  ageTone,
  loadDataHealth,
  type DataHealth,
} from '../lib/dataHealth';
import { usePageMeta } from '../seo';
import './DataHealth.css';

interface Probe {
  label: string;
  url: string;
  status: number | null;
  ms: number | null;
}

function when(value: string | number | null): string {
  if (value == null) return '—';
  const date = typeof value === 'number' ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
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
    title: 'Data health, latency and accuracy | TradeAlgo',
    description: 'Independent checks on artifact accuracy, quote arithmetic, freshness, API latency and page speed.',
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
    return <div className="empty">Running data-health checks…</div>;
  }
  if (!data) {
    return <div className="empty">The data-health report is not available yet.</div>;
  }

  const accuracy = data.summary.errors === 0 && data.summary.quotes.failed === 0;

  return (
    <div className="data-health">
      <header className="dh-head">
        <div>
          <span className="dh-kicker">Data health</span>
          <h1>Is the data accurate, fresh and fast?</h1>
          <p>
            Structural validation, quote arithmetic, artifact freshness and live endpoint probes. Generated{' '}
            {when(data.generatedAt)}.
          </p>
        </div>
        <span className={`dh-badge ${accuracy ? 'good' : 'bad'}`}>
          {accuracy ? 'All accuracy checks passed' : 'Checks need attention'}
        </span>
      </header>

      <nav className="dh-jump" aria-label="Data health sections">
        <a href="#dh-accuracy">Accuracy</a>
        <a href="#dh-freshness">Freshness</a>
        <a href="#dh-latency">Latency</a>
        <a href="#dh-coverage">Coverage</a>
      </nav>

      <section className="dh-kpis">
        <article className="dh-kpi good">
          <span>Accuracy</span>
          <b>{data.summary.errors === 0 ? '0 errors' : `${data.summary.errors} errors`}</b>
          <small>
            {data.summary.present} files present · {data.summary.warnings} warnings
          </small>
        </article>
        <article className={`dh-kpi ${ageTone(displayQuoteAge)}`}>
          <span>Quote age</span>
          <b>{ageText(displayQuoteAge)}</b>
          <small>{liveAge != null ? 'Live relay feed' : quoteAge?.source ?? 'NSE quote overlay'}</small>
        </article>
        <article className={`dh-kpi ${avgMs != null && avgMs < 400 ? 'good' : avgMs != null && avgMs < 1200 ? 'watch' : 'bad'}`}>
          <span>Artifact/API latency</span>
          <b>{avgMs == null ? '—' : `${avgMs} ms`}</b>
          <small>{probes.length} endpoints probed from this browser</small>
        </article>
        <article className={`dh-kpi ${nav.load != null && nav.load < 2500 ? 'good' : 'watch'}`}>
          <span>Page speed</span>
          <b>{nav.load == null ? '—' : `${nav.load} ms`}</b>
          <small>DOM {nav.dom ?? '—'} ms · TTFB {nav.ttfb ?? '—'} ms</small>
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
          <h2>Accuracy checks</h2>
          <span>
            {data.quotes.passed}/{data.quotes.sampled} quotes passed arithmetic checks
          </span>
        </div>
        <div className="dh-two">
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
                    <td className="dh-file">{file.file}</td>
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
          <div className="dh-quote-check">
            <h3>Quote arithmetic</h3>
            <p>
              Every snapshot quote is checked for a positive price, high ≥ low, price inside the day range, and a
              change % that matches change ÷ previous close.
            </p>
            <div className="dh-check-line">
              <b className="up">{data.quotes.passed}</b> passed
              <b className={data.quotes.failed ? 'down' : ''}>{data.quotes.failed}</b> failed
            </div>
            {data.quotes.examples.length ? (
              <ul className="dh-issues">
                {data.quotes.examples.map((row) => (
                  <li key={row.symbol}>
                    <b>{row.symbol}</b> — {row.issue}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="dh-ok">No quote inconsistencies found.</p>
            )}
            <p className="dh-note">{data.note}</p>
          </div>
        </div>
      </section>

      <section id="dh-freshness" className="dh-section">
        <div className="dh-section-head">
          <h2>Freshness</h2>
          <span>Age is measured from the artifact timestamp to this page load</span>
        </div>
        <div className="dh-table-wrap">
          <table className="dh-table">
            <thead>
              <tr>
                <th>Feed</th>
                <th>As of</th>
                <th>Age</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {liveAge != null ? (
                <tr>
                  <td>Live quote feed</td>
                  <td className="mono">{when(liveTs)}</td>
                  <td className={`mono ${ageTone(liveAge)}`}>{ageText(liveAge)}</td>
                  <td className="dim">WebSocket / relay</td>
                </tr>
              ) : null}
              {data.freshness.map((row) => (
                <tr key={row.key}>
                  <td>{row.label}</td>
                  <td className="mono">{when(row.asOf)}</td>
                  <td className={`mono ${ageTone(row.ageSeconds)}`}>{ageText(row.ageSeconds)}</td>
                  <td className="dim">{row.source}</td>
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
            <small>Browser navigation timing</small>
          </article>
        </div>
        <p className="dh-note">
          Static artifacts may be CDN-cached; the chart API is the best signal for live server latency. A quote is
          “fresh” if the source stamp is under 15 minutes old, “watch” up to 2 hours, otherwise stale.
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

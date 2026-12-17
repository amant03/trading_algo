import { Fragment, useEffect, useMemo, useState } from 'react';
import Modal from './Modal';
import { fmt, fmtPct, cls } from '../format';
import { macroSummary, readMacro, type MacroMoves } from '../lib/macroRead';

interface MacroQuote {
  id: string;
  name: string;
  group: 'Crude oil' | 'Bullion' | 'Metals' | 'Currency';
  unit: string;
  price: number;
  changePct: number;
}

const QUOTE_GROUPS: MacroQuote['group'][] = ['Crude oil', 'Bullion', 'Metals', 'Currency'];

const EMPTY: MacroMoves = { brent: null, gold: null, silver: null, copper: null, usdinr: null };

function movesOf(quotes: MacroQuote[]): MacroMoves {
  const byId = new Map(quotes.map((q) => [q.id, q.changePct]));
  return {
    brent: byId.get('brent') ?? null,
    gold: byId.get('gold') ?? null,
    silver: byId.get('silver') ?? null,
    copper: byId.get('copper') ?? null,
    usdinr: byId.get('usdinr') ?? null,
  };
}

/** The body of the "Commodities & correlation" disclosure. */
export default function MacroBoard({ niftyPct }: { niftyPct: number | null }) {
  const [quotes, setQuotes] = useState<MacroQuote[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let live = true;
    fetch('/api/macro', { cache: 'no-store' })
      .then(async (res) => {
        const data = (await res.json()) as { quotes?: MacroQuote[]; error?: string };
        if (!live) return;
        if (!res.ok || !data.quotes?.length) {
          setErr(data.error ?? 'Commodity quotes are unavailable right now.');
          setQuotes([]);
          return;
        }
        setQuotes(data.quotes);
        setErr(null);
      })
      .catch(() => {
        if (!live) return;
        setErr('Commodity quotes are unavailable right now.');
        setQuotes([]);
      });
    return () => {
      live = false;
    };
  }, []);

  const moves = useMemo(() => (quotes ? movesOf(quotes) : EMPTY), [quotes]);
  const drivers = useMemo(() => readMacro(moves), [moves]);
  const summary = useMemo(() => macroSummary(drivers, niftyPct), [drivers, niftyPct]);
  const rupee = quotes?.find((q) => q.id === 'usdinr') ?? null;

  return (
    <>
      <section className="panel mb-summary" aria-label="Commodities">
        <div className="mb-summary-head">
          <div className="mb-quotes">
            {quotes == null && <div className="dim">Loading commodity quotes…</div>}
            {err && <div className="empty">{err}</div>}
            {(quotes ?? []).map((q) => (
              <div className="mb-quote" key={q.id}>
                <span>{q.name}</span>
                <b className="mono">{fmt(q.price)}</b>
                <small>
                  <span className={q.changePct >= 0 ? 'up' : 'down'}>{fmtPct(q.changePct)}</span>
                  <span className="dim"> · {q.unit}</span>
                </small>
              </div>
            ))}
          </div>
          <div className="mb-action">
            <button type="button" className="btn slim" onClick={() => setOpen(true)} aria-haspopup="dialog">
              Read more
            </button>
            <small>
              {quotes?.length ? `${quotes.length} benchmarks` : 'Live quotes loading'} · direct desk reads
            </small>
          </div>
        </div>
        {quotes?.length && !err ? <p className="mb-summary-line">{summary}</p> : null}
      </section>

      <Modal open={open} onClose={() => setOpen(false)} title="Commodities & correlation" className="mb-modal">
        <section className="mb-block">
          <h3>Benchmark quotes</h3>
          {quotes == null && <div className="dim">Loading commodity quotes…</div>}
          {err && <div className="empty">{err}</div>}
          {quotes?.length ? (
            <table className="mb-table">
              <thead>
                <tr>
                  <th>Benchmark</th>
                  <th>Price</th>
                  <th>Change</th>
                  <th>Unit</th>
                </tr>
              </thead>
              <tbody>
                {QUOTE_GROUPS.map((group) => {
                  const rows = quotes.filter((q) => q.group === group);
                  if (!rows.length) return null;
                  return (
                    <Fragment key={group}>
                      <tr className="mb-group">
                        <td colSpan={4}>{group}</td>
                      </tr>
                      {rows.map((q) => (
                        <tr key={q.id}>
                          <td>{q.name}</td>
                          <td className="mono">{fmt(q.price)}</td>
                          <td className={`mono ${q.changePct >= 0 ? 'up' : 'down'}`}>{fmtPct(q.changePct)}</td>
                          <td className="mono mb-unit">{q.unit}</td>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          ) : null}
        </section>

        <section className="mb-block">
          <h3>How it lands on India</h3>
          <p className="mb-direct">{summary}</p>
          {rupee && (
            <p className="mb-note">
              USD/INR is quoted as rupees per dollar; a higher number means a weaker rupee.
            </p>
          )}
          <div className="mb-drivers">
            {drivers.map((d) => (
              <div key={d.id} className="mb-driver">
                <div className="mb-driver-side">
                  <span className={cls('mb-bias', d.bias)}>{d.biasLabel}</span>
                  <span className="mono mb-move">{d.moveLabel}</span>
                </div>
                <div className="mb-driver-copy">
                  <b>{d.title}</b>
                  <p>{d.today}</p>
                  <p className="dim">{d.rule}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <p className="mb-note">
          Direct desk reads, not a fitted model. These are the usual relationships, not a forecast.
        </p>
      </Modal>
    </>
  );
}

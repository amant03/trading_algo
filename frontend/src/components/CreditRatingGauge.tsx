import { useEffect, useState } from 'react';
import { fetchWithTimeout } from '../api';
import { readRatingsCache, writeRatingsCache } from '../lib/insightScore';
import './CreditRatingGauge.css';

type Sentiment = 'positive' | 'neutral' | 'negative';

interface AgencyRating {
  agency: string;
  rating: string | null;
  outlook: string | null;
  action: string | null;
  sentiment: Sentiment;
  date: string | null;
  url: string;
  note: string;
}

interface RatingsResponse {
  symbol: string;
  generatedAt: string;
  score: number;
  items: AgencyRating[];
  note: string;
  error?: string;
}

const LABEL: Record<Sentiment, string> = {
  positive: 'Positive',
  neutral: 'Neutral',
  negative: 'Negative',
};

function angleFor(score: number): number {
  const clamped = Math.max(-1, Math.min(1, score));
  return 180 - ((clamped + 1) / 2) * 180;
}

function polar(cx: number, cy: number, radius: number, degrees: number): [number, number] {
  const radians = (degrees * Math.PI) / 180;
  return [cx + radius * Math.cos(radians), cy - radius * Math.sin(radians)];
}

function arc(cx: number, cy: number, radius: number, from: number, to: number): string {
  const [x1, y1] = polar(cx, cy, radius, from);
  const [x2, y2] = polar(cx, cy, radius, to);
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radius} ${radius} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

export default function CreditRatingGauge({ symbol }: { symbol: string }) {
  const [data, setData] = useState<RatingsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    const cached = readRatingsCache(symbol);
    const cachedItems = (cached?.items ?? []).filter((item) => item.url);
    if (cached && cachedItems.length) {
      setData({
        symbol,
        generatedAt: new Date(cached.at).toISOString(),
        score: cached.score,
        items: cachedItems.map((item) => ({
          agency: item.agency,
          rating: item.rating,
          outlook: item.outlook,
          action: item.action ?? null,
          sentiment: item.sentiment ?? (item.outlook && /negative/i.test(item.outlook) ? 'negative' : item.outlook && /positive/i.test(item.outlook) ? 'positive' : 'neutral'),
          date: item.date ?? null,
          url: item.url || '',
          note: item.note || (item.outlook ? `${item.rating ?? 'Rated'} · ${item.outlook}` : 'Outlook not in the filing'),
        })),
        note: '',
      });
      setLoading(false);
    } else {
      setLoading(true);
      setData(null);
    }
    fetchWithTimeout(`/api/macro?ratings=${encodeURIComponent(symbol)}`, { cache: 'no-store' }, 25_000)
      .then((res) => (res.ok ? (res.json() as Promise<RatingsResponse>) : null))
      .then((body) => {
        if (!live) return;
        if (body?.items?.length) {
          writeRatingsCache(symbol, { at: Date.now(), score: body.score, items: body.items });
          setData(body);
        } else if (!cachedItems.length) {
          setData(body);
        }
        setLoading(false);
      })
      .catch(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [symbol]);

  if (loading) {
    return (
      <section className="panel credit-rating-card">
        <div className="credit-loading">Reading ICRA / CARE / CRISIL rationales…</div>
      </section>
    );
  }
  if (!data || !data.items?.length) return null;

  const score = data.score;
  const tone: Sentiment = score > 0.2 ? 'positive' : score < -0.2 ? 'negative' : 'neutral';
  const needle = angleFor(score);
  const [nx, ny] = polar(100, 96, 62, needle);

  return (
    <section className="panel credit-rating-card" aria-label="Credit rating gauge">
      <header className="credit-head">
        <div>
          <span className="credit-kicker">Credit rating view</span>
          <h3>What the rating agencies say</h3>
          <p>Latest ICRA, CARE, CRISIL and other published rationales for {symbol}.</p>
        </div>
        <span className={`credit-overall ${tone}`}>{LABEL[tone]}</span>
      </header>

      <div className="credit-gauge-wrap">
        <svg className="credit-gauge" viewBox="0 0 200 112" role="img" aria-label={`Aggregate rating sentiment: ${LABEL[tone]}`}>
          <path d={arc(100, 96, 70, 180, 120)} className="credit-zone negative" strokeWidth="12" fill="none" />
          <path d={arc(100, 96, 70, 120, 60)} className="credit-zone neutral" strokeWidth="12" fill="none" />
          <path d={arc(100, 96, 70, 60, 0)} className="credit-zone positive" strokeWidth="12" fill="none" />
          <line x1="100" y1="96" x2={nx} y2={ny} className="credit-needle" strokeWidth="3" strokeLinecap="round" />
          <circle cx="100" cy="96" r="5" className="credit-hub" />
        </svg>
        <div className="credit-scale">
          <span>Negative</span>
          <span>Neutral</span>
          <span>Positive</span>
        </div>
      </div>

      <div className="credit-items">
        {data.items.map((item) => (
          <a
            key={`${item.agency}-${item.url}`}
            className="credit-item"
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <div className="credit-item-top">
              <b>{item.agency}</b>
              <span className={`credit-chip ${item.sentiment}`}>{LABEL[item.sentiment]}</span>
            </div>
            <div className="credit-rating-line">
              <strong>{item.rating ?? '—'}</strong>
              {item.outlook ? <span>{item.outlook}</span> : null}
              {item.action ? <em>{item.action}</em> : null}
            </div>
            <small>
              {item.date ? `${item.date} · ` : ''}
              {item.note}
            </small>
          </a>
        ))}
      </div>

      <p className="credit-note">{data.note}</p>
    </section>
  );
}

import { Link } from 'react-router-dom';
import { DISCLAIMER } from '../components/Footer';
import FeatureReel from '../components/FeatureReel';
import CoveragePanel from '../components/CoveragePanel';
import { ABOUT_FAQ } from '../seo';

export default function About() {
  return (
    <div style={{ maxWidth: 720 }}>
      <h1 style={{ marginBottom: 4 }}>About TradeAlgo</h1>
      <p className="muted" style={{ marginBottom: 20, fontSize: 13 }}>
        Screen, analyse and learn the Indian market — then practise it with simulated cash.
      </p>

      <FeatureReel />

      <div className="panel reveal" style={{ marginBottom: 16 }}>
        <div className="panel-title"><h3>What this is</h3></div>
        <p style={{ fontSize: 14, lineHeight: 1.65 }}>
          TradeAlgo is an insights-first screener for NSE and BSE stocks: rank names by technical,
          fundamental or blended scores, open any ticker for charts, ratios, peer comparison,
          supply-chain detail and news tone, then run eight algorithmic strategies over them and
          practise trading with{' '}
          <b>₹1,00,000 in virtual cash</b>. Every order is simulated by the paper
          broker with a small slippage cost — nothing here touches a real exchange.
        </p>
      </div>

      <div className="panel reveal reveal-1" style={{ marginBottom: 16 }}>
        <div className="panel-title"><h3>Your account</h3></div>
        <p style={{ fontSize: 14, lineHeight: 1.65 }}>
          Signing up gives you your own persistent paper portfolio, watchlist and
          preferences. Browsing stocks, charts, fundamentals and news never requires
          an account — only placing trades and saving a watchlist do, and only when
          the live backend is reachable. When it isn't, the app keeps working
          anonymously on the last automation snapshot.
        </p>
      </div>

      <div className="panel reveal reveal-2" style={{ marginBottom: 16 }}>
        <div className="panel-title"><h3>Data &amp; simulation notes</h3></div>
        <ul style={{ fontSize: 14, lineHeight: 1.7, paddingLeft: 20, margin: 0 }}>
          <li>Prices come from the live feed when connected, otherwise the latest published snapshot — the top bar always says which.</li>
          <li>Market fills apply 0.05% adverse slippage; limit orders fill when price crosses.</li>
          <li>Auto-trading caps at 15 concurrent positions, ~3% of equity per signal.</li>
          <li>Fundamentals, peers and supply-chain data refresh on a nightly schedule.</li>
        </ul>
      </div>

      <div style={{ marginBottom: 16 }}>
        <CoveragePanel />
      </div>

      <div className="panel reveal reveal-3" style={{ marginBottom: 16 }}>
        <div className="panel-title"><h3>Questions</h3></div>
        {ABOUT_FAQ.map((item) => (
          <div key={item.q} style={{ marginBottom: 14 }}>
            <h2 style={{ fontSize: 16, marginBottom: 4 }}>{item.q}</h2>
            <p style={{ fontSize: 14, lineHeight: 1.65 }}>{item.a}</p>
          </div>
        ))}
      </div>

      <div className="panel reveal reveal-3">
        <div className="panel-title"><h3>Disclaimer</h3></div>
        <p style={{ fontSize: 14, lineHeight: 1.65 }}>{DISCLAIMER}</p>
        <p className="muted" style={{ fontSize: 13 }}>
          Back to <Link to="/insights">Insights</Link>
        </p>
      </div>
    </div>
  );
}

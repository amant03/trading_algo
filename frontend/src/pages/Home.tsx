import StockLink from '../components/StockLink';
import StockSearch from '../components/StockSearch';
import MarketIndices from '../components/MarketIndices';

/** Stable shortlist: recognisable, liquid names that work as a first search. */
const TRENDING = ['RELIANCE', 'HDFCBANK', 'TCS', 'INFY', 'SBIN', 'ITC'];

export default function Home() {
  return (
    <div className="home-page">
      <MarketIndices />
      <section className="home-hero">
        <h1>Search any Indian stock.</h1>
        <div className="home-search">
          <StockSearch variant="hero" />
        </div>
        <div className="home-trending">
          {TRENDING.map((symbol) => (
            <StockLink key={symbol} className="home-chip" symbol={symbol} sameTab>
              {symbol}
            </StockLink>
          ))}
        </div>
      </section>
    </div>
  );
}

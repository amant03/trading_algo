import StockSearch from '../components/StockSearch';
import MarketIndices from '../components/MarketIndices';

/** Landing point: one simple search box and the major index highlights. */
export default function Home() {
  return (
    <div className="home-page home-landing">
      <section className="home-hero home-landing-hero" aria-labelledby="home-title">
        <h1 id="home-title">Search any stock</h1>
        <div className="home-search">
          <StockSearch variant="hero" />
        </div>
      </section>

      <MarketIndices />
    </div>
  );
}

import USMarket from '../components/USMarket';

export default function US() {
  return (
    <div className="us-page">
      <header className="panel us-hero">
        <div>
          <h1>US market</h1>
          <p>Live quotes for the 60 largest US stocks, sorted by market cap and refreshed every minute. Search by ticker or company.</p>
        </div>
      </header>
      <USMarket />
    </div>
  );
}

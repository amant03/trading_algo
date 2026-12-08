import { Link } from 'react-router-dom';

export const DISCLAIMER =
  'Insights, screeners and analysis on this site are for education only — not investment advice. Paper trading is simulated: no real money and no real order execution.';

/** Footer mirrors the topbar's primary destinations (Labs live behind the topbar menu). */
export default function Footer() {
  return (
    <footer className="footer">
      <span className="dim">{DISCLAIMER}</span>
      <nav className="footer-nav" aria-label="Footer">
        <Link to="/">Home</Link>
        <Link to="/insights">Insights</Link>
        <Link to="/screener">Screener</Link>
        <Link to="/learn">Learn</Link>
        <Link to="/paper">Paper Trades</Link>
        <Link to="/about">About</Link>
        <Link to="/signup">Create profile</Link>
      </nav>
    </footer>
  );
}

import { Link, type LinkProps } from 'react-router-dom';
import { stockPath } from '../lib/stockNav';

type StockLinkProps = Omit<LinkProps, 'to' | 'target' | 'rel'> & {
  symbol: string;
  query?: string;
};

/** Link to a stock page that always opens in a new tab. */
export default function StockLink({ symbol, query, ...rest }: StockLinkProps) {
  return <Link to={stockPath(symbol, query)} target="_blank" rel="noopener noreferrer" {...rest} />;
}

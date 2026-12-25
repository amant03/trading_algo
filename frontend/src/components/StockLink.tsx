import { Link, type LinkProps } from 'react-router-dom';
import { stockPath } from '../lib/stockNav';

type StockLinkProps = Omit<LinkProps, 'to' | 'target' | 'rel'> & {
  symbol: string;
  query?: string;
  /** Navigate in the current tab (search chips/ticker) instead of a new tab. */
  sameTab?: boolean;
};

/** Link to a stock page. Defaults to a new tab; pass `sameTab` for navigation strips. */
export default function StockLink({ symbol, query, sameTab = false, ...rest }: StockLinkProps) {
  return (
    <Link
      to={stockPath(symbol, query)}
      {...(sameTab ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
      {...rest}
    />
  );
}

import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applyPageMeta, detailedLearnMeta, pageMeta } from '../seo';

/** Keeps title, description, canonical, and social tags aligned with the route. */
export default function Seo() {
  const { pathname } = useLocation();
  useEffect(() => {
    let cancelled = false;
    applyPageMeta(pageMeta(pathname));
    if (pathname.startsWith('/learn/')) {
      detailedLearnMeta(pathname)
        .then((meta) => {
          if (!cancelled && meta) applyPageMeta(meta);
        })
        .catch(() => {
          // Generic learn meta already applied; specific title is a nice-to-have.
        });
    }
    return () => {
      cancelled = true;
    };
  }, [pathname]);
  return null;
}

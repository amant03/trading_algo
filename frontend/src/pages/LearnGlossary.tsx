import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { glossary } from '../learn/curriculum';

export default function LearnGlossaryPage() {
  const terms = useMemo(() => glossary(), []);
  const [query, setQuery] = useState('');

  const visible = terms.filter((entry) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return entry.term.toLowerCase().includes(needle) || entry.definition.toLowerCase().includes(needle);
  });

  return (
    <div className="learn learn-glossary">
      <p className="learn-kicker">
        <Link to="/learn">Learn</Link>
        <span> / Glossary</span>
      </p>
      <h1>Glossary</h1>
      <p className="learn-lead">
        {terms.length} terms, each defined where it is first used and cross-linked to its chapter. Search by the word
        or by what you are trying to say.
      </p>

      <div className="learn-search learn-glossary-search">
        <label htmlFor="glossary-search">Search the glossary</label>
        <input
          id="glossary-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Try “basis”, “theta”, “pledge”, “NAV”…"
          autoComplete="off"
        />
      </div>

      <p className="learn-meta" aria-live="polite">
        {visible.length} of {terms.length} terms
      </p>

      <dl className="glossary-list">
        {visible.map((entry) => (
          <div key={`${entry.moduleSlug}/${entry.chapterSlug}/${entry.term}`} className="glossary-item">
            <dt>{entry.term}</dt>
            <dd>
              {entry.definition}{' '}
              <Link to={`/learn/${entry.moduleSlug}/${entry.chapterSlug}`} className="glossary-link">
                {entry.chapterTitle} →
              </Link>
            </dd>
          </div>
        ))}
      </dl>

      {visible.length === 0 && <p className="learn-empty">No terms match “{query}”. Try fewer letters.</p>}
    </div>
  );
}

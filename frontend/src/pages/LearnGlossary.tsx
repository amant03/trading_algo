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
      <nav className="learn-kicker" aria-label="Breadcrumb">
        <ol>
          <li><Link to="/learn">Learn</Link></li>
          <li aria-current="page">Glossary</li>
        </ol>
      </nav>
      <h1>Glossary</h1>
      <p className="learn-lead">
        {terms.length} plain-language definitions, each linked to the chapter that first uses it. Search by the term or by
        the idea you are trying to express.
      </p>

      <div className="learn-search learn-glossary-search">
        <label htmlFor="glossary-search">Search glossary terms</label>
        <input
          id="glossary-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder='Try "basis", "theta", "pledge" or "NAV"'
          autoComplete="off"
        />
      </div>

      <p className="learn-meta learn-glossary-count" aria-live="polite">
        {visible.length} of {terms.length} terms
      </p>

      <dl className="glossary-list">
        {visible.map((entry) => (
          <div key={`${entry.moduleSlug}/${entry.chapterSlug}/${entry.term}`} className="glossary-item">
            <dt>{entry.term}</dt>
            <dd>
              <p className="glossary-def">{entry.definition}</p>
              <Link to={`/learn/${entry.moduleSlug}/${entry.chapterSlug}`} className="glossary-link">
                {entry.chapterTitle}
              </Link>
            </dd>
          </div>
        ))}
      </dl>

      {visible.length === 0 && (
        <p className="learn-empty">
          No glossary terms match "{query.trim()}". Try a shorter word or fewer letters.
        </p>
      )}
    </div>
  );
}

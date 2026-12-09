import { useEffect, useState } from 'react';

/** Article thumbnail via the server-side og:image proxy, with a quiet fallback. */
export default function NewsImage({ url, source }: { url: string; source: string }) {
  const [image, setImage] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    setImage(null);
    setFailed(false);
    fetch(`/api/macro?ogImage=${encodeURIComponent(url)}`, { headers: { Accept: 'application/json' } })
      .then(async (res) => (res.ok ? ((await res.json()) as { image?: unknown }) : null))
      .then((data) => {
        if (live && typeof data?.image === 'string') setImage(data.image);
      })
      .catch(() => {
        // fallback below
      });
    return () => {
      live = false;
    };
  }, [url]);

  if (image && !failed) {
    return (
      <img
        className="news-thumb"
        src={image}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span className="news-thumb fallback" aria-hidden="true">
      {source.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'N'}
    </span>
  );
}

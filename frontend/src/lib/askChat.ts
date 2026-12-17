export interface AskSource {
  label: string;
  path: string;
}

export interface AskMessage {
  role: 'user' | 'assistant';
  content: string;
  sources?: AskSource[];
}

export interface AskReply {
  answer: string;
  sources: AskSource[];
  via?: string;
}

/** Only this site's own paths may become links in an answer. */
export function safeAskPath(path: string): string | null {
  if (!path || path.length > 300) return null;
  if (!path.startsWith('/') || path.startsWith('//')) return null;
  if (/[\s\\]/.test(path)) return null;
  for (let i = 0; i < path.length; i++) {
    const code = path.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return null;
  }
  return path;
}

export interface AskSegment {
  text: string;
  bold?: boolean;
  link?: string;
}

/**
 * Inline markdown-lite used by assistant answers: **bold** and
 * [label](/internal/path). Anything else — HTML, external links — stays
 * literal text. The server already restricts citations to internal paths;
 * this is the client-side seatbelt.
 */
export function parseInline(text: string): AskSegment[] {
  const out: AskSegment[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: text.slice(last, at) });
    if (m[1] !== undefined) {
      out.push({ text: m[1], bold: true });
    } else {
      const path = safeAskPath(m[3]);
      out.push(path ? { text: m[2], link: path } : { text: m[2] });
    }
    last = at + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out.filter((s) => s.text.length > 0);
}

export async function askSite(
  messages: AskMessage[],
  context: { symbol: string | null; path: string },
): Promise<AskReply> {
  // Loaded lazily so the pure parsers above stay importable outside Vite
  // (unit tests run under tsx, where api.ts's import.meta.env is absent).
  const { fetchWithTimeout } = await import('../api');
  const res = await fetchWithTimeout('/api/macro?concallAi=chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages: messages.slice(-8).map((m) => ({ role: m.role, content: m.content.slice(0, 1800) })),
      symbol: context.symbol,
      path: context.path,
    }),
  }, 55000);
  const json = (await res.json().catch(() => null)) as (AskReply & { error?: string }) | null;
  if (!res.ok || !json?.answer) {
    const message =
      res.status === 429
        ? 'The reader is cooling down. Try again shortly.'
        : res.status === 400
          ? 'That question could not be sent. Check the wording and try again.'
          : res.status === 413
            ? 'That question is too long. Shorten it and try again.'
            : 'The assistant did not answer. Try again.';
    throw new Error(message);
  }
  return {
    answer: json.answer,
    sources: Array.isArray(json.sources) ? json.sources.filter((s) => s && safeAskPath(s.path)) : [],
    ...(typeof json.via === 'string' && json.via ? { via: json.via } : {}),
  };
}

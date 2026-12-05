import WebSocket from 'ws';

type EventType =
  | 'snapshot' | 'candle' | 'signal' | 'news' | 'trade' | 'order' | 'equity' | 'ready';

export class WsHub {
  private clients = new Set<WebSocket>();

  /** A consumer this far behind is dropped instead of growing the server's
   *  send queue without bound (issues.md E2). 4 MB ≈ tens of thousands of
   *  frames — no healthy browser client gets there. */
  private static readonly MAX_BUFFERED = 4 * 1024 * 1024;

  add(ws: WebSocket): void {
    this.clients.add(ws);
    ws.on('close', () => this.clients.delete(ws));
    ws.on('error', () => this.clients.delete(ws));
    this.send(ws, 'ready', { clients: this.clients.size });
  }

  broadcast(type: EventType, payload: unknown): void {
    if (!this.clients.size) return;
    const frame = JSON.stringify({ type, payload, ts: Date.now() });
    for (const ws of this.clients) {
      if (ws.readyState === WebSocket.OPEN) {
        if (ws.bufferedAmount > WsHub.MAX_BUFFERED) {
          this.clients.delete(ws);
          try {
            ws.terminate();
          } catch {
            /* already gone */
          }
          continue;
        }
        try {
          ws.send(frame);
        } catch {
          this.clients.delete(ws);
        }
      }
    }
  }

  private send(ws: WebSocket, type: EventType, payload: unknown): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type, payload, ts: Date.now() }));
    }
  }

  get size(): number {
    return this.clients.size;
  }
}

export const hub = new WsHub();
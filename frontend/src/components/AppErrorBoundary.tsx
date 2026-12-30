import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isChunkLoadError } from '../lib/chunkReload';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Last line of defence against a blank screen. Catches route/lazy render
 * failures (including stale chunk imports that could not auto-reload) and
 * offers a manual reload. Keyed by pathname in App so navigation clears it.
 */
export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[app] render failed', error, info);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const staleChunk = isChunkLoadError(error);
    return (
      <div className="empty" style={{ padding: '48px 16px', textAlign: 'center' }}>
        <h1 style={{ marginBottom: 8, fontSize: 20 }}>
          {staleChunk ? 'A new version is available' : 'Something went wrong'}
        </h1>
        <p style={{ marginBottom: 16 }}>
          {staleChunk
            ? 'Reload the page to pick up the latest version of TradeAlgo.'
            : 'Reload the page to try again.'}
        </p>
        <button className="btn primary" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    );
  }
}

import { lazy, type ComponentType } from 'react';
import { reloadOnceForChunkError } from './chunkReload';

type PageModule<T extends ComponentType<Record<string, never>>> = { default: T };

/**
 * React.lazy with a stale-deploy escape hatch: if the chunk import rejects
 * because the deploy moved on, trigger a single guarded reload and keep the
 * Suspense fallback visible until the browser navigates away, instead of
 * rejecting into a blank page.
 */
export function lazyRoute<T extends ComponentType<Record<string, never>>>(load: () => Promise<PageModule<T>>) {
  return lazy(async () => {
    try {
      return await load();
    } catch (error) {
      if (reloadOnceForChunkError(error)) {
        // Never resolves: the page is reloading. Released when navigation happens.
        return new Promise<PageModule<T>>(() => {});
      }
      throw error;
    }
  });
}

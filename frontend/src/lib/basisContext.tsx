import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ConsolidationView, ScreenerView, StockAnalysis } from '../types';
import { resolveBasisForAnalysis, type BasisResolution } from './consolidation';

const STORAGE_PREFIX = 'ka-basis:';

function storageKey(symbol: string): string {
  return `${STORAGE_PREFIX}${symbol.trim().toUpperCase()}`;
}

function readOverride(symbol: string): ConsolidationView | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const value = localStorage.getItem(storageKey(symbol));
    return value === 'consolidated' || value === 'standalone' ? value : null;
  } catch {
    return null;
  }
}

function writeOverride(symbol: string, view: ConsolidationView | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (view) localStorage.setItem(storageKey(symbol), view);
    else localStorage.removeItem(storageKey(symbol));
  } catch {
    // private mode / quota
  }
}

export interface BasisContextValue {
  symbol: string;
  resolution: BasisResolution;
  /** The basis currently shown on every stock-page surface. */
  view: ConsolidationView;
  /** Selected Screener view payload (null before statements load). */
  statementView: ScreenerView | null;
  /** True when the user overrode the sector default. */
  isOverride: boolean;
  /** True when the sector default is unavailable and the other view is shown. */
  fallbackUsed: boolean;
  setView: (view: ConsolidationView) => void;
  resetToSectorDefault: () => void;
}

const DEFAULT_CONTEXT: BasisContextValue = {
  symbol: '',
  resolution: {
    policy: {
      view: 'consolidated',
      group: 'This sector',
      reason: '',
    },
    available: [],
    preferred: 'consolidated',
    selected: 'consolidated',
    fallbackUsed: false,
    hasBoth: false,
  },
  view: 'consolidated',
  statementView: null,
  isOverride: false,
  fallbackUsed: false,
  setView: () => {},
  resetToSectorDefault: () => {},
};

const BasisContext = createContext<BasisContextValue>(DEFAULT_CONTEXT);

export function BasisProvider({
  symbol,
  analysis,
  children,
}: {
  symbol: string;
  analysis: StockAnalysis | undefined | null;
  children: ReactNode;
}) {
  const upper = symbol.trim().toUpperCase();
  const [override, setOverride] = useState<ConsolidationView | null>(() => readOverride(upper));

  useEffect(() => {
    setOverride(readOverride(upper));
  }, [upper]);

  const resolution = useMemo(() => resolveBasisForAnalysis(analysis), [analysis]);
  const storedValid = override && resolution.available.includes(override) ? override : null;
  const view: ConsolidationView = storedValid ?? resolution.selected;
  const statementView = analysis?.financials?.views?.[view] ?? null;
  const isOverride = Boolean(storedValid && storedValid !== resolution.preferred);
  const fallbackUsed = Boolean(resolution.fallbackUsed && !storedValid);

  const setView = useCallback(
    (next: ConsolidationView) => {
      if (!resolution.available.includes(next)) return;
      if (next === resolution.preferred) {
        writeOverride(upper, null);
        setOverride(null);
        return;
      }
      writeOverride(upper, next);
      setOverride(next);
    },
    [resolution.available, resolution.preferred, upper],
  );

  const resetToSectorDefault = useCallback(() => {
    writeOverride(upper, null);
    setOverride(null);
  }, [upper]);

  const value = useMemo<BasisContextValue>(
    () => ({
      symbol: upper,
      resolution,
      view,
      statementView,
      isOverride,
      fallbackUsed,
      setView,
      resetToSectorDefault,
    }),
    [upper, resolution, view, statementView, isOverride, fallbackUsed, setView, resetToSectorDefault],
  );

  return <BasisContext.Provider value={value}>{children}</BasisContext.Provider>;
}

export function useBasis(): BasisContextValue {
  return useContext(BasisContext);
}

import { useEffect, useMemo, useState } from 'react';
import type { NewsArticle, StockAnalysis } from '../types';
import type { TechRow } from './lenses';
import { loadTech, peekTechRows } from './screenData';
import { loadSectorAnalysis, peekSectorAnalysis, type SectorAnalysis } from './sectorAnalysis';
import { loadCreditRatings, peekCreditRatings, type CreditRatingsFile } from './creditRatings';
import { buildOverallBreakdown, type OverallBreakdown } from './overallRanking';
import { technicalRatingFromRow, type TechnicalRating } from './ratings';

export interface InsightScores {
  ready: boolean;
  techRow: TechRow | null;
  techRating: TechnicalRating;
  breakdown: OverallBreakdown;
}

/** Shared inputs and scoring path for the stock Insights page and the
 *  Overview score strip, so both speak from the same published feed. */
export function useInsightScores(
  symbol: string,
  analysis: StockAnalysis | undefined,
  headlines: NewsArticle[],
  fallbackTechnicalScore?: number | null,
): InsightScores {
  const [techRows, setTechRows] = useState<TechRow[]>(() => peekTechRows() ?? []);
  const [sectorAnalysis, setSectorAnalysis] = useState<SectorAnalysis | null>(() => peekSectorAnalysis());
  const [creditRatings, setCreditRatings] = useState<CreditRatingsFile | null>(() => peekCreditRatings());
  const [ready, setReady] = useState(
    () => peekTechRows() !== null && peekSectorAnalysis() !== null,
  );

  useEffect(() => {
    let live = true;
    void Promise.allSettled([
      loadTech().then((data) => {
        if (live) setTechRows(data.rows ?? []);
      }),
      loadSectorAnalysis().then((data) => {
        if (live) setSectorAnalysis(data);
      }),
      loadCreditRatings().then((data) => {
        if (live) setCreditRatings(data);
      }),
    ]).then(() => {
      // Render only once both published inputs have settled (or cached rows
      // exist), so the scores cannot show a partial value and then change.
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, []);

  const techRow = useMemo(() => {
    const key = symbol.trim().toUpperCase();
    return techRows.find((row) => row.symbol.trim().toUpperCase() === key) ?? null;
  }, [techRows, symbol]);

  const techRating = useMemo(() => technicalRatingFromRow(techRow), [techRow]);

  const breakdown = useMemo(
    () =>
      buildOverallBreakdown({
        symbol,
        analysis,
        techRow,
        sectorAnalysis,
        newsArticles: headlines,
        creditRating: creditRatings?.ratings?.[symbol.trim().toUpperCase()] ?? null,
        fallbackTechnicalScore,
      }),
    [symbol, analysis, techRow, sectorAnalysis, headlines, creditRatings, fallbackTechnicalScore],
  );

  return { ready, techRow, techRating, breakdown };
}

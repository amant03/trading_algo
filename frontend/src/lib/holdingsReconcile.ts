import type { MgmtAnalysis, StockAnalysis } from '../types';
import type { OwnershipSnapshot } from './shareholding';

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

function gradeFor(score: number): string {
  if (score >= 80) return 'A+';
  if (score >= 70) return 'A';
  if (score >= 60) return 'B+';
  if (score >= 50) return 'B';
  if (score >= 40) return 'B-';
  if (score >= 30) return 'C+';
  return 'C';
}

function thesisFor(score: number): string {
  return score >= 70
    ? 'Management appears clean: no material litigation in public news, aligned promoter holdings.'
    : score >= 45
      ? 'Management flagged in public reporting — review the listed cases before sizing a position.'
      : 'Serious concern: repeated criminal/regulatory headlines against the company or management.';
}

function promoterScoreDelta(holding: number | null): number {
  if (holding == null) return 0;
  if (holding >= 50) return 6;
  if (holding < 25) return -6;
  return 0;
}

function oldPromoterScoreDelta(check: MgmtAnalysis['checks'][number] | undefined): number {
  if (!check) return 0;
  const match = check.label.match(/Promoter holding (?:just )?(\d+(?:\.\d+)?)%/);
  if (match) return promoterScoreDelta(Number(match[1]));
  if (check.label.includes('majority skin in the game')) return 6;
  if (check.label.includes('weak insider alignment')) return -6;
  return 0;
}

function promoterCheck(holding: number): MgmtAnalysis['checks'][number] {
  if (holding >= 50) {
    return { key: 'promoter', label: `Promoter holding ${holding}% — majority skin in the game`, severity: 'good' };
  }
  if (holding < 25) {
    return { key: 'promoter', label: `Promoter holding just ${holding}% — weak insider alignment`, severity: 'warn' };
  }
  return { key: 'promoter', label: `Promoter holding ${holding}%`, severity: 'good' };
}

/** Pure mirror of scripts/ci/management.ts syncManagementPromoter, for the
 *  on-screen reconciliation once the live shareholding pattern arrives. */
export function syncManagementPromoter(
  mgmt: MgmtAnalysis | null | undefined,
  promoterHolding: number | null | undefined,
): MgmtAnalysis | null {
  if (!mgmt) return null;
  const safeMgmt: MgmtAnalysis = {
    ...mgmt,
    checks: Array.isArray(mgmt.checks) ? mgmt.checks : [],
    cases: Array.isArray(mgmt.cases) ? mgmt.cases : [],
    founders: Array.isArray(mgmt.founders) ? mgmt.founders : [],
  };
  const holding = promoterHolding != null && Number.isFinite(promoterHolding) ? promoterHolding : null;
  const nextCheck = holding == null ? null : promoterCheck(holding);
  const checks = [...safeMgmt.checks];
  const idx = checks.findIndex((c) => c.key === 'promoter');
  const oldCheck = idx >= 0 ? checks[idx] : undefined;
  const oldDelta = oldPromoterScoreDelta(oldCheck);
  const nextDelta = promoterScoreDelta(holding);
  const changed =
    oldCheck?.label !== nextCheck?.label ||
    oldCheck?.severity !== nextCheck?.severity ||
    Boolean(oldCheck) !== Boolean(nextCheck) ||
    oldDelta !== nextDelta;
  if (!changed) {
    return Array.isArray(mgmt.checks) && Array.isArray(mgmt.cases) && Array.isArray(mgmt.founders)
      ? mgmt
      : safeMgmt;
  }

  if (idx >= 0) {
    if (nextCheck) checks[idx] = nextCheck;
    else checks.splice(idx, 1);
  } else if (nextCheck) {
    checks.push(nextCheck);
  }
  const score = clampScore(safeMgmt.score - oldDelta + nextDelta);
  return {
    ...safeMgmt,
    checks,
    score,
    grade: score !== safeMgmt.score ? gradeFor(score) : safeMgmt.grade,
    thesis: score !== safeMgmt.score ? thesisFor(score) : safeMgmt.thesis,
  };
}

function lastRowValue(snapshot: OwnershipSnapshot, key: 'promoter' | 'fii'): number | null {
  const row = snapshot.rows.find((item) => item.key === key);
  if (!row || !row.values.length) return null;
  const value = row.values[row.values.length - 1];
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

/** The live/artifact shareholding pattern overrides the quote-feed proxy for
 *  promoter/FII holdings. Returns the input untouched when no pattern exists. */
export function reconcileAnalysisHoldings(
  analysis: StockAnalysis | undefined,
  ownership: OwnershipSnapshot | null | undefined,
): StockAnalysis | undefined {
  if (!analysis || !ownership || !ownership.rows.length) return analysis;
  const promoter = lastRowValue(ownership, 'promoter');
  const fii = lastRowValue(ownership, 'fii');
  const promoterRounded = promoter == null ? null : Math.round(promoter * 100) / 100;
  const fiiRounded = fii == null ? null : Math.round(fii * 100) / 100;
  const nextMetrics = {
    ...analysis.metrics,
    promoterHolding: promoterRounded,
    fiiHolding: fiiRounded,
  };
  const nextManagement = syncManagementPromoter(analysis.management, promoterRounded);
  let nextOpinion = analysis.opinion;
  if (analysis.opinion) {
    const risks = (analysis.opinion.risks ?? []).filter((r) => !/^Promoter holding only /i.test(r));
    if (promoterRounded != null && promoterRounded > 0 && promoterRounded < 40) {
      risks.push(`Promoter holding only ${Math.round(promoterRounded)}%`);
    }
    nextOpinion = { ...analysis.opinion, risks };
  }
  return {
    ...analysis,
    metrics: nextMetrics,
    management: nextManagement,
    opinion: nextOpinion,
    screener: analysis.screener ?? { asOf: ownership.asOf ?? '', source: 'https://www.screener.in' },
  };
}

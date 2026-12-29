import type { LegalCase, ManagementFlag, MgmtAnalysis } from '../types';

export type ManagementRiskItem =
  | { key: string; kind: 'check'; severity: 'warn' | 'bad'; label: string }
  | { key: string; kind: 'case'; legal: LegalCase };

const CASE_PRIORITY: Record<LegalCase['kind'], number> = {
  criminal: 0,
  regulatory: 1,
  civil: 2,
  other: 3,
};

function caseTime(legal: LegalCase): number {
  const ts = Date.parse(legal.date ?? '');
  return Number.isFinite(ts) ? ts : 0;
}

/** Legal cases, most serious first (criminal -> regulatory -> civil -> other), newest first. */
export function sortLegalCases(cases: LegalCase[]): LegalCase[] {
  return [...(Array.isArray(cases) ? cases : [])].sort(
    (a, b) => CASE_PRIORITY[a.kind] - CASE_PRIORITY[b.kind] || caseTime(b) - caseTime(a),
  );
}

/** Management checks, problem flags before clean checks. */
export function sortManagementChecks(checks: ManagementFlag[]): ManagementFlag[] {
  const rank = (severity: ManagementFlag['severity']): number =>
    severity === 'bad' ? 0 : severity === 'warn' ? 1 : 2;
  return [...(Array.isArray(checks) ? checks : [])].sort((a, b) => rank(a.severity) - rank(b.severity));
}

/**
 * The compact panel preview feed: concrete legal/regulatory cases first,
 * then management risk checks (warn/bad). Good-state checks are not risks;
 * they stay in the full modal detail.
 */
export function buildManagementRisks(
  mgmt: Pick<MgmtAnalysis, 'checks' | 'cases'>,
): ManagementRiskItem[] {
  const cases = sortLegalCases(mgmt.cases);
  const riskChecks = sortManagementChecks(mgmt.checks).filter(
    (check): check is ManagementFlag & { severity: 'warn' | 'bad' } => check.severity !== 'good',
  );
  return [
    ...cases.map((legal, index) => ({
      key: `case-${index}-${legal.url || legal.title}`,
      kind: 'case' as const,
      legal,
    })),
    ...riskChecks.map((check, index) => ({
      key: `check-${index}-${check.key || check.label}`,
      kind: 'check' as const,
      severity: check.severity,
      label: check.label,
    })),
  ];
}

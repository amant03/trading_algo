import { fetchWithTimeout } from '../api';
import {
  cashflowForSymbol,
  cashflowFromAnalysis,
  findCashflowRow,
  statementFromTable,
  yearLabel,
  type CashflowArtifact,
  type CashflowRow,
  type CashflowStatement,
} from './cashflowModel';

export {
  cashflowForSymbol,
  cashflowFromAnalysis,
  findCashflowRow,
  statementFromTable,
  yearLabel,
  type CashflowArtifact,
  type CashflowRow,
  type CashflowStatement,
};

const URLS = [
  '/data/cashflow.json',
  '/cashflow.json',
  'https://raw.githubusercontent.com/amant03/trading_algo/automation-data/frontend/public/cashflow.json',
];

async function readArtifact(url: string): Promise<CashflowArtifact | null> {
  try {
    const res = await fetchWithTimeout(url, { cache: 'no-store' }, url.startsWith('/') ? 8000 : 12000);
    if (!res.ok) return null;
    const type = res.headers.get('content-type') ?? '';
    if (type.includes('text/html')) return null;
    const data = (await res.json()) as CashflowArtifact;
    return data?.data && typeof data.data === 'object' ? data : null;
  } catch {
    return null;
  }
}

let cached: Promise<CashflowArtifact | null> | null = null;

export function loadCashflowArtifact(): Promise<CashflowArtifact | null> {
  if (!cached) {
    cached = Promise.all(URLS.map((url) => readArtifact(url))).then((files) => {
      let best: CashflowArtifact | null = null;
      for (const file of files) {
        if (!file) continue;
        if (!best || (file.generatedAt ?? '') > (best.generatedAt ?? '')) best = file;
      }
      return best;
    });
  }
  return cached;
}

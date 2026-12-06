import { useEffect, useState } from 'react';
import FundamentalCharts from '../components/FundamentalCharts';
import type { StockAnalysis } from '../types';

export default function RatioTest() {
  const [analysis, setAnalysis] = useState<StockAnalysis | null>(null);
  useEffect(() => {
    fetch('/tcs-analysis.json')
      .then((r) => r.json())
      .then((j) => setAnalysis((j as { stocks: Record<string, StockAnalysis> }).stocks.TCS))
      .catch(() => setAnalysis(null));
  }, []);
  return (
    <div style={{ padding: 20 }}>
      <FundamentalCharts symbol="TCS" analysis={analysis} />
    </div>
  );
}

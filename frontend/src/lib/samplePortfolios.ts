import type { PortfolioHolding } from './portfolio';

export interface SamplePortfolio {
  id: string;
  name: string;
  description: string;
  holdings: PortfolioHolding[];
}

// Fixed timestamp keeps the permanent sample stable across renders and tests.
const SAMPLE_TIMESTAMP = 1_767_315_600_000;

function sampleHolding(
  symbol: string,
  name: string,
  sector: string,
  quantity: number,
  avgBuyPrice: number,
): PortfolioHolding {
  return {
    symbol,
    name,
    sector,
    quantity,
    avgBuyPrice,
    addedAt: SAMPLE_TIMESTAMP,
    updatedAt: SAMPLE_TIMESTAMP,
  };
}

/**
 * Permanent sample portfolio 1, saved from the 2 Jan 2027 portfolio review.
 * Quantities and average buy prices are fixed; values, scores and analysis
 * update from the published feeds. Available to every profile, read-only.
 */
export const SAMPLE_PORTFOLIOS: readonly SamplePortfolio[] = [
  {
    id: 'sample-1',
    name: 'Sample portfolio 1',
    description:
      'Permanent sample portfolio with 21 stocks, saved from the 2 Jan 2027 portfolio review. Quantities and average buy prices are fixed; prices, scores and the analyzer update from the published data.',
    holdings: [
      sampleHolding('MAHABANK', 'Bank of Maharashtra', 'PSU Banks', 2_596, 75.58),
      sampleHolding('JSWENERGY', 'JSW Energy Limited', 'Power', 231, 491.56),
      sampleHolding('MUTHOOTFIN', 'Muthoot Finance Limited', 'NBFC', 41, 2_948.65),
      sampleHolding('SHRIRAMFIN', 'Shriram Finance Limited', 'NBFC', 119, 916.04),
      sampleHolding('HCLTECH', 'HCL Technologies Ltd', 'IT', 56, 1_431.01),
      sampleHolding('WAAREEENER', 'Waaree Energies Limited', 'Renewables', 40, 2_785.27),
      sampleHolding('ICICIBANK', 'ICICI Bank Ltd', 'Private Banks', 43, 1_279.94),
      sampleHolding('COFORGE', 'Coforge Limited', 'IT', 30, 1_833.1),
      sampleHolding('SONACOMS', 'Sona BLW Precision Forgings Limited', 'Auto Ancillary', 62, 1_028.7),
      sampleHolding('MGL', 'Mahanagar Gas Limited', 'Gas Distribution', 53, 1_372.27),
      sampleHolding('COALINDIA', 'Coal India Ltd', 'Oil & Gas', 146, 430.06),
      sampleHolding('ACE', 'Action Construction Equipment Limited', 'Industrials', 42, 1_218.9),
      sampleHolding('ADANIPOWER', 'Adani Power Limited', 'Power', 250, 136.28),
      sampleHolding('HAL', 'Hindustan Aeronautics Ltd', 'Defence', 8, 4_500.88),
      sampleHolding('LUPIN', 'Lupin Limited', 'Pharma', 20, 2_400.8),
      sampleHolding('GODFRYPHLP', 'Godfrey Phillips India Limited', 'Consumer Defensive', 22, 2_274.87),
      sampleHolding('AXISBANK', 'Axis Bank Ltd', 'Private Banks', 22, 1_160.7),
      sampleHolding('BDL', 'Bharat Dynamics Limited', 'Industrials', 21, 1_325),
      sampleHolding('RELIANCE', 'Reliance Industries Ltd', 'Oil & Gas', 12, 1_510.95),
      sampleHolding('TMCV', 'Tata Motors Limited', 'Auto', 32, 295.92),
      sampleHolding('INFY', 'Infosys Ltd', 'IT', 1, 1_695.35),
    ],
  },
];

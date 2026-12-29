/**
 * Long-term shifts screener artifact.
 *
 * Combines the published global backdrop, Indian stock/sector news, sector
 * rotation cycles, analyst fundamentals and management scans into one
 * cross-checked view: which global/India themes are shifting, which sectors
 * they help or hurt, and which stocks inside those sectors have the best
 * future earning potential — with management issues lowering their score.
 *
 * Deterministic, no external network. Reads already-published artifacts:
 *   global-context.json, news.json, x-news.json, sector-news.json,
 *   sector-analysis.json, analysis.json, universe.json
 * Writes: frontend/public/long-term-shifts.json
 *
 * Run: npx tsx scripts/ci/long-term-shifts.ts
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { headlineScore } from '../../frontend/src/lib/sentiment.ts';

const PUB = process.env.LTS_IN_DIR || join(process.cwd(), 'frontend', 'public');
const OUT = process.env.LTS_OUT || join(process.cwd(), 'frontend', 'public', 'long-term-shifts.json');

type ImpactLabel = 'positive' | 'negative' | 'neutral';

interface RawHeadline {
  title?: string;
  source?: string;
  url?: string;
  publishedAt?: string;
  institutions?: string[];
}

interface GlobalContextFile {
  generatedAt?: string;
  uncertainty?: { score?: number; label?: string; note?: string };
  market?: { short?: string; long?: string; nifty?: Record<string, unknown> };
  forecasts?: { institution?: string; metric?: string; value?: number; year?: string; note?: string; url?: string }[];
  headlines?: RawHeadline[];
}

interface NewsFile {
  generatedAt?: string;
  items?: Record<string, RawHeadline[]>;
}

interface XNewsFile {
  generatedAt?: string;
  items?: {
    title?: string;
    source?: string;
    url?: string;
    publishedAt?: string;
    handle?: string;
  }[];
}

interface SectorNewsFile {
  generatedAt?: string;
  sectors?: Record<string, RawHeadline[]>;
}

interface SectorAnalysisFile {
  generatedAt?: string;
  asOf?: string;
  symbolSectors?: Record<string, string>;
  sectors?: {
    slug?: string;
    name?: string;
    rsScore?: number | null;
    momentumScore?: number | null;
    rotationScore?: number | null;
    quadrant?: string | null;
    weeklyReturn?: number | null;
    monthlyReturn?: number | null;
    threeMonthReturn?: number | null;
    yearReturn?: number | null;
    breadth?: number | null;
    members?: number | null;
  }[];
  members?: Record<string, { symbol?: string; name?: string }[]>;
}

interface AnalysisStock {
  symbol?: string;
  name?: string;
  sector?: string | null;
  industry?: string | null;
  marketCap?: number | null;
  metrics?: Record<string, number | null | undefined>;
  screens?: {
    buffett?: { score?: number; grade?: string; thesis?: string; flags?: string[] } | null;
    lynch?: { score?: number; grade?: string; thesis?: string; flags?: string[] } | null;
    graham?: { score?: number; grade?: string; thesis?: string; flags?: string[] } | null;
  } | null;
  verdict?: { score?: number; grade?: string; rating?: string; summary?: string } | null;
  management?: {
    score?: number | null;
    grade?: string | null;
    thesis?: string | null;
    checks?: { key?: string; label?: string; severity?: string }[];
    cases?: { kind?: string; title?: string }[];
  } | null;
}

interface AnalysisFile {
  generatedAt?: string;
  stocks?: Record<string, AnalysisStock>;
}

interface UniverseFile {
  generatedAt?: string;
  stocks?: { symbol?: string; name?: string; mktCap?: number | null }[];
}

export interface ThemeDefinition {
  id: string;
  name: string;
  description: string;
  match: RegExp;
  positive: RegExp;
  negative: RegExp;
  beneficiary: RegExp;
  cost?: RegExp;
  positiveSectorRead: string;
  negativeSectorRead: string;
}

export const LONG_TERM_THEMES: ThemeDefinition[] = [
  {
    id: 'rates-liquidity',
    name: 'Interest rates & liquidity',
    description: 'RBI policy, inflation and global rate expectations set the discount rate for every sector.',
    match: /\b(rbi|repo rate|rate cut|rate hike|interest rate|inflation|bond yield|liquidity|monetary policy|fed|fomc)\b/i,
    positive: /\b(rate cut|cuts? rates|dovish|easing|inflation cools?|inflation eases?|rate reduction|stimulus|liquidity support)\b/i,
    negative: /\b(rate hike|hikes? rates|hawkish|tightening|inflation rises?|inflation surges?|rate increase|higher for longer)\b/i,
    beneficiary: /\b(bank|nbfc|financial|finance|insurance|real estate|realty|housing|auto|consumer|capital goods|retail|nbfc)\b/i,
    positiveSectorRead: 'Easier rates/liquidity support credit growth, housing and rate-sensitive demand.',
    negativeSectorRead: 'Tighter rates/inflation pressure funding costs and rate-sensitive demand.',
  },
  {
    id: 'oil-energy',
    name: 'Crude oil & energy',
    description: 'Crude, gas and power costs flow through input costs and energy realisations.',
    match: /\b(crude|brent|opec|oil price|oil prices|natural gas|lng|fuel|petroleum|refinery|energy prices?)\b/i,
    positive: /\b(crude (?:rises?|surges?|rall(?:y|ies)|climbs?)|oil (?:rises?|surges?|rall(?:y|ies)|climbs?)|opec (?:cut|cuts)|supply cut|output cut|gas prices? (?:rise|surge))\b/i,
    negative: /\b(crude (?:falls?|slips?|drops?|tumbles?)|oil (?:falls?|slips?|drops?|tumbles?)|opec (?:raise|raises|increase|increases)|supply glut|output hike|gas prices? (?:fall|drop))\b/i,
    beneficiary: /\b(oil|gas|energy|refin|exploration|upstream|drilling|coal)\b/i,
    cost: /\b(paint|tyre|tire|airline|aviation|cement|chemical|packaging|transport|shipping|logistics|power|fmcg|consumer|fertiliz|agro)\b/i,
    positiveSectorRead: 'Higher energy realisations help producers; costlier crude is a headwind for fuel/feedstock users.',
    negativeSectorRead: 'Lower crude eases input costs for fuel/feedstock users but cuts realisations for producers.',
  },
  {
    id: 'ai-tech',
    name: 'AI, cloud & technology',
    description: 'AI capex, cloud demand, semiconductor orders and IT spending decide technology earnings.',
    match: /\b(ai\b|artificial intelligence|data cent(?:er|re)|cloud|semiconductor|chip|chips|software|it spending|it services|digital)\b/i,
    positive: /\b(ai demand|ai boom|order win|order book|deal win|contract|growth|expansion|cloud demand|data cent(?:er|re) (?:investment|boom)|chip demand|capex)\b/i,
    negative: /\b(ai disruption|slowdown|layoffs?|headwinds?|tariff|pricing pressure|spending cut|weak demand|visa|h-1b)\b/i,
    beneficiary: /\b(it|technology|software|semiconductor|electronic|data cent|telecom|ems|new-age internet)\b/i,
    positiveSectorRead: 'AI/cloud and technology spending tailwinds support order books and growth.',
    negativeSectorRead: 'Technology spending cuts and AI disruption risk pressure revenue and pricing.',
  },
  {
    id: 'manufacturing-tariffs',
    name: 'Manufacturing, PLI & tariffs',
    description: 'Global trade shifts, tariff outcomes and China+1 manufacturing move order books.',
    match: /\b(tariff|tariffs|trade deal|trade war|china\+1|china plus one|\bpli\b|manufacturing|export order|import duty|anti-dumping|dumping|factory|plant|capacity expansion)\b/i,
    positive: /\b(china\+1|china plus one|\bpli\b|export order|order win|capacity expansion|tariff relief|trade deal|manufacturing push|make in india|factory)\b/i,
    negative: /\b(tariff|tariffs|trade war|import duty|anti-dumping|dumping|slowdown|import surge)\b/i,
    beneficiary: /\b(capital goods|industrial|manufacturing|auto|auto ancillary|ems|chemical|textile|defence|electrical|cables)\b/i,
    cost: /\b(consumer|retail|fmcg|auto|import)\b/i,
    positiveSectorRead: 'China+1, PLI and order wins lift domestic manufacturing earnings.',
    negativeSectorRead: 'Tariffs, dumping and trade friction pressure volumes and margins.',
  },
  {
    id: 'defence-security',
    name: 'Defence & strategic security',
    description: 'Defence budgets, orders and geopolitical risk drive strategic-sector order books.',
    match: /\b(defen[cs]e|missile|aerospace|border|army|navy|air force|military|geopolit|war|conflict|sanction|weapon)\b/i,
    positive: /\b(order|orders|contract|deal|budget|production|export|indigeni[sz]ation|approval|clearance)\b/i,
    negative: /\b(delay|delayed|probe|cut|slash|weak|review|halt|cancel)\b/i,
    beneficiary: /\b(defen[cs]e|aerospace|railways|capital goods|shipbuilding)\b/i,
    positiveSectorRead: 'Higher security budgets and order inflows support defence earnings.',
    negativeSectorRead: 'Order delays and budget reviews create execution risk.',
  },
  {
    id: 'pharma-health',
    name: 'Healthcare & pharma',
    description: 'USFDA actions, drug approvals, pricing and healthcare budgets shape pharma and hospitals.',
    match: /\b(pharma|pharmaceutical|drug|drugs|usfda|fda|anda|generic|hospital|healthcare|health care|biotech|vaccine|patent|api|cdmo|cro)\b/i,
    positive: /\b(approval|approvals|approved|anda|launch|price hike|price increase|order|contract|growth|expansion|clearance|patent)\b/i,
    negative: /\b(warning|recall|inspection|observation|483|import alert|price erosion|patent cliff|penalty|probe|delay|ban)\b/i,
    beneficiary: /\b(pharma|health|hospital|cdmo|healthcare services|biotech|drug)\b/i,
    positiveSectorRead: 'New approvals and pricing strength support pharma/healthcare earnings.',
    negativeSectorRead: 'USFDA observations, recalls and price erosion pressure pharma/healthcare.',
  },
  {
    id: 'metals-commodities',
    name: 'Metals & commodities',
    description: 'Steel, aluminium, copper and mining cycles follow global demand and China supply.',
    match: /\b(steel|aluminium|aluminum|copper|zinc|iron ore|metal prices|mining|miners|bauxite|coal)\b/i,
    positive: /\b(prices? (?:rise|surge|jump)|demand|stimulus|infra|capex|output cut|supply cut|higher prices?|order)\b/i,
    negative: /\b(prices? (?:fall|drop|slide)|weak demand|slowdown|dumping|oversupply|surplus|tariff|import)\b/i,
    beneficiary: /\b(metal|steel|aluminium|copper|mining|oil-gas)\b/i,
    cost: /\b(auto|auto ancillary|capital goods|cement|paint|tyre|manufacturing|railways)\b/i,
    positiveSectorRead: 'Higher metal prices lift producer realisations; buyers face costlier inputs.',
    negativeSectorRead: 'Lower metal prices ease costs for users but reduce producer margins.',
  },
  {
    id: 'green-energy',
    name: 'Energy transition & power capex',
    description: 'Renewables, solar, EV and grid capex determine power and energy-transition order books.',
    match: /\b(renewable|solar|wind|green hydrogen|battery|ev\b|electric vehicle|grid|power capex|transmission|energy transition|clean energy)\b/i,
    positive: /\b(capex|order|orders|tender|award|expansion|investment|policy support|subsidy|demand|target|installation)\b/i,
    negative: /\b(subsidy cut|import duty|slowdown|delay|cancellation|oversupply|policy uncertainty)\b/i,
    beneficiary: /\b(power|renewable|auto|gas distribution|capital goods|electrical|cables|ems|oil-gas)\b/i,
    positiveSectorRead: 'Renewable/grid capex and policy support expand energy-transition order books.',
    negativeSectorRead: 'Policy uncertainty or cheaper imports pressure energy-transition economics.',
  },
  {
    id: 'consumption-rural',
    name: 'Consumption & rural demand',
    description: 'Monsoon, income growth, GST and festive demand drive consumer volumes.',
    match: /\b(monsoon|rural|consumption|festive|gst|income tax|retail|fmcg|demand|consumer|purchase manager|auto sales|two-wheeler)\b/i,
    positive: /\b(monsoon|good rains|rural demand|festive demand|income tax relief|gst cut|consumption boost|record sales|growth)\b/i,
    negative: /\b(poor monsoon|weak monsoon|drought|rural slowdown|weak demand|inflation|gst hike|slowdown|decline|drop)\b/i,
    beneficiary: /\b(fmcg|consumer|retail|auto|auto ancillary|tyre|textile|hotels|new-age internet|jewellery)\b/i,
    positiveSectorRead: 'Better rural income and consumption demand support volumes.',
    negativeSectorRead: 'Weak monsoon/inflation squeezes rural and discretionary demand.',
  },
  {
    id: 'agri-fertilizer',
    name: 'Agriculture & fertiliser',
    description: 'Monsoon, crop prices and subsidy policy drive fertiliser and agrochemical demand.',
    match: /\b(fertiliz|fertiliser|urea|agrochemical|pesticide|agriculture|farming|crop|kharif|rabi|monsoon|rural)\b/i,
    positive: /\b(monsoon|good rains|subsidy|higher crop prices?|demand|support price|msp|rural demand)\b/i,
    negative: /\b(poor monsoon|weak monsoon|drought|subsidy cut|price fall|weak demand|credit stress)\b/i,
    beneficiary: /\b(agro|fertiliz|chemical|agriculture|paint)\b/i,
    positiveSectorRead: 'Good monsoon and support prices lift agro/fertiliser demand.',
    negativeSectorRead: 'Weak monsoon and subsidy pressure hurt agro/fertiliser volumes.',
  },
];

interface CollectedHeadline {
  title: string;
  source: string;
  url: string;
  publishedAt: string;
  scope: 'global' | 'india';
  institutions?: string[];
}

function asIso(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : '';
}

function collectHeadlines(
  globalContext: GlobalContextFile | null,
  news: NewsFile | null,
  xNews: XNewsFile | null,
  sectorNews: SectorNewsFile | null,
): { global: CollectedHeadline[]; india: CollectedHeadline[]; bySymbol: Map<string, CollectedHeadline[]> } {
  const global: CollectedHeadline[] = [];
  const india: CollectedHeadline[] = [];
  const bySymbol = new Map<string, CollectedHeadline[]>();
  const pushIndia = (headline: CollectedHeadline, symbol?: string) => {
    if (!headline.title || !headline.url) return;
    india.push(headline);
    if (symbol) {
      const list = bySymbol.get(symbol) ?? [];
      list.push(headline);
      bySymbol.set(symbol, list);
    }
  };

  for (const row of globalContext?.headlines ?? []) {
    const title = String(row.title ?? '').replace(/\s+/g, ' ').trim();
    const url = String(row.url ?? '').trim();
    if (!title || !url) continue;
    global.push({
      title,
      source: String(row.source ?? 'Global media'),
      url,
      publishedAt: asIso(row.publishedAt),
      scope: 'global',
      institutions: Array.isArray(row.institutions) ? row.institutions.map(String) : undefined,
    });
  }
  for (const [symbol, list] of Object.entries(news?.items ?? {})) {
    for (const row of list ?? []) {
      pushIndia(
        {
          title: String(row.title ?? '').replace(/\s+/g, ' ').trim(),
          source: String(row.source ?? 'Google News'),
          url: String(row.url ?? '').trim(),
          publishedAt: asIso(row.publishedAt),
          scope: 'india',
        },
        symbol.toUpperCase(),
      );
    }
  }
  for (const [sector, list] of Object.entries(sectorNews?.sectors ?? {})) {
    for (const row of list ?? []) {
      pushIndia({
        title: String(row.title ?? '').replace(/\s+/g, ' ').trim(),
        source: `${String(row.source ?? 'Sector news')} · ${sector}`,
        url: String(row.url ?? '').trim(),
        publishedAt: asIso(row.publishedAt),
        scope: 'india',
      });
    }
  }
  for (const row of xNews?.items ?? []) {
    pushIndia({
      title: String(row.title ?? '').replace(/\s+/g, ' ').trim(),
      source: String(row.source ?? 'X'),
      url: String(row.url ?? '').trim(),
      publishedAt: asIso(row.publishedAt),
      scope: 'india',
    });
  }
  const dedupe = (rows: CollectedHeadline[]) => {
    const seen = new Set<string>();
    return rows
      .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''))
      .filter((row) => {
        const key = row.title.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 100);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  };
  return { global: dedupe(global), india: dedupe(india), bySymbol };
}

function toneSign(title: string, definition: ThemeDefinition): number {
  const positive = definition.positive.test(title);
  const negative = definition.negative.test(title);
  if (positive && !negative) return 1;
  if (negative && !positive) return -1;
  if (positive && negative) return headlineScore(title) >= 0 ? 1 : -1;
  const generic = headlineScore(title);
  return generic > 0 ? 1 : generic < 0 ? -1 : 0;
}

function impactLabel(score: number): ImpactLabel {
  return score >= 56 ? 'positive' : score <= 44 ? 'negative' : 'neutral';
}

function toneLabel(sign: number): ImpactLabel {
  return sign > 0 ? 'positive' : sign < 0 ? 'negative' : 'neutral';
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

function round(value: number): number {
  return Math.round(value);
}

function avg(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

interface ThemeImpact {
  id: string;
  name: string;
  impact: ImpactLabel;
  score: number;
  reason: string;
}

export interface LongTermShiftStock {
  symbol: string;
  name: string;
  sector: string;
  sectorSlug: string;
  marketCap: number | null;
  longTermShiftScore: number;
  earningPotential: number;
  earningsRead: string;
  sectorCycleScore: number;
  newsImpactScore: number;
  managementScore: number | null;
  managementGrade: string | null;
  managementPenalty: number;
  managementIssues: string[];
  ratings: {
    quality: number;
    growth: number;
    valuation: number;
    overall: number;
  };
  reasons: string[];
  risks: string[];
}

export interface LongTermShiftSector {
  slug: string;
  name: string;
  score: number;
  cycle: 'leading' | 'improving' | 'weakening' | 'lagging';
  cycleLabel: string;
  cycleScore: number;
  cycleRead: string;
  rsScore: number;
  momentumScore: number;
  rotationScore: number;
  monthReturn: number | null;
  threeMonthReturn: number | null;
  yearReturn: number | null;
  breadth: number | null;
  newsImpactScore: number;
  earningsPotential: number;
  themes: ThemeImpact[];
  stocks: LongTermShiftStock[];
}

function main(): void {
  const read = <T>(name: string): T | null => {
    const path = join(PUB, name);
    if (!existsSync(path)) return null;
    try {
      return JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) as T;
    } catch {
      return null;
    }
  };
  const globalContext = read<GlobalContextFile>('global-context.json');
  const news = read<NewsFile>('news.json');
  const xNews = read<XNewsFile>('x-news.json');
  const sectorNews = read<SectorNewsFile>('sector-news.json');
  const sectorAnalysis = read<SectorAnalysisFile>('sector-analysis.json');
  const analysis = read<AnalysisFile>('analysis.json');
  const universe = read<UniverseFile>('universe.json');

  const headlines = collectHeadlines(globalContext, news, xNews, sectorNews);
  const universeCap = new Map<string, number>();
  for (const row of universe?.stocks ?? []) {
    if (row?.symbol) universeCap.set(row.symbol.toUpperCase(), Number(row.mktCap ?? 0) || 0);
  }

  const themes = LONG_TERM_THEMES.map((definition) => {
    const allMatched = [...headlines.global, ...headlines.india].filter((headline) =>
      definition.match.test(headline.title),
    );
    const scored = allMatched.map((headline) => ({
      headline,
      tone: toneSign(headline.title, definition),
    }));
    const pos = scored.filter((row) => row.tone > 0).length;
    const neg = scored.filter((row) => row.tone < 0).length;
    const score = scored.length
      ? clamp(round(50 + (12 * (pos - neg)) / Math.sqrt(Math.max(1, scored.length))), 10, 90)
      : 50;
    const pick = (scope: 'global' | 'india', limit: number) =>
      scored
        .filter((row) => row.headline.scope === scope)
        .sort((a, b) => {
          if (a.tone !== b.tone) return Math.abs(b.tone) - Math.abs(a.tone);
          return (b.headline.publishedAt || '').localeCompare(a.headline.publishedAt || '');
        })
        .slice(0, limit)
        .map((row) => ({
          title: row.headline.title,
          source: row.headline.source,
          url: row.headline.url,
          publishedAt: row.headline.publishedAt,
          impact: toneLabel(row.tone),
        }));
    return {
      id: definition.id,
      name: definition.name,
      description: definition.description,
      score,
      impact: impactLabel(score),
      headlineCount: scored.length,
      positiveCount: pos,
      negativeCount: neg,
      globalHeadlines: pick('global', 4),
      indiaHeadlines: pick('india', 4),
      _definition: definition,
    };
  });

  const sectorRows = (sectorAnalysis?.sectors ?? []).filter((sector) => sector.slug && sector.name);
  const sectors: LongTermShiftSector[] = sectorRows.map((sector) => {
    const slug = String(sector.slug);
    const name = String(sector.name);
    const text = `${slug} ${name}`.toLowerCase();
    const quadrantRaw = String(sector.quadrant ?? 'lagging');
    const cycle: LongTermShiftSector['cycle'] =
      quadrantRaw === 'leading' || quadrantRaw === 'improving' || quadrantRaw === 'weakening' || quadrantRaw === 'lagging'
        ? quadrantRaw
        : 'lagging';
    const cycleLabel = cycle.charAt(0).toUpperCase() + cycle.slice(1);
    const rotationScore = Number(sector.rotationScore ?? 0) || 0;
    const cycleScore = clamp(
      round(30 + rotationScore * 0.55 + (cycle === 'leading' ? 10 : cycle === 'improving' ? 4 : cycle === 'weakening' ? -3 : -8)),
      0,
      100,
    );
    const cycleRead = `${cycleLabel} · RS ${Math.round(Number(sector.rsScore ?? 0))} · momentum ${Math.round(Number(sector.momentumScore ?? 0))} · 1Y ${
      sector.yearReturn == null ? '—' : `${Number(sector.yearReturn).toFixed(1)}%`
    }`;

    const themeImpacts: ThemeImpact[] = [];
    for (const theme of themes) {
      const definition = theme._definition;
      const beneficiary = definition.beneficiary.test(text);
      const cost = definition.cost?.test(text) ?? false;
      const exposure = beneficiary && !cost ? 1 : cost && !beneficiary ? -1 : 0;
      if (!exposure) continue;
      const tone = theme.score >= 56 ? 1 : theme.score <= 44 ? -1 : 0;
      if (!tone) continue;
      const signed = tone * exposure;
      const impact: ImpactLabel = signed > 0 ? 'positive' : signed < 0 ? 'negative' : 'neutral';
      if (impact === 'neutral') continue;
      themeImpacts.push({
        id: theme.id,
        name: theme.name,
        impact,
        score: tone * exposure * Math.round(((theme.score - 50) / 25) * 100) / 100,
        reason: impact === 'positive' ? definition.positiveSectorRead : definition.negativeSectorRead,
      });
    }
    const signedThemeTotal = themeImpacts.reduce((sum, item) => sum + (item.impact === 'positive' ? 1 : -1) * Math.abs(item.score), 0);
    const newsImpactScore = clamp(round(50 + signedThemeTotal * 14), 10, 90);

    const memberSet = new Set<string>(
      (sectorAnalysis?.members?.[slug] ?? [])
        .map((row) => row.symbol)
        .filter((symbol): symbol is string => typeof symbol === 'string' && Boolean(symbol)),
    );
    for (const symbol of Object.keys(analysis?.stocks ?? {})) {
      if (sectorAnalysis?.symbolSectors?.[symbol] === slug) memberSet.add(symbol);
    }
    const memberSymbols = [...memberSet];

    const stocks: LongTermShiftStock[] = [];
    for (const symbol of memberSymbols) {
      const stock = analysis?.stocks?.[symbol];
      if (!stock || !stock.screens) continue;
      const quality = clamp(Number(stock.screens.buffett?.score ?? 50) || 50);
      const growth = clamp(Number(stock.screens.lynch?.score ?? 50) || 50);
      const valuation = clamp(Number(stock.screens.graham?.score ?? 50) || 50);
      const overall = clamp(Number(stock.verdict?.score ?? Math.round(0.45 * quality + 0.35 * growth + 0.2 * valuation)) || 50);
      const revenueGrowth = Number(stock.metrics?.revenueGrowth);
      const earningsGrowth = Number(stock.metrics?.earningsGrowth);
      const growthBroken = [revenueGrowth, earningsGrowth].filter((value) => Number.isFinite(value));
      const growthMomentum = growthBroken.length
        ? clamp(50 + avg(growthBroken) * 1.2)
        : 50;
      const earningPotential = clamp(
        round(0.35 * growth + 0.25 * quality + 0.15 * valuation + 0.15 * growthMomentum + 0.1 * overall),
      );
      const symbolHeadlines = headlines.bySymbol.get(symbol.toUpperCase()) ?? [];
      const toneAvg = symbolHeadlines.length
        ? avg(symbolHeadlines.slice(0, 10).map((row) => Math.sign(headlineScore(row.title))))
        : 0;
      const companyNewsScore = clamp(round(50 + toneAvg * 30), 15, 85);
      const newsScore = clamp(round(0.6 * newsImpactScore + 0.4 * companyNewsScore), 10, 90);

      const management = stock.management ?? null;
      const managementScore =
        typeof management?.score === 'number' && Number.isFinite(management.score) ? management.score : null;
      const managementGrade = typeof management?.grade === 'string' ? management.grade : null;
      const managementIssues = [
        ...(Array.isArray(management?.checks) ? management.checks : [])
          .filter((check) => check.severity === 'warn' || check.severity === 'bad')
          .map((check) => String(check.label ?? check.key ?? 'Management flag')),
        ...(Array.isArray(management?.cases) ? management.cases : []).map((item) => String(item.title ?? item.kind ?? 'Legal flag')),
      ].filter(Boolean);
      const badCount = Array.isArray(management?.checks)
        ? management.checks.filter((check) => check.severity === 'bad').length
        : 0;
      const baseManagementPenalty =
        managementScore == null ? 0 : clamp(round((72 - managementScore) * 0.45), 0, 22);
      const managementPenalty = clamp(baseManagementPenalty + Math.min(6, badCount * 2), 0, 26);

      const baseScore = 0.6 * earningPotential + 0.25 * cycleScore + 0.15 * newsScore;
      const longTermShiftScore = clamp(round(baseScore - managementPenalty));

      const positiveThemes = themeImpacts.filter((item) => item.impact === 'positive').slice(0, 2);
      const negativeThemes = themeImpacts.filter((item) => item.impact === 'negative').slice(0, 2);
      const earningsRead = `${growth >= 65 ? 'Strong growth' : growth >= 50 ? 'Steady growth' : 'Slow growth'} · quality ${quality} · valuation ${valuation}`;
      const reasons = [
        `${name} cycle: ${cycleLabel} (${cycleScore}/100) · earnings potential ${earningPotential}/100`,
        ...positiveThemes.map((item) => `${item.name}: ${item.reason}`),
        managementScore == null
          ? 'Management scan not on file'
          : managementPenalty === 0
            ? `Management ${managementGrade ?? ''} (${managementScore}/100) — no penalty`
            : `Management ${managementGrade ?? ''} (${managementScore}/100) — ${managementIssues[0] ?? 'issues flagged'} (−${managementPenalty} points)`,
      ];
      const risks = [
        ...negativeThemes.map((item) => `${item.name}: ${item.reason}`),
        ...managementIssues.slice(0, 2).map((issue) => `Management: ${issue}`),
        ...(growth < 45 ? ['Growth screen is weak; future earnings need a visible turnaround.'] : []),
      ].slice(0, 4);

      stocks.push({
        symbol,
        name: stock.name ?? symbol,
        sector: stock.sector ?? name,
        sectorSlug: slug,
        marketCap: stock.marketCap ?? (universeCap.get(symbol) ? (universeCap.get(symbol) as number) * 1e7 : null),
        longTermShiftScore,
        earningPotential,
        earningsRead,
        sectorCycleScore: cycleScore,
        newsImpactScore: newsScore,
        managementScore,
        managementGrade,
        managementPenalty,
        managementIssues: managementIssues.slice(0, 4),
        ratings: { quality, growth, valuation, overall },
        reasons: reasons.filter(Boolean),
        risks: risks.filter(Boolean),
      });
    }
    stocks.sort((a, b) => b.longTermShiftScore - a.longTermShiftScore || b.earningPotential - a.earningPotential);
    const topStocks = stocks.slice(0, 8);
    const earningsPotential = topStocks.length
      ? round(avg(topStocks.map((stock) => stock.earningPotential)))
      : 50;
    const score = clamp(round(0.5 * earningsPotential + 0.3 * cycleScore + 0.2 * newsImpactScore));

    return {
      slug,
      name,
      score,
      cycle,
      cycleLabel,
      cycleScore,
      cycleRead,
      rsScore: Math.round(Number(sector.rsScore ?? 0)),
      momentumScore: Math.round(Number(sector.momentumScore ?? 0)),
      rotationScore: Math.round(rotationScore),
      monthReturn: typeof sector.monthlyReturn === 'number' ? sector.monthlyReturn : null,
      threeMonthReturn: typeof sector.threeMonthReturn === 'number' ? sector.threeMonthReturn : null,
      yearReturn: typeof sector.yearReturn === 'number' ? sector.yearReturn : null,
      breadth: typeof sector.breadth === 'number' ? sector.breadth : null,
      newsImpactScore,
      earningsPotential,
      themes: themeImpacts.sort((a, b) => Math.abs(b.score) - Math.abs(a.score)).slice(0, 6),
      stocks: topStocks,
    };
  });
  sectors.sort((a, b) => b.score - a.score);

  const artifact = {
    generatedAt: new Date().toISOString(),
    schemaVersion: 1,
    method:
      'Deterministic reading of published global and Indian headlines, sector rotation cycles, analyst growth/quality/valuation screens and management scans. News tone and management issues adjust the score; descriptive research, not a forecast or recommendation.',
    inputs: {
      globalContextGeneratedAt: globalContext?.generatedAt ?? null,
      newsGeneratedAt: news?.generatedAt ?? null,
      xNewsGeneratedAt: xNews?.generatedAt ?? null,
      sectorNewsGeneratedAt: sectorNews?.generatedAt ?? null,
      sectorAnalysisGeneratedAt: sectorAnalysis?.generatedAt ?? null,
      analysisGeneratedAt: analysis?.generatedAt ?? null,
      sectorAnalysisAsOf: sectorAnalysis?.asOf ?? null,
    },
    market: {
      short: globalContext?.market?.short ?? null,
      long: globalContext?.market?.long ?? null,
      uncertaintyScore: globalContext?.uncertainty?.score ?? null,
      uncertaintyLabel: globalContext?.uncertainty?.label ?? null,
      forecasts: (globalContext?.forecasts ?? []).slice(0, 6).map((row) => ({
        institution: row.institution ?? '',
        metric: row.metric ?? '',
        value: row.value ?? null,
        year: row.year ?? '',
        note: row.note ?? '',
      })),
    },
    themes: themes.map(({ _definition, ...theme }) => theme),
    sectors,
    headlineCounts: {
      global: headlines.global.length,
      india: headlines.india.length,
    },
    counts: {
      themes: themes.length,
      sectors: sectors.length,
      stocks: sectors.reduce((sum, sector) => sum + sector.stocks.length, 0),
    },
  };

  mkdirSync(dirname(OUT), { recursive: true });
  const tmp = `${OUT}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(artifact)}\n`);
  renameSync(tmp, OUT);
  console.log(
    `long-term-shifts: ${artifact.counts.themes} themes · ${artifact.counts.sectors} sectors · ${artifact.counts.stocks} stocks · ${headlines.global.length} global / ${headlines.india.length} India headlines -> ${OUT}`,
  );
}

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) main();

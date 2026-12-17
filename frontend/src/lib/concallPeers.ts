import type { PeerInfo } from '../types';

/**
 * Genuine competitors for the Vs competitors comparison: companies in the
 * same industry as the stock being compared, never other industries that
 * merely share a broad sector.
 *
 * The stock's industry and the peers' industries do not always come from the
 * same taxonomy (a live profile says "Drug Manufacturers - Specialty &
 * Generic" where the peer table says "Pharmaceuticals"), so the segment can
 * also come from the peer list itself. That fallback is only trusted when the
 * modal peer industry is a clear majority group (at least two peers and at
 * least two thirds of the peers whose industry is known); a two-name accident
 * inside a same-sector list (two cement makers in a zinc miner's list, three
 * logistics names beside an airline) is not a competitor group and stays out.
 * Tier 1 is an exact match with the stock's industry or the trusted modal
 * group. Tier 2 is the same industry head ("Banks - Regional" vs "Banks -
 * Private"), or the same sector only when no industry is on file for the
 * stock. Everything else is excluded.
 */
export interface PeerCandidate extends PeerInfo {
  tier: 1 | 2;
}

function norm(s: string | null | undefined): string {
  return (s ?? '')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function head(s: string | null | undefined): string {
  return norm(s).split(' - ')[0];
}

const GENERIC_TOKENS = new Set([
  'and', 'of', 'the', 'for', 'other', 'services', 'service', 'products', 'product',
  'equipment', 'solutions', 'systems', 'limited', 'manufacturers', 'providers',
  'supplies', 'components', 'materials', 'projects', 'general', 'miscellaneous',
  'allied', 'related',
]);

/** Coarse industry-family tokens ("Diversified Retail" and "Speciality Retail"
 *  share "retail"; "Refineries & Marketing" and "Oil & Gas Refining &
 *  Marketing" share "refin"/"marketing"). Short generic words are ignored. */
function familyTokens(s: string | null | undefined): string[] {
  return norm(s)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 5 && !GENERIC_TOKENS.has(t))
    .map((t) => t.slice(0, 5));
}

function sameFamily(ownIndustry: string, peerIndustry: string): boolean {
  const own = familyTokens(ownIndustry);
  const peer = new Set(familyTokens(peerIndustry));
  return own.some((token) => peer.has(token));
}

/** Live-relay peer rows put the market-cap bucket in `sector` ("large"); that is not a sector. */
const CAP_SECTORS = new Set(['large', 'mid', 'small', 'microcap', 'tiny']);

function usableSector(peer: PeerInfo): string {
  const sector = norm(peer.sector);
  return sector && !CAP_SECTORS.has(sector) ? sector : '';
}

function isCapBucket(peer: PeerInfo): boolean {
  return CAP_SECTORS.has(norm(peer.sector));
}

export function genuinePeers(
  peers: PeerInfo[],
  symbol: string,
  industry: string | null | undefined,
  sector: string | null | undefined,
): PeerCandidate[] {
  const self = symbol.trim().toUpperCase();
  const ownIndustry = norm(industry);
  const ownHead = head(industry);
  const ownSector = norm(sector);
  const seen = new Set<string>([self]);

  // The peer list's own modal industry, used only when it is a clear group.
  const industryCounts = new Map<string, number>();
  let withIndustry = 0;
  for (const peer of peers) {
    const key = norm(peer.industry);
    if (!key) continue;
    withIndustry += 1;
    industryCounts.set(key, (industryCounts.get(key) ?? 0) + 1);
  }
  let modalIndustry = '';
  let modalCount = 0;
  for (const [key, count] of industryCounts) {
    if (count > modalCount) {
      modalIndustry = key;
      modalCount = count;
    }
  }
  const trustedModal = Boolean(modalIndustry) && modalCount >= 2 && modalCount * 3 >= withIndustry * 2;
  const modalHead = trustedModal ? modalIndustry.split(' - ')[0] : '';

  const out: PeerCandidate[] = [];
  for (const peer of peers) {
    const sym = (peer.symbol ?? '').trim().toUpperCase();
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);

    const peerIndustry = norm(peer.industry);
    let tier: 1 | 2 | null = null;
    if (peerIndustry) {
      if (ownIndustry && peerIndustry === ownIndustry) {
        tier = 1;
      } else if (ownIndustry && ownHead && head(peer.industry) === ownHead) {
        tier = 2;
      } else if (ownIndustry && sameFamily(ownIndustry, peerIndustry)) {
        tier = 2;
      } else if (trustedModal && peerIndustry === modalIndustry) {
        tier = 1;
      } else if (trustedModal && modalHead && head(peer.industry) === modalHead) {
        tier = 2;
      }
    } else if (isCapBucket(peer) && !modalIndustry) {
      // The live relay's peer rows carry neither industry nor a usable
      // sector, but the symbols come from Screener's curated peer table for
      // this stock. Trust that curation, labelled as industry-not-on-file.
      tier = 2;
    } else if (!ownIndustry && ownSector && usableSector(peer) === ownSector) {
      // No industry on file for this stock: same-sector names are the honest
      // fallback, labelled as sector peers in the UI. A peer with a real
      // industry on file was already judged against it above.
      tier = 2;
    }

    if (tier) out.push({ ...peer, symbol: sym, tier });
  }

  return out.sort((a, b) => a.tier - b.tier || a.symbol.localeCompare(b.symbol));
}

/** Short label for a peer chip: its industry, or the sector when none is on file. */
export function peerLabel(peer: PeerInfo): string {
  const industry = (peer.industry ?? '').replace(/&amp;/g, '&').trim();
  if (industry) return industry;
  const sector = usableSector(peer) ? (peer.sector ?? '').trim() : '';
  return sector ? `Sector: ${sector}` : 'Industry not on file';
}

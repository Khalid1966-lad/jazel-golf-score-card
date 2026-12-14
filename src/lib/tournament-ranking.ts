// Shared tournament ranking: ordering finished players first, breaking ties with
// a "countback" (sum of raw strokes over the last 3, then 6, then 9 holes — lower
// is better), and pushing players who didn't finish to the bottom.

export type RankingParticipant = {
  withdrawn?: boolean | null;
  wdHole?: number | null;
  completed?: boolean | null;
  holesCompleted?: number | null;
  grossScore?: number | null;
  netScore?: number | null;
  stablefordScore?: number | null;
  countbackLast3?: number | null;
  countbackLast6?: number | null;
  countbackLast9?: number | null;
  handicap?: number | null;
};

export type RankingMode = 'gross' | 'net' | 'stableford' | 'handicap';

/**
 * Sum raw strokes over the last `n` holes of the course. Returns null when no
 * stroke was recorded in that window (so an empty window sorts last).
 */
export function computeCountback(
  strokesByHole: Map<number, number>,
  holeNumbersAscending: number[],
): { last3: number | null; last6: number | null; last9: number | null } {
  const sumLast = (n: number): number | null => {
    const holes = holeNumbersAscending.slice(-n);
    let sum = 0;
    let any = false;
    for (const h of holes) {
      const s = strokesByHole.get(h);
      if (s != null && s > 0) {
        sum += s;
        any = true;
      }
    }
    return any ? sum : null;
  };
  return { last3: sumLast(3), last6: sumLast(6), last9: sumLast(9) };
}

// Ranking tiers: finished (0) > did-not-finish (1) > withdrawn (2).
function tier(p: RankingParticipant): number {
  if (p.withdrawn) return 2;
  if (p.completed === false) return 1;
  return 0;
}

function handicapOf(p: RankingParticipant): number {
  return p.handicap ?? 0;
}

// Lower is better; missing/null sorts last.
function compareLower(a?: number | null, b?: number | null): number {
  const av = a ?? Infinity;
  const bv = b ?? Infinity;
  if (av === bv) return 0;
  return av < bv ? -1 : 1;
}

// Higher is better; missing/null sorts last.
function compareHigher(a?: number | null, b?: number | null): number {
  const av = a ?? -Infinity;
  const bv = b ?? -Infinity;
  if (av === bv) return 0;
  return av > bv ? -1 : 1;
}

export function compareParticipants(
  a: RankingParticipant,
  b: RankingParticipant,
  mode: RankingMode,
): number {
  const ta = tier(a);
  const tb = tier(b);
  if (ta !== tb) return ta - tb;

  if (ta === 2) {
    // Withdrawn: whoever completed more holes (wdHole) ranks higher.
    return (b.wdHole ?? 0) - (a.wdHole ?? 0);
  }
  if (ta === 1) {
    // Did not finish: whoever completed more holes ranks higher.
    return (b.holesCompleted ?? 0) - (a.holesCompleted ?? 0);
  }

  if (mode === 'handicap') {
    return handicapOf(a) - handicapOf(b);
  }

  // Primary score.
  let primary = 0;
  if (mode === 'gross') primary = compareLower(a.grossScore, b.grossScore);
  else if (mode === 'net') primary = compareLower(a.netScore, b.netScore);
  else if (mode === 'stableford') primary = compareHigher(a.stablefordScore, b.stablefordScore);
  if (primary !== 0) return primary;

  // Countback: last 3, then last 6, then last 9 holes (lower raw strokes wins).
  const c3 = compareLower(a.countbackLast3, b.countbackLast3);
  if (c3 !== 0) return c3;
  const c6 = compareLower(a.countbackLast6, b.countbackLast6);
  if (c6 !== 0) return c6;
  const c9 = compareLower(a.countbackLast9, b.countbackLast9);
  if (c9 !== 0) return c9;

  // Final fallback: lower handicap, then keep the existing order (stable).
  const h = handicapOf(a) - handicapOf(b);
  if (h !== 0) return h;
  return 0;
}

export const distanceText = (m: number) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`);

/** A road route gives a time (without traffic). A straight line only gives a guess, and says so. */
export function etaText(r: { distanceM: number; durationS: number; approximate: boolean; source?: 'google' }, walk = false) {
  if (r.distanceM < 80) return 'Arrived';
  const min = Math.max(1, Math.round(r.durationS / 60));
  return r.approximate
    ? `Roughly ${min} min (a guess: ${distanceText(r.distanceM)} in a straight line, road route not available)`
    : `About ${min} min, ${distanceText(r.distanceM)} ${walk ? 'on foot' : `by road (${r.source === 'google' ? 'with current traffic' : 'traffic not included'})`}`;
}

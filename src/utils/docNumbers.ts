/**
 * Sequential document numbers: PREFIX-YYYY-NNNN.
 * The sequence is the highest existing number for the same prefix and year, plus one,
 * and restarts at 0001 each calendar year.
 * Interim client-side generator; a server-side sequence should replace it (roadmap Phase 2).
 */
export function nextDocNo(prefix: string, existing: string[], date: Date = new Date()): string {
  const year = date.getFullYear();
  const pattern = new RegExp(`^${prefix}-${year}-(\\d+)$`, 'i');
  const max = existing.reduce((m, no) => {
    const match = pattern.exec((no || '').trim());
    return match ? Math.max(m, Number(match[1])) : m;
  }, 0);
  return `${prefix}-${year}-${String(max + 1).padStart(4, '0')}`;
}

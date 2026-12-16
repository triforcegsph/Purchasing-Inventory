import type { TypeAheadOption } from '../components/workflow/LiveTypeAhead';

export const STANDARD_SITE_LOCATIONS = [
  'Site Central Laydown Yard',
  'Zone A - Pump Room',
  'Zone B - Riser Shaft',
  'Zone C - Podium Slab',
  'Zone D - Rooftop',
  'Bldg B - B2 Pump Room',
  'Bldg B - 12F Riser Shaft',
  'Bldg B - Podium Slab',
  'Site-Wide (Tower B)',
  'Site-Wide',
];

/** Builds deduplicated LiveTypeAhead options for Assigned Location inputs. */
export function buildLocationOptions(extraLocations: (string | undefined)[] = []): TypeAheadOption[] {
  const seen = new Set<string>();
  const result: TypeAheadOption[] = [];

  for (const raw of [...extraLocations, ...STANDARD_SITE_LOCATIONS]) {
    const loc = (raw || '').trim();
    if (!loc) continue;
    const key = loc.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      value: loc,
      label: loc,
      category: STANDARD_SITE_LOCATIONS.some((s) => s.toLowerCase() === key)
        ? 'Site Locations'
        : 'Project Locations',
    });
  }

  return result;
}

/** Widths that differ from the defaults, i.e. columns the user actually resized. Only these are saved. */
export function widthOverrides(widths: Record<string, number>, defaults: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(widths).filter(([k, w]) => defaults[k] !== w));
}

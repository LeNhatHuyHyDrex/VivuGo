export interface ContextRules { closed: number; rain_outdoor: number; far_km: number; far: number }
export interface ItemContext { isOpen?: boolean | null; weather?: 'rain' | 'clear' | 'auto'; group?: string; distanceKm?: number | null }
/** Missing inputs do not imply a penalty. */
export function contextMultiplier(context: ItemContext, rules: ContextRules): number {
  let result = 1;
  if (context.isOpen === false) result *= rules.closed;
  if (context.weather === 'rain' && ['beach', 'nature', 'attraction'].includes(context.group || '')) result *= rules.rain_outdoor;
  if (context.distanceKm != null && Number.isFinite(context.distanceKm) && context.distanceKm > rules.far_km) result *= rules.far;
  return result;
}

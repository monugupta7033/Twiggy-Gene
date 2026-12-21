/** Distance + ETA. Delivery ETA = prep_minutes + travel time restaurant -> user address. */
export const MAX_DELIVERY_KM = 15;
const AVG_SPEED_KMPH = 25; // city traffic
const HANDOVER_MIN = 3; // pickup + handover

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function travelMinutes(km: number): number {
  return Math.round((km / AVG_SPEED_KMPH) * 60 + HANDOVER_MIN);
}

export function etaMinutes(prepMinutes: number, km: number): number {
  return Math.round(prepMinutes) + travelMinutes(km);
}

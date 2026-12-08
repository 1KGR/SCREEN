export type UnitSystem = "metric" | "imperial";

export function formatDistance(meters: number | null, unit: UnitSystem): string {
  if (meters === null) return "∞";
  if (unit === "metric") {
    if (meters < 1) {
      return `${Math.round(meters * 100)} cm`;
    }
    return `${meters.toFixed(2)} m`;
  }
  const totalInches = meters * 39.3701;
  const feet = Math.floor(totalInches / 12);
  const inches = Math.round(totalInches % 12);
  if (inches === 12) {
    return `${feet + 1} ft 0 in`;
  }
  if (feet === 0) {
    return `${inches} in`;
  }
  return `${feet} ft ${inches} in`;
}

export const officialRamps = { minimum: 120, target: 160, factor: 0.8, height: 8, fixed: false };
export type RampSettings = typeof officialRamps;
const personalRamps = { minimum: 40, target: 60, factor: 2, height: 8, fixed: true };
export const rampKey = "tokyo-rail-ramps-v1";

export function validRamps(r: RampSettings): boolean {
  return Number.isInteger(r.minimum) && Number.isInteger(r.target) &&
    r.minimum >= 1 && r.minimum <= r.target && r.target <= 2000 &&
    Number.isFinite(r.factor) && r.factor >= 0.1 && r.factor <= 10 &&
    Number.isFinite(r.height) && r.height >= 1 && r.height <= 50 &&
    (r.fixed === true || (r.fixed === false && r.minimum === 120 && r.target === 160 && r.factor === 0.8));
}

function readSettings(): RampSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(rampKey) ?? "null");
    if (saved && validRamps(saved)) return saved;
  } catch { /* Storage may be unavailable. */ }
  return personalRamps;
}

// All models on the page use the same snapshot until a successful save and reload.
export const activeRamps = readSettings();

export function initializeRamps(configure: (min: number, target: number, factor: number, height: number, fixed: boolean) => void, r: RampSettings) {
  configure(r.minimum, r.target, r.factor, r.height, r.fixed);
}

export const EPS = 1e-6;

export const PI = () => Math.PI;
export const E = () => Math.E;

export const toRad = (deg) => (deg * PI()) / 180;
export const toDeg = (rad) => (rad * 180) / PI();

export const eq = (a, b) => Math.abs(a - b) <= EPS;
export const isZero = (x) => Math.abs(x) <= EPS;

export const acos = (x) => Math.acos(Math.max(-1, Math.min(1, x)));
export const asin = (x) => Math.asin(Math.max(-1, Math.min(1, x)));

// Округление строго один раз на выводе — ровно 3 знака после запятой
export function fmt(x) {
  const res = (isZero(x) ? 0 : x).toFixed(3);
  return res === '-0.000' ? '0.000' : res;
}
import type { Day } from "./model.ts";

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const ORBIT_EPOCH = Date.UTC(1999, 11, 31);
const circle = (angle: number) => ((angle % 360) + 360) % 360;
const sin = (angle: number) => Math.sin(angle * RAD);

/** Élongation en degrés, avec les termes dominants de l'orbite lunaire.
 *  Éléments et perturbations : https://www.stjarnhimlen.se/comp/ppcomp.html */
function elongation(days: number) {
  const sun = 356.047 + 0.9856002585 * days;
  const moon = 115.3654 + 13.0649929509 * days;
  const node = 125.1228 - 0.0529538083 * days;
  const sunLongitude = sun + 282.9404 + 0.0000470935 * days;
  const moonLongitude = moon + node + 318.0634 + 0.1643573223 * days;
  const mean = moonLongitude - sunLongitude;
  return circle(mean + 6.289 * sin(moon) - 2.1 * sin(sun) + 1.274 * sin(2 * mean - moon)
    + 0.658 * sin(2 * mean) + 0.214 * sin(2 * moon) + 0.11 * sin(mean));
}

export function moonPhase(day: Day) {
  // Le même jour civil donne le même repère, quel que soit le fuseau de l'appareil.
  const midnight = (Date.parse(`${day}T00:00:00Z`) - ORBIT_EPOCH) / DAY_MS;
  const start = elongation(midnight);
  const end = start + circle(elongation(midnight + 1) - start);
  const angle = elongation(midnight + 0.5);
  const boundary = Math.ceil(start / 90);
  const phase = boundary * 90 < end ? (boundary % 4) * 2 : Math.floor(angle / 90) * 2 + 1;
  return { phase, angle };
}

export function moonIcon(angle: number) {
  const growing = angle < 180;
  const cosine = Math.cos(angle * RAD);
  const radius = (6 * Math.abs(cosine)).toFixed(2);
  const side = growing ? 1 : 0;
  const returnSide = growing === (cosine < 0) ? 1 : 0;
  const inner = Number(radius) === 0 ? "L8 2" : `A${radius} 6 0 0 ${returnSide} 8 2`;
  return `<svg viewBox="0 0 16 16" width="17" height="17" aria-hidden="true" focusable="false">
    <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1"/>
    <path d="M8 2 A6 6 0 0 ${side} 8 14 ${inner}Z" fill="currentColor"/>
  </svg>`;
}

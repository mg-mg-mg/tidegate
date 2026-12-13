export function roll(s) {
  s.rng = (Math.imul(1664525, s.rng) + 1013904223) >>> 0;
  return Math.floor(s.rng * 100 / 4294967296);
}

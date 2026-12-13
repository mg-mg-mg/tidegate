import { index, neighbors, posOf } from './grid.js';
import { statsOf } from './units.js';

export const TERRAIN = {
  crust: { name: 'Salt Crust', moveCost: 1, blocks: false, cover: 0, conceal: 0 },
  mud: { name: 'Mud Flat', moveCost: 2, blocks: false, cover: 0, conceal: 0 },
  reeds: { name: 'Reed Bed', moveCost: 2, blocks: false, cover: 15, conceal: 15 },
  water: { name: 'Brine Water', moveCost: Infinity, blocks: true, cover: 0, conceal: 0 },
  ledge: { name: 'Stone Ledge', moveCost: 1, blocks: false, cover: 10, conceal: 0 },
  plank: { name: 'Plank Causeway', moveCost: 1, blocks: false, cover: 0, conceal: 0 },
  pillar: { name: 'Rock Pillar', moveCost: Infinity, blocks: true, cover: 20, conceal: 0 },
};

// Pass no attacker to measure the position's cover for AI scoring.
export function cover(s, u, target) {
  const tags = u && statsOf(u.kind)?.tags;
  if (tags?.includes('melee')) return 0;

  const terrain = s.tiles[index(target.p)]?.terrain;
  const adjacentPillar = !tags?.includes('ignoresPillarCover') &&
    neighbors(target.p).some(p => s.tiles[index(p)].terrain === 'pillar');
  return adjacentPillar ? TERRAIN.pillar.cover : (TERRAIN[terrain]?.cover ?? 0);
}

export function flood(s, elevation) {
  const cells = [];
  for (const [i, tile] of s.tiles.entries()) {
    if (tile.elevation !== elevation) continue;
    if (tile.terrain === 'plank' || tile.terrain === 'pillar' || tile.terrain === 'water') continue;
    cells.push(posOf(i));
  }
  return cells;
}

export function isWalkable(s, p, u) {
  const terrain = s.tiles[index(p)]?.terrain;
  if (terrain === 'water') return u?.swim === true;
  return terrain !== undefined && !TERRAIN[terrain].blocks;
}

export function elevationAt(s, p) {
  return s.tiles[index(p)]?.elevation ?? null;
}

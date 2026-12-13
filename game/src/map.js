import { TUNING } from './config.js';
import { index, posOf } from './grid.js';

export const FLOODS = [[TUNING.TIDE_ROUNDS[0], 2], [TUNING.TIDE_ROUNDS[1], 1]];
export const STARTS = { warden: [3, 4], lancer: [2, 3], lantern: [2, 5], slinger: [1, 4] };
export const WELL = [12, 4];

const OVERRIDES = {
  water: [[6, 1], [8, 2], [10, 2], [11, 6], [12, 6]],
  mud: [[6, 2], [3, 3], [4, 6], [9, 5]],
  reeds: [[2, 2], [4, 2], [8, 5], [10, 6]],
  ledge: [[7, 3], [3, 5], [9, 2]],
  pillar: [[5, 2], [5, 6], [9, 3], [10, 5]],
};

export function makeTiles() {
  const { COLS, ROWS } = TUNING;
  const tiles = Array.from({ length: COLS * ROWS }, (_, i) => {
    const [x, y] = posOf(i);
    const edge = x === 0 || x === COLS - 1 || y === 0 || y === ROWS - 1;
    let elevation = 3;
    if (edge || (x <= 2 && y !== 4)) elevation = 1;
    else if (y === 1 || y === 7) elevation = 2;
    return { terrain: edge ? 'water' : 'crust', elevation, scorched: 0 };
  });

  for (let x = 1; x <= 12; x += 1) tiles[index([x, 4])].terrain = 'plank';
  for (const [terrain, cells] of Object.entries(OVERRIDES)) {
    for (const p of cells) tiles[index(p)].terrain = terrain;
  }
  return tiles;
}

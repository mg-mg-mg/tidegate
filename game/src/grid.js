import { TUNING } from './config.js';
import { isWalkable, TERRAIN } from './terrain.js';
import { statsOf } from './units.js';

const { COLS, ROWS } = TUNING;
const CARDINALS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export function index([x, y]) {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= COLS || y < 0 || y >= ROWS) return -1;
  return COLS * y + x;
}

export function posOf(i) {
  return [i % COLS, Math.floor(i / COLS)];
}

export function at(s, p) {
  if (index(p) < 0) return null;
  return s.units.find(u => u.hp > 0 && u.p[0] === p[0] && u.p[1] === p[1]) ?? null;
}

export function neighbors([x, y]) {
  return CARDINALS.map(([dx, dy]) => [x + dx, y + dy]).filter(p => index(p) >= 0);
}

export function dist([ax, ay], [bx, by]) {
  return Math.abs(bx - ax) + Math.abs(by - ay);
}

export function los(s, p, q, marks = false) {
  if (index(p) < 0 || index(q) < 0) return false;
  let [x, y] = p;
  const [qx, qy] = q;
  const dx = Math.abs(qx - x);
  const dy = Math.abs(qy - y);
  const sx = Math.sign(qx - x);
  const sy = Math.sign(qy - y);
  const reedsBlock = !marks && dx + dy > TUNING.REEDS_LOS_DISTANCE;

  function blocked(bx, by) {
    const { terrain } = s.tiles[index([bx, by])];
    return (terrain === 'pillar' && (bx !== qx || by !== qy)) ||
      (terrain === 'reeds' && reedsBlock);
  }

  let crossedX = 0;
  let crossedY = 0;
  while (crossedX < dx || crossedY < dy) {
    // Equal boundary times touch both side cells before entering the diagonal cell.
    const order = (2 * crossedX + 1) * dy - (2 * crossedY + 1) * dx;
    if (order === 0 && (blocked(x + sx, y) || blocked(x, y + sy))) return false;
    if (order <= 0) {
      x += sx;
      crossedX += 1;
    }
    if (order >= 0) {
      y += sy;
      crossedY += 1;
    }
    if (blocked(x, y)) return false;
  }
  return true;
}

export function paths(s, u) {
  const stats = statsOf(u.kind);
  const origin = index(u.p);
  if (origin < 0 || u.hp <= 0 || stats.tags.includes('structure')) return [];

  const budget = u.kind === 'brute' ? TUNING.MOVE.brute : TUNING.MOVE[stats.side];
  const costs = new Map([[origin, 0]]);
  const queue = [{ i: origin, path: [], cost: 0 }];
  const reachable = [];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost || a.i - b.i);
    const { i, path, cost } = queue.shift();
    if (cost !== costs.get(i)) continue;
    if (i !== origin) reachable.push({ path, cost });

    for (const p of neighbors(posOf(i))) {
      if (!isWalkable(s, p, u) || at(s, p)) continue;
      const next = index(p);
      const terrain = s.tiles[next].terrain;
      const nextCost = cost + (terrain === 'water' ? TUNING.SWIM_COST : TERRAIN[terrain].moveCost);
      if (nextCost > budget || nextCost >= (costs.get(next) ?? Infinity)) continue;
      costs.set(next, nextCost);
      queue.push({ i: next, path: [...path, p], cost: nextCost });
    }
  }
  return reachable;
}

export function axialBetween([ax, ay], [bx, by]) {
  if ((ax === bx) === (ay === by)) return null;
  return [Math.sign(bx - ax), Math.sign(by - ay)];
}

export function ray(s, [x, y], dir, len) {
  if (!dir) return [];
  const [dx, dy] = dir;
  const cells = [];
  for (let step = 1; step <= len; step += 1) {
    const p = [x + dx * step, y + dy * step];
    const tile = s.tiles[index(p)];
    if (!tile || tile.terrain === 'pillar') break;
    cells.push(p);
  }
  return cells;
}

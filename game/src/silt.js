import { preview, targets } from './combat.js';
import { TUNING } from './config.js';
import { at, dist, index, paths, posOf } from './grid.js';
import { cover } from './terrain.js';
import { ACTIONS, makeUnit, statsOf } from './units.js';

const CYCLE = ['drifter', 'spitter', 'grasper', 'brute'];

export function spawn(s) {
  const well = s.units.find(u => u.kind === 'well' && u.hp > 0);
  if (s.result || !well || s.round < 2 || s.round > 10 || s.round % 2 !== 0) return;
  const kind = CYCLE[(s.round / 2 - 1) % CYCLE.length];
  const cells = s.tiles.map((_, i) => posOf(i))
    .filter(p => s.tiles[index(p)].terrain !== 'pillar' && !at(s, p))
    .sort((a, b) => dist(well.p, a) - dist(well.p, b) || index(a) - index(b));
  if (!cells.length) return;
  const id = Math.max(...s.units.map(u => u.id)) + 1;
  const u = makeUnit(kind, id, cells[0]);
  u.swim ||= s.tiles[index(u.p)].terrain === 'water';
  s.units.push(u);
}

function comparePlans(a, b) {
  return b.score - a.score || b.chance - a.chance || a.cost - b.cost ||
    a.destination - b.destination || a.targetId - b.targetId;
}

export function plan(s, u) {
  const pass = { path: [], action: null, target: null };
  if (s.result || u.hp <= 0 || !statsOf(u.kind).speed) return pass;
  const side = statsOf(u.kind).side;
  const foes = s.units.filter(v => v.hp > 0 && statsOf(v.kind).side !== side);
  if (!foes.length) return pass;
  const routes = [{ path: [], cost: 0 }];
  if (u.ap >= ACTIONS.move.ap && !u.moved && !u.acted) {
    routes.push(...paths(s, u).filter(route => route.path.every(p => !s.tiles[index(p)].scorched)));
  }

  const ai = TUNING.AI;
  let best = null;
  for (const { path, cost } of routes) {
    const p = path.at(-1) ?? u.p;
    const actor = path.length ? { ...u, p, ap: u.ap - ACTIONS.move.ap, moved: true } : u;
    const board = path.length ? { ...s, units: s.units.map(v => v.id === u.id ? actor : v) } : s;
    const terrain = ai.TERRAIN * cover(board, null, actor) / ai.COVER_DIVISOR;
    const destination = index(p);
    const positions = targets(board, actor, 'basic');
    if (!positions.length) {
      const distance = Math.min(...foes.map(v => dist(p, v.p)));
      const candidate = { path, cost, destination, action: null, target: null,
        score: terrain - distance, targetId: Infinity, chance: 0 };
      if (!best || comparePlans(candidate, best) < 0) best = candidate;
    }
    for (const target of positions) {
      const v = at(board, target);
      const [hit] = preview(board, actor, 'basic', target).hits;
      const flank = hit.terms.some(([term]) => term === 'flank');
      const score = ai.LETHAL * (hit.after === 0) + ai.DAMAGE * Math.min(hit.damage, v.hp) +
        ai.FLANK * flank + terrain + ai.MARKED * (v.status.marked > 0) + ai.HP_BASE - v.hp - dist(p, target);
      const candidate = { path, cost, destination, action: 'basic', target,
        score, targetId: v.id, chance: hit.chance };
      if (!best || comparePlans(candidate, best) < 0) best = candidate;
    }
  }

  return { path: best.path, action: best.action, target: best.target };
}

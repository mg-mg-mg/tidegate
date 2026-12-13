import { connectTurn, hurt, note, preview, relocate, targets } from './combat.js';
import { TUNING } from './config.js';
import { index } from './grid.js';
import { FLOODS, makeTiles, STARTS, WELL } from './map.js';
import { spawn } from './silt.js';
import { flood } from './terrain.js';
import { makeUnit, statsOf } from './units.js';

const seeds = new WeakMap();
const resolutions = new WeakMap();

export function newGame(seed = TUNING.DEFAULT_SEED) {
  const rng = seed >>> 0;
  const units = Object.entries(STARTS).map(([kind, p], i) => makeUnit(kind, i + 1, p));
  units.push(makeUnit('drifter', 5, [8, 4]), makeUnit('spitter', 6, [10, 3]),
    makeUnit('brute', 7, [11, 4]), makeUnit('well', 9, WELL));
  const s = {
    tiles: makeTiles(), units, order: [], round: 1, phase: 'deploy',
    tide: { flooded: [], next: FLOODS[0][0] }, log: [], floats: [], rng,
    selected: null, mode: 'idle', preview: null, pinned: false, pending: null,
    stats: { turns: 0, wounds: 0, kills: 0 }, result: null, shot: null,
    overlay: { brace: [], impact: null },
  };
  seeds.set(s, rng);
  return s;
}

export function initiative(s) {
  return s.units.filter(u => u.hp > 0 && statsOf(u.kind).speed > 0)
    .sort((u, v) => {
      const a = statsOf(u.kind);
      const b = statsOf(v.kind);
      return b.speed - a.speed || (b.side === 'watch') - (a.side === 'watch') || u.id - v.id;
    }).map(u => u.id);
}

function clearInput(s) {
  s.mode = 'idle';
  s.preview = null;
  s.pinned = false;
}

export function ready(s, u) {
  if (s.result || s.phase === 'won' || s.phase === 'lost' ||
      s.selected !== u.id || !s.units.includes(u)) return;
  const endsActivation = s.phase === 'resolving' && resolutions.get(s);
  resolutions.delete(s);
  if (u.hp <= 0 || u.ap <= 0 || endsActivation) {
    finish(s, u, s.round);
    return;
  }
  const followUp = s.phase === 'moving' ? s.pending : null;
  s.pending = followUp?.action && followUp.path.length === 0 &&
    preview(s, u, followUp.action, followUp.target) ? followUp : null;
  clearInput(s);
  s.phase = statsOf(u.kind).side === 'watch' ? 'player' : 'enemy';
  if (s.phase === 'player') {
    if (targets(s, u, 'move').length) s.mode = 'move';
    else if (targets(s, u, 'basic').length) s.mode = 'basic';
  }
}

// A prelocked resolution can spend AP only once before its feedback beat ends.
export function lock(s, phase, endsActivation) {
  if (s.result || s.phase === 'won' || s.phase === 'lost' ||
      (s.phase === 'resolving' && resolutions.has(s))) return false;
  clearInput(s);
  s.phase = phase;
  if (endsActivation !== undefined) resolutions.set(s, endsActivation);
  return true;
}

export function begin(s) {
  if (s.result || s.phase === 'won' || s.phase === 'lost' || s.selected !== null) return;
  if (checkEnd(s)) return;
  if (s.phase === 'deploy') s.order = initiative(s);
  while (s.order.length) {
    const u = s.units.find(unit => unit.id === s.order[0]);
    if (u?.hp > 0 && statsOf(u.kind).speed > 0) {
      s.selected = u.id;
      s.pending = null;
      u.ap = TUNING.AP;
      u.moved = false;
      u.acted = false;
      u.status.guard = u.status.riposte = u.status.overwatch = false;
      ready(s, u);
      if (s.phase === 'player') s.stats.turns += 1;
      return;
    }
    s.order.shift();
  }
}

function tickCooldowns(u) {
  for (const key of Object.keys(u.cd)) {
    if (u.cd[key] > 0) u.cd[key] -= 1;
  }
}

// Delayed callers capture the unit and round so a stale beat cannot finish the next activation.
export function finish(s, actor = s.selected, round = s.round) {
  const actorId = typeof actor === 'object' ? actor?.id : actor;
  if (s.result || s.phase === 'deploy' || s.phase === 'won' || s.phase === 'lost' ||
      actorId == null || actorId !== s.selected || round !== s.round) return;
  const u = s.units.find(unit => unit.id === actorId);
  if (typeof actor === 'object' && actor !== u) return;
  resolutions.delete(s);
  s.selected = null;
  s.pending = null;
  if (u && !u.acted) tickCooldowns(u);
  s.order = s.order.filter(id => id !== actorId && s.units.some(unit => unit.id === id && unit.hp > 0));
  if (s.order.length) begin(s);
  else endRound(s);
}

function endRound(s) {
  for (const u of s.units) {
    if (u.hp <= 0) continue;
    if (u.status.wet > 0) u.status.wet -= 1;
    if (u.status.marked > 0) u.status.marked -= 1;
  }
  for (const tile of s.tiles) {
    if (tile.scorched > 0) tile.scorched -= 1;
  }
  if (checkEnd(s, s.round === TUNING.MAX_ROUNDS)) return;

  s.round += 1;
  const rise = FLOODS.find(([round]) => round === s.round);
  if (rise) {
    const [, elevation] = rise;
    const flooded = new Set(flood(s, elevation).map(index));
    for (const i of flooded) {
      s.tiles[i].terrain = 'water';
      s.tiles[i].scorched = 0;
    }
    s.tide.flooded.push(elevation);
    s.tide.next = FLOODS.find(([round]) => round > s.round)?.[0] ?? null;
    note(s, `The tide floods elevation ${elevation}.`);
    for (const u of s.units.filter(u => u.hp > 0 && !u.swim && flooded.has(index(u.p)))
      .sort((a, b) => a.id - b.id)) {
      note(s, `The rising tide hits the ${statsOf(u.kind).name}.`);
      hurt(s, u, TUNING.TIDE_DAMAGE);
      if (u.hp > 0) relocate(s, u);
    }
  }

  if (checkEnd(s)) return;
  spawn(s);
  s.order = initiative(s);
  begin(s);
}

export function checkEnd(s, timeUp = false) {
  if (s.result) return s.result;
  const watchAlive = s.units.some(u => u.hp > 0 && statsOf(u.kind).side === 'watch');
  const wellBroken = s.units.some(u => u.kind === 'well' && u.hp <= 0);
  if (watchAlive && !wellBroken && !timeUp) return null;

  s.result = watchAlive && wellBroken ? 'win' : 'loss';
  s.phase = s.result === 'win' ? 'won' : 'lost';
  s.order = [];
  s.selected = null;
  s.pending = null;
  resolutions.delete(s);
  clearInput(s);
  const outcome = s.result === 'win' ? 'Silt Well broken' :
    watchAlive ? 'The tide takes the causeway' : 'The Watch has fallen';
  const { turns, wounds, kills } = s.stats;
  note(s, `${outcome}. ${turns} turns, ${wounds} wounds, ${kills} kills.`);
  return s.result;
}

// Copy the returned fields into the live object to keep window.__tidegate stable.
export function restart(s) {
  return newGame(seeds.get(s) ?? s.rng);
}

connectTurn({ initiative, finish, checkEnd, tickCooldowns, ready, lock });

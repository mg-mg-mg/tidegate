import { TUNING } from './config.js';
import { at, axialBetween, dist, index, los, neighbors, paths, posOf, ray } from './grid.js';
import { roll } from './random.js';
import { cover, isWalkable, TERRAIN } from './terrain.js';
import { ACTIONS, statsOf } from './units.js';

const HIT = TUNING.HIT;
let turn;

// Turn owns the transitions that follow combat, including an interrupted path.
export function connectTurn(hooks) {
  turn = hooks;
}

function hasTag(u, tag) {
  return statsOf(u.kind).tags.includes(tag);
}

function opponents(u, v) {
  return statsOf(u.kind).side !== statsOf(v.kind).side;
}

function hidden(s, u) {
  return hasTag(u, 'hiddenInWater') && s.tiles[index(u.p)].terrain === 'water' &&
    !u.status.marked && !s.units.some(v => v.hp > 0 && opponents(u, v) && dist(u.p, v.p) === 1);
}

function canUse(u, a) {
  const action = Object.hasOwn(ACTIONS, a) && ACTIONS[a];
  if (!action || u.hp <= 0 || !statsOf(u.kind).speed || u.ap < action.ap) return false;
  if (a === 'move') return !u.moved && !u.acted;
  if (a === 'overwatch' || a === 'end') return true;
  return !u.acted && !u.cd[a] && (a === 'basic' || statsOf(u.kind).abilities.includes(a));
}

function inRange(s, u, a, p) {
  const action = ACTIONS[a];
  const [min, max] = action.range ?? statsOf(u.kind).range;
  const ranged = action.kind === 'lob' || (a === 'basic' && hasTag(u, 'ranged'));
  const ledge = ranged && s.tiles[index(u.p)].terrain === 'ledge' ? TUNING.LEDGE_RANGE : 0;
  const distance = dist(u.p, p);
  return distance >= min && distance <= max + ledge;
}

function canTargetUnit(s, u, a, v) {
  if (v.hp <= 0 || !inRange(s, u, a, v.p)) return false;
  if (a === 'mend') {
    return !opponents(u, v) && los(s, u.p, v.p, v.status.marked > 0);
  }
  if (!opponents(u, v) || hidden(s, v)) return false;
  if (a === 'mark' && hasTag(v, 'structure')) return false;
  if ((a === 'hook' || (a === 'basic' && hasTag(u, 'axial'))) && !axialBetween(u.p, v.p)) return false;
  return !(a === 'mark' || a === 'hook' || (a === 'basic' && hasTag(u, 'ranged'))) ||
    los(s, u.p, v.p, a === 'mark' || v.status.marked > 0);
}

function braceRay(s, u, p) {
  return ray(s, u.p, axialBetween(u.p, p), ACTIONS.brace.range[1]);
}

export function targets(s, u, a) {
  if (!canUse(u, a)) return [];
  if (a === 'move') return paths(s, u).map(route => route.path.at(-1));
  if (ACTIONS[a].targets === 'self') return [[...u.p]];
  if (a === 'brace') return neighbors(u.p).flatMap(p => braceRay(s, u, p));
  if (a === 'saltpot') {
    return s.tiles.map((_, i) => posOf(i)).filter(p => inRange(s, u, a, p));
  }
  return s.units.filter(v => canTargetUnit(s, u, a, v)).map(v => [...v.p]);
}

function flanks(s, u, v) {
  const dir = axialBetween(u.p, v.p);
  if (!dir) return false;
  const ally = at(s, [v.p[0] + dir[0], v.p[1] + dir[1]]);
  return !!ally && !opponents(u, ally) && statsOf(ally.kind).speed > 0;
}

function hitTerms(s, u, v, a, ranged, flank, fixed) {
  if (fixed) return [[fixed, HIT[fixed.toUpperCase()]]];
  if (ACTIONS[a].guaranteed) return [['guaranteed', HIT.GUARANTEED]];
  const terms = [
    ['base', HIT.BASE],
    ['flank', flank ? HIT.FLANK : 0],
    ['marked', v.status.marked ? HIT.MARKED : 0],
    ['cover', ranged && a !== 'arc' ? -cover(s, u, v) : 0],
    ['reeds', ranged && !v.status.marked ? -TERRAIN[s.tiles[index(v.p)].terrain].conceal : 0],
    ['distance', dist(u.p, v.p) >= HIT.LONG_RANGE ? HIT.DISTANCE : 0],
    ['wet attacker', u.status.wet ? HIT.WET_ATTACKER : 0],
    ['wet defender', v.status.wet ? HIT.WET_DEFENDER : 0],
    ['moved', u.moved ? HIT.MOVED : 0],
    ['evasion', v.kind === 'spitter' ? HIT.SPITTER_EVASION : 0],
  ].filter(([, points]) => points !== 0);
  const sum = terms.reduce((total, [, points]) => total + points, 0);
  const clamped = Math.max(HIT.MIN, Math.min(HIT.MAX, sum));
  if (clamped !== sum) terms.push(['clamp', clamped - sum]);
  return terms;
}

function dryRefuge(s, u, from, blocked = null) {
  let best = null;
  let distance = Infinity;
  for (const [i, tile] of s.tiles.entries()) {
    if (tile.terrain === 'water' || TERRAIN[tile.terrain].blocks || i === indexOf(blocked)) continue;
    const p = posOf(i);
    const occupant = at(s, p);
    const d = dist(from, p);
    if (d < distance && (!occupant || occupant === u)) {
      best = p;
      distance = d;
    }
  }
  return best;
}

function indexOf(p) {
  return Array.isArray(p) ? index(p) : -1;
}

function scorchDamage(s, p) {
  return s.tiles[index(p)].scorched > 0 ? TUNING.SCORCH_DAMAGE : 0;
}

function displacement(s, u, v, a) {
  if (hasTag(v, 'structure') || (a === 'shove' && hasTag(v, 'shoveImmune'))) return null;
  const dir = axialBetween(u.p, v.p);
  if (!dir) return null;
  if (a === 'basic' && hasTag(u, 'drag')) {
    const retreat = [u.p[0] - dir[0], u.p[1] - dir[1]];
    return isWalkable(s, retreat, u) && !at(s, retreat) ? { to: [...u.p], retreat } : null;
  }
  if (a !== 'shove' && a !== 'hook') return null;
  const sign = a === 'shove' ? 1 : -1;
  const to = [v.p[0] + sign * dir[0], v.p[1] + sign * dir[1]];
  return index(to) >= 0 && !at(s, to) ? { to, retreat: null } : null;
}

function canRiposte(s, u, v) {
  return v.status.guard && v.status.riposte && u.hp > 0 && canTargetUnit(s, v, 'basic', u);
}

function forecastHit(s, u, v, a, center, fixed = null) {
  const ranged = hasTag(u, 'ranged');
  const flank = a !== 'brace' && a !== 'saltpot' && flanks(s, u, v);
  const terms = hitTerms(s, u, v, a, ranged, flank, fixed);
  const chance = terms.reduce((total, [, points]) => total + points, 0);
  const power = { shove: TUNING.SHOVE_POWER, hook: TUNING.HOOK_POWER, brace: TUNING.BRACE_POWER,
    arc: TUNING.ARC_POWER, saltpot: TUNING.SALTPOT_POWER }[a] ?? statsOf(u.kind).power;
  const multiplier = ranged && s.tiles[index(u.p)].terrain === 'ledge' ? TUNING.LEDGE_MULTIPLIER : 1;
  const armor = statsOf(v.kind).armor + (v.status.guard ? TUNING.GUARD_ARMOR : 0);
  const structureBonus = a === 'saltpot' && v.kind === 'well' && index(v.p) === index(center) ?
    TUNING.SALTPOT_STRUCTURE_BONUS : 0;
  const damage = Math.max(TUNING.MIN_DAMAGE, Math.floor(power * multiplier) - armor) +
    (flank ? TUNING.FLANK_DAMAGE : 0) + structureBonus;
  let after = Math.max(0, v.hp - damage);
  const motion = after > 0 ? displacement(s, u, v, a) : null;
  let to = motion?.to ?? null;
  let drown = 0;
  let collision = 0;
  let refuge = null;
  if (to) {
    const terrain = s.tiles[index(to)].terrain;
    if (terrain === 'pillar') {
      to = null;
      collision = TUNING.COLLISION_DAMAGE;
      after = Math.max(0, after - collision);
    } else {
      drown = terrain === 'water' && !v.swim ? TUNING.DROWN_DAMAGE : 0;
      after = Math.max(0, after - drown - scorchDamage(s, to));
      if (drown && after > 0) {
        const occupiedRetreat = motion.retreat && u.hp > scorchDamage(s, motion.retreat) ? motion.retreat : null;
        refuge = dryRefuge(s, v, to, occupiedRetreat);
        after = refuge ? Math.max(0, after - scorchDamage(s, refuge)) : 0;
      }
    }
  }
  let riposte = 0;
  if (!fixed && !ranged) {
    const defender = { ...v, p: refuge ?? to ?? v.p, hp: after };
    const attacker = motion?.retreat ?
      { ...u, p: motion.retreat, hp: u.hp - scorchDamage(s, motion.retreat) } : u;
    if ((after > 0 && canRiposte(s, attacker, defender)) ||
        (chance < HIT.GUARANTEED && canRiposte(s, u, v))) riposte = HIT.RIPOSTE;
  }
  return { hit: { id: v.id, chance, terms, damage, after, to, drown, collision, riposte }, motion };
}

function actionPreview(s, u, a, p) {
  const prediction = { action: a, target: [...p], path: [], cost: ACTIONS[a].ap, area: [], hits: [] };
  if (a === 'move') {
    const route = paths(s, u).find(route => index(route.path.at(-1)) === index(p));
    return route ? { ...prediction, ...route } : null;
  }
  if (!targets(s, u, a).some(q => index(q) === index(p))) return null;
  if (a === 'brace') prediction.area = braceRay(s, u, p);
  if (a === 'saltpot') prediction.area = [[...p], ...neighbors(p)];
  prediction.area.sort((q, r) => index(q) - index(r));
  if (a === 'end' || a === 'overwatch') return prediction;
  const units = (prediction.area.length ? prediction.area : [p]).map(q => at(s, q))
    .filter(v => v && (a !== 'brace' || opponents(u, v)));
  for (const v of units) {
    if (ACTIONS[a].kind === 'heal' || ACTIONS[a].kind === 'buff') {
      const after = a === 'mend' ? Math.min(statsOf(v.kind).hp, v.hp + TUNING.MEND_HEAL) : v.hp;
      prediction.hits.push({ id: v.id, chance: HIT.GUARANTEED, terms: [['guaranteed', HIT.GUARANTEED]],
        damage: 0, after, to: null, drown: 0, collision: 0, riposte: 0 });
    } else {
      prediction.hits.push(forecastHit(s, u, v, a, p).hit);
    }
  }
  return prediction;
}

export function preview(s, u, a, p) {
  return canUse(u, a) && indexOf(p) >= 0 ? actionPreview(s, u, a, p) : null;
}

export function note(s, message) {
  s.log.push(message);
  if (s.log.length > TUNING.LOG_LIMIT) s.log.splice(0, s.log.length - TUNING.LOG_LIMIT);
}

export function float(s, p, message) {
  s.floats.push({ p: [...p], text: String(message), age: 0 });
}

export function hurt(s, u, n) {
  if (u.hp <= 0 || !Number.isFinite(n) || n <= 0) return 0;
  const lost = Math.min(u.hp, n);
  u.hp -= lost;
  const stats = statsOf(u.kind);
  if (stats.side === 'watch') s.stats.wounds += lost;
  float(s, u.p, lost);
  if (u.hp === 0) {
    s.order = s.order.filter(id => id !== u.id);
    if (stats.side === 'silt' && stats.speed > 0) s.stats.kills += 1;
    note(s, `The ${stats.name} falls.`);
  }
  return lost;
}

export function applyStatus(s, u, key, rounds) {
  if (u.hp <= 0 || hasTag(u, 'structure') || !Object.hasOwn(u.status, key)) return;
  u.status[key] = typeof u.status[key] === 'boolean' ? Boolean(rounds) : rounds;
}

function scorchEntry(s, u) {
  const damage = scorchDamage(s, u.p);
  if (u.hp > 0 && damage) {
    note(s, `Scorched ground burns the ${statsOf(u.kind).name}.`);
    hurt(s, u, damage);
  }
}

export function relocate(s, u) {
  if (u.hp <= 0 || hasTag(u, 'structure')) return;
  const p = dryRefuge(s, u, u.p);
  if (p) {
    u.p = p;
    note(s, `The ${statsOf(u.kind).name} reaches dry ground.`);
    scorchEntry(s, u);
  } else {
    note(s, `The ${statsOf(u.kind).name} drowns with no dry ground to reach.`);
    hurt(s, u, u.hp);
  }
}

function applyDisplacement(s, u, v, a, hit, motion) {
  const name = statsOf(v.kind).name;
  if (a === 'shove' && hasTag(v, 'shoveImmune')) {
    note(s, `The ${name} shrugs off the shove.`);
  } else if (hit.collision) {
    note(s, `The ${name} hits a pillar.`);
    hurt(s, v, hit.collision);
  } else if (hit.to) {
    const verb = a === 'shove' ? 'shoves' : a === 'hook' ? 'hooks' : 'drags';
    const into = hit.drown ? 'into the brine' : `onto ${s.tiles[index(hit.to)].terrain}`;
    const drowned = hit.drown && v.hp <= hit.drown ? ' — drowned' : '';
    note(s, `${statsOf(u.kind).name} ${verb} the ${name} ${into}${drowned}.`);
    if (motion.retreat) u.p = motion.retreat;
    v.p = hit.to;
    if (motion.retreat) scorchEntry(s, u);
    if (hit.drown) hurt(s, v, hit.drown);
    scorchEntry(s, v);
    if (hit.drown && v.hp > 0) relocate(s, v);
  } else if (a === 'hook' || a === 'shove' || (a === 'basic' && hasTag(u, 'drag'))) {
    if (!hasTag(v, 'structure')) note(s, `The ${name} has nowhere to move.`);
  }
}

function rollHit(s, u, v, a, hit, fixed) {
  const source = statsOf(u.kind).name;
  const target = statsOf(v.kind).name;
  const label = fixed ?? ACTIONS[a].name;
  if (hit.chance < HIT.GUARANTEED) {
    const rolled = roll(s);
    if (rolled >= hit.chance) {
      const penalties = hit.terms.filter(([term, points]) => points < 0 && term !== 'clamp')
        .map(([term, points]) => `${term} −${-points}`);
      const miss = `MISS ${penalties.length ? penalties.join(' · ') : `roll ${rolled} vs ${hit.chance}%`}`;
      note(s, `${source} misses the ${target} with ${label}. ${miss}`);
      float(s, v.p, miss);
      return false;
    }
  }
  note(s, `${source} hits the ${target} with ${label} for ${Math.min(v.hp, hit.damage)}.`);
  hurt(s, v, hit.damage);
  return true;
}

function applyHit(s, u, v, a, hit, motion) {
  if (a === 'basic' && hasTag(u, 'wetOnHit') && !hasTag(v, 'structure')) {
    applyStatus(s, v, 'wet', TUNING.WET_ROUNDS);
    note(s, `The ${statsOf(v.kind).name} is soaked.`);
  }
  applyDisplacement(s, u, v, a, hit, motion);
}

function react(s, u, v, kind) {
  const { hit, motion } = forecastHit(s, u, v, 'basic', v.p, kind);
  if (rollHit(s, u, v, 'basic', hit, kind) && v.hp > 0) applyHit(s, u, v, 'basic', hit, motion);
}

function attack(s, u, a, prediction) {
  const strikes = prediction.hits.map(hit => {
    const v = s.units.find(unit => unit.id === hit.id);
    return { v, ...forecastHit(s, u, v, a, prediction.target) };
  });
  for (const { v, hit, motion } of strikes) {
    if (rollHit(s, u, v, a, hit, null) && v.hp > 0) applyHit(s, u, v, a, hit, motion);
    if (!hasTag(u, 'melee') || v.hp <= 0 || !v.status.guard || !v.status.riposte) continue;
    v.status.riposte = false;
    if (u.hp > 0 && canTargetUnit(s, v, 'basic', u)) react(s, v, u, 'riposte');
  }
  if (a === 'saltpot') {
    for (const p of prediction.area) s.tiles[index(p)].scorched = TUNING.SCORCH_ROUNDS;
    note(s, 'Salt Pot scorches the blast area.');
  }
}

function support(s, u, a, prediction) {
  const v = at(s, prediction.target);
  if (a === 'bulwark') {
    applyStatus(s, u, 'guard', true);
    applyStatus(s, u, 'riposte', true);
    note(s, 'Warden raises Bulwark.');
  } else if (a === 'mark') {
    applyStatus(s, v, 'marked', TUNING.MARKED_ROUNDS);
    note(s, `Lantern marks the ${statsOf(v.kind).name}.`);
  } else if (a === 'mend') {
    const healed = prediction.hits[0].after - v.hp;
    v.hp += healed;
    applyStatus(s, v, 'wet', 0);
    s.tiles[index(v.p)].scorched = 0;
    if (healed) float(s, v.p, `+${healed}`);
    note(s, `Lantern mends the ${statsOf(v.kind).name} and clears wet and scorch.`);
  }
}

function isCurrent(s, u) {
  return !s.result && u?.hp > 0 && s.selected === u.id && s.order[0] === u.id &&
    s.units.includes(u) && statsOf(u.kind).speed > 0;
}

function startMove(s, u, path) {
  if (!turn.lock(s, 'moving')) return false;
  u.ap -= ACTIONS.move.ap;
  u.moved = true;
  const target = statsOf(u.kind).side === 'silt' && u.ap >= ACTIONS.basic.ap &&
    s.pending?.action === 'basic' ? s.pending.target : null;
  s.pending = { path, action: target ? 'basic' : null, target };
  return true;
}

export function resolve(s, u, a, p) {
  const phase = s.phase;
  const moving = a === 'move';
  if (!isCurrent(s, u) || !['player', 'enemy', 'confirm', moving ? 'moving' : 'resolving'].includes(phase)) {
    return false;
  }
  const prediction = preview(s, u, a, p);
  if (!prediction) {
    if (phase === 'confirm' || (phase === 'moving' && !u.moved) ||
        (phase === 'resolving' && turn.lock(s, phase))) turn.ready(s, u);
    return false;
  }
  if (moving) return startMove(s, u, prediction.path);
  if (!turn.lock(s, 'resolving', a === 'end' || a === 'overwatch')) return false;
  s.pending = null;
  u.ap -= ACTIONS[a].ap;
  if (a === 'overwatch') {
    applyStatus(s, u, 'overwatch', true);
    note(s, `${statsOf(u.kind).name} takes overwatch.`);
  } else if (a !== 'end') {
    u.acted = true;
    turn.tickCooldowns(u);
    if (ACTIONS[a].cd) u.cd[a] = ACTIONS[a].cd;
    if (ACTIONS[a].kind === 'buff' || ACTIONS[a].kind === 'heal') support(s, u, a, prediction);
    else attack(s, u, a, prediction);
  }

  if (!turn.checkEnd(s) && phase !== 'resolving') turn.ready(s, u);
  return true;
}

export function step(s, u, p) {
  if (!isCurrent(s, u) || !['player', 'enemy', 'moving'].includes(s.phase)) return 'stop';
  const path = s.pending?.path;
  const next = path?.[0];
  if (u.moved && (s.phase !== 'moving' || !next)) return 'stop';
  if (indexOf(p) < 0 || (next && index(next) !== index(p)) ||
      dist(u.p, p) !== 1 || !isWalkable(s, p, u) || at(s, p)) {
    if (next || s.phase === 'moving') turn.ready(s, u);
    return 'stop';
  }

  if (!u.moved) {
    const route = preview(s, u, 'move', path?.at(-1) ?? p);
    if (!route || (next && (path.length !== route.path.length ||
        path.some((cell, i) => indexOf(cell) !== index(route.path[i]))))) {
      if (next || s.phase === 'moving') turn.ready(s, u);
      return 'stop';
    }
    if (!startMove(s, u, route.path)) return 'stop';
  }
  s.pending.path.shift();
  u.p = [...p];
  u.moved = true;
  note(s, `${statsOf(u.kind).name} moved onto ${s.tiles[index(p)].terrain}.`);
  scorchEntry(s, u);
  for (const id of turn.initiative(s)) {
    if (u.hp <= 0) break;
    const v = s.units.find(unit => unit.id === id);
    if (!v.status.overwatch || !canTargetUnit(s, v, 'basic', u)) continue;
    v.status.overwatch = false;
    react(s, v, u, 'overwatch');
  }

  if (turn.checkEnd(s)) return 'stop';
  if (u.hp <= 0 || index(u.p) !== index(p)) {
    s.pending = null;
    turn.ready(s, u);
    return 'stop';
  }
  if (!s.pending.path.length) {
    turn.ready(s, u);
    if (s.selected !== u.id) return 'stop';
  }
  return 'continue';
}

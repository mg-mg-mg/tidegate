import { preview, resolve } from './combat.js';
import { TUNING } from './config.js';
import { index, ray } from './grid.js';
import { FLOODS } from './map.js';
import { flood } from './terrain.js';
import { initiative, newGame } from './turn.js';
import { ACTIONS, makeUnit, statsOf } from './units.js';

function place(s, positions) {
  for (const [id, x, y, hp] of positions) {
    Object.assign(s.units.find(u => u.id === id), { p: [x, y], hp });
  }
}

function setTide(s, round) {
  s.round = round;
  s.tide.next = FLOODS.find(([rise]) => rise > round)?.[0] ?? null;
  for (const [rise, elevation] of FLOODS) {
    if (rise > round) break;
    s.tide.flooded.push(elevation);
    for (const p of flood(s, elevation)) s.tiles[index(p)].terrain = 'water';
  }
}

function aim(s, order, mode, target, pinned = false) {
  s.order = order;
  s.selected = order[0];
  s.phase = pinned ? 'confirm' : 'player';
  s.pinned = pinned;
  s.mode = mode;
  const actor = s.units.find(u => u.id === s.selected);
  actor.ap = TUNING.AP;
  s.preview = preview(s, actor, mode, target);
  return actor;
}

function battle(s) {
  setTide(s, 5);
  place(s, [
    [1, 5, 4, 10], [2, 5, 3, 8], [3, 6, 3, 8], [4, 6, 4, 7],
    [5, 7, 5, 3], [6, 9, 4, 4], [7, 10, 4, 9],
  ]);
  s.units.find(u => u.id === 6).status.marked = 1;
  aim(s, [4, 3, 5, 1, 6, 7], 'basic', [9, 4]);
  s.log = [
    'The Well spits brine.',
    'The Watch takes the planks.',
    'Warden turns a blow.',
    'Lancer holds the crossing.',
    'The Brute stamps forward.',
    'Drifter wades through reeds.',
    'Lantern marks the Spitter.',
    'The Slinger nocks a salt round.',
  ];
}

function deploy(s) {
  s.order = initiative(s);
  s.log = [
    'The tide is out. The Well is awake.',
    'The Watch gathers at the ford.',
    'Warden checks the straps.',
    'Lancer tests the planks.',
    'Lantern lights the wick.',
    'Slinger counts the salt rounds.',
    'The Silt stir across the ford.',
    'The Watch waits for the signal.',
  ];
}

function shove(s) {
  setTide(s, 3);
  place(s, [
    [1, 6, 3, 9], [2, 4, 4, 7], [3, 5, 4, 8], [4, 3, 5, 6],
    [5, 6, 2, 3], [6, 9, 4, 4], [7, 7, 4, 9], [9, 12, 4, 7],
  ]);
  aim(s, [1, 6, 7], 'shove', [6, 2], true);
  const lancer = s.units.find(u => u.kind === 'lancer');
  s.overlay.brace = ray(s, lancer.p, [1, 0], ACTIONS.brace.range[1]);
  s.log = [
    'A salt round chips the Well.',
    'The Spitter soaks Warden.',
    'Lantern lights the ford.',
    'Slinger climbs the ledge.',
    'The Brute takes the planks.',
    'Lancer braces across the ford.',
    'Warden steps behind Drifter.',
    'Drifter moved onto the mud.',
  ];
}

function breakWell(s) {
  setTide(s, 8);
  place(s, [
    [1, 11, 5, 4], [2, 11, 4, 7], [3, 9, 5, 6], [4, 9, 4, 5],
    [5, 8, 4, 0], [6, 10, 3, 0], [7, 11, 4, 0], [9, 12, 4, 2],
  ]);
  s.units.push({ ...makeUnit('grasper', 10, [11, 6]), hp: 0 },
    { ...makeUnit('grasper', 11, [12, 6]), hp: 0 });
  const kills = s.units.filter(u => u.hp === 0 && statsOf(u.kind).side === 'silt' && statsOf(u.kind).speed > 0).length;
  // The blast deals 2 damage to Lancer as it breaks the Well.
  s.stats = { turns: 29, wounds: 17, kills };
  const target = [12, 4];
  const slinger = aim(s, [4], 'saltpot', target);
  s.overlay.impact = s.preview;
  for (const hit of s.overlay.impact.hits) {
    hit.before = s.units.find(u => u.id === hit.id).hp;
  }
  resolve(s, slinger, 'saltpot', target);
  s.floats = [];
  s.log = [
    'The tide floods elevation 2.',
    'Graspers circle in the brine.',
    'Warden holds the ford.',
    'Lancer guards the planks.',
    'Lantern marks a Grasper.',
    'Slinger throws a Salt Pot.',
    'Brine boils at the rim.',
    'The Silt Well falls.',
  ];
}

const fixtures = new Map([[1, battle], [2, deploy], [3, shove], [4, breakWell]]);

export function loadShot(id, seed) {
  const s = newGame(seed);
  const fixture = fixtures.get(id);
  if (fixture) {
    s.shot = id;
    fixture(s);
  }
  return s;
}

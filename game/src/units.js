export const KINDS = {
  warden: {
    hp: 12, armor: 3, speed: 6, power: 4, range: [1, 1], abilities: ['shove', 'bulwark'],
    side: 'watch', swim: false, tags: ['melee'], name: 'Warden', glyph: 'W',
  },
  lancer: {
    hp: 9, armor: 1, speed: 8, power: 3, range: [1, 2], abilities: ['brace', 'hook'],
    side: 'watch', swim: false, tags: ['melee', 'axial'], name: 'Lancer', glyph: 'L',
  },
  lantern: {
    hp: 8, armor: 0, speed: 7, power: 2, range: [1, 2], abilities: ['mark', 'mend'],
    side: 'watch', swim: false, tags: ['ranged'], name: 'Lantern', glyph: 'N',
  },
  slinger: {
    hp: 8, armor: 0, speed: 9, power: 4, range: [2, 3], abilities: ['arc', 'saltpot'],
    side: 'watch', swim: false, tags: ['ranged', 'ignoresPillarCover'], name: 'Slinger', glyph: 'S',
  },
  drifter: {
    hp: 3, armor: 0, speed: 7, power: 2, range: [1, 1], abilities: [],
    side: 'silt', swim: false, tags: ['melee'], name: 'Drifter', glyph: 'D',
  },
  spitter: {
    hp: 4, armor: 0, speed: 5, power: 2, range: [2, 3], abilities: [],
    side: 'silt', swim: false, tags: ['ranged', 'wetOnHit'], name: 'Spitter', glyph: 'P',
  },
  brute: {
    hp: 9, armor: 3, speed: 4, power: 4, range: [1, 1], abilities: [],
    side: 'silt', swim: false, tags: ['melee', 'shoveImmune'], name: 'Brute', glyph: 'B',
  },
  grasper: {
    hp: 5, armor: 1, speed: 6, power: 2, range: [1, 1], abilities: [],
    side: 'silt', swim: true, tags: ['melee', 'hiddenInWater', 'drag'], name: 'Grasper', glyph: 'G',
  },
  well: {
    hp: 10, armor: 1, speed: 0, power: 0, range: [0, 0], abilities: [],
    side: 'silt', swim: false, tags: ['structure'], name: 'Silt Well', glyph: 'W',
  },
};

// Use the acting unit's range or move budget for actions with no fixed range.
export const ACTIONS = {
  basic: {
    key: 'basic', name: 'Basic', ap: 1, cd: 0, range: null,
    targets: 'enemy', kind: 'attack', guaranteed: false, description: 'Attack with your weapon',
  },
  shove: {
    key: 'shove', name: 'Shove', ap: 1, cd: 1, range: [1, 1],
    targets: 'enemy', kind: 'attack', guaranteed: false, description: 'Strike and push one tile',
  },
  bulwark: {
    key: 'bulwark', name: 'Bulwark', ap: 1, cd: 2, range: [0, 0],
    targets: 'self', kind: 'buff', guaranteed: true, description: 'Gain armor and a melee riposte',
  },
  brace: {
    key: 'brace', name: 'Brace', ap: 2, cd: 2, range: [1, 3],
    targets: 'tile', kind: 'attack', guaranteed: true, description: 'Strike all foes along a 3-tile ray',
  },
  hook: {
    key: 'hook', name: 'Hook', ap: 1, cd: 1, range: [2, 3],
    targets: 'enemy', kind: 'attack', guaranteed: true, description: 'Strike and pull one tile',
  },
  mark: {
    key: 'mark', name: 'Mark', ap: 1, cd: 2, range: [1, 4],
    targets: 'enemy', kind: 'buff', guaranteed: true, description: 'Reveal and expose a foe for 2 rounds',
  },
  mend: {
    key: 'mend', name: 'Mend', ap: 1, cd: 2, range: [0, 3],
    targets: 'ally', kind: 'heal', guaranteed: true, description: 'Heal 4 and clear wet and scorch',
  },
  arc: {
    key: 'arc', name: 'Arc Shot', ap: 1, cd: 1, range: null,
    targets: 'enemy', kind: 'lob', guaranteed: false, description: 'Lob a shot that ignores cover',
  },
  saltpot: {
    key: 'saltpot', name: 'Salt Pot', ap: 2, cd: 3, range: null,
    targets: 'tile', kind: 'lob', guaranteed: true, description: 'Blast and scorch a tile and its sides',
  },
  overwatch: {
    key: 'overwatch', name: 'Overwatch', ap: 1, cd: 0, range: null,
    targets: 'self', kind: 'buff', guaranteed: true, description: 'End turn ready to fire at a mover',
  },
  move: {
    key: 'move', name: 'Move', ap: 1, cd: 0, range: null,
    targets: 'tile', kind: 'move', guaranteed: true, description: 'Move once before attacking',
  },
  end: {
    key: 'end', name: 'End', ap: 0, cd: 0, range: [0, 0],
    targets: 'self', kind: 'buff', guaranteed: true, description: 'End this activation',
  },
};

export function statsOf(kind) {
  return KINDS[kind];
}

export function makeUnit(kind, id, p) {
  const { hp, swim, abilities } = statsOf(kind);
  return {
    id,
    kind,
    p: [...p],
    hp,
    ap: 0,
    moved: false,
    acted: false,
    swim,
    cd: Object.fromEntries(abilities.map(key => [key, 0])),
    status: { wet: 0, marked: 0, guard: false, riposte: false, overwatch: false },
  };
}

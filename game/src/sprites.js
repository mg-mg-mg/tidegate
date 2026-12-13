import { COLORS, RECTS, TUNING } from './config.js';
import { at, index, neighbors } from './grid.js';
import { centerOf } from './render.js';
import { KINDS } from './units.js';

const INK = '#142b2e';
const TAU = Math.PI * 2;
const FACE = 'system-ui, sans-serif';
const { FLASH_MS, FLOAT_MS, FONT } = TUNING;
const UNIT_HEIGHT = 62;
const HEIGHTS = { drifter: 48, spitter: 52, brute: 68, grasper: 38, well: 76 };
const palettes = {
  watch: { body: '#dca553', shade: '#777862', rim: '#ffe7ac' },
  silt: { body: '#b55e50', shade: '#704149', rim: '#f9b998' },
  flash: { body: '#ffffff', shade: '#fff0bb', rim: '#ffffff' },
  ruin: { body: '#81746a', shade: '#514a49', rim: '#b3a18b', void: '#211f23' },
};

// Feet sit at y=0. Paint each shape from the back of the silhouette forward.
const silhouettes = {
  warden: {
    top: -55,
    art: [
      ['shade', 'M-15 -23H16L21 -1H5L2 -10H-4L-7 -1H-23Z'],
      ['body', 'M-23 -34L-14 -40H13L23 -35L18 -10H-19Z'],
      ['shade', 'M-12 -28H11L13 -13H-13Z'],
      ['shade', 'M-10 -35Q-22 -37 -21 -55L-11 -47Q0 -55 11 -47L20 -55Q21 -42 11 -35L8 -30H-6Z'],
      ['body', 'M-10 -43Q0 -49 11 -43L8 -35H-8Z'],
      ['shade', 'M20 -7L25 -46L30 -45L26 -7Z'],
      ['body', 'M17 -51H34V-39H18Z'],
      ['body', 'M-10 -21A13 13 0 1 1 -36 -21A13 13 0 1 1 -10 -21Z'],
      ['shade', 'M-18 -21A5 5 0 1 1 -28 -21A5 5 0 1 1 -18 -21Z'],
      ['edge', 'M-33 -22Q-33 -29 -26 -31M-8 -44L0 -46L7 -44M20 -48H31'],
    ],
  },
  lancer: {
    top: -57,
    art: [
      ['shade', 'M-9 -23L8 -23L18 -1H7L0 -12L-11 -1H-23Z'],
      ['body', 'M-12 -39L-4 -44L7 -40L13 -29L6 -15H-11L-16 -32Z'],
      ['shade', 'M-14 -35L-9 -40L9 -24L6 -19Z'],
      ['shade', 'M-10 -44L7 -46L9 -39L4 -35H-9Z'],
      ['body', 'M-15 -43L-5 -57L10 -46L14 -43L-8 -40Z'],
      ['body', 'M-26 -22L20 -32L19 -37L36 -34L23 -24L22 -28L-25 -18Z'],
      ['edge', 'M-11 -45L-5 -54L1 -50M23 -34H29'],
    ],
  },
  lantern: {
    top: -56,
    art: [
      ['shade', 'M18 0L24 -54H28L23 0Z'],
      ['body', 'M-7 -56Q8 -55 12 -40L9 -28L18 -2Q0 2 -24 -2L-16 -19L-19 -38Q-19 -49 -7 -56Z'],
      ['shade', 'M-9 -48Q0 -52 7 -39L3 -31Q-8 -29 -13 -38Z'],
      ['shade', 'M-11 -23L-3 -29L-6 -10L-2 -3H-19Z'],
      ['shade', 'M-1 -29L13 -23L20 -33L24 -29L16 -17L4 -18Z'],
      ['body', 'M25 -50L33 -48L35 -41L30 -33L22 -34L18 -42L20 -47Z'],
      ['light', 'M24 -46H29L31 -41L28 -37H24L22 -42Z'],
      ['edge', 'M-16 -40Q-16 -49 -7 -53M-11 -21L-16 -8'],
    ],
  },
  slinger: {
    top: -55,
    art: [
      ['shade', 'M-11 -24L2 -22L-3 -15L-18 -1H-29L-17 -15Z'],
      ['body', 'M-10 -27L5 -20L19 -1H7L-7 -12L-13 -17Z'],
      ['shade', 'M-16 -35L-27 -32L-32 -25L-27 -22L-13 -29Z'],
      ['body', 'M-21 -39L-10 -42L-3 -39L2 -28L-4 -15L-15 -20L-21 -31Z'],
      ['shade', 'M-5 -27L6 -29L11 -23L9 -14L-2 -13L-7 -18Z'],
      ['shade', 'M-22 -39L-26 -47L-19 -54L-9 -51L-6 -44L-13 -38Z'],
      ['body', 'M-27 -48L-21 -55L-9 -52L-5 -47L-16 -46L-23 -43Z'],
      ['body', 'M-12 -37L0 -38L8 -48L13 -46L9 -35L-4 -29Z'],
      ['line', 'M11 -46Q24 -60 32 -47Q37 -38 25 -36'],
      ['body', 'M21 -36A3 3 0 1 0 27 -36A3 3 0 1 0 21 -36Z'],
      ['edge', 'M-23 -48L-20 -52L-13 -50M10 -47Q23 -58 30 -49'],
    ],
  },
  drifter: {
    top: -52,
    art: [
      ['shade', 'M-23 -17L-32 -16L-36 -8L-31 -3L-22 -4L-27 -8L-18 -11Z'],
      ['shade', 'M15 -17L27 -16L35 -9L33 -1L25 0L28 -6L20 -7L13 -11Z'],
      ['body', 'M-26 -19Q-27 -25 -22 -30L-26 -43L-14 -36L-11 -49L-3 -39L4 -52L11 -39L22 -45L21 -34Q28 -30 26 -22L20 -13L11 -6L-11 -7L-23 -12Z'],
      ['shade', 'M-22 -23Q-8 -17 5 -24L20 -25L17 -16L6 -11L-10 -12L-20 -16Z'],
      ['light', 'M-14 -24A3.5 3.5 0 1 1 -7 -24A3.5 3.5 0 1 1 -14 -24ZM0 -25A3 3 0 1 1 6 -25A3 3 0 1 1 0 -25Z'],
      ['edge', 'M-21 -27Q-19 -32 -14 -33M-11 -43L-7 -38M4 -46L7 -40'],
    ],
  },
  spitter: {
    top: -53,
    art: [
      ['shade', 'M-20 -23L-26 -15L-34 -4L-28 -3L-15 -13L-10 -20Z'],
      ['shade', 'M-8 -17L-11 -3L-6 0L2 -3L-3 -6L1 -19Z'],
      ['shade', 'M9 -22L20 -16L26 -4L20 -3L14 -11L5 -15Z'],
      ['body', 'M-25 -32Q-28 -47 -16 -52Q-1 -57 11 -45Q21 -42 20 -29Q18 -17 5 -13Q-9 -8 -19 -18Q-25 -23 -25 -32Z'],
      ['shade', 'M-22 -26Q-8 -17 1 -27L17 -32Q16 -20 3 -16Q-13 -11 -22 -26Z'],
      ['body', 'M4 -35Q14 -31 23 -39L29 -44L35 -39L29 -30Q18 -22 8 -24Z'],
      ['shade', 'M28 -39Q29 -45 33 -44Q37 -43 35 -38Q32 -34 28 -39Z'],
      ['edge', 'M-22 -37Q-23 -48 -12 -50Q-5 -52 0 -48'],
    ],
  },
  brute: {
    top: -54,
    art: [
      ['shade', 'M-25 -23L-10 -17L-12 -2L-31 -1L-33 -7Z'],
      ['shade', 'M7 -23L21 -17L24 -2L6 -1L0 -10Z'],
      ['body', 'M-34 -26Q-35 -44 -17 -52Q-1 -58 14 -49Q26 -43 32 -30L27 -13L9 -8L-10 -11L-28 -16Z'],
      ['shade', 'M-30 -30L-24 -43L-13 -48L-12 -36L-20 -26Z'],
      ['body', 'M-18 -41L-9 -52L3 -53L7 -45L-1 -33L-14 -32Z'],
      ['shade', 'M-2 -37L8 -48L19 -42L18 -33L8 -27L-1 -29Z'],
      ['shade', 'M14 -29L29 -33L35 -26L31 -17L21 -14L12 -19Z'],
      ['body', 'M-4 -23L5 -24L11 -14L9 -10L4 -11L0 -15L-7 -15Z'],
      ['body', 'M15 -18L20 -20L25 -13L24 -10L20 -10Z'],
      ['ivory', 'M21 -19Q29 -14 34 -13Q33 -7 25 -11Q21 -13 19 -16Z'],
      ['ivory', 'M28 -24Q35 -20 41 -23Q39 -15 33 -16L28 -19Z'],
      ['edge', 'M-27 -34Q-24 -44 -15 -47M-14 -42L-8 -49L2 -50M10 -44L16 -41'],
    ],
  },
  grasper: {
    top: -36,
    art: [
      ['body', 'M-22 -11Q-31 -29 -18 -36Q-22 -29 -14 -16L-15 -12Z'],
      ['body', 'M9 -13Q20 -20 12 -29Q29 -23 22 -13Z'],
    ],
  },
  well: {
    top: -67,
    art: [
      ['shade', 'M-31 -21L-29 -35L-17 -40L2 -41L21 -38L31 -32L34 -16L23 -5L-4 0L-26 -7Z'],
      ['body', 'M-27 -25L-35 -43L-31 -49L-21 -47L-14 -31Z'],
      ['body', 'M-11 -31L-18 -55L-11 -61L-1 -57L2 -34Z'],
      ['body', 'M4 -32L14 -61L25 -57L24 -47L17 -29Z'],
      ['body', 'M21 -24L28 -43L36 -44L36 -34L31 -19Z'],
      ['pit', 'M-27 -23Q-26 -35 -2 -37Q22 -38 29 -26Q35 -14 14 -10Q-14 -4 -27 -16Z'],
      ['shade', 'M-17 -26Q-27 -39 -21 -55Q-17 -43 -9 -32Z'],
      ['shade', 'M-7 -30Q-13 -46 -3 -67Q-4 -52 3 -36Z'],
      ['body', 'M4 -26Q4 -45 13 -49Q11 -39 15 -32Z'],
      ['body', 'M14 -20Q21 -26 25 -45Q30 -29 24 -19Z'],
      ['body', 'M-29 -24L-17 -18L-13 -7L-22 -4L-32 -11Z'],
      ['body', 'M-10 -12L3 -10L5 0L-10 0L-16 -7Z'],
      ['body', 'M10 -11L25 -18L29 -9L18 -2L8 -1Z'],
      ['edge', 'M-31 -45L-23 -44M-15 -55L-10 -58L-4 -55M13 -53L16 -58L22 -55M-28 -21L-20 -17M-9 -9L1 -7M12 -8L23 -13'],
    ],
  },
  ruin: {
    top: -28,
    art: [
      ['shade', 'M-34 -13L-31 -22L-19 -27L6 -28L25 -24L34 -16L32 -9L19 -3L-7 0L-27 -5Z'],
      ['void', 'M-26 -16Q-18 -25 3 -24Q23 -24 27 -15Q29 -8 12 -6Q-9 -2 -22 -9Z'],
      ['body', 'M-33 -14L-33 -21L-25 -25L-19 -20L-24 -13Z M-17 -23L-14 -28L-5 -28L-2 -23L-8 -20Z M13 -22L19 -27L26 -24L33 -23L32 -17L23 -18Z'],
      ['body', 'M-32 -9L-26 -14L-18 -11L-15 -5L-22 -3L-30 -5Z M-12 -6L-6 -10L4 -7L6 -1L-5 0Z M11 -6L19 -9L22 -15L30 -13L34 -9L26 -5L19 -2Z'],
      ['edge', 'M-31 -20L-25 -23M-13 -26L-7 -26M19 -25L23 -23M-27 -9L-21 -10M-8 -6L-3 -8M24 -11L29 -10'],
    ],
  },
};

const art = Object.fromEntries(Object.entries(silhouettes).map(([kind, { art }]) =>
  [kind, art.map(([role, shape]) => [role, new Path2D(shape)])]));

function oval(ctx, x, y, rx, ry, color, width) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function glow(ctx, x, y, radius, bright, edge) {
  const gradient = ctx.createRadialGradient(x, y, 1, x, y, radius);
  gradient.addColorStop(0, bright);
  gradient.addColorStop(1, edge);
  return gradient;
}

function paint(ctx, kind, x, y, size, flashing = false, hidden = false) {
  const scale = size / (2 - silhouettes[kind].top);
  const palette = palettes[kind === 'ruin' ? 'ruin' : flashing ? 'flash' : KINDS[kind].side];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(Math.min(scale, 1), scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;

  if (kind === 'grasper') {
    if (hidden) ctx.globalAlpha *= 0.55;
    oval(ctx, 0, -11, 32, 8, hidden ? COLORS.flood : '#ddc9a6', 2);
  }

  if (kind === 'lantern') {
    ctx.fillStyle = glow(ctx, 26, -42, 18, '#ffe69faa', '#ffe69f00');
    ctx.fillRect(8, -60, 36, 36);
  }
  for (const [role, path] of art[kind]) {
    if (role === 'edge' || role === 'line') {
      ctx.strokeStyle = role === 'edge' ? palette.rim : INK;
      ctx.stroke(path);
      continue;
    }
    ctx.fillStyle = role === 'pit'
      ? glow(ctx, -2, -26, 31, flashing ? '#ffffff' : '#fff1a8', '#963c26')
      : role === 'ivory' ? '#fff0c8' : role === 'light' ? palette.rim : palette[role];
    ctx.fill(path);
    if (role !== 'light') {
      ctx.strokeStyle = INK;
      ctx.stroke(path);
    }
  }
  ctx.restore();
}

export function glyph(ctx, kind, x, y, size) {
  if (!Object.hasOwn(art, kind)) return;
  const height = size * (2 - silhouettes[kind].top) / 74;
  paint(ctx, kind, x, y + height / 2, height);
}

const statuses = {
  wet: ['#97e9ff', new Path2D('M0 -4C1 -2 3.5 0 3.5 1.5A3.5 3.5 0 0 1 -3.5 1.5C-3.5 0 -1 -2 0 -4Z')],
  marked: ['#ffac85', new Path2D('M3 0A3 3 0 1 1 -3 0A3 3 0 1 1 3 0M-4 0H-2M2 0H4M0 -4V-2M0 2V4')],
  guard: ['#ffdb88', new Path2D('M-3.5 -3L0 -4L3.5 -3V0Q3.5 2.5 0 4Q-3.5 2.5 -3.5 0Z')],
  overwatch: ['#f1e9d6', new Path2D('M-4 0Q0 -5 4 0Q0 5 -4 0ZM1 0A1 1 0 1 0 -1 0A1 1 0 1 0 1 0Z')],
};

export function statusIcon(ctx, key, x, y, size) {
  if (!Object.hasOwn(statuses, key)) return;
  const [color, path] = statuses[key];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 10, size / 10);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke(path);
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = color;
  ctx.stroke(path);
  ctx.restore();
}

function label(ctx, text, x, y, size, fill) {
  ctx.font = `bold ${size}px ${FACE}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function drawVitals(ctx, u, stats, x, y, height) {
  const color = COLORS[stats.side];
  const active = Object.keys(statuses).filter(key => u.status[key]).slice(0, 3);
  const armor = Math.min(3, stats.armor + (u.status.guard ? TUNING.GUARD_ARMOR : 0));
  const barX = x - 22;
  const barY = y - height - 10;
  const chipX = barX - 15;
  ctx.fillStyle = COLORS.panel;
  ctx.fillRect(barX, barY, 44, 5);
  ctx.fillStyle = color;
  ctx.fillRect(barX, barY, 44 * Math.min(1, u.hp / stats.hp), 5);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.strokeRect(barX, barY, 44, 5);

  ctx.fillStyle = COLORS.text;
  for (let i = 0; i < armor; i += 1) {
    const pipX = barX + i * 6;
    ctx.fillRect(pipX, barY + 6, 4, 4);
    ctx.strokeRect(pipX, barY + 6, 4, 4);
  }

  ctx.fillStyle = stats.side === 'watch' ? color : '#843e32';
  ctx.fillRect(chipX, barY - 4, 13, 13);
  ctx.strokeRect(chipX, barY - 4, 13, 13);
  label(ctx, stats.glyph, chipX + 6.5, barY + 2.5, FONT.GLYPH, stats.side === 'watch' ? INK : COLORS.text);
  active.forEach((key, i) => statusIcon(ctx, key, barX + armor * 6 + 5 + i * 10, barY + 8, 9));
}

function concealed(s, u, tile) {
  return u.kind === 'grasper' && tile.terrain === 'water' && !u.status.marked &&
    !neighbors(u.p).some(p => KINDS[at(s, p)?.kind]?.side === 'watch');
}

export function drawUnits(ctx, s, t) {
  const pulse = (1 + Math.sin(t / 175)) / 2;
  const positions = [];
  ctx.save();
  ctx.lineJoin = 'round';
  const ruin = s.units.find(u => u.kind === 'well' && u.hp === 0);
  if (ruin) {
    const [x, y] = centerOf(s, ruin.p);
    paint(ctx, 'ruin', x, y + 15, 30);
  }
  for (const u of s.units.filter(u => u.hp > 0).sort((a, b) => index(a.p) - index(b.p))) {
    const cell = index(u.p);
    const tile = s.tiles[cell];
    const [x, centerY] = centerOf(s, u.p);
    const y = centerY + 29;
    const stats = KINDS[u.kind];
    const height = HEIGHTS[u.kind] ?? UNIT_HEIGHT;
    const hidden = concealed(s, u, tile);
    const age = t - u.flash;
    const flashing = age >= 0 && age < FLASH_MS;
    if (s.phase === 'deploy') {
      if (stats.side === 'watch') {
        ctx.save();
        ctx.shadowColor = INK;
        ctx.shadowBlur = 3;
        ctx.setLineDash([5, 5]);
        oval(ctx, x, centerY, 30, 30, COLORS.watch, 2);
        ctx.setLineDash([]);
        label(ctx, stats.glyph, x, y - height - 23 + Math.sin(t / 500) * 3, 18, '#f2b544ad');
        ctx.restore();
      } else if (u.kind === 'well') {
        const intensity = 0.72 + 0.15 * Math.sin(t / 850);
        ctx.fillStyle = glow(ctx, x, centerY, 70, `rgba(202, 78, 36, ${intensity})`, '#ca4e2400');
        ctx.fillRect(x - 70, centerY - 70, 140, 140);
      }
    }
    if (!hidden) {
      if (u.id === s.selected) {
        oval(ctx, x, y, 29 + pulse * 5, 8 + pulse * 3, '#f2b54436', 6);
        oval(ctx, x, y, 29 + pulse * 5, 8 + pulse * 3, '#ffe0a4aa', 1.5);
      }
      if (u.kind !== 'grasper') {
        oval(ctx, x, y, 27, 6, INK, 4);
        oval(ctx, x, y, 27, 6, COLORS[stats.side], 1.75);
      }
    }
    positions.push({ u, stats, x, y, height, flashing, hidden });
  }
  for (const { u, x, y, height, flashing, hidden } of positions) {
    paint(ctx, u.kind, x, y, height, flashing, hidden);
  }
  for (const { u, stats, x, y, height, hidden } of positions) {
    if (!hidden) drawVitals(ctx, u, stats, x, y, height);
  }
  ctx.restore();
}

export function drawFloats(ctx, s, t) {
  const stacks = new Map();
  ctx.save();
  ctx.shadowColor = INK;
  ctx.shadowOffsetY = 1;
  const alpha = ctx.globalAlpha;
  for (const { p, text, age } of s.floats) {
    if (age >= FLOAT_MS) continue;
    const progress = Math.max(0, age / FLOAT_MS);
    const [cellX, cellY] = centerOf(s, p);
    const cell = index(p);
    const offset = stacks.get(cell) ?? 0;
    const miss = /^MISS\b/i.test(text);
    const reasons = miss ? text.slice(4).trim().split(' · ').filter(Boolean) : [];
    const y = Math.max(RECTS.BOARD[1] + 38, cellY - 29) - 25 * progress - offset -
      (offset ? reasons.length * 15 : 0);
    const color = /^\+/.test(text) ? '#b3f4b2' : /^drown\b/i.test(text) ? COLORS.flood : '#ffe0bd';
    ctx.globalAlpha = alpha * (1 - progress);
    label(ctx, miss ? 'MISS' : text, cellX, y, FONT.DAMAGE, color);
    for (const [i, reason] of reasons.entries()) {
      label(ctx, reason, cellX, y + 17 + i * 15, FONT.TERMS, COLORS.text);
    }
    stacks.set(cell, offset + 20 + reasons.length * 15);
  }
  ctx.restore();
}

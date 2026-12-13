import { targets } from './combat.js';
import { COLORS, RECTS, TUNING } from './config.js';
import { at, axialBetween, dist, index, los, neighbors, posOf } from './grid.js';
import { FLOODS } from './map.js';
import { flood } from './terrain.js';
import { ACTIONS, statsOf } from './units.js';

const { TILE, TOP, CENTER } = TUNING;
const [BOARD_X, BOARD_Y, BOARD_W, BOARD_H] = RECTS.BOARD;
const RISER = 3;

export function tileRect([x, y]) {
  return [BOARD_X + x * TILE, BOARD_Y + y * TILE, TILE, TILE];
}

export function centerOf(s, p) {
  const [x, y] = tileRect(p);
  return [x + CENTER[0], y + CENTER[1] + elevationOffset(s.tiles[index(p)])];
}

function elevationOffset(tile) {
  return tile.terrain === 'water' ? 0 : (3 - tile.elevation) * RISER;
}

function surfaceRect(s, p) {
  const [x, y] = tileRect(p);
  const offset = elevationOffset(s.tiles[index(p)]);
  const south = s.tiles[index([p[0], p[1] + 1])];
  const next = south ? elevationOffset(south) : 0;
  return [x, y + offset, TILE, TILE + next - offset];
}

function tileHash(i) {
  const mixed = Math.imul(i + 1, 0x9e3779b1);
  return (mixed ^ (mixed >>> 16)) >>> 0;
}

function drawCrust(ctx, hash) {
  const joint = 24 + (hash % 26);
  const bend = 20 + ((hash >>> 8) % 25);
  ctx.fillStyle = [COLORS.crust, '#ddd5bf', '#eae5d7'][hash % 3];
  ctx.fillRect(0, 0, TILE, TOP);
  ctx.fillStyle = '#f2eddf';
  ctx.beginPath();
  ctx.moveTo(5, 6);
  ctx.lineTo(joint - 8, 5);
  ctx.lineTo(joint + 3, bend - 6);
  ctx.lineTo(14, bend + 4);
  ctx.lineTo(6, bend - 1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#a69a7e';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.moveTo(joint - 9, 0);
  ctx.lineTo(joint + 5, bend);
  ctx.lineTo(joint - 4, bend + 12);
  ctx.lineTo(joint + 6, TOP);
  ctx.moveTo(0, bend + 15);
  ctx.lineTo(16, bend + 9);
  ctx.lineTo(joint - 4, bend + 12);
  ctx.moveTo(joint + 5, bend);
  ctx.lineTo(58, bend - 6);
  ctx.lineTo(TILE, bend - 2);
  ctx.moveTo(58, bend - 6);
  ctx.lineTo(65, 8);
  ctx.stroke();
}

function drawMud(ctx, hash) {
  const x = 27 + hash % 20;
  const y = 30 + (hash >>> 8) % 13;
  ctx.fillStyle = [COLORS.mud, '#9e7c4e', '#ae8a55'][hash % 3];
  ctx.fillRect(0, 0, TILE, TOP);
  ctx.fillStyle = '#876039';
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 30, 16, -0.2, 0, Math.PI * 2);
  ctx.ellipse(x - 13, y - 12, 15, 7, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5e4632';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 4, 23, 9, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#bc9b66';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 16, y + 4);
  ctx.quadraticCurveTo(x - 9, y - 1, x + 5, y);
  ctx.stroke();
}

function drawReeds(ctx, hash) {
  ctx.fillStyle = [COLORS.reeds, '#4b6148', '#4d5d40'][hash % 3];
  ctx.fillRect(0, 0, TILE, TOP);
  ctx.fillStyle = '#2c4539';
  ctx.beginPath();
  ctx.ellipse(39, 53, 31, 13, -0.12, 0, Math.PI * 2);
  ctx.fill();
  const count = 5 + hash % 3;
  ctx.lineCap = 'round';
  for (let blade = 0; blade < count; blade += 1) {
    const x = 14 + blade * (47 / (count - 1));
    const shape = hash >>> (blade * 4);
    const tip = x + (shape % 21) - 10;
    ctx.strokeStyle = ['#243e32', '#a9ac60', '#71894e'][blade % 3];
    ctx.lineWidth = blade % 3 ? 3 : 4;
    ctx.beginPath();
    ctx.moveTo(x, 59 - shape % 8);
    ctx.quadraticCurveTo(x + 4, 33, tip, 12 + shape % 23);
    ctx.stroke();
  }
}

function drawWater(ctx) {
  ctx.fillStyle = COLORS.water;
  ctx.fillRect(0, 0, TILE, TOP);
}

function drawLedge(ctx, hash) {
  const bevel = 9 + hash % 5;
  ctx.fillStyle = '#656d70';
  ctx.fillRect(0, 0, TILE, TOP);
  ctx.fillStyle = '#454c55';
  ctx.fillRect(8, 50, 61, 15);
  ctx.fillStyle = COLORS.ledge;
  ctx.beginPath();
  ctx.moveTo(6, 15);
  ctx.lineTo(18, bevel);
  ctx.lineTo(63, 9);
  ctx.lineTo(71, 19);
  ctx.lineTo(69, 52);
  ctx.lineTo(56, 58);
  ctx.lineTo(8, 58);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#dce0d7';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(7, 16);
  ctx.lineTo(18, bevel);
  ctx.lineTo(63, 9);
  ctx.lineTo(69, 17);
  ctx.stroke();
  ctx.strokeStyle = '#70777b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(17, 42);
  ctx.lineTo(33, 40);
  ctx.lineTo(45, 45);
  ctx.lineTo(62, 44);
  ctx.stroke();
}

function drawPlank(ctx, hash) {
  ctx.fillStyle = '#44372c';
  ctx.fillRect(0, 0, TILE, TOP);
  const boards = [COLORS.plank, '#aa8156', '#9b744b', '#785840'];
  for (let i = 0; i < boards.length; i += 1) {
    const y = 2 + i * 18;
    const grain = (hash >>> (i * 4)) % 17;
    ctx.fillStyle = boards[i];
    ctx.fillRect(1, y, TILE - 2, 16);
    ctx.fillStyle = '#e0b58258';
    ctx.fillRect(2, y, TILE - 4, 2);
    ctx.strokeStyle = '#624830';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(13 + grain, y + 10);
    ctx.quadraticCurveTo(34, y + 7, 53 + grain / 2, y + 11);
    ctx.stroke();
    ctx.fillStyle = '#252b2a';
    ctx.beginPath();
    ctx.arc(7, y + 8, 2.3, 0, Math.PI * 2);
    ctx.moveTo(71.3, y + 8);
    ctx.arc(69, y + 8, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPillar(ctx, hash) {
  const chipped = 35 + hash % 6;
  ctx.fillStyle = '#a6a192';
  ctx.fillRect(0, 0, TILE, TOP);
  ctx.fillStyle = '#17282cb0';
  ctx.beginPath();
  ctx.ellipse(49, 56, 27, 10, 0.43, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.pillar;
  ctx.strokeStyle = '#202b31';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(13, 24);
  ctx.quadraticCurveTo(11, 19, 18, 16);
  ctx.lineTo(31, 8);
  ctx.lineTo(chipped, 11);
  ctx.lineTo(42, 7);
  ctx.quadraticCurveTo(45, 6, 50, 10);
  ctx.lineTo(63, 21);
  ctx.quadraticCurveTo(65, 24, 62, 29);
  ctx.lineTo(57, 50);
  ctx.quadraticCurveTo(55, 55, 49, 57);
  ctx.lineTo(39, 63);
  ctx.quadraticCurveTo(35, 66, 30, 63);
  ctx.lineTo(19, 56);
  ctx.quadraticCurveTo(15, 54, 15, 49);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#6e737b';
  ctx.beginPath();
  ctx.moveTo(15, 22);
  ctx.lineTo(31, 10);
  ctx.lineTo(chipped, 13);
  ctx.lineTo(45, 9);
  ctx.lineTo(62, 23);
  ctx.lineTo(47, 30);
  ctx.lineTo(37, 27);
  ctx.lineTo(30, 32);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#979998';
  ctx.beginPath();
  ctx.moveTo(17, 23);
  ctx.lineTo(32, 13);
  ctx.moveTo(38, 32);
  ctx.lineTo(34, 57);
  ctx.stroke();
}

const terrainArt = {
  crust: drawCrust, mud: drawMud, reeds: drawReeds, water: drawWater,
  ledge: drawLedge, plank: drawPlank, pillar: drawPillar,
};

function edgeRect(dx, dy, depth, height) {
  return [dx > 0 ? TILE - depth : 0, dy > 0 ? height - depth : 0,
    dx ? depth : TILE, dy ? depth : height];
}

function drawWetEdge(ctx, dx, dy, height, sheen) {
  const depth = 10;
  const x = dx > 0 ? TILE : 0;
  const y = dy > 0 ? height : 0;
  const band = ctx.createLinearGradient(x, y, x - dx * depth, y - dy * depth);
  band.addColorStop(0, '#7bb6b67a');
  band.addColorStop(0.25, `rgba(142, 214, 208, ${sheen})`);
  band.addColorStop(1, '#7bb6b600');
  ctx.fillStyle = band;
  ctx.fillRect(...edgeRect(dx, dy, depth, height));
}

function drawTile(ctx, s, tile, i, t) {
  const p = posOf(i);
  const [x, y, , height] = surfaceRect(s, p);
  const water = tile.terrain === 'water';
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, TILE, height);
  ctx.clip();
  ctx.save();
  ctx.scale(1, height / TOP);
  terrainArt[tile.terrain](ctx, tileHash(i));
  ctx.restore();
  if (!water) {
    ctx.fillStyle = `rgba(0, 0, 0, ${(3 - tile.elevation) * 0.04})`;
    ctx.fillRect(0, 0, TILE, height);
  }
  ctx.strokeStyle = water ? '#142d3859' : '#453a32a0';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, TILE - 1, height - 1);
  const sheen = 0.3 + 0.07 * Math.sin(t / 1500 + (x + y) / 180);
  for (const q of neighbors(p)) {
    const other = s.tiles[index(q)];
    const dx = q[0] - p[0];
    const dy = q[1] - p[1];
    if (water && other.terrain !== 'water') drawWetEdge(ctx, dx, dy, height, sheen);
    if (!water && other.terrain !== 'water' && tile.elevation > other.elevation) {
      const edge = edgeRect(dx, dy, RISER, height);
      ctx.fillStyle = COLORS[tile.terrain];
      ctx.fillRect(...edge);
      ctx.fillStyle = '#0005';
      ctx.fillRect(...edge);
      ctx.fillStyle = '#fff8';
      const [lipX, lipY] = edgeRect(dx, dy, RISER + 1, height);
      ctx.fillRect(lipX + (dx < 0 ? RISER : 0), lipY + (dy < 0 ? RISER : 0),
        dx ? 1 : TILE, dy ? 1 : height);
    }
  }
  ctx.restore();
}

function drawShore(ctx) {
  const left = BOARD_X + 2;
  const right = BOARD_X + BOARD_W;
  const bottom = BOARD_Y + BOARD_H - 3;
  ctx.beginPath();
  ctx.moveTo(left, BOARD_Y);
  ctx.lineTo(left, bottom - 7);
  ctx.lineTo(left + 7, bottom);
  ctx.lineTo(right, bottom);
  ctx.strokeStyle = '#142b2e';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = '#6b948e';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawScorch(ctx, x, y, rounds, hash) {
  ctx.fillStyle = '#5b3b3299';
  ctx.strokeStyle = '#31262a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x + 37, y + 42, 29, 18, -0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 7; i += 1) {
    const speck = tileHash(hash + i);
    ctx.fillStyle = i % 2 ? '#faad62' : '#d46d41';
    ctx.fillRect(x + 15 + speck % 45, y + 34 + (speck >>> 10) % 15, 2 + i % 2, 2);
  }
  ctx.fillStyle = '#342822';
  ctx.fillRect(x + 6, y + 50, 18, 18);
  ctx.fillStyle = '#ffba72';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(rounds, x + 15, y + 59);
}

function drawFloodWarning(ctx, s) {
  const next = FLOODS.find(([round]) => round === s.tide.next);
  if (!next || next[0] - s.round > TUNING.TIDE_WARNING) return;
  const cells = flood(s, next[1]);
  const affected = new Set(cells.map(index));
  ctx.save();
  ctx.strokeStyle = COLORS.flood;
  ctx.lineWidth = 1;
  ctx.lineCap = 'butt';
  ctx.setLineDash([5, 5]);
  ctx.globalAlpha *= 0.5;
  for (const p of cells) {
    const [x, y, , height] = surfaceRect(s, p);
    for (const q of neighbors(p)) {
      if (affected.has(index(q))) continue;
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const [edgeX, edgeY, w, h] = edgeRect(dx, dy, 1, height);
      const left = x + edgeX + 0.5;
      const top = y + edgeY + 0.5;
      ctx.beginPath();
      ctx.moveTo(left, top);
      ctx.lineTo(left + (dy ? w : 0), top + (dx ? h : 0));
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.save();
  ctx.font = 'bold 8px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.strokeStyle = COLORS.ink;
  ctx.fillStyle = COLORS.flood;
  ctx.lineWidth = 2;
  for (const p of cells) {
    if (!at(s, p)) continue;
    const [x, y] = surfaceRect(s, p);
    ctx.strokeText('▲', x + 5, y + 7);
    ctx.fillText('▲', x + 5, y + 7);
  }
  ctx.restore();
}

function drawRangeCell(ctx, [x, y, width, height], [fill, ...hatches]) {
  const w = width - 6;
  const h = height - 6;
  const alpha = ctx.globalAlpha;
  ctx.save();
  ctx.translate(x + 3, y + 3);
  ctx.fillStyle = fill.color;
  ctx.globalAlpha = alpha * fill.alpha;
  if (!hatches.length) {
    ctx.fillRect(0, 0, w, h);
  } else {
    // Give each stripe its own pixels so the hatch never stacks alpha over the fill.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    ctx.rotate(-Math.PI / 4);
    for (let band = -TILE, i = 0; band < TILE; band += 5, i += 1) {
      ctx.fillStyle = fill.color;
      ctx.globalAlpha = alpha * fill.alpha;
      ctx.fillRect(band, 0, 3.5, TILE * 2);
      ctx.fillStyle = hatches[i % hatches.length].color;
      ctx.globalAlpha = alpha * 0.20;
      ctx.fillRect(band + 3.5, 0, 1.5, TILE * 2);
    }
    ctx.restore();
  }
  ctx.globalAlpha = alpha * TUNING.OUTLINE_ALPHA;
  ctx.lineWidth = TUNING.OUTLINE_WIDTH;
  [fill, ...hatches].forEach(({ color }, i) => {
    ctx.strokeStyle = color;
    const inset = i * 2;
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  });
  ctx.restore();
}

function attackCells(s, u, stats) {
  if (u.acted || u.ap < ACTIONS.basic.ap) return [];
  const ranged = stats.tags.includes('ranged');
  const [min, max] = stats.range;
  const bonus = ranged && s.tiles[index(u.p)].terrain === 'ledge' ? TUNING.LEDGE_RANGE : 0;
  const cells = targets(s, u, 'basic');
  // Show the threat to empty ground as well as any targetable units in the water.
  for (const [i, tile] of s.tiles.entries()) {
    const p = posOf(i);
    const distance = dist(u.p, p);
    if (distance < min || distance > max + bonus ||
        tile.terrain === 'water' || tile.terrain === 'pillar' || at(s, p)) continue;
    if (stats.tags.includes('axial') && !axialBetween(u.p, p)) continue;
    if (!ranged || los(s, u.p, p)) cells.push(p);
  }
  return cells;
}

function drawRanges(ctx, s) {
  const u = s.units.find(unit => unit.id === s.selected && unit.hp > 0);
  const stats = u && statsOf(u.kind);
  const aiming = stats?.side === 'watch' && (s.phase === 'player' || s.phase === 'confirm');
  const move = aiming ? targets(s, u, 'move') : [];
  const ability = aiming && stats.abilities.includes(s.mode);
  const aim = ability && s.preview?.action === s.mode ? s.preview : null;
  const footprint = aim ? (aim.area.length ? aim.area : [aim.target])
    : ability ? targets(s, u, s.mode) : [];
  const ranges = [
    { cells: move, color: COLORS.move, alpha: 0.30 },
    { cells: aiming ? attackCells(s, u, stats) : [], color: COLORS.attack, alpha: 0.32 },
    { cells: [...footprint, ...s.overlay.brace, ...(s.overlay.impact?.area ?? [])],
      color: COLORS.area, alpha: 0.28 },
  ];
  const cells = new Map();
  for (const style of ranges) {
    for (const i of new Set(style.cells.map(index))) {
      if (i < 0) continue;
      if (!cells.has(i)) cells.set(i, []);
      cells.get(i).push(style);
    }
  }
  for (const [i, styles] of cells) {
    drawRangeCell(ctx, surfaceRect(s, posOf(i)), styles);
  }
}

export function drawBoard(ctx, s, t) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(...RECTS.BOARD);
  ctx.clip();
  ctx.fillStyle = COLORS.dusk;
  ctx.fillRect(...RECTS.BOARD);
  const visualTime = s.shot ? TUNING.SHOT_MS : t;
  for (const [i, tile] of s.tiles.entries()) {
    drawTile(ctx, s, tile, i, visualTime);
  }
  drawShore(ctx);
  for (const [i, tile] of s.tiles.entries()) {
    if (!tile.scorched) continue;
    const [x, y] = tileRect(posOf(i));
    drawScorch(ctx, x, y + elevationOffset(tile), tile.scorched, i);
  }
  drawRanges(ctx, s);
  drawFloodWarning(ctx, s);
  ctx.restore();
}

function drawTileReticle(ctx, x, y, color) {
  ctx.beginPath();
  for (const dx of [-1, 1]) {
    for (const dy of [-1, 1]) {
      ctx.moveTo(x + dx * 29, y + dy * 18);
      ctx.lineTo(x + dx * 29, y + dy * 29);
      ctx.lineTo(x + dx * 18, y + dy * 29);
    }
  }
  ctx.lineWidth = 4;
  ctx.strokeStyle = COLORS.ink;
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function drawDisplacement(ctx, s, from, to) {
  const [x, y] = centerOf(s, from);
  const [tx, ty] = centerOf(s, to);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(ty - y, tx - x));
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(TILE, 0);
  ctx.moveTo(TILE - 10, -8);
  ctx.lineTo(TILE, 0);
  ctx.lineTo(TILE - 10, 8);
  ctx.stroke();
  ctx.strokeStyle = COLORS.flood;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

function drawAimPath(ctx, s, actor, preview, lob) {
  const [x, y] = centerOf(s, actor.p);
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (const p of preview.path) ctx.lineTo(...centerOf(s, p));
  if (lob) {
    const [tx, ty] = centerOf(s, preview.target);
    ctx.quadraticCurveTo((x + tx) / 2, Math.min(y, ty) - 83, tx, ty);
  }
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = lob ? COLORS.area : '#d4eeff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
}

export function drawHover(ctx, s, t) {
  const preview = s.preview ?? s.overlay.impact;
  if (!preview) return;
  const lob = ACTIONS[preview.action]?.kind === 'lob';
  const actor = s.units.find(u => u.id === s.selected) ??
    (s.overlay.impact === preview && s.units.find(u => u.kind === 'slinger'));
  const color = preview.action === 'move' ? '#9ed6ff' : COLORS.attack;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (actor && (preview.path.length || lob)) drawAimPath(ctx, s, actor, preview, lob);
  for (const hit of preview.hits) {
    const victim = hit.to && s.units.find(u => u.id === hit.id);
    if (victim) drawDisplacement(ctx, s, victim.p, hit.to);
  }
  drawTileReticle(ctx, ...centerOf(s, preview.target), color);
  ctx.restore();
}

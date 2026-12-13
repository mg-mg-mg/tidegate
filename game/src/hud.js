import { preview, targets } from './combat.js';
import { COLORS, RECTS, TUNING } from './config.js';
import { at, index, neighbors } from './grid.js';
import { FLOODS } from './map.js';
import { centerOf, tileRect } from './render.js';
import { glyph } from './sprites.js';
import { initiative } from './turn.js';
import { ACTIONS, statsOf } from './units.js';

const { FONT, INITIATIVE } = TUNING;
const muted = '#b4c1bc';
const edge = '#536c6c';
let hidden = false;
let bannerUntil = 0;
let visualTime = 0;

export function hideHud(value) {
  hidden = value;
}

export function showRound(t) {
  bannerUntil = t + 1200;
}

export function canAim(s) {
  return s.phase === 'player' || s.phase === 'confirm';
}

const actorOf = s => s.units.find(u => u.id === s.selected);
const inside = ([x, y, w, h], px, py) => px >= x && py >= y && px < x + w && py < y + h;

function label(ctx, value, x, y, size = FONT.LABEL, color = COLORS.text, bold = false, width) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y, width);
}

function box(ctx, rect, fill = COLORS.panel, rim = edge) {
  ctx.fillStyle = fill;
  ctx.fillRect(...rect);
  const [x, y, w, h] = rect;
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function panel(ctx, rect, rim = edge) {
  ctx.save();
  ctx.globalAlpha *= TUNING.PANEL_ALPHA;
  box(ctx, rect, COLORS.panel, rim);
  ctx.restore();
}

function bar(ctx, x, y, w, h, fraction, color) {
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * fraction, h);
}

function wrap(ctx, value, width) {
  const lines = [];
  let line = '';
  for (const word of value.split(/\s+/)) {
    const joined = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(joined).width > width) {
      lines.push(line);
      line = word;
    } else line = joined;
  }
  if (line) lines.push(line);
  return lines;
}

function drawObjective(ctx, s) {
  box(ctx, RECTS.LEFT, COLORS.dusk);
  const well = s.units.find(u => u.kind === 'well');
  const max = statsOf('well').hp;
  label(ctx, 'TIDEGATE', 22, 20, FONT.TITLE, COLORS.watch, true);
  label(ctx, 'BREAK THE SILT WELL', 22, 58, FONT.LABEL, COLORS.text, true, 172);
  label(ctx, `${max} → ${well.hp}`, 22, 82, FONT.HP, COLORS.text, true);
  bar(ctx, 112, 90, 82, 7, well.hp / max, COLORS.silt);
  label(ctx, `ROUND ${s.round} / ${TUNING.MAX_ROUNDS}`, 22, 115, FONT.ROUND, COLORS.text, true);
  label(ctx, 'keep one mudlark alive', 22, 135, FONT.LOG, muted);
}

function drawForecast(ctx, s, t) {
  const rect = RECTS.FORECAST;
  const [x, y, w] = rect;
  panel(ctx, rect);
  label(ctx, 'TIDE FORECAST', x + 10, y + 9, FONT.LABEL, COLORS.flood, true);
  FLOODS.forEach(([round, elevation], i) => {
    const top = y + 32 + i * 29;
    const flooded = s.tide.flooded.includes(elevation);
    if (round === s.tide.next) {
      ctx.fillStyle = `rgb(121 232 237 / ${0.10 + 0.04 * Math.sin(t / 240)})`;
      ctx.fillRect(x + 6, top - 2, w - 12, 25);
    }
    ctx.beginPath();
    ctx.moveTo(x + 10, top + 12);
    ctx.quadraticCurveTo(x + 14, top + 6, x + 18, top + 12);
    ctx.quadraticCurveTo(x + 22, top + 17, x + 26, top + 11);
    ctx.strokeStyle = COLORS.flood;
    ctx.stroke();
    const forecast = flooded ? 'FLOODED' : `floods round ${round} · in ${round - s.round}`;
    label(ctx, `ELEV ${elevation} · ${forecast}`, x + 31, top + 3, FONT.GLYPH, COLORS.text, false, w - 39);
  });
}

function directHit(s, prediction) {
  return prediction.hits.find(hit =>
    index(s.units.find(u => u.id === hit.id).p) === index(prediction.target));
}

function drawImpact(ctx, s) {
  const impact = s.overlay.impact;
  if (!impact) return;
  const hit = directHit(s, impact);
  if (!hit) return;
  const [x, y] = centerOf(s, impact.target);
  const name = ACTIONS[impact.action].name.toUpperCase();
  box(ctx, [x - 107, y - 45, 214, 29], COLORS.dusk, COLORS.area);
  ctx.save();
  ctx.textAlign = 'center';
  label(ctx, `${name} · ${hit.damage} dmg · WELL ${hit.before}→${hit.after}`,
    x, y - 39, FONT.LOG, COLORS.text, true, 202);
  ctx.restore();
}

function drawPreview(ctx, s) {
  const rect = RECTS.PREVIEW;
  const [x, y, w, h] = rect;
  panel(ctx, rect);
  const prediction = s.preview ?? s.overlay.impact;
  if (!prediction) {
    label(ctx, 'COMBAT PREVIEW', x + 10, y + 10, FONT.LABEL, muted, true);
    label(ctx, 'hover a target to', x + 10, y + 38, FONT.LOG);
    label(ctx, 'see the odds', x + 10, y + 56, FONT.LOG);
    return;
  }
  const action = ACTIONS[prediction.action];
  const hit = directHit(s, prediction) ?? prediction.hits[0];
  if (!hit) {
    label(ctx, action.name, x + 10, y + 10, FONT.LABEL, COLORS.text, true);
    label(ctx, action.key === 'move' ? `${prediction.cost} movement points · ${action.ap} AP` :
      `${prediction.area.length} tiles · ${action.ap} AP`, x + 10, y + 40, FONT.LOG, muted);
  } else {
    const victim = s.units.find(u => u.id === hit.id);
    glyph(ctx, victim.kind, x + 22, y + 21, 26);
    label(ctx, statsOf(victim.kind).name, x + 41, y + 11, FONT.LABEL, COLORS.text, true);
    label(ctx, `${hit.chance}%`, x + 10, y + 35, FONT.HIT, COLORS.text, true);
    bar(ctx, x + 76, y + 43, w - 86, 7, hit.chance / 100, COLORS.watch);
    const before = hit.before ?? victim.hp;
    const effect = action.kind === 'heal' ? `+${hit.after - before} HP` : `${hit.damage} dmg`;
    label(ctx, `${effect} · HP ${before}→${hit.after}`, x + 10, y + 62, FONT.DAMAGE, COLORS.text, true, w - (hit.after === 0 ? 63 : 20));
    if (hit.after === 0) {
      box(ctx, [x + w - 48, y + 61, 38, 20], COLORS.watch, COLORS.watch);
      label(ctx, 'KILL', x + w - 42, y + 64, FONT.GLYPH, COLORS.ink, true);
    }
    let line = y + 91;
    for (const [term, points] of hit.terms) {
      const signed = points < 0 ? `−${-points}` : `+${points}`;
      label(ctx, term === 'guaranteed' ? term : `${term} ${signed}`, x + 10, line, FONT.TERMS,
        points < 0 ? '#ffc3aa' : muted);
      line += 15;
    }
    if (hit.drown || hit.collision) {
      label(ctx, hit.drown ? `drown ${hit.drown}` : `collision ${hit.collision}`, x + 10, line, FONT.TERMS, COLORS.flood);
      line += 15;
    }
    if (hit.riposte) {
      const actor = actorOf(s);
      const counter = actor && { ...victim, ap: TUNING.AP, acted: false };
      const damage = counter && (preview(s, { ...counter, p: hit.to ?? victim.p }, 'basic', actor.p) ??
        preview(s, counter, 'basic', actor.p))?.hits[0]?.damage;
      const amount = damage === undefined || damage === null ? '' : ` · ${damage} dmg`;
      label(ctx, `riposte ${hit.riposte}%${amount}`, x + 10, line, FONT.TERMS, COLORS.watch);
    }
  }
  if (canAim(s)) {
    label(ctx, 'click to commit · Esc to cancel', x + 10, y + h - 21, FONT.GLYPH, muted, false, w - 20);
  }
}

function drawLog(ctx, s) {
  const rect = RECTS.LOG;
  const [x, y, w, h] = rect;
  panel(ctx, rect);
  label(ctx, 'FIELD LOG', x + 10, y + 9, FONT.LABEL, muted, true);
  ctx.font = `${FONT.LOG}px system-ui, sans-serif`;
  const lines = s.log.slice(-TUNING.LOG_LINES).flatMap((entry, i, entries) =>
    wrap(ctx, entry, w - 20).map(line => [line, i === entries.length - 1]));
  lines.slice(-TUNING.LOG_LINES).reverse().forEach(([line, newest], i) => {
    label(ctx, line, x + 10, y + h - 24 - 19 * i, FONT.LOG, newest ? COLORS.text : muted, false, w - 20);
  });
}

function drawRoster(ctx, s) {
  const [x, y, w, h] = RECTS.ROSTER;
  const roster = s.units.filter(u => statsOf(u.kind).side === 'watch');
  const height = h / roster.length;
  roster.forEach((u, i) => {
    const top = y + i * height;
    const stats = statsOf(u.kind);
    panel(ctx, [x, top, w, height - 4], edge);
    glyph(ctx, u.kind, x + 36, top + 49, 57);
    label(ctx, stats.name, x + 72, top + 13, FONT.LABEL, COLORS.watch, true);
    label(ctx, `${u.hp}/${stats.hp} HP · ${stats.armor} ARM`, x + 72, top + 36, FONT.GLYPH);
    stats.abilities.forEach((key, j) => {
      label(ctx, ACTIONS[key].name, x + 72, top + 60 + 17 * j, FONT.LOG, muted);
    });
  });
}

function initiativeChips(s) {
  const order = s.phase === 'deploy' && !s.order.length ? initiative(s) : s.order;
  const next = s.phase === 'deploy' ? [] : initiative(s).slice(0, INITIATIVE.NEXT_COUNT);
  let x = RECTS.INITIATIVE[0] + 10;
  return [...order, ...next].map((id, i) => {
    const projected = i >= order.length;
    const active = !projected && s.phase !== 'deploy' && id === s.selected;
    const size = projected ? INITIATIVE.NEXT : active ? INITIATIVE.CURRENT : INITIATIVE.OTHER;
    if (i === order.length) x += 14;
    const rect = [x, (RECTS.INITIATIVE[3] - size) / 2, size, size];
    x += size + 8;
    return { id, rect, projected, active };
  });
}

function drawInitiative(ctx, s) {
  panel(ctx, RECTS.INITIATIVE);
  if (s.result) return;
  for (const { id, rect, projected, active } of initiativeChips(s)) {
    const u = s.units.find(unit => unit.id === id);
    if (!u || u.hp <= 0) continue;
    const [x, y, size] = rect;
    const stats = statsOf(u.kind);
    const rim = active ? COLORS.watch : COLORS[stats.side];
    // Match the board's presentation of a concealed silhouette.
    const concealed = stats.tags.includes('hiddenInWater') && s.tiles[index(u.p)].terrain === 'water' &&
      !u.status.marked && !neighbors(u.p).some(p => statsOf(at(s, p)?.kind)?.side === 'watch');
    ctx.save();
    if (projected) ctx.globalAlpha *= INITIATIVE.NEXT_ALPHA;
    box(ctx, rect, '#1b292b', rim);
    if (active) ctx.strokeRect(x + 3.5, y + 3.5, size - 7, size - 7);
    if (concealed) {
      ctx.textAlign = 'center';
      label(ctx, '?', x + size / 2, y + size / 2 - 14, FONT.HIT, COLORS.text, true);
    } else {
      glyph(ctx, u.kind, x + size / 2, y + size * (active ? 0.41 : 0.48), size * 0.80);
      if (active) {
        ctx.textAlign = 'center';
        label(ctx, stats.name, x + size / 2, y + size - 23, FONT.GLYPH, COLORS.text, true);
        bar(ctx, x + 8, y + size - 8, size - 16, 4, u.hp / stats.hp, COLORS[stats.side]);
      }
    }
    ctx.restore();
  }
}

function cardRect(s, actor) {
  const rect = RECTS.UNIT_CARD;
  const [x, y, w, h] = rect;
  const positions = [actor.p, s.preview?.target, ...s.preview?.path ?? [], ...s.pending?.path ?? []];
  return positions.some(p => {
    if (!p) return false;
    const [tx, ty, tw, th] = tileRect(p);
    return tx < x + w && tx + tw > x && ty < y + h && ty + th > y;
  }) ? RECTS.CARD_LEFT : rect;
}

function cardButtons(s, u) {
  const { CARD } = RECTS;
  const abilities = statsOf(u.kind).abilities.map((key, i) => ({
    key, shortcut: i + 1, skill: true, command: `act:${key}`, rect: i ? CARD.SKILL_2 : CARD.SKILL_1,
  }));
  return [...abilities,
    { key: 'basic', shortcut: 'B', command: 'act:basic', rect: CARD.BASIC },
    { key: 'overwatch', shortcut: 'O', command: 'overwatch', rect: CARD.OVERWATCH },
    { key: 'end', shortcut: 'E', command: 'end', rect: CARD.END },
  ].map(button => ({ ...button, enabled: canAim(s) && targets(s, u, button.key).length > 0 }));
}

function drawCard(ctx, s, u) {
  const rect = cardRect(s, u);
  const [x, y] = rect;
  const stats = statsOf(u.kind);
  panel(ctx, rect);
  ctx.save();
  ctx.translate(x, y);
  const armor = stats.armor + (u.status.guard ? TUNING.GUARD_ARMOR : 0);
  glyph(ctx, u.kind, 28, 21, 35);
  label(ctx, stats.name, 51, 10, FONT.ROUND, COLORS.watch, true);
  label(ctx, `${u.hp}/${stats.hp} HP`, 145, 10, FONT.ROUND, COLORS.text, true);
  label(ctx, `${armor} ARM`, 226, 13, FONT.LOG);
  label(ctx, 'AP', 298, 13, FONT.LOG);
  for (let i = 0; i < TUNING.AP; i += 1) {
    box(ctx, [321 + i * 15, 16, 10, 10], i < u.ap ? COLORS.watch : COLORS.ink);
  }
  for (const button of cardButtons(s, u)) {
    const { key, shortcut, skill, enabled, rect } = button;
    const [bx, by, bw] = rect;
    const { name, ap, cd, description } = ACTIONS[key];
    ctx.globalAlpha = enabled ? 1 : 0.48;
    const armed = enabled && s.mode === key;
    box(ctx, rect, armed ? '#35413b' : '#1b292b', armed ? COLORS.watch : edge);
    label(ctx, `${shortcut}  ${name}`, bx + 7, by + (skill ? 4 : 11), skill ? FONT.LOG : FONT.GLYPH, COLORS.text, true);
    if (!skill) continue;
    label(ctx, `${ap} AP`, bx + bw - 34, by + 4, FONT.GLYPH, muted);
    for (let i = 0; i < cd; i += 1) {
      box(ctx, [bx + bw - 9 - i * 8, by + 22, 5, 5], i < u.cd[key] ? COLORS.watch : COLORS.ink);
    }
    ctx.font = `${FONT.GLYPH}px system-ui, sans-serif`;
    wrap(ctx, description, bw - 42).forEach((line, i) => {
      label(ctx, line, bx + 7, by + 20 + i * 13, FONT.GLYPH, muted);
    });
  }
  ctx.restore();
}

function resultLine(s) {
  if (s.phase === 'won') return 'SILT WELL BROKEN';
  return s.units.some(u => u.hp > 0 && statsOf(u.kind).side === 'watch')
    ? 'THE TIDE TAKES THE CAUSEWAY' : 'THE WATCH HAS FALLEN';
}

function drawButton(ctx, rect, title) {
  box(ctx, rect, '#3a3d30', COLORS.watch);
  const [x, y, w, h] = rect;
  ctx.save();
  ctx.textAlign = 'center';
  label(ctx, title, x + w / 2, y + (h - FONT.LABEL) / 2 - 1, FONT.LABEL, COLORS.watch, true);
  ctx.restore();
}

function drawAfterAction(ctx, s) {
  const rect = RECTS.AFTER_ACTION;
  const [x, y] = rect;
  panel(ctx, rect, COLORS.watch);
  label(ctx, resultLine(s), x + 12, y + 11, FONT.LABEL, COLORS.watch, true);
  Object.entries(s.stats).forEach(([name, total], i) => {
    const column = x + 12 + i * 112;
    label(ctx, total, column, y + 38, FONT.HP, COLORS.text, true);
    label(ctx, name.toUpperCase(), column, y + 67, FONT.GLYPH, muted);
  });
  const [bx, by, w, h] = RECTS.CARD.END;
  drawButton(ctx, [x + bx, y + by, w, h], 'R  Restart');
}

function bannerVisible(s) {
  return s.result || (!hidden && s.phase !== 'deploy' && visualTime < bannerUntil);
}

function drawBanner(ctx, s) {
  const rect = RECTS.BANNER;
  const [x, y, w] = rect;
  panel(ctx, rect, COLORS.watch);
  const title = s.result ? resultLine(s) : `ROUND ${s.round} — the tide is rising`;
  ctx.save();
  ctx.textAlign = 'center';
  label(ctx, title, x + w / 2, y + 15, FONT.BANNER, COLORS.watch, true);
  ctx.restore();
}

function drawFooter(ctx, s) {
  const rect = RECTS.FOOTER;
  const [x, y, w] = rect;
  panel(ctx, rect);
  label(ctx, s.phase.toUpperCase(), x + 12, y + 9, FONT.LABEL, COLORS.watch, true);
  if (s.phase === 'deploy') {
    drawButton(ctx, RECTS.START, 'Enter  Start');
  } else if (s.result) {
    label(ctx, 'R  Restart', x + 137, y + 9, FONT.LOG);
  } else {
    const u = actorOf(s);
    if (canAim(s) && u) {
      const actions = [['move', 'M  Move'], ...cardButtons(s, u).filter(button => button.enabled)
        .map(({ key, shortcut }) => [key, `${shortcut}  ${ACTIONS[key].name}`])];
      const keys = actions.filter(([key]) => key !== 'move' || targets(s, u, key).length)
        .map(([, text]) => text);
      if (s.pinned) keys.push('Enter  Confirm');
      label(ctx, keys.join('   ·   '), x + 137, y + 9, FONT.LOG, COLORS.text, false, w - 420);
      label(ctx, 'Esc cancels', x + w - 106, y + 9, FONT.LOG, muted);
    }
    label(ctx, 'Hold Space to clear view', x + w - 295, y + 9, FONT.LOG, muted);
  }
}

export function drawHud(ctx, s, t) {
  visualTime = t;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  drawImpact(ctx, s);
  drawObjective(ctx, s);
  drawForecast(ctx, s, t);
  if (s.phase === 'deploy') drawRoster(ctx, s);
  else {
    drawPreview(ctx, s);
    drawLog(ctx, s);
  }
  drawInitiative(ctx, s);
  const actor = actorOf(s);
  if (s.result) drawAfterAction(ctx, s);
  else if (actor && !hidden && statsOf(actor.kind).side === 'watch') drawCard(ctx, s, actor);
  if (bannerVisible(s)) drawBanner(ctx, s);
  drawFooter(ctx, s);
  ctx.restore();
}

export function hitTest(s, x, y) {
  if (s.phase === 'deploy' && inside(RECTS.START, x, y)) return 'start';
  if (s.result) {
    const [ax, ay] = RECTS.AFTER_ACTION;
    return inside(RECTS.CARD.END, x - ax, y - ay) ? 'restart' : null;
  }
  if (!canAim(s)) return null;
  const chip = initiativeChips(s).find(({ active, rect }) => active && inside(rect, x, y));
  if (chip) return `select:${chip.id}`;
  const actor = actorOf(s);
  if (!actor || hidden) return null;
  const [cx, cy] = cardRect(s, actor);
  return cardButtons(s, actor).find(button =>
    button.enabled && inside(button.rect, x - cx, y - cy))?.command ?? null;
}

export function coversBoard(s, x, y) {
  if (bannerVisible(s) && inside(RECTS.BANNER, x, y)) return true;
  if (s.result) return inside(RECTS.AFTER_ACTION, x, y);
  const actor = actorOf(s);
  return !hidden && actor && statsOf(actor.kind).side === 'watch' && inside(cardRect(s, actor), x, y);
}

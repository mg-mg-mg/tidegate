import { play } from './audio.js';
import * as combat from './combat.js';
import { COLORS, STAGE, TUNING } from './config.js';
import { index } from './grid.js';
import { canAim, drawHud, hideHud, showRound } from './hud.js';
import * as input from './input.js';
import { drawBoard, drawHover } from './render.js';
import { loadShot } from './shots.js';
import { plan } from './silt.js';
import { drawFloats, drawUnits } from './sprites.js';
import * as turn from './turn.js';
import { ACTIONS, statsOf } from './units.js';

const {
  BEAT_MS, DEFAULT_SEED, FLOAT_MS, SHAKE_DAMAGE, SHAKE_MS, SHOT_MS, STEP_MS, VISUAL_STEP_MS,
} = TUNING;

export function start() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const status = document.getElementById('status');
  const params = new URLSearchParams(window.location.search);
  const seedText = params.get('seed') ?? '';
  const seed = /^\d+$/.test(seedText) && Number(seedText) <= 0xffffffff ? Number(seedText) : DEFAULT_SEED;
  const shotText = params.get('shot') ?? '';
  const shot = /^[1-4]$/.test(shotText) ? Number(shotText) : null;
  const s = shot ? loadShot(shot, seed) : turn.newGame(seed);
  window.__tidegate = s;
  window.__frames = 0;
  window.__errors = [];

  const origin = performance.now();
  let t = shot ? SHOT_MS : 0;
  let hovered = null;
  let shakeUntil = 0;
  let timer;
  const actor = () => s.units.find(u => u.id === s.selected);

  function after(ms, u, command) {
    const { phase, round } = s;
    const beat = setTimeout(() => {
      if (timer !== beat || s.result || s.selected !== u.id || actor() !== u ||
          s.phase !== phase || s.round !== round) return;
      timer = undefined;
      dispatch(command);
    }, ms);
    timer = beat;
  }

  function advanceVisual() {
    const next = Math.floor((performance.now() - origin) / VISUAL_STEP_MS) * VISUAL_STEP_MS;
    if (next === t) return;
    for (const float of s.floats) float.age += next - t;
    if (s.floats[0]?.age >= FLOAT_MS) s.floats = s.floats.filter(float => float.age < FLOAT_MS);
    t = next;
  }

  function announce() {
    const u = actor();
    const name = u && statsOf(u.kind).name;
    const message = s.phase === 'deploy' ? 'Deploy. Press Enter to start.' :
      [`Round ${s.round}`, name, s.phase, s.log.at(-1)].filter(Boolean).join('. ');
    if (status.textContent !== message) status.textContent = message;
  }

  function commit(u, action, p) {
    // The engine leaves a prelocked act in resolving until its feedback beat ends.
    if (action !== 'move' && !turn.lock(s, 'resolving')) return;
    if (!combat.resolve(s, u, action, p)) {
      combat.note(s, 'That action is unavailable.');
      return;
    }
    if (s.result) return;
    if (action === 'move') after(STEP_MS, u, 'step');
    else after(BEAT_MS, u, 'resolved');
  }

  function aim(u, command, p) {
    if (!canAim(s) || !u) return;
    if (command === 'cancel' || command === `select:${u.id}`) {
      input.cancel(s);
    } else if (command === 'pin' || command === 'move-to') {
      const action = command === 'move-to' ? 'move' : s.mode;
      const prediction = combat.preview(s, u, action, p);
      if (!prediction) {
        combat.note(s, 'That cell is unavailable.');
      } else if (s.pinned && s.preview?.action === action && index(s.preview.target) === index(p)) {
        commit(u, action, p);
      } else {
        pin(prediction);
      }
    } else if (command === 'confirm' && s.pinned) {
      commit(u, s.preview.action, s.preview.target);
    } else if (command.startsWith('act:')) {
      const action = command.slice(4);
      if (!['move', 'basic', ...statsOf(u.kind).abilities].includes(action)) return;
      const prediction = ACTIONS[action].targets === 'self' && combat.preview(s, u, action, u.p);
      if (prediction) return pin(prediction);
      s.phase = 'player';
      s.mode = action;
      s.pinned = false;
      s.preview = input.hover(s, hovered);
    } else if (command === 'end') {
      turn.finish(s, u);
    } else if (command === 'overwatch' && combat.preview(s, u, 'overwatch', u.p)) {
      commit(u, 'overwatch', u.p);
    }
  }

  function pin(prediction) {
    s.phase = 'confirm';
    s.mode = prediction.action;
    s.pinned = true;
    s.preview = prediction;
  }

  function enemyAim(u) {
    const pending = s.pending;
    const destination = pending?.path.at(-1);
    s.preview = destination ? combat.preview(s, u, 'move', destination) :
      pending?.action ? combat.preview(s, u, pending.action, pending.target) : null;
  }

  function dispatch(command, p) {
    if (shot) return;
    if (command === 'tick') {
      advanceVisual();
      return;
    }
    if (command === 'hover') {
      hovered = p;
      if (s.phase === 'player') s.preview = input.hover(s, p);
      return;
    }
    if (command === 'restart') {
      clearTimeout(timer);
      timer = undefined;
      hovered = null;
      shakeUntil = 0;
      hideHud(false);
      Object.assign(s, turn.newGame(seed));
      announce();
      return;
    }
    if (s.result) return;

    advanceVisual();
    const u = actor();
    const { phase, round } = s;
    const hpBefore = s.units.map(unit => [unit, unit.hp]);
    const floatCount = s.floats.length;
    switch (command) {
      case 'start':
      case 'confirm':
        if (phase === 'deploy') turn.begin(s);
        else if (command === 'confirm') aim(u, command, p);
        break;
      case 'enemy-move': {
        const destination = s.pending.path.at(-1);
        if (destination && combat.resolve(s, u, 'move', destination)) after(STEP_MS, u, 'step');
        else after(BEAT_MS, u, 'enemy-act');
        break;
      }
      case 'step': {
        const from = u.p;
        combat.step(s, u, s.pending.path[0]);
        if (u.p !== from) play('move');
        if (s.result || actor() !== u) break;
        if (s.phase === 'moving') after(STEP_MS, u, 'step');
        else if (s.phase === 'enemy') {
          enemyAim(u);
          after(BEAT_MS, u, 'enemy-act');
        }
        break;
      }
      case 'enemy-act': {
        const { action, target } = s.pending ?? {};
        if (action && combat.preview(s, u, action, target)) commit(u, action, target);
        else after(BEAT_MS, u, 'enemy-finish');
        break;
      }
      case 'enemy-finish':
        turn.finish(s, u, round);
        break;
      case 'resolved':
        if (statsOf(u.kind).side === 'silt') turn.finish(s, u, round);
        else turn.ready(s, u);
        break;
      default:
        aim(u, command, p);
    }

    const next = actor();
    const newActivation = next && (next !== u || s.round !== round);
    if (!s.result && (s.round !== round || (phase === 'deploy' && s.phase !== 'deploy'))) showRound(t);
    if (newActivation) {
      play('turn');
      if (s.phase === 'enemy') {
        s.pending = plan(s, next);
        enemyAim(next);
        after(BEAT_MS, next, 'enemy-move');
      }
    }
    if (s.phase === 'player' && (newActivation || phase === 'moving' || phase === 'resolving')) {
      s.preview = input.hover(s, hovered);
    }

    for (const [unit, hp] of hpBefore) {
      if (unit.hp < hp) {
        unit.flash = t;
        play(unit.hp ? 'hit' : 'kill');
      }
    }
    for (const { text } of s.floats.slice(floatCount)) {
      if (Number(text) >= SHAKE_DAMAGE) shakeUntil = t + SHAKE_MS;
      if (text.startsWith('MISS')) play('miss');
      if (text.startsWith('+')) play('heal');
    }
    if (s.result) play(s.result);
    announce();
  }

  function fit() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const dpr = window.devicePixelRatio;
    const scale = Math.min(width / STAGE.width, height / STAGE.height);
    const left = (width - STAGE.width * scale) / 2;
    const top = (height - STAGE.height * scale) / 2;
    const pixelsWide = Math.round(width * dpr);
    const pixelsHigh = Math.round(height * dpr);
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
    input.setScale(scale, left, top);
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, left * dpr, top * dpr);
  }

  function frame() {
    try {
      if (!shot) dispatch('tick');
      fit();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, STAGE.width, STAGE.height);
      ctx.clip();
      if (t < shakeUntil) {
        const strength = 5 * (shakeUntil - t) / SHAKE_MS;
        ctx.translate(Math.sin(t) * strength, Math.cos(t) * strength);
      }
      drawBoard(ctx, s, t);
      drawHover(ctx, s, t);
      drawUnits(ctx, s, t);
      drawFloats(ctx, s, t);
      ctx.restore();
      drawHud(ctx, s, t);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (window.__errors.at(-1) !== message) window.__errors.push(message);
      canvas.width = canvas.width;
      fit();
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillStyle = COLORS.text;
      ctx.fillText(message.replace(/[\r\n]+/g, ' '), 16, 32, STAGE.width - 32);
      status.textContent = message;
    }
    window.__frames += 1;
    requestAnimationFrame(frame);
  }

  if (!shot) input.bind(canvas, s, dispatch);
  announce();
  requestAnimationFrame(frame);
}

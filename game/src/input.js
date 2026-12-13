import { unlock } from './audio.js';
import { preview } from './combat.js';
import { RECTS, TUNING } from './config.js';
import { index } from './grid.js';
import { canAim, coversBoard, hideHud, hitTest } from './hud.js';
import { ready } from './turn.js';
import { statsOf } from './units.js';

let scale = 1;
let left = 0;
let top = 0;

export function setScale(value, x, y) {
  scale = value;
  left = x;
  top = y;
}

export function hover(s, p) {
  const actor = s.units.find(u => u.id === s.selected);
  return actor && p ? preview(s, actor, s.mode, p) : null;
}

export function cancel(s) {
  const actor = s.units.find(u => u.id === s.selected);
  if (canAim(s) && actor) ready(s, actor);
}

export function bind(canvas, s, dispatch) {
  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return [(event.clientX - rect.left - left) / scale, (event.clientY - rect.top - top) / scale];
  }

  function cell(x, y) {
    const [bx, by] = RECTS.BOARD;
    const p = [Math.floor((x - bx) / TUNING.TILE), Math.floor((y - by) / TUNING.TILE)];
    return index(p) >= 0 && !coversBoard(s, x, y) ? p : null;
  }

  canvas.addEventListener('pointermove', event => dispatch('hover', cell(...point(event))));
  canvas.addEventListener('pointerleave', () => dispatch('hover', null));
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    unlock();
    const [x, y] = point(event);
    const command = hitTest(s, x, y);
    if (command) dispatch(command);
    else {
      const p = cell(x, y);
      if (p) dispatch('pin', p);
    }
  });
  canvas.addEventListener('contextmenu', event => {
    event.preventDefault();
    unlock();
    dispatch('cancel');
  });

  const keys = {
    KeyM: 'act:move', KeyB: 'act:basic', KeyO: 'overwatch', KeyE: 'end',
    Enter: 'confirm', Escape: 'cancel', KeyR: 'restart',
  };
  window.addEventListener('keydown', event => {
    const { code } = event;
    const skill = code === 'Digit1' || code === 'Digit2';
    if (!Object.hasOwn(keys, code) && !skill && code !== 'Space' && !code.startsWith('Arrow')) return;
    event.preventDefault();
    if (event.repeat || event.altKey || event.metaKey || event.ctrlKey) return;
    if (code === 'Space') {
      if (s.phase !== 'deploy' && !s.result) hideHud(true);
      return;
    }
    let command = keys[code];
    if (skill) {
      const actor = s.units.find(u => u.id === s.selected);
      const action = actor && statsOf(actor.kind).abilities[Number(code.at(-1)) - 1];
      if (action) command = `act:${action}`;
    }
    if (!command) return;
    unlock();
    dispatch(command);
  });
  window.addEventListener('keyup', event => {
    if (event.code === 'Space') {
      event.preventDefault();
      hideHud(false);
    }
  });
  window.addEventListener('blur', () => hideHud(false));
}

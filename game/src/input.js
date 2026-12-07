// Keyboard + mouse input. Movement keys are read as a held vector every frame;
// pass, shoot, switch and pause are edge-triggered actions the loop consumes once.
import { FIELD } from './config.js';

export const ACTION_PASS = 1;
export const ACTION_SHOOT_RELEASE = 2;
export const ACTION_SWITCH = 4;
export const ACTION_CONFIRM = 8;
export const ACTION_PAUSE = 16;
export const ACTION_RESTART = 32;
export const ACTION_MUTE = 64;

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyJ: 'pass', KeyZ: 'pass',
  KeyK: 'shoot', KeyX: 'shoot',
  Space: 'switch',
  KeyP: 'pause', Escape: 'pause',
  KeyR: 'restart',
  KeyM: 'mute',
  Enter: 'confirm',
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let shootHeld = false;
  const mouse = { x: FIELD.width / 2, y: FIELD.height / 2, inside: false };

  function press(code) {
    if (code === 'pass') actions |= ACTION_PASS;
    else if (code === 'switch') actions |= ACTION_SWITCH;
    else if (code === 'pause') actions |= ACTION_PAUSE;
    else if (code === 'restart') actions |= ACTION_RESTART;
    else if (code === 'mute') actions |= ACTION_MUTE;
    else if (code === 'confirm') actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', (event) => {
    const code = KEYMAP[event.code];
    if (!code) return;
    if (['up', 'down', 'left', 'right', 'switch'].includes(code)) event.preventDefault();
    if (event.repeat) return;
    held.add(code);
    if (code === 'shoot') shootHeld = true;
    press(code);
  });
  window.addEventListener('keyup', (event) => {
    const code = KEYMAP[event.code];
    if (!code) return;
    held.delete(code);
    if (code === 'shoot' && shootHeld) {
      shootHeld = false;
      actions |= ACTION_SHOOT_RELEASE;
    }
  });
  window.addEventListener('blur', () => { held.clear(); shootHeld = false; });

  function trackMouse(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = FIELD.width / rect.width;
    const scaleY = FIELD.height / rect.height;
    mouse.x = (event.clientX - rect.left) * scaleX;
    mouse.y = (event.clientY - rect.top) * scaleY;
    mouse.inside = true;
  }
  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('mousedown', (event) => {
    trackMouse(event);
    actions |= ACTION_SWITCH;
  });

  return {
    mouse,
    direction() {
      let x = 0;
      let y = 0;
      if (held.has('left')) x -= 1;
      if (held.has('right')) x += 1;
      if (held.has('up')) y -= 1;
      if (held.has('down')) y += 1;
      if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      return { x, y };
    },
    sprinting() { return held.has('sprint'); },
    shootHeld() { return shootHeld; },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

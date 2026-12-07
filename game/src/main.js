// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, paused
// and full-time.
//
// ?seed=N fixes the kick-off and the crowd. ?shot=start|play|goal|end (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_SAVE } from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART,
  ACTION_SHOOT_RELEASE, ACTION_SWITCH, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { muted: audio.muted, best: scene.best });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Debug hook for automated playtests: read the match, force a goal, set the clock.
  window.__soccer = {
    get screen() { return screen; },
    get state() { return world.state; },
    get muted() { return audio.muted; },
    goal(team) {
      const s = world.state;
      s.ball.x = team === 0 ? 1220 : 60;
      s.ball.y = 424;
      s.ball.vx = team === 0 ? 700 : -700;
      s.ball.vy = 0;
    },
    setClock(seconds) { world.state.clock = seconds; },
  };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.startHum();
    announce('Playing. Amber Foxes against Teal Herons. Two minutes on the clock.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.stopHum();
    audio.whistle(true);
    const s = world.state;
    const result = `Foxes ${s.score[0]} – ${s.score[1]} Herons`;
    if (!best || result !== best) {
      best = result;
      saveBest(best);
    }
    announce(`Full time. ${result}. Press R to play again.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.toggleMute();
      announce(audio.muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_OVER) startGame();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_PLAY)) startGame();
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_SWITCH && screen === SCREEN_TITLE) startGame();
    else if (actions & ACTION_SWITCH && screen === SCREEN_OVER) startGame();
    return actions;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, {
        x: 0, y: 0, sprint: false, pass: false,
        shootHeld: false, shootRelease: false, switch: false, aimX: null, aimY: null,
      });
      return;
    }
    const dir = input.direction();
    const events = world.step(STEP, {
      x: dir.x, y: dir.y,
      sprint: input.sprinting(),
      pass: Boolean(actions & ACTION_PASS),
      shootHeld: input.shootHeld(),
      shootRelease: Boolean(actions & ACTION_SHOOT_RELEASE),
      switch: Boolean(actions & ACTION_SWITCH),
      aimX: input.mouse.inside ? input.mouse.x : null,
      aimY: input.mouse.inside ? input.mouse.y : null,
    });
    if (events & EVENT_KICK) audio.kick(world.state.shootCharge + 0.3);
    if (events & EVENT_SAVE) audio.kick(0.6);
    if (events & EVENT_GOAL) {
      audio.goalCheer();
      announce(`Goal! ${world.state.score[0]} – ${world.state.score[1]}.`);
    }
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      // Edge actions (pass, shoot release, switch) are spent on the first step
      // only, so one key press never fires twice in a slow frame.
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, { muted: audio.muted, best });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Lantern Cup. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

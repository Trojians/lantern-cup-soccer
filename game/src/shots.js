// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real
// rules forward from a fresh world, steered by a simple autopilot (chase the ball,
// pass to a team-mate, shoot when in range), so the frame is what a short game
// really looks like and the same seed always gives the same frame. The goal scene
// stages a real goal: the ball is struck into the net by the rules, then the
// celebration is caught mid-cheer.
import { FIELD, MATCH_SECONDS, PITCH, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 22;
const SAMPLE = STEP;

/** Steer the controlled player: chase the ball, dribble at goal, pass only under
 * pressure (with a cooldown, so the pass count stays a match that happened),
 * shoot when in range. */
let lastPassAt = -10;
function autopilot(world) {
  const s = world.state;
  const me = s.players[s.controlled];
  const ball = s.ball;
  const dx = ball.x - me.x;
  const dy = ball.y - me.y;
  const d = Math.hypot(dx, dy);
  const ctrl = {
    x: 0, y: 0, sprint: false,
    pass: false, shootHeld: false, shootRelease: false,
    switch: false, aimX: null, aimY: null,
  };
  const goalX = PITCH.x + PITCH.width;
  const goalY = PITCH.y + PITCH.height / 2;
  const gd = Math.hypot(goalX - me.x, goalY - me.y);
  const haveBall = d < 30 && Math.hypot(ball.vx, ball.vy) < 400;
  if (haveBall && gd < 420) {
    ctrl.shootHeld = true;
    ctrl.aimY = goalY + (me.y > goalY ? -30 : 30);
    // Release on its own step: held + released in one frame would take the
    // charge branch and never strike.
    if (s.shootCharge > 0.85) { ctrl.shootHeld = false; ctrl.shootRelease = true; }
    return ctrl;
  }
  if (haveBall) {
    // Dribble at the goal; pass only when an opponent closes in.
    const gx = goalX - me.x;
    const gy = goalY - me.y;
    const gl = Math.hypot(gx, gy) || 1;
    ctrl.x = gx / gl;
    ctrl.y = gy / gl;
    ctrl.sprint = gd > 260;
    let nearestFoe = Infinity;
    for (const p of s.players) {
      if (p.team !== 0) nearestFoe = Math.min(nearestFoe, Math.hypot(p.x - me.x, p.y - me.y));
    }
    if (nearestFoe < 70 && s.time - lastPassAt > 1.5) {
      ctrl.pass = true;
      lastPassAt = s.time;
    }
    return ctrl;
  }
  if (d > 24) {
    ctrl.x = dx / d;
    ctrl.y = dy / d;
    ctrl.sprint = d > 220;
  }
  return ctrl;
}

function runFor(world, seconds, drive) {
  const steps = Math.floor(seconds / STEP);
  let events = 0;
  for (let i = 0; i < steps; i += 1) {
    events = world.stepOnce(drive ? autopilot(world) : {
      x: 0, y: 0, sprint: false, pass: false,
      shootHeld: false, shootRelease: false, switch: false, aimX: null, aimY: null,
    });
    if (events & 2) break;
  }
  return events;
}

export function stageShot(name, world) {
  world.reset();
  if (name === 'goal') {
    // Play until someone scores, then freeze one second into the celebration.
    let scored = false;
    for (let i = 0; i < 110 / STEP && !scored; i += 1) {
      const events = world.stepOnce(autopilot(world));
      if (events & 1) scored = true;
    }
    if (!scored) {
      // Fallback: put the ball on the goal line and let the rules score it,
      // with the away keeper pulled away so nothing can stop the shot.
      const s = world.state;
      s.players[5].x = PITCH.x + PITCH.width - 20;
      s.players[5].y = PITCH.y + 90;
      s.ball.x = PITCH.x + PITCH.width - 30;
      s.ball.y = PITCH.y + PITCH.height / 2 + 60;
      s.ball.vx = 900;
      s.ball.vy = 0;
      for (let i = 0; i < 2 / STEP; i += 1) {
        if (world.stepOnce(autopilot(world)) & 1) break;
      }
    }
    // Let the celebration run a beat so the banner and the jumping crowd show.
    for (let i = 0; i < 0.9 / STEP; i += 1) {
      world.stepOnce({
        x: 0, y: 0, sprint: false, pass: false,
        shootHeld: false, shootRelease: false, switch: false, aimX: null, aimY: null,
      });
    }
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'play') {
    runFor(world, PLAY_SECONDS, true);
    return { screen: SCREEN_PLAY, best: '' };
  }
  if (name === 'end') {
    // Play a real stretch first so the stats are a match that happened, and
    // keep going until at least one shot is on the scoresheet — a 1–0 win
    // with "Shots 0 – 0" would read as a bug. Then play out to the whistle.
    let waited = 0;
    while (world.state.stats.shots[0] + world.state.stats.shots[1] === 0 && waited < 100) {
      runFor(world, 5, true);
      waited += 5;
    }
    world.state.clock = 3;
    runFor(world, 6, true);
    if (world.state.clock > 0) world.state.clock = 0;
    return { screen: SCREEN_OVER, best: '' };
  }
  runFor(world, START_SECONDS, false);
  return { screen: SCREEN_TITLE, best: '' };
}

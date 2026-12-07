// The match itself: ball physics (friction, posts, goals), player movement,
// stamina, passing and shooting, and the AI — teammates finding space, opponents
// pressing and tracking back, goalkeepers holding their line and diving at shots.
// No fouls, no offside: the game is meant to flow.
import {
  BALL, CELEBRATION_SECONDS, FIELD, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS,
} from './config.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
export const EVENT_SAVE = 8;

const ROLES = ['GK', 'DF', 'DF', 'MF', 'FW'];
const NUMBERS = [1, 4, 3, 8, 9];

/** Base spots as fractions of the pitch, for a team attacking to the right. */
const SPOTS = [
  { x: 0.04, y: 0.50 },
  { x: 0.26, y: 0.30 },
  { x: 0.26, y: 0.70 },
  { x: 0.45, y: 0.50 },
  { x: 0.62, y: 0.50 },
];

function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export function createWorld(random) {
  const state = {
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, trail: [] },
    score: [0, 0],
    clock: MATCH_SECONDS,
    celebration: null,
    crowd: 0,
    kickoffTeam: 0,
    controlled: 4,
    switchCooldown: 0,
    shootCharge: 0,
    lastCarrier: null,
    lastTackleAt: -10,
    stats: { shots: [0, 0], passes: [0, 0], saves: [0, 0] },
    time: 0,
  };

  function spot(team, index, attackRight) {
    const s = SPOTS[index];
    const fx = attackRight ? s.x : 1 - s.x;
    return {
      x: PITCH.x + fx * PITCH.width,
      y: PITCH.y + s.y * PITCH.height,
    };
  }

  function placePlayers(kickoffTeam) {
    state.players = [];
    for (let team = 0; team < 2; team += 1) {
      const attackRight = TEAMS[team].attack === 1;
      for (let i = 0; i < 5; i += 1) {
        const p = spot(team, i, attackRight);
        state.players.push({
          team, index: i, role: ROLES[i], number: NUMBERS[i],
          x: p.x, y: p.y, vx: 0, vy: 0,
          homeX: p.x, homeY: p.y,
          faceX: attackRight ? 1 : -1, faceY: 0,
          stamina: PLAYER.staminaMax, exhausted: false,
          diveT: 0, celebrateT: 0, lastTackle: -10,
        });
      }
    }
    // The kick-off forward stands on the ball.
    const fw = state.players[kickoffTeam * 5 + 4];
    fw.x = FIELD.width / 2 + (TEAMS[kickoffTeam].attack === 1 ? -24 : 24);
    fw.y = PITCH.y + PITCH.height / 2;
    state.ball.x = FIELD.width / 2;
    state.ball.y = PITCH.y + PITCH.height / 2;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.trail = [];
  }

  function reset() {
    state.score = [0, 0];
    state.clock = MATCH_SECONDS;
    state.celebration = null;
    state.crowd = 0;
    state.kickoffTeam = 0;
    state.controlled = 4;
    state.switchCooldown = 0;
    state.shootCharge = 0;
    state.lastCarrier = null;
    state.stats = { shots: [0, 0], passes: [0, 0], saves: [0, 0] };
    state.time = 0;
    placePlayers(0);
  }

  function nearestTo(team, x, y, skip) {
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      if (p.team !== team || p === skip) continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function ballSpeed() { return Math.hypot(state.ball.vx, state.ball.vy); }

  function carrier() {
    if (ballSpeed() > 320) { state.lastCarrier = null; return null; }
    // Stickiness: the carrier keeps the ball while they stay close to it, even
    // if a team-mate edges a step nearer — without this, possession flickers
    // between crowded players and a shot can vanish on release.
    const prev = state.lastCarrier;
    if (prev && dist(prev.x, prev.y, state.ball.x, state.ball.y) < 30) return prev;
    let best = null;
    let bestD = Infinity;
    for (const p of state.players) {
      const d = dist(p.x, p.y, state.ball.x, state.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    state.lastCarrier = bestD < BALL.dribbleRange + 6 ? best : null;
    return state.lastCarrier;
  }

  function movePlayer(p, tx, ty, speed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) { p.vx *= 0.8; p.vy *= 0.8; return; }
    const want = Math.min(speed, d * 6);
    p.vx += (dx / d) * PLAYER.accel * dt;
    p.vy += (dy / d) * PLAYER.accel * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > want) { p.vx = (p.vx / sp) * want; p.vy = (p.vy / sp) * want; }
    if (sp > 20) { p.faceX = p.vx / sp; p.faceY = p.vy / sp; }
  }

  function passBall(from, aimX, aimY) {
    const mates = state.players.filter((p) => p.team === from.team && p !== from);
    let target = mates[0];
    let bestScore = -Infinity;
    for (const m of mates) {
      const forward = (m.x - from.x) * TEAMS[from.team].attack;
      const openness = 60 - Math.min(60, dist(m.x, m.y, state.ball.x, state.ball.y) * 0.1);
      const mousePull = aimX !== null
        ? -dist(m.x, m.y, aimX, aimY) * 0.35 : 0;
      const s = forward * 0.9 + openness + mousePull;
      if (s > bestScore) { bestScore = s; target = m; }
    }
    const leadX = target.x + target.vx * 0.35;
    const leadY = target.y + target.vy * 0.35;
    const d = Math.max(1, dist(state.ball.x, state.ball.y, leadX, leadY));
    state.ball.vx = ((leadX - state.ball.x) / d) * BALL.passSpeed;
    state.ball.vy = ((leadY - state.ball.y) / d) * BALL.passSpeed;
    state.stats.passes[from.team] += 1;
    return EVENT_KICK;
  }

  function shootBall(from, charge, aimY) {
    const dir = TEAMS[from.team].attack;
    const goalX = dir === 1
      ? PITCH.x + PITCH.width : PITCH.x;
    const cy = PITCH.y + PITCH.height / 2;
    const targetY = clamp(aimY ?? cy, cy - PITCH.goalHalf + 12, cy + PITCH.goalHalf - 12);
    const d = Math.max(1, dist(state.ball.x, state.ball.y, goalX, targetY));
    const speed = BALL.shootMin + charge * (BALL.shootMax - BALL.shootMin);
    state.ball.vx = ((goalX - state.ball.x) / d) * speed;
    state.ball.vy = ((targetY - state.ball.y) / d) * speed;
    state.stats.shots[from.team] += 1;
    return EVENT_KICK;
  }

  function step(dt, ctrl) {
    let events = EVENT_NONE;
    state.time += dt;
    state.crowd = Math.max(0, state.crowd - dt * 0.25);
    state.switchCooldown = Math.max(0, state.switchCooldown - dt);

    if (state.celebration) {
      state.celebration.t -= dt;
      state.crowd = 1;
      for (const p of state.players) {
        if (p.team === state.celebration.team) p.celebrateT = 0.5;
        p.celebrateT = Math.max(0, p.celebrateT - dt);
      }
      if (state.celebration.t <= 0) {
        const conceder = 1 - state.celebration.team;
        state.celebration = null;
        state.kickoffTeam = conceder;
        placePlayers(conceder);
      }
      return events;
    }

    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      return EVENT_OVER;
    }

    const ball = state.ball;
    const hold = carrier();
    const controlled = state.players[state.controlled];

    // When a home team-mate takes the ball, control passes to the carrier —
    // that is how a pass hands you the receiver, and only the carrier can
    // pass or shoot.
    if (hold && hold.team === 0 && state.switchCooldown <= 0) {
      state.controlled = state.players.indexOf(hold);
    }
    // Auto-switch to the home player nearest the ball when the other side has it
    // or it is loose, unless the player just switched by hand.
    if (state.switchCooldown <= 0 && (!hold || hold.team !== 0)) {
      const near = nearestTo(0, ball.x, ball.y);
      if (near && near !== controlled) state.controlled = state.players.indexOf(near);
    }
    if (ctrl.switch) {
      const ordered = state.players
        .filter((p) => p.team === 0)
        .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
      const cur = state.players[state.controlled];
      const next = ordered[(ordered.indexOf(cur) + 1) % ordered.length];
      state.controlled = state.players.indexOf(next);
      state.switchCooldown = 1.2;
    }

    const me = state.players[state.controlled];

    // Shooting: hold to charge, release to strike. The ball counts as playable
    // while it is at the controlled player's feet, even if possession flickered
    // for a step — otherwise a tackle landing mid-charge would swallow the shot.
    const nearBall = dist(me.x, me.y, ball.x, ball.y) < 42 && ballSpeed() < 400;
    const canPlay = hold === me || (state.shootCharge > 0 && nearBall) || nearBall;
    if (ctrl.shootHeld && canPlay) {
      state.shootCharge = Math.min(1, state.shootCharge + dt / 0.9);
    } else if (ctrl.shootRelease && canPlay && state.shootCharge > 0) {
      events |= shootBall(me, Math.max(0.25, state.shootCharge), ctrl.aimY);
      state.shootCharge = 0;
    } else if (!ctrl.shootHeld || !canPlay) {
      state.shootCharge = 0;
    }
    if (ctrl.pass && canPlay) {
      events |= passBall(me, ctrl.aimX, ctrl.aimY);
    }

    // Move every player.
    for (const p of state.players) {
      const isMe = p === me;
      const isGk = p.role === 'GK';
      let tx;
      let ty;
      let speed = PLAYER.walkSpeed;
      if (isMe) {
        const sprint = ctrl.sprint && !p.exhausted && (ctrl.x !== 0 || ctrl.y !== 0);
        if (sprint) {
          speed = PLAYER.sprintSpeed;
          p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
          if (p.stamina <= PLAYER.exhaustedAt) p.exhausted = true;
        } else {
          p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
          if (p.stamina >= PLAYER.recoverAt) p.exhausted = false;
        }
        if (p.exhausted) speed *= 0.55;
        tx = p.x + ctrl.x * 60;
        ty = p.y + ctrl.y * 60;
      } else if (isGk) {
        const goalX = p.team === 0
          ? PITCH.x + 18 : PITCH.x + PITCH.width - 18;
        const cy = PITCH.y + PITCH.height / 2;
        tx = goalX;
        ty = clamp(ball.y, cy - PITCH.goalHalf - 30, cy + PITCH.goalHalf + 30);
        const towardMe = (ball.vx * (p.team === 0 ? 1 : -1)) > 260;
        const nearGoal = dist(ball.x, ball.y, goalX, cy) < 300;
        const slowInBox = ballSpeed() < 350 && dist(ball.x, ball.y, goalX, cy) < 230;
        if (slowInBox && hold && hold.team !== p.team) {
          // A carrier walking the ball in gets challenged, not waved through.
          tx = ball.x; ty = ball.y; speed = 320;
        }
        if (towardMe && nearGoal && p.diveT <= 0) {
          p.diveT = 0.45;
          events |= 0;
        }
        if (p.diveT > 0) {
          p.diveT -= dt;
          tx = ball.x;
          ty = ball.y;
          speed = 540;
        }
      } else if (hold && hold.team === p.team && p !== hold) {
        // Teammates make runs: push up-field and spread wide of the ball.
        const dir = TEAMS[p.team].attack;
        const lane = p.index % 2 === 0 ? -1 : 1;
        tx = clamp(ball.x + dir * (140 + p.index * 45), PITCH.x + 40, PITCH.x + PITCH.width - 40);
        ty = clamp(ball.y + lane * 130, PITCH.y + 50, PITCH.y + PITCH.height - 50);
        speed = PLAYER.walkSpeed * 0.9;
      } else if (hold && hold.team !== p.team) {
        // Opponents press the carrier, the rest track back goal-side.
        const pressers = state.players
          .filter((q) => q.team === p.team && q.role !== 'GK')
          .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
        if (pressers[0] === p || pressers[1] === p) {
          tx = ball.x; ty = ball.y; speed = PLAYER.walkSpeed * 1.02;
        } else {
          const dir = TEAMS[p.team].attack;
          tx = clamp(ball.x - dir * (120 + p.index * 30), PITCH.x + 40, PITCH.x + PITCH.width - 40);
          ty = p.homeY + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.35;
          speed = PLAYER.walkSpeed * 0.85;
        }
      } else {
        // Loose ball: the nearest two of each side chase it, the rest hold shape.
        const chasers = state.players
          .filter((q) => q.team === p.team && q.role !== 'GK')
          .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
        if (chasers[0] === p) { tx = ball.x; ty = ball.y; speed = PLAYER.walkSpeed; }
        else {
          tx = p.homeX + (ball.x - (PITCH.x + PITCH.width / 2)) * 0.25;
          ty = p.homeY + (ball.y - (PITCH.y + PITCH.height / 2)) * 0.25;
          speed = PLAYER.walkSpeed * 0.8;
        }
      }
      movePlayer(p, tx, ty, speed, dt);
      p.x = clamp(p.x + p.vx * dt, PITCH.x - 30, PITCH.x + PITCH.width + 30);
      p.y = clamp(p.y + p.vy * dt, PITCH.y - 20, PITCH.y + PITCH.height + 20);
      if (!isMe) p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * 0.5 * dt);
    }

    // Players keep a little personal space.
    for (let i = 0; i < state.players.length; i += 1) {
      for (let j = i + 1; j < state.players.length; j += 1) {
        const a = state.players[i];
        const b = state.players[j];
        const d = dist(a.x, a.y, b.x, b.y);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = (b.x - a.x) / d;
          const ny = (b.y - a.y) / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
      }
    }

    // Dribbling: a slow ball at a carrier's feet travels with them.
    const holder = carrier();
    if (holder) {
      const sp = Math.hypot(holder.vx, holder.vy);
      const fx = sp > 20 ? holder.vx / sp : holder.faceX;
      const fy = sp > 20 ? holder.vy / sp : holder.faceY;
      ball.x = holder.x + fx * (PLAYER.radius + 6);
      ball.y = holder.y + fy * (PLAYER.radius + 6);
      ball.vx = holder.vx;
      ball.vy = holder.vy;
    }

    // A tackle: an opponent closing right onto the carrier knocks the ball
    // loose, so pressing matters and nobody can walk the ball into the net.
    if (holder) {
      for (const q of state.players) {
        if (q.team === holder.team) continue;
        if (dist(q.x, q.y, ball.x, ball.y) < 15
          && state.time - q.lastTackle > 0.8
          && state.time - state.lastTackleAt > 0.6) {
          q.lastTackle = state.time;
          state.lastTackleAt = state.time;
          const a = Math.atan2(ball.y - q.y, ball.x - q.x) + (random.next() - 0.5) * 1.2;
          ball.vx = Math.cos(a) * 300;
          ball.vy = Math.sin(a) * 300;
          ball.x = holder.x + Math.cos(a) * (PLAYER.radius + 10);
          ball.y = holder.y + Math.sin(a) * (PLAYER.radius + 10);
          state.lastCarrier = null;
          events |= EVENT_KICK;
          break;
        }
      }
    }
    if (!holder) {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      const damp = Math.max(0, 1 - 1.5 * dt);
      ball.vx *= damp;
      ball.vy *= damp;
      if (ballSpeed() > BALL.maxSpeed) {
        const s = BALL.maxSpeed / ballSpeed();
        ball.vx *= s; ball.vy *= s;
      }
    }

    // Goalkeeper save: a diving keeper meeting a fast ball knocks it away.
    for (const p of state.players) {
      if (p.role !== 'GK') continue;
      if (dist(p.x, p.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 4 && ballSpeed() > 300) {
        const dir = p.team === 0 ? 1 : -1;
        ball.vx = dir * 420 + (random.next() - 0.5) * 160;
        ball.vy = (random.next() - 0.5) * 520;
        state.stats.saves[p.team] += 1;
        events |= EVENT_SAVE;
      }
    }

    // Posts: two small circles at each mouth corner.
    const cy = PITCH.y + PITCH.height / 2;
    for (const gx of [PITCH.x, PITCH.x + PITCH.width]) {
      for (const py of [cy - PITCH.goalHalf, cy + PITCH.goalHalf]) {
        const d = dist(ball.x, ball.y, gx, py);
        if (d < BALL.radius + 4 && d > 0.01) {
          const nx = (ball.x - gx) / d;
          const ny = (ball.y - py) / d;
          const dot = ball.vx * nx + ball.vy * ny;
          if (dot < 0) {
            ball.vx -= 2 * dot * nx;
            ball.vy -= 2 * dot * ny;
          }
          ball.x = gx + nx * (BALL.radius + 4);
          ball.y = py + ny * (BALL.radius + 4);
        }
      }
    }

    // Goals and bounces off the pitch edges.
    if (ball.x < PITCH.x - 4 && Math.abs(ball.y - cy) < PITCH.goalHalf - 2) {
      return goalScored(1, events);
    }
    if (ball.x > PITCH.x + PITCH.width + 4 && Math.abs(ball.y - cy) < PITCH.goalHalf - 2) {
      return goalScored(0, events);
    }
    if (ball.x < PITCH.x + BALL.radius && Math.abs(ball.y - cy) >= PITCH.goalHalf) {
      ball.x = PITCH.x + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.55;
    }
    if (ball.x > PITCH.x + PITCH.width - BALL.radius && Math.abs(ball.y - cy) >= PITCH.goalHalf) {
      ball.x = PITCH.x + PITCH.width - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.55;
    }
    if (ball.y < PITCH.y + BALL.radius) {
      ball.y = PITCH.y + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.55;
    }
    if (ball.y > PITCH.y + PITCH.height - BALL.radius) {
      ball.y = PITCH.y + PITCH.height - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.55;
    }
    // A ball that slips behind a goal line outside the mouth is dead: put it back.
    if (ball.x < PITCH.x - 30 || ball.x > PITCH.x + PITCH.width + 30) {
      ball.x = clamp(ball.x, PITCH.x + 60, PITCH.x + PITCH.width - 60);
      ball.vx = 0; ball.vy = 0;
    }

    // Trail for the fast-ball smear.
    ball.trail.unshift({ x: ball.x, y: ball.y });
    if (ball.trail.length > 7) ball.trail.pop();

    return events;
  }

  function goalScored(team, events) {
    state.score[team] += 1;
    state.celebration = { team, t: CELEBRATION_SECONDS };
    state.crowd = 1;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.shootCharge = 0;
    return events | EVENT_GOAL;
  }

  reset();

  return {
    state,
    reset,
    step,
    /** One fixed step, for staged screenshots. */
    stepOnce(ctrl) { return step(STEP, ctrl); },
  };
}

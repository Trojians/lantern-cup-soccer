// Everything on screen: the striped night pitch with its markings and netted
// goals, the stands full of dots that jump when a goal goes in, the numbered
// players and the fast ball with its smear, the scoreboard HUD, and the four
// screens (title, play, paused, full-time).
import { BALL, FIELD, HUD, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const crowd = [];
  {
    const rnd = createRandom(20261207);
    for (let i = 0; i < 420; i += 1) {
      const top = i % 2 === 0;
      crowd.push({
        x: 40 + rnd.next() * (FIELD.width - 80),
        y: top ? 70 + rnd.next() * 34 : 744 + rnd.next() * 46,
        r: 2.4 + rnd.next() * 2.2,
        hue: rnd.pick(['#f5b942', '#e2574c', '#4fc3f7', '#f5f1e6', '#7ddb8a', '#c9a0e8']),
        phase: rnd.next() * Math.PI * 2,
      });
    }
  }

  function fit() {
    const scale = Math.min(
      canvas.clientWidth / FIELD.width,
      canvas.clientHeight / FIELD.height,
    ) || 1;
    canvas.width = FIELD.width;
    canvas.height = FIELD.height;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawStands(state) {
    ctx.fillStyle = PALETTE.night;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Floodlight glow at the corners.
    const glow = ctx.createRadialGradient(60, 60, 10, 60, 60, 260);
    glow.addColorStop(0, 'rgba(245, 185, 66, 0.28)');
    glow.addColorStop(1, 'rgba(245, 185, 66, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 340, 340);
    const glow2 = ctx.createRadialGradient(FIELD.width - 60, 60, 10, FIELD.width - 60, 60, 260);
    glow2.addColorStop(0, 'rgba(245, 185, 66, 0.28)');
    glow2.addColorStop(1, 'rgba(245, 185, 66, 0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(FIELD.width - 340, 0, 340, 340);

    for (const dot of crowd) {
      const jump = state.crowd > 0 ? Math.abs(Math.sin(state.time * 9 + dot.phase)) * 9 * state.crowd : 0;
      ctx.fillStyle = dot.hue;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y - jump, dot.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = PALETTE.standRoof;
    ctx.fillRect(0, 64, FIELD.width, 4);
    ctx.fillRect(0, 738, FIELD.width, 4);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LANTERN CUP  ·  EVENING LEAGUE', 24, 60);
    ctx.textAlign = 'right';
    ctx.fillText('AMBER FOXES  vs  TEAL HERONS', FIELD.width - 24, 60);
  }

  function drawPitch() {
    const { x, y, width: w, height: h } = PITCH;
    // Mowing stripes.
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(x + (i * w) / 12, y, w / 12 + 1, h);
    }
    // A worn centre patch where the game lives.
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, 260, 150, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, w, h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, PITCH.centreR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.line;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 5, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, penalty spots, corner arcs.
    const cy = y + h / 2;
    for (const side of [0, 1]) {
      const bx = side === 0 ? x : x + w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(
        side === 0 ? x : x + w - PITCH.boxDepth,
        cy - PITCH.boxHalf, PITCH.boxDepth, PITCH.boxHalf * 2,
      );
      ctx.strokeRect(
        side === 0 ? x : x + w - PITCH.sixDepth,
        cy - PITCH.sixHalf, PITCH.sixDepth, PITCH.sixHalf * 2,
      );
      ctx.beginPath();
      ctx.arc(bx + dir * (PITCH.boxDepth - 42), cy, 5, 0, Math.PI * 2);
      ctx.fill();
      for (const cornerY of [y, y + h]) {
        ctx.beginPath();
        ctx.arc(bx, cornerY, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    drawGoal(0);
    drawGoal(1);
  }

  function drawGoal(side) {
    const { x, y, width, height: h, goalDepth, goalHalf } = PITCH;
    const cy = y + h / 2;
    const gx = side === 0 ? x : x + width;
    const ox = side === 0 ? gx - goalDepth : gx;
    // Net.
    ctx.fillStyle = 'rgba(245, 251, 242, 0.10)';
    ctx.fillRect(ox, cy - goalHalf, goalDepth, goalHalf * 2);
    ctx.strokeStyle = 'rgba(245, 251, 242, 0.55)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(ox + (goalDepth * i) / 4, cy - goalHalf);
      ctx.lineTo(ox + (goalDepth * i) / 4, cy + goalHalf);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i += 1) {
      ctx.beginPath();
      ctx.moveTo(ox, cy - goalHalf + (goalHalf * 2 * i) / 6);
      ctx.lineTo(ox + goalDepth, cy - goalHalf + (goalHalf * 2 * i) / 6);
      ctx.stroke();
    }
    // Frame.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(ox, cy - goalHalf, goalDepth, goalHalf * 2);
  }

  function drawPlayers(state, screen) {
    for (const p of state.players) {
      const team = TEAMS[p.team];
      const bounce = p.celebrateT > 0 ? Math.abs(Math.sin(p.celebrateT * 14)) * 7 : 0;
      const px = p.x;
      const py = p.y - bounce;
      // Shadow.
      ctx.fillStyle = PALETTE.shadow;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + PLAYER.radius - 2, PLAYER.radius, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Controlled-player ring.
      if (screen === SCREEN_PLAY && state.players[state.controlled] === p) {
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(px, py, PLAYER.radius + 7 + Math.sin(state.time * 5) * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Body.
      ctx.fillStyle = p.role === 'GK' ? team.dark : team.colour;
      ctx.beginPath();
      ctx.arc(px, py, PLAYER.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Facing tick.
      ctx.strokeStyle = team.trim;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + p.faceX * (PLAYER.radius + 5), py + p.faceY * (PLAYER.radius + 5));
      ctx.stroke();
      // Number.
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.number), px, py + 0.5);
      // Stamina bar under the controlled player.
      if (screen === SCREEN_PLAY && state.players[state.controlled] === p) {
        const bw = 44;
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        roundRect(px - bw / 2, py + PLAYER.radius + 7, bw, 6, 3);
        ctx.fill();
        ctx.fillStyle = p.exhausted ? '#e2574c' : p.stamina < 35 ? PALETTE.gold : '#7ddb8a';
        roundRect(px - bw / 2 + 1, py + PLAYER.radius + 8, (bw - 2) * (p.stamina / 100), 4, 2);
        ctx.fill();
      }
    }
    ctx.textBaseline = 'alphabetic';
  }

  function drawBall(state) {
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    // Motion smear on fast shots.
    if (speed > 380) {
      for (let i = 0; i < ball.trail.length; i += 1) {
        const t = ball.trail[i];
        ctx.fillStyle = `rgba(255,255,255,${0.20 - i * 0.025})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, BALL.radius - i, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + BALL.radius - 1, BALL.radius, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a3f47';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = PALETTE.ballSpot;
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - 2, 2.6, 0, Math.PI * 2);
    ctx.arc(ball.x + 3.5, ball.y + 2.5, 2, 0, Math.PI * 2);
    ctx.arc(ball.x + 1, ball.y - 4.5, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHUD(state, info) {
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, 0, FIELD.width, HUD.height);
    ctx.fillStyle = PALETTE.hudEdge;
    ctx.fillRect(0, HUD.height - 3, FIELD.width, 3);
    const cx = FIELD.width / 2;
    // Team chips.
    for (const side of [0, 1]) {
      const team = TEAMS[side];
      const left = side === 0;
      const chipX = left ? 24 : FIELD.width - 24;
      ctx.textAlign = left ? 'left' : 'right';
      ctx.fillStyle = team.colour;
      ctx.beginPath();
      ctx.arc(left ? chipX + 12 : chipX - 12, 26, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = '700 19px system-ui, sans-serif';
      ctx.fillText(team.name, left ? chipX + 30 : chipX - 30, 32);
      ctx.font = '700 30px system-ui, sans-serif';
      ctx.fillText(String(state.score[side]), left ? cx - 92 : cx + 92, 38);
      ctx.textAlign = left ? 'left' : 'right';
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(left ? 'HOME' : 'AWAY', left ? chipX + 30 : chipX - 30, 52);
    }
    // Clock.
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillText(fmtClock(state.clock), cx, 38);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.fillText(state.clock > 0 ? '2ND HALF · LANTERN CUP' : 'FULL TIME', cx, 54);
    // Mute state lives in the bottom-right corner, clear of the team names.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText(info.muted ? 'MUTED (M)' : 'SOUND ON (M)', FIELD.width - 24, 792);
    // Shot power while charging.
    if (state.shootCharge > 0) {
      const bw = 220;
      const bx = cx - bw / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      roundRect(bx, HUD.height + 8, bw, 12, 6);
      ctx.fill();
      ctx.fillStyle = state.shootCharge > 0.7 ? '#e2574c' : PALETTE.gold;
      roundRect(bx + 2, HUD.height + 10, (bw - 4) * state.shootCharge, 8, 4);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SHOT POWER — RELEASE TO SHOOT', cx, HUD.height + 34);
    }
  }

  function drawBanner(state) {
    if (!state.celebration) return;
    const team = TEAMS[state.celebration.team];
    const pulse = 1 + Math.sin(state.time * 10) * 0.03;
    ctx.save();
    ctx.translate(FIELD.width / 2, 300);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(13, 27, 46, 0.88)';
    roundRect(-260, -52, 520, 104, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.banner;
    ctx.lineWidth = 3;
    roundRect(-260, -52, 520, 104, 16);
    ctx.stroke();
    ctx.fillStyle = PALETTE.banner;
    ctx.font = '800 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GOAL!', 0, -2);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText(`${team.name}  ${state.score[0]} – ${state.score[1]}`, 0, 32);
    ctx.restore();
  }

  function dim() {
    ctx.fillStyle = 'rgba(8, 16, 30, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(13, 27, 46, 0.92)';
    roundRect(x, y, w, h, 18);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudEdge;
    ctx.lineWidth = 2;
    roundRect(x, y, w, h, 18);
    ctx.stroke();
  }

  function drawTitle(state, info) {
    dim();
    panel(290, 150, 700, 470);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillText('LANTERN CUP', 640, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 21px system-ui, sans-serif';
    ctx.fillText('An evening five-a-side under the lights', 640, 288);
    ctx.fillStyle = '#f08a1d';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText('● Amber Foxes', 500, 330);
    ctx.fillStyle = '#0fa3a3';
    ctx.fillText('● Teal Herons', 780, 330);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '400 17px system-ui, sans-serif';
    const lines = [
      'Move  WASD / Arrow keys      Sprint  Shift (drains stamina)',
      'Pass  J or Z      Shoot  hold K or X, release to strike',
      'Switch player  Space or click      Pause  P      Mute  M',
      'First to the final whistle wins — 2:00 on the clock.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, 640, 378 + i * 28));
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('Press Space or click to kick off', 640, 540);
    if (info.best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillText(`Best result so far: ${info.best}`, 640, 580);
    }
  }

  function drawPaused() {
    dim();
    panel(440, 300, 400, 160);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText('PAUSED', 640, 368);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText('Press P to resume', 640, 410);
  }

  function drawOver(state, info) {
    dim();
    panel(340, 170, 600, 440);
    ctx.textAlign = 'center';
    const home = state.score[0];
    const away = state.score[1];
    const verdict = home > away ? 'AMBER FOXES WIN' : home < away ? 'TEAL HERONS WIN' : 'IT\'S A DRAW';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '800 42px system-ui, sans-serif';
    ctx.fillText('FULL TIME', 640, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText(verdict, 640, 296);
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillText(`${home}  –  ${away}`, 640, 380);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText(`Amber Foxes   ${TEAMS[0].short}  ·  ${TEAMS[1].short}   Teal Herons`, 640, 420);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '400 18px system-ui, sans-serif';
    ctx.fillText(`Shots   Foxes ${state.stats.shots[0]}  –  ${state.stats.shots[1]} Herons`, 640, 462);
    ctx.fillText(`Passes   Foxes ${state.stats.passes[0]}  –  ${state.stats.passes[1]} Herons`, 640, 492);
    ctx.fillText(`Saves   Foxes ${state.stats.saves[0]}  –  ${state.stats.saves[1]} Herons`, 640, 522);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText('Press R or click to play again', 640, 570);
    if (info.best) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillText(`Best result so far: ${info.best}`, 640, 596);
    }
  }

  function draw(state, screen, info) {
    fit();
    drawStands(state);
    drawPitch();
    drawPlayers(state, screen);
    drawBall(state);
    drawHUD(state, info);
    if (state.celebration) drawBanner(state);
    if (screen === SCREEN_TITLE) drawTitle(state, info);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, info);
  }

  return { draw, fit };
}

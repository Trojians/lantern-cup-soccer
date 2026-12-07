// Every tuning number, team name and colour in one place. The pitch is a fixed
// 1280x800 logical area; the renderer scales it to the window, so no rule below
// depends on the screen size.
export const FIELD = { width: 1280, height: 800 };

export const HUD = { height: 64 };

export const PITCH = {
  x: 70, y: 112, width: 1140, height: 624,
  goalDepth: 24, goalHalf: 72,
  boxDepth: 150, boxHalf: 190,
  sixDepth: 62, sixHalf: 110,
  centreR: 92,
};

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts two minutes of game clock. */
export const MATCH_SECONDS = 120;

/** Seconds the crowd celebrates after a goal before the kick-off reset. */
export const CELEBRATION_SECONDS = 3;

export const TEAMS = [
  {
    name: 'Amber Foxes', short: 'FOX', colour: '#f08a1d', trim: '#fff3d6',
    dark: '#b85c00', attack: 1,
  },
  {
    name: 'Teal Herons', short: 'HER', colour: '#0fa3a3', trim: '#e6fffa',
    dark: '#066b6b', attack: -1,
  },
];

export const PLAYER = {
  radius: 15,
  walkSpeed: 235,
  sprintSpeed: 350,
  accel: 2600,
  staminaMax: 100,
  staminaDrain: 34,
  staminaRegen: 16,
  exhaustedAt: 12,
  recoverAt: 45,
};

export const BALL = {
  radius: 9,
  friction: 0.42,
  maxSpeed: 950,
  passSpeed: 560,
  shootMin: 480,
  shootMax: 920,
  dribbleRange: 20,
};

export const PALETTE = {
  night: '#0d1b2e',
  grassA: '#2f9e4f',
  grassB: '#2a8f47',
  grassDark: '#237a3c',
  line: '#f4fbf2',
  stand: '#1c2a44',
  standRoof: '#223350',
  hud: '#101d33',
  hudEdge: '#f5b942',
  text: '#f5f1e6',
  muted: '#aebfd6',
  gold: '#f5b942',
  ball: '#ffffff',
  ballSpot: '#22252b',
  shadow: 'rgba(0, 0, 0, 0.35)',
  banner: '#f5b942',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'lantern-cup.best';

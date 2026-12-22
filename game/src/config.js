// Lantern Bay Kart Cup - shared constants and roster.
// Everything in this game (names, art, sounds) is original and drawn /
// synthesized in code at runtime. No external assets, no network.

export const W = 1280;
export const H = 720;

export const SEG_LEN = 200;          // world units per road segment
export const RUMBLE = 3;             // segments per rumble-strip alternation
export const ROAD_W = 2100;          // half-width of the road in world units
export const CAM_H = 1260;           // camera height above the road
export const CAM_DEPTH = 0.84;       // 1 / tan(fieldOfView / 2)
export const PLAYER_Z = CAM_H * CAM_DEPTH;
export const DRAW_DIST = 165;        // segments drawn ahead of the camera
export const FOG_DENSITY = 4.6;

export const MAX_SPEED = 5450;       // world units / second
export const BOOST_SPEED = 7700;
export const OFFROAD_SPEED = 2350;
export const ACCEL = 2950;
export const BRAKE = -8200;
export const DECEL = -1650;
export const CENTRIFUGAL = 0.088;
export const LAPS = 3;

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeIn = (a, b, t) => a + (b - a) * t * t;
export const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
export const overlap = (x1, w1, x2, w2, pct = 1) => {
  const half = (w1 + w2) / 2 * pct;
  return Math.abs(x1 - x2) < half;
};

// Deterministic little PRNG so the track dressing is identical every load.
export function mulberry(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fmtTime(sec) {
  if (!isFinite(sec) || sec == null) return "--:--.--";
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return m + ":" + (s < 10 ? "0" : "") + s.toFixed(2);
}

export function ordinal(n) {
  return n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] || "th");
}

// The eight racers. The player is always "You" in the coral kart.
export const RACERS = [
  { name: "You",   body: "#ff5a4e", dark: "#c73327", helmet: "#ffd166", accent: "#fff3d6", skill: 1.0 },
  { name: "Momo",  body: "#ffb703", dark: "#d18d00", helmet: "#fb8500", accent: "#fff3d6", skill: 0.972 },
  { name: "Pico",  body: "#06d6a0", dark: "#049b74", helmet: "#118ab2", accent: "#eafff7", skill: 0.958 },
  { name: "Suki",  body: "#ef476f", dark: "#c22a50", helmet: "#ffd166", accent: "#ffe5ee", skill: 0.966 },
  { name: "Bram",  body: "#118ab2", dark: "#0b5f7c", helmet: "#06d6a0", accent: "#e2f6ff", skill: 0.944 },
  { name: "Noor",  body: "#9b5de5", dark: "#7136b8", helmet: "#f15bb5", accent: "#f3e8ff", skill: 0.951 },
  { name: "Taz",   body: "#f15bb5", dark: "#c2378d", helmet: "#00f5d4", accent: "#ffe9f6", skill: 0.936 },
  { name: "Ivy",   body: "#8ac926", dark: "#63961a", helmet: "#ffca3a", accent: "#f4ffe0", skill: 0.927 },
];

export const ITEMS = {
  turbo:  { label: "Starfruit Turbo", short: "TURBO",  color: "#ff9f1c" },
  bubble: { label: "Bubble Torpedo",  short: "BUBBLE", color: "#4cc9f0" },
  slick:  { label: "Ink Slick",       short: "SLICK",  color: "#7209b7" },
  shield: { label: "Pearl Shield",    short: "SHIELD", color: "#80ffdb" },
  magnet: { label: "Coin Magnet",     short: "MAGNET", color: "#ef476f" },
};
export const ITEM_KEYS = Object.keys(ITEMS);

// Clickable regions shared by the renderer (which draws them) and the
// input handler (which hit-tests them).
export const BUTTONS = {
  start: { x: W / 2 - 170, y: 548, w: 340, h: 62 },
  again: { x: W / 2 - 150, y: 612, w: 300, h: 54 },
};
export const inButton = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;

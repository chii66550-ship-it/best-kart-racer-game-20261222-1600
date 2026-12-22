// Renderer for Lantern Bay Kart Cup: dusk sky, parallax harbour skyline,
// segment-projected pseudo-3D road, roadside sprites, karts, pickups,
// particles, HUD, title and results screens. All drawn with Canvas2D.

import {
  W, H, SEG_LEN, ROAD_W, CAM_H, CAM_DEPTH, PLAYER_Z, DRAW_DIST, LAPS,
  clamp, lerp, fmtTime, ordinal, mulberry, ITEMS, ITEM_KEYS, BUTTONS,
} from "./config.js";
import { findSegment, wrapDelta } from "./track.js";
import { drawKart, drawItemIcon, drawCoin, drawItemBox, drawStar, rr } from "./karts.js";

const mod = (a, n) => ((a % n) + n) % n;
const expFog = (d, density) => 1 - Math.exp(-density * density * d * d);

const STARS = (() => {
  const r = mulberry(777);
  return Array.from({ length: 110 }, () => ({ x: r() * W, y: r() * 240, s: 0.6 + r() * 1.7, tw: r() * 6.28 }));
})();

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function text(ctx, str, x, y, { size = 20, weight = 700, color = "#fff6e5", align = "center", italic = false, spacing = 0 } = {}) {
  ctx.save();
  ctx.font = `${italic ? "italic " : ""}${weight} ${size}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  if (spacing) {
    // Manual letter-spacing for display type.
    const widths = [...str].map((c) => ctx.measureText(c).width);
    const total = widths.reduce((a, b) => a + b, 0) + spacing * (str.length - 1);
    let cx = align === "center" ? x - total / 2 : x;
    ctx.textAlign = "left";
    ctx.fillStyle = color;
    [...str].forEach((c, i) => { ctx.fillText(c, cx, y); cx += widths[i] + spacing; });
  } else {
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h, alpha = 0.55) {
  ctx.save();
  ctx.fillStyle = `rgba(22,10,46,${alpha})`;
  rr(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,209,102,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------------ sky --
function drawBackground(ctx, state) {
  const t = state.time;
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  sky.addColorStop(0, "#1b0f3d");
  sky.addColorStop(0.38, "#4a1e63");
  sky.addColorStop(0.68, "#b83a6b");
  sky.addColorStop(0.9, "#ff7e5f");
  sky.addColorStop(1, "#feb47b");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  for (const s of STARS) {
    ctx.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(t * 1.4 + s.tw)) * (1 - s.y / 260);
    ctx.fillStyle = "#fff6e5";
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Low sun with a halo, drifting slightly with the sky parallax.
  const sunX = 928 - mod(state.skyOffset * 0.35, 60);
  const sunY = 322;
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 240);
  glow.addColorStop(0, "rgba(255,214,140,0.85)");
  glow.addColorStop(0.35, "rgba(255,150,90,0.38)");
  glow.addColorStop(1, "rgba(255,120,90,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 250, sunY - 250, 500, 500);
  const sunGrad = ctx.createLinearGradient(0, sunY - 62, 0, sunY + 62);
  sunGrad.addColorStop(0, "#ffe9a8");
  sunGrad.addColorStop(1, "#ff8c5a");
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 60, 0, Math.PI * 2);
  ctx.fill();

  // Pink dusk clouds.
  ctx.fillStyle = "rgba(255,170,180,0.35)";
  for (let i = 0; i < 7; i++) {
    const cx = mod(i * 263 - state.skyOffset * 0.6, W + 340) - 170;
    const cy = 66 + (i % 3) * 52;
    for (const [ox, oy, r] of [[0, 0, 34], [38, 6, 26], [-40, 8, 24], [12, -12, 24]]) {
      ctx.beginPath();
      ctx.ellipse(cx + ox, cy + oy, r * 1.7, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Far mountain ridge.
  drawRidge(ctx, state.skyOffset, 392, [48, 92, 60, 118, 74, 100, 54, 84], "#3d1c5c");
  // Harbour skyline with lit windows.
  drawSkyline(ctx, state.hillOffset);
  // Near dark-teal hills.
  drawRidge(ctx, state.hillOffset * 1.7, 424, [26, 58, 34, 72, 40, 62, 30, 48], "#14424a");

  // Sea sparkle band + ground base the road strips paint over.
  const sea = ctx.createLinearGradient(0, 396, 0, 452);
  sea.addColorStop(0, "#ff9e7a");
  sea.addColorStop(0.25, "#7a4a8c");
  sea.addColorStop(1, "#1d5f66");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 396, W, 56);
  ctx.fillStyle = "rgba(255,230,170,0.5)";
  const spark = mulberry(42);
  for (let i = 0; i < 70; i++) {
    const sx = spark() * W, sy = 402 + spark() * 42;
    ctx.fillRect(sx, sy, 6 + spark() * 16, 1.6);
  }
  ctx.fillStyle = "#175e57";
  ctx.fillRect(0, 448, W, H - 448);

  drawLanternStrings(ctx, t);
}

function drawRidge(ctx, offset, baseY, peaks, color) {
  const step = 190;
  const total = step * peaks.length;
  const start = -mod(offset, total);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-step, baseY);
  for (let rep = -1; rep < 3; rep++) {
    for (let i = 0; i < peaks.length; i++) {
      const x = start + rep * total + i * step;
      ctx.lineTo(x + step / 2, baseY - peaks[i]);
      ctx.lineTo(x + step, baseY - peaks[i] * 0.32);
    }
  }
  ctx.lineTo(W + step, baseY);
  ctx.closePath();
  ctx.fill();
}

function drawSkyline(ctx, offset) {
  const patternW = 960;
  const start = -mod(offset, patternW);
  for (let rep = -1; rep < 3; rep++) {
    const rand = mulberry(1234);
    let x = start + rep * patternW;
    while (x < start + (rep + 1) * patternW) {
      const bw = 46 + rand() * 58;
      const bh = 42 + rand() * 92;
      ctx.fillStyle = "#241040";
      ctx.fillRect(x, 402 - bh, bw, bh);
      if (rand() < 0.5) ctx.fillRect(x + bw * 0.32, 402 - bh - 12, bw * 0.36, 12);
      ctx.fillStyle = "rgba(255,209,102,0.9)";
      for (let wy = 402 - bh + 10; wy < 392; wy += 15)
        for (let wx = x + 7; wx < x + bw - 8; wx += 13)
          if (rand() < 0.42) ctx.fillRect(wx, wy, 5, 7);
      x += bw + 6 + rand() * 16;
    }
  }
}

function drawLanternStrings(ctx, t) {
  for (const [x0, x1, sag] of [[-30, 470, 86], [810, 1310, 96]]) {
    ctx.strokeStyle = "rgba(30,14,54,0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, -6);
    ctx.quadraticCurveTo((x0 + x1) / 2, sag * 2, x1, -6);
    ctx.stroke();
    const colors = ["#ff6b5e", "#ffd166", "#ff8fab", "#80ffdb", "#ffb703"];
    for (let i = 1; i < 10; i++) {
      const u = i / 10;
      const px = lerp(lerp(x0, (x0 + x1) / 2, u), lerp((x0 + x1) / 2, x1, u), u);
      const py = lerp(lerp(-6, sag * 2, u), lerp(sag * 2, -6, u), u) + 13;
      const sway = Math.sin(t * 1.6 + i * 1.3) * 2.5;
      const g = ctx.createRadialGradient(px + sway, py, 1, px + sway, py, 21);
      g.addColorStop(0, colors[i % colors.length]);
      g.addColorStop(1, "rgba(255,180,90,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px + sway, py, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.ellipse(px + sway, py, 7.5, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(90,30,20,0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(px + sway, py, 3.6, 9.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

// ----------------------------------------------------------------- road --
function project(p, cameraX, cameraY, cameraZ, camDepth) {
  p.camera.x = p.world.x - cameraX;
  p.camera.y = p.world.y - cameraY;
  p.camera.z = p.world.z - cameraZ;
  p.screen.scale = camDepth / p.camera.z;
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * W / 2);
}

const ROAD_COLORS = [
  { ground: "#22826f", rumble: "#ff6b5e", road: "#4c4568", lane: "#ffe9b8", shoulder: "#dcb87e" },
  { ground: "#146356", rumble: "#fff1d6", road: "#474064", lane: "#ffe9b8", shoulder: "#cfa96a" },
];

function renderSegment(ctx, seg) {
  const c = ROAD_COLORS[seg.color];
  const { x: x1, y: y1, w: w1 } = seg.p1.screen;
  const { x: x2, y: y2, w: w2 } = seg.p2.screen;
  ctx.fillStyle = c.ground;
  ctx.fillRect(0, y2, W, y1 - y2);
  poly(ctx, x1 - w1 * 1.34, y1, x1 + w1 * 1.34, y1, x2 + w2 * 1.34, y2, x2 - w2 * 1.34, y2, c.shoulder);
  const r1 = w1 * 1.16, r2 = w2 * 1.16;
  poly(ctx, x1 - r1, y1, x1 + r1, y1, x2 + r2, y2, x2 - r2, y2, c.rumble);
  poly(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, c.road);
  // Edge lines.
  poly(ctx, x1 - w1, y1, x1 - w1 * 0.965, y1, x2 - w2 * 0.965, y2, x2 - w2, y2, "#fff6e5");
  poly(ctx, x1 + w1 * 0.965, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 * 0.965, y2, "#fff6e5");
  if (seg.index === 0) {
    // Chequered start/finish line.
    const cols = 10, rows = 2;
    for (let r = 0; r < rows; r++) {
      const ya = lerp(y1, y2, r / rows), yb = lerp(y1, y2, (r + 1) / rows);
      const xa = lerp(x1, x2, r / rows), xb = lerp(x1, x2, (r + 1) / rows);
      const wa = lerp(w1, w2, r / rows), wb = lerp(w1, w2, (r + 1) / rows);
      for (let col = 0; col < cols; col++) {
        if ((col + r) % 2) continue;
        const f0 = -1 + (col / cols) * 2, f1 = -1 + ((col + 1) / cols) * 2;
        poly(ctx, xa + wa * f0, ya, xa + wa * f1, ya, xb + wb * f1, yb, xb + wb * f0, yb, "#fff8ea");
      }
    }
    poly(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, "rgba(20,10,40,0.18)");
  } else if (seg.color === 0) {
    for (const laneX of [-0.34, 0.34]) {
      const lw1 = w1 * 0.016, lw2 = w2 * 0.016;
      poly(ctx, x1 + w1 * laneX - lw1, y1, x1 + w1 * laneX + lw1, y1,
        x2 + w2 * laneX + lw2, y2, x2 + w2 * laneX - lw2, y2, c.lane);
    }
  }
  if (seg.fog > 0.02) {
    ctx.fillStyle = `rgba(52,22,84,${(seg.fog * 0.9).toFixed(3)})`;
    ctx.fillRect(0, y2, W, y1 - y2);
  }
}

// -------------------------------------------------------------- sprites --
function drawSprite(ctx, sprite, x, y, w, time) {
  if (w < 4) return;
  const h = w;
  ctx.save();
  ctx.translate(x, y);
  switch (sprite.type) {
    case "palm": {
      ctx.strokeStyle = "#6b4226";
      ctx.lineWidth = Math.max(2, w * 0.055);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(w * 0.10, -h * 0.55, w * 0.24, -h * 0.92);
      ctx.stroke();
      ctx.strokeStyle = "#12805c";
      ctx.lineWidth = Math.max(2, w * 0.045);
      for (let i = 0; i < 7; i++) {
        const a = Math.PI * (0.08 + i * 0.14);
        const ex = w * 0.24 + Math.cos(a) * w * 0.52;
        const ey = -h * 0.92 - Math.sin(a) * h * 0.30 + h * 0.16;
        ctx.beginPath();
        ctx.moveTo(w * 0.24, -h * 0.92);
        ctx.quadraticCurveTo(w * 0.24 + Math.cos(a) * w * 0.34, -h * 0.92 - Math.sin(a) * h * 0.34, ex, ey);
        ctx.stroke();
      }
      ctx.fillStyle = "#8a5a2b";
      for (const [ox, oy] of [[0.18, -0.88], [0.30, -0.87], [0.24, -0.82]]) {
        ctx.beginPath();
        ctx.arc(w * ox, h * oy, w * 0.045, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "pine": {
      ctx.fillStyle = "#5a3a22";
      ctx.fillRect(-w * 0.035, -h * 0.22, w * 0.07, h * 0.22);
      const layers = [[0.46, -0.16, -0.52], [0.38, -0.42, -0.76], [0.28, -0.66, -1.0]];
      for (const [half, base, top] of layers) {
        ctx.fillStyle = "#0d5c46";
        ctx.beginPath();
        ctx.moveTo(-w * half, h * base);
        ctx.lineTo(0, h * top);
        ctx.lineTo(w * half, h * base);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(64,200,160,0.35)";
        ctx.beginPath();
        ctx.moveTo(0, h * top);
        ctx.lineTo(w * half, h * base);
        ctx.lineTo(w * half * 0.3, h * base);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "lantern": {
      ctx.strokeStyle = "#2b2140";
      ctx.lineWidth = Math.max(2, w * 0.045);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(0, -h * 0.98);
      ctx.stroke();
      const orbY = -h * 0.88;
      const g = ctx.createRadialGradient(0, orbY, 1, 0, orbY, w * 0.34);
      g.addColorStop(0, "rgba(255,209,102,0.95)");
      g.addColorStop(1, "rgba(255,150,80,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, orbY, w * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffb703";
      ctx.beginPath(); ctx.ellipse(0, orbY, w * 0.13, w * 0.17, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "rgba(146,64,14,0.8)";
      ctx.lineWidth = Math.max(1, w * 0.016);
      for (const f of [-0.6, 0, 0.6]) {
        ctx.beginPath();
        ctx.ellipse(0, orbY, Math.abs(f) * w * 0.13 + 1, w * 0.17, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = "#ff6b5e";
      ctx.beginPath(); ctx.moveTo(0, orbY + w * 0.17); ctx.lineTo(0, orbY + w * 0.30); ctx.stroke();
      break;
    }
    case "lanternTree": {
      ctx.strokeStyle = "#3a2340";
      ctx.lineWidth = Math.max(2, w * 0.06);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-w * 0.05, -h * 0.4, -w * 0.02, -h * 0.62);
      ctx.moveTo(-w * 0.02, -h * 0.55);
      ctx.quadraticCurveTo(-w * 0.34, -h * 0.72, -w * 0.44, -h * 0.88);
      ctx.moveTo(-w * 0.02, -h * 0.58);
      ctx.quadraticCurveTo(w * 0.30, -h * 0.78, w * 0.46, -h * 0.84);
      ctx.moveTo(-w * 0.02, -h * 0.62);
      ctx.quadraticCurveTo(w * 0.05, -h * 0.86, w * 0.02, -h * 1.0);
      ctx.stroke();
      const colors = ["#ff6b5e", "#ffd166", "#ff8fab", "#ffb703", "#80ffdb"];
      const spots = [[-0.44, -0.88], [-0.28, -0.74], [0.46, -0.84], [0.28, -0.76], [0.02, -1.0], [-0.12, -0.9], [0.16, -0.92]];
      spots.forEach(([ox, oy], i) => {
        const px = w * ox, py = h * oy + Math.sin(time * 2 + i * 1.7) * w * 0.012;
        const g = ctx.createRadialGradient(px, py, 1, px, py, w * 0.16);
        g.addColorStop(0, colors[i % colors.length]);
        g.addColorStop(1, "rgba(255,160,90,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(px, py, w * 0.16, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = colors[i % colors.length];
        ctx.beginPath(); ctx.ellipse(px, py, w * 0.055, w * 0.075, 0, 0, Math.PI * 2); ctx.fill();
      });
      break;
    }
    case "billboard": {
      ctx.fillStyle = "#2b2140";
      ctx.fillRect(-w * 0.34, -h * 0.42, w * 0.07, h * 0.42);
      ctx.fillRect(w * 0.27, -h * 0.42, w * 0.07, h * 0.42);
      const grad = ctx.createLinearGradient(0, -h * 0.98, 0, -h * 0.40);
      grad.addColorStop(0, "#5a189a");
      grad.addColorStop(1, "#b83a6b");
      ctx.fillStyle = grad;
      rr(ctx, -w * 0.55, -h * 0.98, w * 1.1, h * 0.58, w * 0.05);
      ctx.fill();
      ctx.strokeStyle = "#ffd166";
      ctx.lineWidth = Math.max(1.5, w * 0.02);
      ctx.stroke();
      ctx.fillStyle = "#ffd166";
      drawStar(ctx, -w * 0.42, -h * 0.82, w * 0.07);
      drawStar(ctx, w * 0.42, -h * 0.82, w * 0.07);
      if (w > 60) {
        ctx.fillStyle = "#fff6e5";
        ctx.font = `900 italic ${Math.min(w * 0.17, (w * 0.96) / Math.max(6, (sprite.text || "").length * 0.62))}px "Segoe UI", Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(sprite.text || "LANTERN BAY", 0, -h * 0.66);
        ctx.font = `700 ${w * 0.075}px "Segoe UI", Arial, sans-serif`;
        ctx.fillStyle = "#ffd166";
        ctx.fillText("★ KART CUP ★", 0, -h * 0.50);
      }
      break;
    }
    case "grandstand": {
      // Stepped tiers with a crowd, roof and banner.
      for (let tier = 0; tier < 4; tier++) {
        const ty = -h * (0.14 + tier * 0.15);
        ctx.fillStyle = tier % 2 ? "#3d2f5c" : "#4a3868";
        ctx.fillRect(-w * 0.62, ty - h * 0.15, w * 1.24, h * 0.15);
        const rand = mulberry(900 + tier * 37);
        const cols = Math.min(46, Math.max(8, Math.floor(w / 13)));
        for (let i = 0; i < cols; i++) {
          const cx = -w * 0.58 + (i / cols) * w * 1.16 + rand() * 4;
          const cy = ty - h * 0.075 + (rand() - 0.5) * h * 0.05;
          ctx.fillStyle = ["#ffd166", "#ff8fab", "#80ffdb", "#fff6e5", "#ff6b5e", "#4cc9f0"][Math.floor(rand() * 6)];
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(1.4, w * 0.013), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = "#2b2140";
      ctx.fillRect(-w * 0.66, -h * 0.82, w * 0.05, h * 0.82);
      ctx.fillRect(w * 0.61, -h * 0.82, w * 0.05, h * 0.82);
      const roof = ctx.createLinearGradient(0, -h * 0.98, 0, -h * 0.78);
      roof.addColorStop(0, "#ff8c5a");
      roof.addColorStop(1, "#c73327");
      ctx.fillStyle = roof;
      ctx.beginPath();
      ctx.moveTo(-w * 0.72, -h * 0.78);
      ctx.lineTo(-w * 0.60, -h * 0.98);
      ctx.lineTo(w * 0.60, -h * 0.98);
      ctx.lineTo(w * 0.72, -h * 0.78);
      ctx.closePath();
      ctx.fill();
      if (w > 90) {
        ctx.fillStyle = "#fff6e5";
        ctx.font = `900 italic ${w * 0.085}px "Segoe UI", Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("LANTERN BAY GP", 0, -h * 0.875);
      }
      break;
    }
    case "rock": {
      ctx.fillStyle = "#5c5470";
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, 0);
      ctx.lineTo(-w * 0.34, -h * 0.42);
      ctx.lineTo(-w * 0.05, -h * 0.62);
      ctx.lineTo(w * 0.30, -h * 0.48);
      ctx.lineTo(w * 0.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#7d7396";
      ctx.beginPath();
      ctx.moveTo(-w * 0.05, -h * 0.62);
      ctx.lineTo(w * 0.30, -h * 0.48);
      ctx.lineTo(w * 0.12, -h * 0.10);
      ctx.lineTo(-w * 0.18, -h * 0.22);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "umbrella": {
      ctx.strokeStyle = "#e8dcc8";
      ctx.lineWidth = Math.max(2, w * 0.035);
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(w * 0.08, -h * 0.72);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? "#fff1d6" : "#ff6b5e";
        ctx.beginPath();
        ctx.moveTo(w * 0.08, -h * 0.78);
        const a0 = Math.PI + (i / 6) * Math.PI, a1 = Math.PI + ((i + 1) / 6) * Math.PI;
        ctx.lineTo(w * 0.08 + Math.cos(a0) * w * 0.55, -h * 0.78 - Math.sin(a0) * h * 0.30);
        ctx.lineTo(w * 0.08 + Math.cos(a1) * w * 0.55, -h * 0.78 - Math.sin(a1) * h * 0.30);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case "sign": {
      ctx.fillStyle = "#2b2140";
      ctx.fillRect(-w * 0.04, -h * 0.62, w * 0.08, h * 0.62);
      ctx.fillStyle = "#ffd166";
      rr(ctx, -w * 0.42, -h * 0.98, w * 0.84, h * 0.40, w * 0.06);
      ctx.fill();
      ctx.strokeStyle = "#2b2140";
      ctx.lineWidth = Math.max(1.5, w * 0.025);
      ctx.stroke();
      ctx.strokeStyle = "#c73327";
      ctx.lineWidth = Math.max(2, w * 0.07);
      ctx.lineCap = "round";
      for (const ox of [-0.18, 0.10]) {
        ctx.beginPath();
        ctx.moveTo(w * ox, -h * 0.90);
        ctx.lineTo(w * (ox + 0.18), -h * 0.78);
        ctx.lineTo(w * ox, -h * 0.66);
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
}

function drawGantry(ctx, x, y, halfW, height, time) {
  const topY = y - height;
  ctx.save();
  for (const s of [-1, 1]) {
    const px = x + s * halfW;
    ctx.fillStyle = "#2b2140";
    ctx.fillRect(px - halfW * 0.035, topY, halfW * 0.07, height);
    // Chequered post bands.
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? "#fff8ea" : "#2b2140";
      ctx.fillRect(px - halfW * 0.035, topY + (height / 6) * i, halfW * 0.07, height / 12);
    }
    // Flag on top.
    ctx.fillStyle = s < 0 ? "#ff6b5e" : "#ffd166";
    ctx.beginPath();
    const wave = Math.sin(time * 6 + s) * halfW * 0.02;
    ctx.moveTo(px, topY);
    ctx.quadraticCurveTo(px + s * halfW * 0.16, topY - height * 0.05 + wave, px + s * halfW * 0.30, topY + height * 0.015);
    ctx.quadraticCurveTo(px + s * halfW * 0.15, topY + height * 0.06, px, topY + height * 0.09);
    ctx.closePath();
    ctx.fill();
  }
  // Banner: chequered strip over a deep-purple board.
  const bw = halfW * 2.14, bh = height * 0.25;
  const bx = x - bw / 2, by = topY - bh * 0.12;
  const grad = ctx.createLinearGradient(0, by, 0, by + bh);
  grad.addColorStop(0, "#5a189a");
  grad.addColorStop(1, "#2b0f4d");
  ctx.fillStyle = grad;
  rr(ctx, bx, by, bw, bh, bh * 0.14);
  ctx.fill();
  ctx.strokeStyle = "#ffd166";
  ctx.lineWidth = Math.max(1.5, bh * 0.045);
  ctx.stroke();
  const cols = 16;
  for (let i = 0; i < cols; i++) {
    ctx.fillStyle = i % 2 ? "#fff8ea" : "#241040";
    ctx.fillRect(bx + (bw / cols) * i, by + bh * 0.78, bw / cols, bh * 0.20);
  }
  if (bw > 170) {
    ctx.fillStyle = "#fff6e5";
    ctx.font = `900 italic ${bh * 0.44}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LANTERN BAY", x, by + bh * 0.40);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ HUD --
function drawMinimap(ctx, state, x, y, w, h) {
  const { mapPoints, segments, trackLength } = state.track;
  if (!state.track._mapBounds) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const p of mapPoints) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    state.track._mapBounds = { minX, maxX, minY, maxY };
  }
  const b = state.track._mapBounds;
  const scale = Math.min((w - 26) / (b.maxX - b.minX), (h - 34) / (b.maxY - b.minY));
  const ox = x + w / 2 - ((b.minX + b.maxX) / 2) * scale;
  const oy = y + h / 2 + 6 - ((b.minY + b.maxY) / 2) * scale;
  const px = (p) => ox + p.x * scale;
  const py = (p) => oy + p.y * scale;

  panel(ctx, x, y, w, h, 0.52);
  text(ctx, "TRACK", x + w / 2, y + 15, { size: 12, weight: 800, color: "#ffd166", spacing: 3 });
  ctx.save();
  ctx.strokeStyle = "rgba(255,246,229,0.92)";
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.beginPath();
  mapPoints.forEach((p, i) => (i === 0 ? ctx.moveTo(px(p), py(p)) : ctx.lineTo(px(p), py(p))));
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = "#5a189a";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Start marker.
  const s0 = mapPoints[0];
  ctx.fillStyle = "#fff8ea";
  ctx.fillRect(px(s0) - 4, py(s0) - 4, 8, 8);
  ctx.fillStyle = "#241040";
  ctx.fillRect(px(s0), py(s0) - 4, 4, 4);
  ctx.fillRect(px(s0) - 4, py(s0), 4, 4);
  const dotAt = (dist, color, r, ring) => {
    const ix = Math.floor(mod(dist, trackLength) / SEG_LEN) % segments.length;
    const p = mapPoints[ix];
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px(p), py(p), r, 0, Math.PI * 2);
    ctx.fill();
    if (ring) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  };
  for (const r of state.rivals) dotAt(r.dist, r.racer.body, 4.5, false);
  dotAt(state.playerDist, "#ff5a4e", 6, true);
  ctx.restore();
}

function drawHUD(ctx, state) {
  const t = state.time;
  // Position + lap, top-left.
  panel(ctx, 22, 20, 196, 118, 0.52);
  text(ctx, ordinal(state.rank), 78, 62, { size: 52, weight: 900, italic: true, color: "#ffffff" });
  text(ctx, "/ 8", 152, 72, { size: 24, weight: 800, color: "#cdbcf0" });
  text(ctx, `LAP ${state.lap} / ${LAPS}`, 120, 112, { size: 21, weight: 900, color: "#ffd166", spacing: 1 });
  for (let i = 0; i < LAPS; i++) {
    ctx.fillStyle = i < state.lap ? "#ffd166" : "rgba(255,246,229,0.28)";
    ctx.beginPath();
    ctx.arc(88 + i * 32, 130, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Live standings ticker under the position panel.
  panel(ctx, 22, 150, 196, 178, 0.44);
  text(ctx, "STANDINGS", 120, 168, { size: 12, weight: 800, color: "#ffd166", spacing: 3 });
  state.standingsLive.forEach((entry, i) => {
    const ry = 192 + i * 17.5;
    if (entry.isPlayer) {
      ctx.fillStyle = "rgba(255,90,78,0.35)";
      rr(ctx, 30, ry - 8.5, 180, 17, 6);
      ctx.fill();
    }
    text(ctx, `${i + 1}`, 48, ry, { size: 13, weight: 900, color: "#cdbcf0" });
    ctx.fillStyle = entry.racer.body;
    rr(ctx, 62, ry - 5, 14, 10, 3);
    ctx.fill();
    text(ctx, entry.racer.name, 84, ry, { size: 13.5, weight: entry.isPlayer ? 900 : 700, color: "#fff6e5", align: "left" });
  });

  // Timer, top-centre.
  panel(ctx, W / 2 - 128, 20, 256, 74, 0.52);
  text(ctx, fmtTime(state.raceTime), W / 2, 48, { size: 34, weight: 900, color: "#ffffff" });
  text(ctx, `LAST ${fmtTime(state.lastLap)}   BEST ${fmtTime(state.bestLap)}`, W / 2, 78, { size: 13, weight: 700, color: "#cdbcf0" });

  // Minimap + coins, top-right.
  drawMinimap(ctx, state, W - 222, 20, 200, 156);
  panel(ctx, W - 222, 186, 200, 44, 0.52);
  drawCoin(ctx, W - 188, 208, 14, t, 0);
  text(ctx, `× ${state.coins}`, W - 158, 209, { size: 22, weight: 900, color: "#ffd166", align: "left" });
  if (state.muted) text(ctx, "MUTED (M)", W - 34, 209, { size: 12, weight: 800, color: "#ff8fab", align: "right" });

  // Item slot, bottom-left.
  const slotX = 30, slotY = H - 148, slotS = 104;
  panel(ctx, slotX - 8, slotY - 8, slotS + 16, slotS + 40, 0.52);
  ctx.save();
  ctx.strokeStyle = state.item || state.rouletteT > 0 ? "#ffd166" : "rgba(255,246,229,0.35)";
  ctx.lineWidth = 2.5;
  if (!state.item && state.rouletteT <= 0) ctx.setLineDash([7, 6]);
  rr(ctx, slotX, slotY, slotS, slotS, 14);
  ctx.stroke();
  ctx.restore();
  if (state.rouletteT > 0) {
    drawItemIcon(ctx, ITEM_KEYS[state.rouletteIx % ITEM_KEYS.length], slotX + slotS / 2, slotY + slotS / 2, 72, t);
    text(ctx, "···", slotX + slotS / 2, slotY + slotS + 18, { size: 15, weight: 900, color: "#ffd166" });
  } else if (state.item) {
    const pulse = 1 + Math.sin(t * 5) * 0.05;
    drawItemIcon(ctx, state.item, slotX + slotS / 2, slotY + slotS / 2, 72 * pulse, t);
    text(ctx, ITEMS[state.item].short, slotX + slotS / 2, slotY + slotS + 18, { size: 14, weight: 900, color: ITEMS[state.item].color, spacing: 1 });
  } else {
    text(ctx, "ITEM", slotX + slotS / 2, slotY + slotS / 2 - 8, { size: 17, weight: 900, color: "rgba(255,246,229,0.4)", spacing: 3 });
    text(ctx, "drive through a ? box", slotX + slotS / 2, slotY + slotS + 18, { size: 11.5, weight: 700, color: "#cdbcf0" });
  }
  // Active-effect chips above the slot.
  let chipY = slotY - 34;
  const chips = [];
  if (state.shieldT > 0) chips.push(["SHIELD", "#80ffdb", state.shieldT / 8]);
  if (state.magnetT > 0) chips.push(["MAGNET", "#ef476f", state.magnetT / 8]);
  if (state.boostT > 0) chips.push(["TURBO!", "#ff9f1c", Math.min(1, state.boostT / 2.2)]);
  for (const [label, color, frac] of chips) {
    panel(ctx, slotX - 8, chipY - 13, slotS + 16, 26, 0.55);
    text(ctx, label, slotX + 2, chipY, { size: 12.5, weight: 900, color, align: "left", spacing: 1 });
    ctx.fillStyle = "rgba(255,246,229,0.25)";
    rr(ctx, slotX + 66, chipY - 4, 44, 8, 4);
    ctx.fill();
    ctx.fillStyle = color;
    rr(ctx, slotX + 66, chipY - 4, 44 * clamp(frac, 0, 1), 8, 4);
    ctx.fill();
    chipY -= 32;
  }

  // Speedometer, bottom-right.
  const gx = W - 118, gy = H - 122, gr = 82;
  panel(ctx, gx - gr - 14, gy - gr - 6, (gr + 14) * 2, gr + 86, 0.52);
  const speedPct = clamp(state.speed / 7700, 0, 1);
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(255,246,229,0.22)";
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.arc(gx, gy, gr - 12, Math.PI * 0.85, Math.PI * 2.15);
  ctx.stroke();
  const arcGrad = ctx.createLinearGradient(gx - gr, gy, gx + gr, gy);
  arcGrad.addColorStop(0, "#06d6a0");
  arcGrad.addColorStop(0.55, "#ffd166");
  arcGrad.addColorStop(1, "#ff5a4e");
  ctx.strokeStyle = arcGrad;
  ctx.beginPath();
  ctx.arc(gx, gy, gr - 12, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * speedPct));
  ctx.stroke();
  const needleA = Math.PI * (0.85 + 1.3 * speedPct);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(gx, gy);
  ctx.lineTo(gx + Math.cos(needleA) * (gr - 30), gy + Math.sin(needleA) * (gr - 30));
  ctx.stroke();
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.arc(gx, gy, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const kmh = Math.round(state.speed / 5450 * 118);
  text(ctx, String(kmh), gx, gy + 34, { size: 30, weight: 900, color: "#ffffff" });
  text(ctx, "km/h", gx + 44, gy + 38, { size: 13, weight: 700, color: "#cdbcf0", align: "left" });
  if (state.driftCharge > 0.05) {
    ctx.fillStyle = "rgba(255,246,229,0.25)";
    rr(ctx, gx - 62, gy + 52, 124, 9, 4);
    ctx.fill();
    ctx.fillStyle = state.driftCharge >= 1 ? "#4cc9f0" : "#ffd166";
    rr(ctx, gx - 62, gy + 52, 124 * clamp(state.driftCharge, 0, 1), 9, 4);
    ctx.fill();
    text(ctx, "DRIFT", gx, gy + 70, { size: 10.5, weight: 900, color: "#cdbcf0", spacing: 2 });
  }

  // Controls hint, bottom-centre.
  panel(ctx, W / 2 - 330, H - 42, 660, 32, 0.4);
  text(ctx, "Arrows / WASD drive   ·   SPACE item   ·   hold Left/Right at speed to drift   ·   P pause   ·   M mute",
    W / 2, H - 25, { size: 13.5, weight: 700, color: "#e8dcff" });

  // Centre message.
  if (state.message && state.message.t > 0) {
    const m = state.message;
    const pop = 1 + Math.max(0, m.t - (m.dur - 0.22)) * 1.6;
    ctx.save();
    ctx.globalAlpha = clamp(m.t / 0.35, 0, 1);
    ctx.translate(W / 2, 196);
    ctx.scale(pop, pop);
    ctx.font = `900 italic 58px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 10;
    ctx.strokeStyle = "rgba(36,16,64,0.9)";
    ctx.strokeText(m.text, 0, 0);
    const grad = ctx.createLinearGradient(0, -30, 0, 30);
    grad.addColorStop(0, "#fff3b0");
    grad.addColorStop(1, "#ff9f1c");
    ctx.fillStyle = grad;
    ctx.fillText(m.text, 0, 0);
    ctx.restore();
  }

  // Countdown lights + number.
  if (state.mode === "countdown") {
    const n = Math.ceil(state.countT);
    for (let i = 0; i < 3; i++) {
      const lit = state.countT <= 3 - i;
      ctx.fillStyle = lit ? "#ff3b30" : "rgba(255,246,229,0.25)";
      ctx.beginPath();
      ctx.arc(W / 2 + (i - 1) * 74, 150, 27, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(36,16,64,0.8)";
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    if (n >= 1 && n <= 3) {
      ctx.save();
      ctx.font = `900 italic 150px "Segoe UI", Arial, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 16;
      ctx.strokeStyle = "rgba(36,16,64,0.9)";
      ctx.strokeText(String(n), W / 2, 300);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(String(n), W / 2, 300);
      ctx.restore();
    }
    text(ctx, "Hold ↑ to rev… release on GO!", W / 2, 410, { size: 19, weight: 800, color: "#ffe9b8" });
  }
}

// ------------------------------------------------------------ title/end --
function drawButton(ctx, b, label, time) {
  const pulse = 1 + Math.sin(time * 3.4) * 0.012;
  ctx.save();
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
  ctx.scale(pulse, pulse);
  const grad = ctx.createLinearGradient(0, -b.h / 2, 0, b.h / 2);
  grad.addColorStop(0, "#ffb703");
  grad.addColorStop(1, "#fb8500");
  ctx.fillStyle = grad;
  rr(ctx, -b.w / 2, -b.h / 2, b.w, b.h, b.h / 2);
  ctx.fill();
  ctx.strokeStyle = "#fff3d6";
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, label, 0, 1, { size: 25, weight: 900, italic: true, color: "#4a1e00" });
  ctx.restore();
}

function drawTitle(ctx, state) {
  const t = state.time;
  const shadeGrad = ctx.createLinearGradient(0, 0, 0, H);
  shadeGrad.addColorStop(0, "rgba(21,8,38,0.42)");
  shadeGrad.addColorStop(0.45, "rgba(21,8,38,0)");
  shadeGrad.addColorStop(1, "rgba(21,8,38,0.55)");
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 italic 104px "Segoe UI", Arial, sans-serif`;
  ctx.lineWidth = 18;
  ctx.strokeStyle = "rgba(36,16,64,0.92)";
  ctx.strokeText("LANTERN BAY", W / 2, 112);
  const logoGrad = ctx.createLinearGradient(0, 58, 0, 166);
  logoGrad.addColorStop(0, "#fff3b0");
  logoGrad.addColorStop(0.55, "#ffb703");
  logoGrad.addColorStop(1, "#ff6b5e");
  ctx.fillStyle = logoGrad;
  ctx.fillText("LANTERN BAY", W / 2, 112);
  ctx.restore();
  text(ctx, "K A R T   C U P", W / 2, 190, { size: 44, weight: 900, italic: true, color: "#ffffff" });
  text(ctx, "A dusk grand prix around the harbour  ·  3 laps  ·  8 racers  ·  grab a ? box and fight for first",
    W / 2, 232, { size: 18.5, weight: 700, color: "#ffe9b8" });

  // The full grid lines up for the cover shot.
  state.allRacers.forEach((racer, i) => {
    const kx = W / 2 + (i - 3.5) * 132;
    drawKart(ctx, kx, 528, 118, racer, {
      time: t, number: i === 0 ? 8 : i, bounce: Math.abs(Math.sin(t * 3 + i)) * 3,
      name: racer.name,
    });
  });

  drawButton(ctx, BUTTONS.start, "▶  START RACE", t);
  panel(ctx, W / 2 - 430, 624, 860, 78, 0.5);
  text(ctx, "Drive: ↑ ↓ ← → or WASD      Item: SPACE or click      Drift: hold ← / → at speed, release for a mini-turbo",
    W / 2, 648, { size: 16.5, weight: 700, color: "#fff6e5" });
  text(ctx, "Pause: P      Mute: M      Restart: R      ·      Coins, item boxes, bubble torpedoes and ink slicks await",
    W / 2, 678, { size: 16.5, weight: 700, color: "#cdbcf0" });
}

function drawTrophy(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  const grad = ctx.createLinearGradient(0, -s, 0, s);
  grad.addColorStop(0, "#fff3b0");
  grad.addColorStop(0.6, "#ffd166");
  grad.addColorStop(1, "#e09f00");
  ctx.strokeStyle = "#e09f00";
  ctx.lineWidth = s * 0.12;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * s * 0.56, -s * 0.52, s * 0.20, s * 0.30, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-s * 0.52, -s * 0.85);
  ctx.lineTo(s * 0.52, -s * 0.85);
  ctx.quadraticCurveTo(s * 0.5, -s * 0.1, 0, s * 0.08);
  ctx.quadraticCurveTo(-s * 0.5, -s * 0.1, -s * 0.52, -s * 0.85);
  ctx.fill();
  ctx.fillStyle = grad;
  ctx.fillRect(-s * 0.11, s * 0.06, s * 0.22, s * 0.34);
  rr(ctx, -s * 0.42, s * 0.40, s * 0.84, s * 0.20, s * 0.06);
  ctx.fill();
  ctx.fillStyle = "#fff8ea";
  drawStar(ctx, 0, -s * 0.48, s * 0.26);
  ctx.restore();
}

function drawResults(ctx, state) {
  ctx.fillStyle = "rgba(18,6,36,0.52)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 400, 46, 800, 548, 0.78);
  const won = state.rank === 1;
  text(ctx, won ? "YOU WIN THE CUP!" : `FINISH — ${ordinal(state.rank)} PLACE`,
    W / 2, 92, { size: 44, weight: 900, italic: true, color: won ? "#ffd166" : "#ffffff" });
  if (won) drawTrophy(ctx, W / 2 - 330, 150, 52);

  // Podium: top three karts on blocks.
  const podium = [state.standingsLive[1], state.standingsLive[0], state.standingsLive[2]];
  const heights = [44, 72, 30];
  const labels = ["2", "1", "3"];
  podium.forEach((entry, i) => {
    if (!entry) return;
    const bx = W / 2 + (i - 1) * 170;
    const baseY = 274;
    ctx.fillStyle = ["#c0c8d8", "#ffd166", "#e09a5a"][i];
    rr(ctx, bx - 66, baseY - heights[i], 132, heights[i], 8);
    ctx.fill();
    text(ctx, labels[i], bx, baseY - heights[i] / 2, { size: 30, weight: 900, color: "#4a1e00" });
    drawKart(ctx, bx, baseY - heights[i] + 4, 100, entry.racer, { time: state.time, name: entry.racer.name, number: entry.number });
  });

  // Full standings table.
  state.standingsLive.forEach((entry, i) => {
    const ry = 296 + i * 31;
    if (entry.isPlayer) {
      ctx.fillStyle = "rgba(255,90,78,0.32)";
      rr(ctx, W / 2 - 360, ry - 14, 720, 28, 8);
      ctx.fill();
    }
    text(ctx, ordinal(i + 1), W / 2 - 320, ry, { size: 18, weight: 900, color: i === 0 ? "#ffd166" : "#cdbcf0" });
    ctx.fillStyle = entry.racer.body;
    rr(ctx, W / 2 - 272, ry - 8, 26, 16, 5);
    ctx.fill();
    text(ctx, entry.racer.name + (entry.isPlayer ? "  (that's you!)" : ""), W / 2 - 232, ry,
      { size: 18, weight: entry.isPlayer ? 900 : 700, color: "#fff6e5", align: "left" });
    text(ctx, entry.finishLabel, W / 2 + 340, ry, { size: 17, weight: 800, color: "#ffe9b8", align: "right" });
  });

  text(ctx, `Your time ${fmtTime(state.finalTime)}    ·    Best lap ${fmtTime(state.bestLap)}    ·    Coins × ${state.coins}`,
    W / 2, 562, { size: 19, weight: 800, color: "#ffffff" });
  drawButton(ctx, BUTTONS.again, "↻  RACE AGAIN", state.time);
}

// ----------------------------------------------------------------- main --
export function render(ctx, state) {
  const { segments, trackLength } = state.track;
  const camDepth = state.camDepth || CAM_DEPTH;
  ctx.save();
  if (state.shake > 0.1) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }
  drawBackground(ctx, state);

  // Project and paint the road, near to far with hill clipping.
  const base = findSegment(segments, state.position);
  const basePct = mod(state.position, SEG_LEN) / SEG_LEN;
  const playerSeg = findSegment(segments, state.playerDist);
  const playerPct = mod(state.playerDist, SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
  let maxY = H;
  let x = 0;
  let dx = -(base.curve * basePct);
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = segments[(base.index + n) % segments.length];
    seg.looped = seg.index < base.index;
    seg.fog = expFog(n / DRAW_DIST, 4.6);
    seg.clip = maxY;
    const camZ = state.position - (seg.looped ? trackLength : 0);
    project(seg.p1, state.playerX * ROAD_W - x, playerY + CAM_H, camZ, camDepth);
    project(seg.p2, state.playerX * ROAD_W - x - dx, playerY + CAM_H, camZ, camDepth);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= camDepth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    renderSegment(ctx, seg);
    maxY = seg.p1.screen.y;
  }

  // Collect everything that stands on the road, paint far to near.
  const drawables = [];
  const screenAt = (dist, offset) => {
    const seg = findSegment(segments, dist);
    const pct = mod(dist, SEG_LEN) / SEG_LEN;
    const dz = dist - state.playerDist;
    const scale = camDepth / (dz + PLAYER_Z);
    return {
      seg, dz, scale,
      x: lerp(seg.p1.screen.x, seg.p2.screen.x, pct) + scale * offset * ROAD_W * W / 2,
      y: lerp(seg.p1.screen.y, seg.p2.screen.y, pct),
    };
  };

  for (let n = DRAW_DIST - 1; n >= 0; n--) {
    const seg = segments[(base.index + n) % segments.length];
    if (seg.p1.camera.z <= camDepth) continue;
    for (const sprite of seg.sprites) {
      const scale = seg.p1.screen.scale;
      const destX = seg.p1.screen.x + scale * sprite.offset * ROAD_W * W / 2;
      const destW = sprite.w * scale * W / 2;
      if (destX < -destW * 1.4 || destX > W + destW * 1.4) continue;
      drawables.push({
        dz: seg.p1.camera.z, clip: seg.clip,
        draw: () => drawSprite(ctx, sprite, destX, seg.p1.screen.y, destW, state.time),
      });
    }
  }

  // Start gantry.
  const gantryDz = wrapDelta(-mod(state.playerDist, trackLength), trackLength);
  if (gantryDz > 0 && gantryDz < DRAW_DIST * SEG_LEN) {
    const at = screenAt(state.playerDist + gantryDz, 0);
    const halfW = ROAD_W * at.scale * W / 2;
    drawables.push({
      dz: gantryDz, clip: at.seg.clip,
      draw: () => drawGantry(ctx, at.x, at.y, halfW * 1.08, 1200 * at.scale * W / 2, state.time),
    });
  }

  // Pickups (hidden behind the title line-up).
  for (const p of state.mode === "title" ? [] : state.track.pickups) {
    if (p.taken > 0) continue;
    const dz = wrapDelta(p.z - mod(state.playerDist, trackLength), trackLength);
    if (dz <= 0 || dz > DRAW_DIST * SEG_LEN * 0.92) continue;
    const at = screenAt(state.playerDist + dz, p.offset);
    if (p.kind === "box") {
      const size = clamp(640 * at.scale * W / 2, 0, 158);
      if (size < 5) continue;
      drawables.push({ dz, clip: at.seg.clip, draw: () => drawItemBox(ctx, at.x, at.y - size * 0.78, size, state.time, p.spin) });
    } else {
      const r = clamp(185 * at.scale * W / 2, 0, 42);
      if (r < 3) continue;
      drawables.push({ dz, clip: at.seg.clip, draw: () => drawCoin(ctx, at.x, at.y - r * 1.5, r, state.time, p.spin) });
    }
  }

  // Ink slicks.
  for (const s of state.slicks) {
    const dz = s.dist - state.playerDist;
    if (dz <= 0 || dz > DRAW_DIST * SEG_LEN) continue;
    const at = screenAt(s.dist, s.offset);
    const wdt = 820 * at.scale * W / 2;
    drawables.push({
      dz: dz + 1, clip: at.seg.clip,
      draw: () => {
        ctx.save();
        ctx.fillStyle = "rgba(26,6,48,0.88)";
        ctx.beginPath();
        ctx.ellipse(at.x, at.y, wdt / 2, wdt * 0.13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(114,9,183,0.75)";
        ctx.beginPath();
        ctx.ellipse(at.x - wdt * 0.08, at.y - wdt * 0.02, wdt * 0.34, wdt * 0.085, -0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(210,170,255,0.8)";
        ctx.beginPath();
        ctx.ellipse(at.x - wdt * 0.18, at.y - wdt * 0.045, wdt * 0.13, wdt * 0.028, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      },
    });
  }

  // Rival karts.
  for (const r of state.rivals) {
    const dz = r.dist - state.playerDist;
    if (dz <= -60 || dz > DRAW_DIST * SEG_LEN * 0.95) continue;
    const at = screenAt(r.dist, r.offset);
    const wdt = clamp(905 * at.scale * W / 2, 0, 430);
    if (wdt < 6) continue;
    drawables.push({
      dz, clip: at.seg.clip,
      draw: () => drawKart(ctx, at.x, at.y, wdt, r.racer, {
        time: state.time, number: r.number, name: r.racer.name,
        steer: r.steerVis || 0,
        boost: r.boostT > 0 ? 1 : 0,
        shield: r.shieldT > 0,
        spin: r.spinT > 0 ? Math.sin((1.6 - r.spinT) * 9) * 0.9 : 0,
        bounce: Math.abs(Math.sin(state.time * 14 + r.number * 2)) * wdt * 0.008,
      }),
    });
  }

  // Bubble torpedoes.
  for (const p of state.projectiles) {
    const dz = p.dist - state.playerDist;
    if (dz <= -120 || dz > DRAW_DIST * SEG_LEN) continue;
    const at = screenAt(p.dist, p.offset);
    const r = clamp(252 * at.scale * W / 2, 4, 92);
    drawables.push({
      dz, clip: at.seg.clip,
      draw: () => {
        ctx.save();
        for (let i = 1; i <= 4; i++) {
          ctx.fillStyle = `rgba(140,225,255,${0.30 - i * 0.06})`;
          ctx.beginPath();
          ctx.arc(at.x + Math.sin(state.time * 16 + i) * r * 0.16, at.y - r * 1.15 + i * r * 0.42, r * (0.62 - i * 0.1), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        drawItemIcon(ctx, "bubble", at.x, at.y - r * 1.15, r * 2.1, state.time);
      },
    });
  }

  drawables.sort((a, b) => b.dz - a.dz);
  for (const d of drawables) {
    ctx.save();
    if (d.clip > 0 && d.clip < H) {
      ctx.beginPath();
      ctx.rect(0, 0, W, d.clip);
      ctx.clip();
    }
    d.draw();
    ctx.restore();
  }

  // Particles (screen space: exhaust, sparks, confetti, splashes).
  for (const p of state.particles) {
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    if (p.shape === "rect") {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot || 0);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else if (p.shape === "star") {
      drawStar(ctx, p.x, p.y, p.size);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (p.grow ? 1.6 - alpha * 0.6 : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // The player's own kart, big at the bottom centre.
  if (state.mode === "race" || state.mode === "countdown") {
    const bounce = state.speed > 200 ? Math.abs(Math.sin(state.time * 16)) * 2.2 : Math.sin(state.time * 22) * (state.mode === "countdown" ? 1.6 : 0);
    drawKart(ctx, W / 2 + state.steerVis * 16, H - 54, 348, state.allRacers[0], {
      time: state.time, number: 8, steer: state.steerVis,
      boost: state.boostT > 0 ? 1 : 0,
      shield: state.shieldT > 0,
      spin: state.spinT > 0 ? Math.sin((1.5 - state.spinT) * 9) * 0.95 : 0,
      bounce,
    });
    // Magnet field ring.
    if (state.magnetT > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(239,71,111,${0.45 + Math.sin(state.time * 6) * 0.2})`;
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.ellipse(W / 2, H - 120, 250 + Math.sin(state.time * 4) * 14, 120, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Boost speed lines.
    if (state.boostT > 0) {
      ctx.save();
      ctx.strokeStyle = "rgba(255,246,229,0.5)";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2 + state.time * 2;
        const r0 = 330 + ((i * 67 + state.time * 900) % 190);
        const cx = W / 2 + Math.cos(a) * r0 * 1.35;
        const cy = H / 2 + Math.sin(a) * r0 * 0.8;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * 74, cy + Math.sin(a) * 44);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Soft vignette.
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, "rgba(12,2,30,0)");
  vig.addColorStop(1, "rgba(12,2,30,0.36)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  ctx.restore();

  if (state.mode === "title") drawTitle(ctx, state);
  else if (state.mode === "results") drawResults(ctx, state);
  else drawHUD(ctx, state);

  if (state.paused && state.mode === "race") {
    ctx.fillStyle = "rgba(18,6,36,0.55)";
    ctx.fillRect(0, 0, W, H);
    panel(ctx, W / 2 - 230, H / 2 - 110, 460, 220, 0.85);
    text(ctx, "⏸  PAUSED", W / 2, H / 2 - 52, { size: 44, weight: 900, italic: true, color: "#ffffff" });
    text(ctx, "P — resume      R — restart race", W / 2, H / 2 + 6, { size: 18, weight: 700, color: "#ffe9b8" });
    text(ctx, "M — mute      SPACE — use item", W / 2, H / 2 + 40, { size: 18, weight: 700, color: "#cdbcf0" });
  }
}

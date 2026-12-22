// Procedural kart and item artwork. Every kart is drawn from shapes:
// chunky rear tyres, a rounded body shell, spoiler, seat, driver with a
// glossy helmet, exhausts, boost flames, shield bubble and spin stars.

import { ITEMS } from "./config.js";

export function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * f)));
  return `rgb(${r},${g},${b})`;
}

// Draw a kart seen from behind. (x, y) is the ground contact centre,
// w is the kart width in pixels. opts: steer (-1..1), spin (radians),
// boost (0..1 flame), shield (bool), name (string|null), time, bounce.
export function drawKart(ctx, x, y, w, racer, opts = {}) {
  const h = w * 0.74;
  const steer = opts.steer || 0;
  const t = opts.time || 0;
  const bounce = opts.bounce || 0;

  ctx.save();
  ctx.translate(x, y);
  if (opts.spin) ctx.rotate(opts.spin);
  ctx.rotate(steer * 0.055);

  // Ground shadow.
  ctx.fillStyle = "rgba(10,4,28,0.42)";
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.015, w * 0.52, h * 0.085, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(steer * w * 0.02, -bounce);

  const tyre = (cx, cy, tw, th) => {
    ctx.fillStyle = "#191423";
    rr(ctx, cx - tw / 2, cy - th / 2, tw, th, tw * 0.34);
    ctx.fill();
    ctx.fillStyle = "#2c2440";
    rr(ctx, cx - tw * 0.36, cy - th * 0.42, tw * 0.72, th * 0.84, tw * 0.26);
    ctx.fill();
    ctx.fillStyle = "#cfd6e4";
    ctx.beginPath();
    ctx.arc(cx, cy, tw * 0.21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = racer.body;
    ctx.beginPath();
    ctx.arc(cx, cy, tw * 0.11, 0, Math.PI * 2);
    ctx.fill();
  };

  // Front tyres peeking out, then the big rear pair.
  tyre(-w * 0.40, -h * 0.20, w * 0.17, h * 0.34);
  tyre(w * 0.40, -h * 0.20, w * 0.17, h * 0.34);
  tyre(-w * 0.425, -h * 0.21, w * 0.21, h * 0.44);
  tyre(w * 0.425, -h * 0.21, w * 0.21, h * 0.44);

  // Body shell: a rounded trapezoid, lighter on top.
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.62, 0, -h * 0.05);
  bodyGrad.addColorStop(0, shade(racer.body, 1.18));
  bodyGrad.addColorStop(0.55, racer.body);
  bodyGrad.addColorStop(1, racer.dark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.40, -h * 0.06);
  ctx.quadraticCurveTo(-w * 0.44, -h * 0.44, -w * 0.30, -h * 0.52);
  ctx.lineTo(w * 0.30, -h * 0.52);
  ctx.quadraticCurveTo(w * 0.44, -h * 0.44, w * 0.40, -h * 0.06);
  ctx.quadraticCurveTo(0, h * 0.03, -w * 0.40, -h * 0.06);
  ctx.closePath();
  ctx.fill();

  // Racing stripe + side pods.
  ctx.fillStyle = racer.accent;
  ctx.beginPath();
  ctx.moveTo(-w * 0.085, -h * 0.52);
  ctx.lineTo(w * 0.085, -h * 0.52);
  ctx.lineTo(w * 0.115, -h * 0.05);
  ctx.lineTo(-w * 0.115, -h * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = shade(racer.body, 0.82);
  rr(ctx, -w * 0.42, -h * 0.30, w * 0.17, h * 0.17, w * 0.05); ctx.fill();
  rr(ctx, w * 0.25, -h * 0.30, w * 0.17, h * 0.17, w * 0.05); ctx.fill();

  // Exhaust pipes.
  for (const sx of [-0.17, 0.17]) {
    ctx.fillStyle = "#8d99ae";
    rr(ctx, sx * w - w * 0.045, -h * 0.20, w * 0.09, h * 0.13, w * 0.03);
    ctx.fill();
    ctx.fillStyle = "#23202e";
    ctx.beginPath();
    ctx.ellipse(sx * w, -h * 0.085, w * 0.033, h * 0.028, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Boost flames streaming from the exhausts.
  if (opts.boost > 0) {
    for (const sx of [-0.20, 0.20]) {
      const flick = 0.8 + 0.4 * Math.sin(t * 47 + sx * 40) * Math.random();
      const fl = w * 0.34 * opts.boost * flick;
      const fx = sx * w, fy = -h * 0.19;
      const grad = ctx.createLinearGradient(fx, fy, fx, fy + fl);
      grad.addColorStop(0, "rgba(255,230,150,0.98)");
      grad.addColorStop(0.30, "rgba(255,140,20,0.95)");
      grad.addColorStop(1, "rgba(255,60,40,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx - w * 0.10, fy);
      ctx.quadraticCurveTo(fx + Math.sign(sx) * w * 0.10, fy + fl * 0.55, fx + Math.sign(sx) * w * 0.05, fy + fl);
      ctx.quadraticCurveTo(fx - Math.sign(sx) * w * 0.02, fy + fl * 0.5, fx + w * 0.10, fy);
      ctx.closePath();
      ctx.fill();
    }
  }


  // Number plate.
  ctx.fillStyle = "#fff8ea";
  rr(ctx, -w * 0.105, -h * 0.40, w * 0.21, h * 0.20, w * 0.035);
  ctx.fill();
  ctx.strokeStyle = racer.dark;
  ctx.lineWidth = Math.max(1, w * 0.012);
  ctx.stroke();
  if (opts.number != null && w > 70) {
    ctx.fillStyle = "#2b2140";
    ctx.font = `900 ${w * 0.145}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(opts.number), 0, -h * 0.295);
  }

  // Seat back.
  ctx.fillStyle = "#2b2140";
  rr(ctx, -w * 0.21, -h * 0.72, w * 0.42, h * 0.34, w * 0.09);
  ctx.fill();
  ctx.fillStyle = "#3d2f5c";
  rr(ctx, -w * 0.17, -h * 0.69, w * 0.34, h * 0.27, w * 0.07);
  ctx.fill();

  // Driver: suit, arms to the wheel, glossy helmet.
  ctx.fillStyle = racer.dark;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.60, w * 0.155, h * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = racer.dark;
  ctx.lineWidth = w * 0.075;
  ctx.lineCap = "round";
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * w * 0.12, -h * 0.62);
    ctx.quadraticCurveTo(s * w * 0.24, -h * 0.58, s * w * 0.20, -h * 0.47);
    ctx.stroke();
  }
  const helmR = w * 0.165;
  const helmY = -h * 0.92;
  const helmGrad = ctx.createRadialGradient(-helmR * 0.4, helmY - helmR * 0.5, helmR * 0.2, 0, helmY, helmR * 1.25);
  helmGrad.addColorStop(0, shade(racer.helmet, 1.25));
  helmGrad.addColorStop(1, shade(racer.helmet, 0.78));
  ctx.fillStyle = helmGrad;
  ctx.beginPath();
  ctx.arc(0, helmY, helmR, 0, Math.PI * 2);
  ctx.fill();
  // Helmet stripe + visor band seen from behind.
  ctx.fillStyle = racer.body;
  ctx.beginPath();
  ctx.ellipse(0, helmY - helmR * 0.12, helmR * 0.34, helmR * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(24,16,44,0.85)";
  rr(ctx, -helmR * 0.98, helmY + helmR * 0.28, helmR * 1.96, helmR * 0.34, helmR * 0.16);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.ellipse(-helmR * 0.45, helmY - helmR * 0.48, helmR * 0.30, helmR * 0.16, -0.6, 0, Math.PI * 2);
  ctx.fill();

  // Spoiler on struts above the seat sides.
  ctx.fillStyle = "#2b2140";
  rr(ctx, -w * 0.28, -h * 0.72, w * 0.05, h * 0.20, w * 0.02); ctx.fill();
  rr(ctx, w * 0.23, -h * 0.72, w * 0.05, h * 0.20, w * 0.02); ctx.fill();
  const spoilGrad = ctx.createLinearGradient(0, -h * 0.82, 0, -h * 0.70);
  spoilGrad.addColorStop(0, shade(racer.body, 1.22));
  spoilGrad.addColorStop(1, racer.dark);
  ctx.fillStyle = spoilGrad;
  rr(ctx, -w * 0.43, -h * 0.82, w * 0.86, h * 0.105, w * 0.045);
  ctx.fill();
  ctx.fillStyle = racer.accent;
  rr(ctx, -w * 0.43, -h * 0.82, w * 0.86, h * 0.03, w * 0.02);
  ctx.fill();

  // Pearl shield bubble.
  if (opts.shield) {
    const pulse = 1 + Math.sin(t * 5) * 0.02;
    const sg = ctx.createRadialGradient(-w * 0.18, -h * 0.72, w * 0.08, 0, -h * 0.48, w * 0.62 * pulse);
    sg.addColorStop(0, "rgba(190,255,240,0.10)");
    sg.addColorStop(0.8, "rgba(110,240,220,0.16)");
    sg.addColorStop(1, "rgba(110,240,220,0.5)");
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(0, -h * 0.48, w * 0.52 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(190,255,244,0.8)";
    ctx.lineWidth = Math.max(1.5, w * 0.012);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.beginPath();
    ctx.ellipse(-w * 0.30, -h * 0.86, w * 0.10, h * 0.05, -0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Spin stars orbiting the helmet.
  if (opts.spin) {
    ctx.fillStyle = "#ffd166";
    for (let i = 0; i < 3; i++) {
      const a = t * 9 + i * (Math.PI * 2 / 3);
      const sx = Math.cos(a) * w * 0.30;
      const sy = helmY - helmR * 0.7 + Math.sin(a) * h * 0.05;
      drawStar(ctx, sx, sy, w * 0.055);
    }
  }

  ctx.restore();

  // Name tag floats above the kart (not rotated with it).
  if (opts.name && w > 64) {
    ctx.save();
    ctx.font = `700 ${Math.max(12, Math.min(19, w * 0.085))}px "Segoe UI", Arial, sans-serif`;
    const tw = ctx.measureText(opts.name).width + 16;
    const ty = y - h * 1.13;
    ctx.fillStyle = "rgba(20,10,42,0.62)";
    rr(ctx, x - tw / 2, ty - 12, tw, 24, 12);
    ctx.fill();
    ctx.fillStyle = "#fff6e5";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(opts.name, x, ty + 1);
    ctx.restore();
  }
}

export function drawStar(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

// Item icons, drawn centred at (x, y) inside a box of `size`.
export function drawItemIcon(ctx, type, x, y, size, time = 0) {
  const s = size;
  ctx.save();
  ctx.translate(x, y);
  if (type === "turbo") {
    // Starfruit flame.
    const flick = 1 + Math.sin(time * 18) * 0.06;
    const grad = ctx.createLinearGradient(0, -s * 0.42, 0, s * 0.42);
    grad.addColorStop(0, "#ffe66d");
    grad.addColorStop(0.55, "#ff9f1c");
    grad.addColorStop(1, "#f43f3f");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.46 * flick);
    ctx.quadraticCurveTo(s * 0.34, -s * 0.08, s * 0.26, s * 0.24);
    ctx.quadraticCurveTo(s * 0.16, s * 0.46, 0, s * 0.46);
    ctx.quadraticCurveTo(-s * 0.16, s * 0.46, -s * 0.26, s * 0.24);
    ctx.quadraticCurveTo(-s * 0.34, -s * 0.08, 0, -s * 0.46 * flick);
    ctx.fill();
    ctx.fillStyle = "#fff6d8";
    ctx.beginPath();
    ctx.ellipse(0, s * 0.18, s * 0.11, s * 0.19, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === "bubble") {
    const grad = ctx.createRadialGradient(-s * 0.14, -s * 0.16, s * 0.05, 0, 0, s * 0.44);
    grad.addColorStop(0, "rgba(255,255,255,0.95)");
    grad.addColorStop(0.35, "rgba(140,225,255,0.75)");
    grad.addColorStop(1, "rgba(40,140,230,0.9)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.40, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(220,248,255,0.95)";
    ctx.lineWidth = s * 0.045;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(-s * 0.15, -s * 0.18, s * 0.11, s * 0.06, -0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff5a4e";
    drawStar(ctx, s * 0.05, s * 0.06, s * 0.16);
  } else if (type === "slick") {
    ctx.fillStyle = "#2a0a4a";
    ctx.beginPath();
    ctx.ellipse(0, s * 0.16, s * 0.42, s * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7209b7";
    ctx.beginPath();
    ctx.ellipse(-s * 0.08, s * 0.10, s * 0.30, s * 0.16, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(190,140,255,0.85)";
    ctx.beginPath();
    ctx.ellipse(-s * 0.16, s * 0.05, s * 0.13, s * 0.05, -0.3, 0, Math.PI * 2);
    ctx.fill();
    // Drip rising from the puddle.
    ctx.fillStyle = "#3c096c";
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.44);
    ctx.quadraticCurveTo(s * 0.16, -s * 0.12, s * 0.13, s * 0.02);
    ctx.quadraticCurveTo(0, s * 0.12, -s * 0.13, s * 0.02);
    ctx.quadraticCurveTo(-s * 0.16, -s * 0.12, 0, -s * 0.44);
    ctx.fill();
  } else if (type === "shield") {
    const grad = ctx.createLinearGradient(0, -s * 0.44, 0, s * 0.46);
    grad.addColorStop(0, "#c8fff2");
    grad.addColorStop(1, "#2ec4b6");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.44);
    ctx.quadraticCurveTo(s * 0.38, -s * 0.30, s * 0.36, -s * 0.02);
    ctx.quadraticCurveTo(s * 0.34, s * 0.30, 0, s * 0.48);
    ctx.quadraticCurveTo(-s * 0.34, s * 0.30, -s * 0.36, -s * 0.02);
    ctx.quadraticCurveTo(-s * 0.38, -s * 0.30, 0, -s * 0.44);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.ellipse(-s * 0.13, -s * 0.14, s * 0.09, s * 0.17, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff6d8";
    drawStar(ctx, s * 0.08, s * 0.08, s * 0.13);
  } else if (type === "magnet") {
    ctx.lineWidth = s * 0.24;
    ctx.lineCap = "butt";
    ctx.strokeStyle = "#ef476f";
    ctx.beginPath();
    ctx.arc(0, -s * 0.02, s * 0.27, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-s * 0.27, -s * 0.02); ctx.lineTo(-s * 0.27, s * 0.30);
    ctx.moveTo(s * 0.27, -s * 0.02); ctx.lineTo(s * 0.27, s * 0.30);
    ctx.stroke();
    ctx.fillStyle = "#f1fa8c";
    ctx.fillRect(-s * 0.39, s * 0.16, s * 0.24, s * 0.20);
    ctx.fillRect(s * 0.15, s * 0.16, s * 0.24, s * 0.20);
    ctx.fillStyle = "#ffd166";
    drawStar(ctx, 0, -s * 0.30, s * 0.13);
  }
  ctx.restore();
  void ITEMS;
}

// A spinning golden coin, centred at (x, y).
export function drawCoin(ctx, x, y, r, time = 0, phase = 0) {
  const squash = Math.abs(Math.cos(time * 4.2 + phase));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(0.25 + squash * 0.75, 1);
  const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.15, 0, 0, r);
  grad.addColorStop(0, "#fff3b0");
  grad.addColorStop(0.6, "#ffd166");
  grad.addColorStop(1, "#e09f00");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#b97e00";
  ctx.lineWidth = Math.max(1, r * 0.09);
  ctx.stroke();
  ctx.fillStyle = "#e09f00";
  drawStar(ctx, 0, 0, r * 0.52);
  ctx.restore();
}

// A floating item box: translucent cube with a glowing question star.
export function drawItemBox(ctx, x, y, size, time = 0, phase = 0) {
  const bob = Math.sin(time * 2.6 + phase) * size * 0.07;
  const s = size;
  ctx.save();
  ctx.translate(x, y + bob);
  // Halo.
  const halo = ctx.createRadialGradient(0, 0, s * 0.1, 0, 0, s * 0.95);
  halo.addColorStop(0, "rgba(255,209,102,0.40)");
  halo.addColorStop(1, "rgba(255,209,102,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.95, 0, Math.PI * 2);
  ctx.fill();
  // Cube faces (simple isometric-ish).
  const d = s * 0.16;
  ctx.fillStyle = "rgba(76,201,240,0.88)";
  rr(ctx, -s / 2, -s / 2, s, s, s * 0.14);
  ctx.fill();
  ctx.fillStyle = "rgba(180,240,255,0.95)";
  ctx.beginPath();
  ctx.moveTo(-s / 2, -s / 2);
  ctx.lineTo(-s / 2 + d, -s / 2 - d);
  ctx.lineTo(s / 2 + d, -s / 2 - d);
  ctx.lineTo(s / 2, -s / 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(30,120,200,0.9)";
  ctx.beginPath();
  ctx.moveTo(s / 2, -s / 2);
  ctx.lineTo(s / 2 + d, -s / 2 - d);
  ctx.lineTo(s / 2 + d, s / 2 - d);
  ctx.lineTo(s / 2, s / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = Math.max(1.2, s * 0.035);
  rr(ctx, -s / 2, -s / 2, s, s, s * 0.14);
  ctx.stroke();
  ctx.fillStyle = "#fff6d8";
  ctx.font = `900 ${s * 0.72}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("?", 0, s * 0.04);
  ctx.restore();
}

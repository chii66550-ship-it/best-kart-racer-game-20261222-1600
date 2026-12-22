// Track construction for Lantern Bay: a dusk coastal loop that climbs from
// the harbour grandstand, sweeps along the beach, winds up through pine
// hills and drops back through the lantern-lit town to the start gantry.
//
// The road is a list of segments. Each segment knows its curve (how hard
// the road bends) and the world Y of both ends (the hills). Roadside
// sprites, item boxes and coin trails are attached to segments so the
// renderer can paint them in painter's order.

import { SEG_LEN, RUMBLE, mulberry } from "./config.js";

const LENGTH = { short: 14, medium: 24, long: 38 };
const CURVE = { easy: 2, medium: 4, hard: 6 };
const HILL = { low: 16, medium: 34, high: 58 };

export function buildTrack() {
  const segments = [];
  const pickups = [];
  const rand = mulberry(20261223);

  const lastY = () => (segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y);

  function addSegment(curve, y) {
    const n = segments.length;
    segments.push({
      index: n,
      curve,
      p1: { world: { x: 0, y: lastY(), z: n * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
      sprites: [],
      clip: 0,
      fog: 0,
      looped: false,
      color: Math.floor(n / RUMBLE) % 2,
    });
  }

  function addRoad(enter, hold, leave, curve, height) {
    const startY = lastY();
    const endY = startY + height * SEG_LEN * 0.06;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++)
      addSegment(curve * (n / enter), startY + (endY - startY) * ease(n / enter));
    for (let n = 0; n < hold; n++)
      addSegment(curve, startY + (endY - startY) * ease((enter + n) / total));
    for (let n = 0; n < leave; n++)
      addSegment(curve * (1 - n / leave), startY + (endY - startY) * ease((enter + hold + n) / total));
  }
  const ease = (t) => -Math.cos(t * Math.PI) / 2 + 0.5;

  // --- the lap, section by section -------------------------------------
  addRoad(LENGTH.medium, LENGTH.medium, LENGTH.medium, 0, 0);            // harbour straight
  addRoad(LENGTH.short, LENGTH.short, LENGTH.short, CURVE.easy, HILL.low); // gentle right, rising
  addRoad(LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.medium, HILL.medium); // beach sweeper
  addRoad(LENGTH.short, LENGTH.short, LENGTH.short, -CURVE.easy, -HILL.low);       // left kink
  addRoad(LENGTH.long, LENGTH.medium, LENGTH.long, CURVE.hard, HILL.high);         // cliff climb
  addRoad(LENGTH.short, LENGTH.short, LENGTH.short, -CURVE.medium, 0);             // pine switchback
  addRoad(LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.medium, -HILL.medium);// downhill sweep
  addRoad(LENGTH.short, LENGTH.medium, LENGTH.short, 0, -HILL.low);                // dip straight
  addRoad(LENGTH.medium, LENGTH.short, LENGTH.medium, -CURVE.hard, HILL.low);      // tight left hairpin-ish
  addRoad(LENGTH.short, LENGTH.short, LENGTH.short, CURVE.easy, 0);                 // lantern lane
  addRoad(LENGTH.long, LENGTH.long, LENGTH.long, CURVE.medium, HILL.medium);        // town esses climb
  addRoad(LENGTH.short, LENGTH.short, LENGTH.short, -CURVE.easy, -HILL.low);
  addRoad(LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.hard, -HILL.high);    // plunge to the bay
  addRoad(LENGTH.short, LENGTH.medium, LENGTH.short, CURVE.easy, 0);                // final bend
  addRoad(LENGTH.medium, LENGTH.short, LENGTH.medium, 0, 0);                        // run to the gantry

  // Ease the very end back to the start height so the loop joins smoothly.
  const n = segments.length;
  const joinY = segments[n - 1].p2.world.y;
  for (let i = 0; i < 40 && i < n; i++) {
    const seg = segments[n - 1 - i];
    const t = i / 40;
    seg.p2.world.y *= t;
    seg.p1.world.y *= Math.min(1, (i + 1) / 40);
  }
  void joinY;

  const trackLength = n * SEG_LEN;

  // --- roadside dressing -------------------------------------------------
  const billboardWords = ["LANTERN BAY", "TURBO COLA", "STARFRUIT GP", "PEARL TYRES", "BUBBLE BAY", "MOMO MOTORS"];
  let billboardIx = 0;

  function zoneOf(i) {
    const f = i / n;
    if (f < 0.10 || f > 0.93) return "harbour";
    if (f < 0.34) return "beach";
    if (f < 0.62) return "pines";
    return "town";
  }

  for (let i = 6; i < n; i++) {
    const seg = segments[i];
    const zone = zoneOf(i);
    // Lantern poles line the whole course, alternating sides.
    if (i % 9 === 0) seg.sprites.push({ type: "lantern", offset: (i % 18 === 0 ? -1.45 : 1.45), w: 620 });
    if (i % 3 !== 0) continue;
    const side = rand() < 0.5 ? -1 : 1;
    const off = side * (1.75 + rand() * 2.0);
    const r = rand();
    if (zone === "harbour") {
      if (r < 0.15) seg.sprites.push({ type: "grandstand", offset: side * 3.1, w: 2600 });
      else if (r < 0.48) seg.sprites.push({ type: "billboard", offset: off, w: 1900, text: billboardWords[billboardIx++ % billboardWords.length] });
      else seg.sprites.push({ type: "palm", offset: off, w: 1250 });
    } else if (zone === "beach") {
      if (r < 0.55) seg.sprites.push({ type: "palm", offset: off, w: 1150 + rand() * 450 });
      else if (r < 0.78) seg.sprites.push({ type: "umbrella", offset: side * (1.8 + rand()), w: 900 });
      else seg.sprites.push({ type: "rock", offset: off, w: 950 });
    } else if (zone === "pines") {
      if (r < 0.62) seg.sprites.push({ type: "pine", offset: off, w: 1250 + rand() * 550 });
      else if (r < 0.82) seg.sprites.push({ type: "rock", offset: off, w: 1050 });
      else seg.sprites.push({ type: "sign", offset: side * 1.55, w: 720 });
    } else {
      if (r < 0.4) seg.sprites.push({ type: "billboard", offset: off, w: 1900, text: billboardWords[billboardIx++ % billboardWords.length] });
      else if (r < 0.68) seg.sprites.push({ type: "lanternTree", offset: off, w: 1300 });
      else seg.sprites.push({ type: "palm", offset: off, w: 1200 });
    }
    // A second, farther silhouette on the other side for depth.
    if (rand() < 0.55) {
      const far = -side * (3.6 + rand() * 2.6);
      const type = zone === "pines" ? "pine" : zone === "beach" ? "palm" : "lanternTree";
      seg.sprites.push({ type, offset: far, w: 1500 + rand() * 700 });
    }
  }

  // --- pickups: item-box rows and coin trails ---------------------------
  for (let i = 46; i < n - 20; i += 58) {
    for (const off of [-0.52, 0, 0.52])
      pickups.push({ kind: "box", seg: i, z: i * SEG_LEN, offset: off, taken: 0, spin: rand() * 6.28 });
  }
  for (let i = 30; i < n - 24; i += 44) {
    const baseOff = -0.55 + rand() * 1.1;
    const bend = (rand() - 0.5) * 0.09;
    for (let k = 0; k < 6; k++) {
      const segIx = i + k * 3;
      pickups.push({
        kind: "coin", seg: segIx, z: segIx * SEG_LEN,
        offset: Math.max(-0.8, Math.min(0.8, baseOff + bend * k * k)),
        taken: 0, spin: rand() * 6.28,
      });
    }
  }

  // --- minimap outline ----------------------------------------------------
  // Integrate the curve into a heading, rescale so the heading closes a
  // full turn, then remove the linear drift so the outline is a loop.
  const raw = [];
  let heading = 0, mx = 0, my = 0, totalCurve = 0;
  for (const s of segments) totalCurve += s.curve;
  const turnScale = totalCurve > 40 ? (Math.PI * 2) / totalCurve : 0.0016;
  for (const s of segments) {
    heading += s.curve * turnScale;
    mx += Math.sin(heading);
    my -= Math.cos(heading);
    raw.push({ x: mx, y: my });
  }
  const endX = raw[raw.length - 1].x, endY = raw[raw.length - 1].y;
  const mapPoints = raw.map((p, i) => ({
    x: p.x - endX * (i / raw.length),
    y: p.y - endY * (i / raw.length),
  }));

  return { segments, pickups, trackLength, mapPoints };
}

export function findSegment(segments, z) {
  const n = segments.length;
  const ix = Math.floor(z / SEG_LEN) % n;
  return segments[(ix + n) % n];
}

// Shortest signed distance from a to b around the loop.
export function wrapDelta(delta, trackLength) {
  let d = delta % trackLength;
  if (d > trackLength / 2) d -= trackLength;
  if (d < -trackLength / 2) d += trackLength;
  return d;
}

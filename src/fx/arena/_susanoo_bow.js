// Sasuke's Susanoo with the bow (Five Kage Summit form, Manga 478-482 / Shippuden 207-214), drawn for the 2.5D stage
// (2026-11-28). Our own pixel drawing after the panels: a hunched, purple, still half-built Susanoo (ribs, spine, cowled
// skull with a long jaw and a swept-back crest, armoured shoulders) that grows round him; the bow is formed in its LEFT
// hand, the right hand draws the string. Three anchors are kept apart: the bow hand (the grip, where the server spawns
// the arrow: BOW_FROM studs in front at BOW_LIFT px), the string with its nock, and the arrow lying between them. On the
// release the arrow leaves the picture (the server's projectile takes over at the grip) and the string snaps back.
//
// Two layers per view: "back" (behind the player's sprite) and "front" (in front of it). Which arm is in which layer
// follows the hand that holds it: facing right the bow arm is the far arm, facing left the near one (so the left view
// is its own drawing, not a mirror). Facing the camera the bow is held out toward the viewer; facing away Susanoo's
// back is between the camera and Sasuke (drawn see-through) and the bow is beyond.
import { H, rnd } from "./_fx.js";

export const BOW_FROM = 3.5; // studs in front of the caster: the grip (and the arrow's start)
export const BOW_LIFT = 84; // px above the floor: the grip's height (the arrow flies at this height)
const SPP = 10.7 / 72, FWD = BOW_FROM / SPP, DEPTH = FWD * Math.sin((50 * Math.PI) / 180);
const P = { out: H("#22084e"), deep: H("#3c1288"), fill: H("#6a2ed8"), rim: H("#e4ccff"), bone: H("#c4a0ff"), glow: H("#f8f0ff"), flame: H("#a070ff"), eye: H("#ffffff") };

// ---- a small mask rasterizer for crisp parts: fill, a light rim inside the edge, a dark outline outside
export class Mask {
  constructor() { this.s = new Set(); }
  key(x, y) { return (x + 512) * 4096 + (y + 512); }
  add(x, y) { this.s.add(this.key(Math.round(x), Math.round(y))); return this; }
  has(x, y) { return this.s.has(this.key(x, y)); }
  each(fn) { for (const k of this.s) fn(Math.floor(k / 4096) - 512, (k % 4096) - 512); }
  ellipse(cx, cy, rx, ry) {
    if (rx < 0.5 || ry < 0.5) return this;
    for (let y = -Math.ceil(ry); y <= ry; y++) for (let x = -Math.ceil(rx); x <= rx; x++) if ((x / rx) ** 2 + (y / ry) ** 2 <= 1) this.add(cx + x, cy + y);
    return this;
  }
  poly(pts) {
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
      let ins = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins; }
      if (ins) this.add(x, y);
    }
    return this;
  }
  seg(x0, y0, x1, y1, w0, w1 = w0) {
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-9, R = Math.max(w0, w1) / 2 + 1;
    for (let y = Math.floor(Math.min(y0, y1) - R); y <= Math.ceil(Math.max(y0, y1) + R); y++) for (let x = Math.floor(Math.min(x0, x1) - R); x <= Math.ceil(Math.max(x0, x1) + R); x++) {
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L2)), ex = x0 + dx * t - x, ey = y0 + dy * t - y;
      if (ex * ex + ey * ey <= ((w0 + (w1 - w0) * t) / 2) ** 2) this.add(x, y);
    }
    return this;
  }
}
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// alpha: a number or fn(x, y); the bottom of the body fades out (it grows out of the chakra round him)
export function ink(p, m, a, { fill = P.fill, rim = P.rim, out = P.out, fa = 0.62, ra = 0.95, oa = 0.9 } = {}) {
  const A = typeof a === "function" ? a : () => a;
  m.each((x, y) => { const edge = N4.some(([dx, dy]) => !m.has(x + dx, y + dy)); const k = A(x, y); if (k > 0.01) p.blend(x, y, edge ? rim : fill, (edge ? ra : fa) * k); });
  const done = new Set();
  m.each((x, y) => {
    for (const [dx, dy] of N4) {
      const k = m.key(x + dx, y + dy);
      if (!m.has(x + dx, y + dy) && !done.has(k)) { done.add(k); const q = A(x, y); if (q > 0.01) p.blend(x + dx, y + dy, out, oa * q); }
    }
  });
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x) => Math.max(0, Math.min(1, x));
const fadeUp = (k) => (x, y) => k * clamp((-y - 12) / 22);

// a quadratic curve's points (for the bow limbs)
export function quad(a, c, b, n = 14) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([lerp(lerp(a[0], c[0], t), lerp(c[0], b[0], t), t), lerp(lerp(a[1], c[1], t), lerp(c[1], b[1], t), t)]); }
  return pts;
}
// chakra flames licking up off a mask's top edge (u: the loop's phase)
function flames(p, m, u, k, seed = 0) {
  m.each((x, y) => {
    if (m.has(x, y - 1) || (x + seed + 600) % 3) return;
    const h = Math.round(2 + 5 * rnd(x * 7.1 + seed) * (0.6 + 0.4 * Math.sin(u * 6.283 * 2 + x * 0.7)));
    for (let i = 1; i <= h; i++) p.blend(x + Math.round(Math.sin(u * 6.283 + x + i * 0.6) * 0.6), y - i, i > h - 2 ? P.rim : P.flame, 0.6 * k * (1 - i / (h + 1)));
  });
}

// the anchors in side coordinates (facing +x): G grip, T1/T2 the bow's tips, N the nock (string + drawing hand), E elbow
function sideParts(s) {
  const G = [FWD, -BOW_LIFT];
  const d = s.draw;
  const tipX = G[0] - 5 - 3 * Math.max(0, d);
  return { G, T1: [tipX, G[1] - 32], T2: [tipX, G[1] + 30], N: [G[0] - 5 - 30 * d, G[1]], E: [lerp(12, -18, Math.max(0, d)), lerp(-92, -90, Math.max(0, d))] };
}
function drawBowSide(p, s, k, flip) {
  const X = (x) => (flip ? -x : x);
  const { G, T1, T2, N } = sideParts(s);
  const bow = new Mask();
  const limbs = [...quad([G[0], G[1]], [G[0] + 7, G[1] - 18], T1), ...quad([G[0], G[1]], [G[0] + 7, G[1] + 17], T2)];
  limbs.forEach(([x, y], i) => { const w = i % 15 < 4 ? 4 : i % 15 < 10 ? 3 : 2; bow.seg(X(x), y, X(x), y, w); });
  bow.seg(X(T1[0]), T1[1], X(T1[0] + 3), T1[1] - 3, 2).seg(X(T2[0]), T2[1], X(T2[0] + 3), T2[1] + 3, 2);
  ink(p, bow, k, { fill: P.bone, rim: P.glow, fa: 0.85, ra: 1 });
  // the string: two straight lines to the nock (bright, 1 px)
  p.line(X(T1[0]), T1[1], X(N[0]), N[1], P.glow, 0.9 * k);
  p.line(X(T2[0]), T2[1], X(N[0]), N[1], P.glow, 0.9 * k);
  if (s.arrow) {
    // the arrow on the string: shaft from the nock forward past the grip, a head of white light, flame fletching
    const L = 44, hx = N[0] + L;
    for (let x = N[0]; x <= hx - 6; x++) { p.blend(X(x), N[1], P.glow, k); p.blend(X(x), N[1] - 1, P.rim, 0.8 * k); }
    for (let i = 0; i < 7; i++) for (let j = -Math.floor((7 - i) / 2); j <= Math.floor((7 - i) / 2); j++) p.blend(X(hx - 7 + i), N[1] + j, i > 4 ? P.eye : P.glow, k);
    for (let i = 0; i < 6; i++) { p.blend(X(N[0] + i), N[1] - 2 - (i >> 1), P.flame, 0.8 * k); p.blend(X(N[0] + i), N[1] + 1 + (i >> 1), P.flame, 0.8 * k); }
    for (let i = 0; i < 10; i++) { const x = N[0] + 6 + rnd(i + s.u * 40) * (L - 14); p.blend(X(x), N[1] - 2 - Math.round(rnd(i * 3 + s.u * 17) * 2), P.flame, 0.7 * k); }
  }
  if (s.snap > 0) {
    const r = 3 + 6 * s.snap;
    for (let a = 0; a < 6.28; a += 0.4) p.line(X(G[0]), G[1], X(G[0] + Math.cos(a) * r), G[1] + Math.sin(a) * r, P.glow, 0.8 * (1 - s.snap * 0.5) * k);
  }
}
function drawArm(p, from, elbow, hand, k, flip, wide = 9) {
  if (k <= 0.01) return;
  const X = (x) => (flip ? -x : x);
  const m = new Mask().seg(X(from[0]), from[1], X(elbow[0]), elbow[1], wide, wide - 1).seg(X(elbow[0]), elbow[1], X(hand[0]), hand[1], wide - 1, wide - 2);
  m.ellipse(X(hand[0]), hand[1], 4, 5);
  ink(p, m, k, { fa: 0.6 });
  // bone lines along the arm (it is only half covered)
  p.line(X(from[0]), from[1], X(elbow[0]), elbow[1], P.bone, 0.7 * k);
  p.line(X(elbow[0]), elbow[1], X(hand[0]), hand[1], P.bone, 0.7 * k);
}
// body (torso, ribs, spine, head, shoulder) seen from the side
function drawBodySide(p, s, kSkel, kBody, flip) {
  const X = (x) => (flip ? -x : x);
  const torso = new Mask().poly([[-22, -16], [-30, -50], [-26, -82], [-12, -96], [6, -98], [18, -88], [16, -66], [10, -40], [2, -16]].map(([x, y]) => [X(x), y]));
  if (kBody > 0.01) { ink(p, torso, fadeUp(kBody), { fa: 0.56 }); if (kBody > 0.2) flames(p, torso, s.u, kBody, 3); }
  // spine and ribs (they appear first)
  p.line(X(-20), -18, X(-17), -94, P.bone, 0.95 * kSkel);
  p.line(X(-21), -18, X(-18), -94, P.deep, 0.8 * kSkel);
  for (let r = 0; r < 5; r++) { const y = -44 - r * 9; for (let x = -18; x <= 10 - r; x++) p.blend(X(x), y + Math.round(((x + 18) / 28) ** 2 * 6) - (r > 2 ? 1 : 0), P.bone, 0.9 * kSkel); }
  if (kBody <= 0.01) return;
  // the shoulder plate
  ink(p, new Mask().poly([[-8, -100], [14, -102], [24, -90], [18, -80], [-4, -82]].map(([x, y]) => [X(x), y])), kBody, { fa: 0.7, fill: P.deep });
  // the head: cowled skull, a long jaw forward, the crest swept back, one glowing eye
  const head = new Mask().ellipse(X(2), -110, 12, 11)
    .poly([[4, -106], [26, -102], [28, -95], [10, -93], [1, -98]].map(([x, y]) => [X(x), y]))
    .poly([[-6, -116], [-30, -128], [-22, -113], [-8, -105]].map(([x, y]) => [X(x), y]));
  ink(p, head, kBody, { fa: 0.62 });
  p.line(X(10), -97, X(25), -99, P.out, 0.8 * kBody);
  for (const [x, y] of [[12, -110], [13, -110], [14, -109], [15, -109]]) p.blend(X(x), y, P.eye, kBody);
}
// front (facing the camera; Susanoo's left = screen right) and back (facing away; its left = screen left)
function drawBodyFront(p, s, kSkel, kBody, back, alpha = 1) {
  const torso = new Mask().poly([[-34, -86], [-20, -97], [20, -97], [34, -86], [30, -60], [20, -30], [0, -16], [-20, -30], [-30, -60]]);
  if (kBody > 0.01) { ink(p, torso, fadeUp(kBody * alpha), { fa: back ? 0.34 : 0.56 }); if (kBody > 0.2) flames(p, torso, s.u, kBody * alpha, 5); }
  if (!back) {
    p.line(0, -90, 0, -34, P.bone, 0.9 * kSkel);
    for (let r = 0; r < 5; r++) { const y = -48 - r * 8; for (const sg of [-1, 1]) for (let x = 3; x <= 25 - r * 2; x++) p.blend(sg * x, y + Math.round((x / 25) ** 2 * 6), P.bone, 0.85 * kSkel); }
  } else {
    for (let y = -92; y <= -24; y += 3) { p.blend(0, y, P.bone, 0.9 * kSkel * alpha); p.blend(-1, y, P.bone, 0.6 * kSkel * alpha); p.blend(1, y, P.bone, 0.6 * kSkel * alpha); }
    for (const sg of [-1, 1]) for (let a = 0; a < 6.28; a += 0.12) p.blend(sg * 15 + Math.round(Math.cos(a) * 8), -74 + Math.round(Math.sin(a) * 11), P.bone, 0.6 * kSkel * alpha);
  }
  if (kBody <= 0.01) return;
  for (const sg of [-1, 1]) ink(p, new Mask().poly([[sg * 16, -99], [sg * 36, -95], [sg * 41, -83], [sg * 28, -80]]), kBody * alpha, { fa: 0.7, fill: P.deep });
  const head = new Mask().poly([[-14, -100], [-16, -114], [-8, -124], [0, -136], [8, -124], [16, -114], [14, -100]]).poly([[-10, -103], [10, -103], [7, -90], [-7, -90]]);
  ink(p, head, kBody * alpha, { fa: 0.66 });
  if (!back) {
    p.line(-10, -113, -4, -110, P.eye, kBody); p.line(4, -110, 10, -113, P.eye, kBody);
    p.line(-9, -112, -5, -110, P.glow, 0.7 * kBody); p.line(0, -122, 0, -107, P.deep, 0.6 * kBody);
    p.line(-6, -95, 6, -95, P.out, 0.8 * kBody);
  } else p.line(0, -132, 0, -102, P.bone, 0.6 * kBody * alpha);
}
// the bow seen end-on (toward or away from the camera): a slightly tilted bar through the grip, the arrow's head or tail
function drawBowEnd(p, s, G, k, toward) {
  if (k <= 0.01) return;
  const tilt = toward ? 0.62 : -0.45, len = 30 * k;
  const m = new Mask();
  for (let t = -1; t <= 1; t += 0.03) { const y = G[1] + t * len, x = G[0] + t * len * tilt; m.seg(x, y, x, y, Math.abs(t) < 0.2 ? 4 : 3); }
  ink(p, m, toward ? 0.8 * k : k, { fill: P.bone, rim: P.glow, fa: 0.85, ra: 1 });
  if (s.arrow) {
    if (toward) { for (let r = 4; r >= 1; r--) for (let a = 0; a < 6.28; a += 0.3) p.blend(G[0] + Math.round(Math.cos(a) * r), G[1] + Math.round(Math.sin(a) * r), r < 2 ? P.eye : P.glow, (0.4 + 0.15 * (4 - r)) * k); }
    else for (let i = -3; i <= 3; i++) { p.blend(G[0] + i, G[1] + 4, P.flame, 0.8 * k); p.blend(G[0], G[1] + 4 + i, P.flame, 0.8 * k); }
  }
  if (s.snap > 0) { const r = 3 + 7 * s.snap; for (let a = 0; a < 6.28; a += 0.4) p.line(G[0], G[1], G[0] + Math.cos(a) * r, G[1] + Math.sin(a) * r, P.glow, 0.8 * (1 - s.snap * 0.5) * k); }
}

// one layer of one view for a state s = { form 0..1, draw (string pulled, 0..1), arrow (on the string), snap 0..1, u }
export function susanoo(p, view, layer, s) {
  const kSkel = clamp(s.form / 0.35), kBody = clamp((s.form - 0.3) / 0.4), kArms = clamp((s.form - 0.62) / 0.38);
  if (view === "side" || view === "left") {
    const flip = view === "left";
    const { G, E, N } = sideParts(s);
    // facing right the bow arm (Susanoo's left) is the far one: behind, with the body; the drawing arm is near.
    // facing left it is the other way round.
    const bowLayer = flip ? "front" : "back", drawLayer = flip ? "back" : "front";
    if (layer === "back") drawBodySide(p, s, kSkel, kBody, flip);
    if (layer === bowLayer) { drawArm(p, [-2, -92], [12, -88], G, kArms, flip); drawBowSide(p, s, kArms, flip); }
    if (layer === drawLayer) drawArm(p, [6, -92], E, s.draw > 0.05 || s.snap > 0 ? N : [N[0] - 4, N[1] + 4], kArms, flip);
  } else if (view === "front") {
    const G = [0, -BOW_LIFT + DEPTH];
    if (layer === "back") { drawBodyFront(p, s, kSkel, kBody, false); drawArm(p, [-30, -88], [-36, -74], [-14, lerp(-80, -86, Math.max(0, s.draw))], kArms, false); }
    else { drawArm(p, [30, -88], [22, -76], [G[0] + 4, G[1] + 2], kArms, false, 10); drawBowEnd(p, s, G, kArms, true); }
  } else {
    const G = [0, -BOW_LIFT - DEPTH];
    if (layer === "back") {
      drawArm(p, [-30, -88], [-18, -96], [G[0] - 3, G[1] + 2], kArms, false, 8);
      drawBowEnd(p, s, G, kArms, false);
      drawArm(p, [30, -88], [30, -98], [12, lerp(-100, -96, Math.max(0, s.draw))], kArms, false, 8);
    } else drawBodyFront(p, s, kSkel, kBody, true, 0.75);
  }
}
// the books per layer: manifest (seal), draw (aim), full draw (tell, loop), release (shot), fade (after)
const BOOK = { cw: 170, ch: 150, ox: 85, oy: 142, views: true, left: true };
const RELEASE = [1, -0.3, 0.16, -0.08, 0.03, 0];
export function susanooBooks(layer) {
  return {
    sm: { ...BOOK, frames: 7, fps: 12, draw(p, u, i, v) { susanoo(p, v, layer, { form: u, draw: 0, arrow: false, snap: 0, u }); } },
    sd: { ...BOOK, frames: 7, fps: 15, draw(p, u, i, v) { susanoo(p, v, layer, { form: 1, draw: u, arrow: u > 0.12, snap: 0, u }); } },
    sf: { ...BOOK, frames: 4, fps: 10, loop: true, draw(p, u, i, v) { susanoo(p, v, layer, { form: 1, draw: 1 + 0.02 * Math.sin(u * 6.283), arrow: true, snap: 0, u }); } },
    sr: { ...BOOK, frames: 6, fps: 16, draw(p, u, i, v) { susanoo(p, v, layer, { form: 1, draw: RELEASE[i], arrow: false, snap: i < 2 ? (i + 1) / 2 : 0, u }); } },
    sx: { ...BOOK, frames: 7, fps: 12, draw(p, u, i, v) { susanoo(p, v, layer, { form: 1 - u, draw: 0, arrow: false, snap: 0, u }); } },
  };
}
// the arrow in flight: pointing +x, the pivot at the head (the server's projectile point), flames trailing
export const arrowBook = {
  cw: 100, ch: 26, ox: 92, oy: 13, frames: 4, fps: 16, loop: true,
  draw(p, u, i) {
    for (let x = -66; x <= -6; x++) { p.blend(x, 0, P.glow, 1); p.blend(x, -1, P.rim, 0.9); p.blend(x, 1, P.deep, 0.6); }
    for (let k = 0; k < 8; k++) for (let j = -Math.floor((8 - k) / 2); j <= Math.floor((8 - k) / 2); j++) p.blend(-8 + k, j, k > 5 ? P.eye : P.glow, 1);
    for (let k = 0; k < 9; k++) { p.blend(-66 + k, -2 - (k >> 1), P.flame, 0.9); p.blend(-66 + k, 1 + (k >> 1), P.flame, 0.9); }
    for (let k = 0; k < 26; k++) {
      const x = -6 - rnd(k + i * 31) * 84, w = 1 + Math.round(rnd(k * 7 + i) * 3 * (1 + x / 90));
      for (let y = -w; y <= w; y++) p.blend(Math.round(x), y + Math.round(Math.sin(u * 6.283 + k) * 1.2), Math.abs(y) < 1 ? P.rim : P.flame, 0.5 * (1 + x / 92));
    }
  },
};
// the bright point at the grip while the arrow lies on the string (the bow hand's anchor)
export const nockBook = {
  cw: 16, ch: 16, ox: 8, oy: 8, frames: 4, fps: 12, loop: true,
  draw(p, u) { const r = 3 + Math.round(Math.sin(u * 6.283) * 1.2); for (let k = -r; k <= r; k++) { p.blend(k, 0, P.eye, 1 - Math.abs(k) / (r + 1)); p.blend(0, k, P.eye, 1 - Math.abs(k) / (r + 1)); } },
};

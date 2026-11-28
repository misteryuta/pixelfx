// Itachi's Susanoo (Manga 392-393 against Sasuke; colours after the matching anime episodes) for the 2.5D stage
// (2026-11-28). Our own pixel drawing after the panels, not a copy: a red-orange upper body rising from his waist,
// hooded, a long jutting chin, two eyes, ribs under the cloth; its RIGHT hand holds the Totsuka gourd (the blade of
// liquid comes out of the gourd's mouth), its LEFT arm the Yata mirror (a round shield with a ring of beads).
// The arms, the gourd and the mirror are set in the giant's own space (forward, right, up) and projected per view, so
// the controls agree in all four directions; pieces nearer the camera than the caster go to the front layer.
//   pose: "totsuka" (the gourd held out toward the target, thrust on the attack, sealing), "yata" (the mirror held up
//   in front, the gourd back at its side)
import { H } from "./_fx.js";
import { Mask, ink } from "./_susanoo_bow.js";

export const GOURD_FROM = 3.0; // studs: the gourd's mouth in front of him (the blade's start on the server)
export const GOURD_LIFT = 70; // px: its height (the blade flies at this height)
export const MIRROR_FROM = 3.0, MIRROR_LIFT = 74;
const SPP = 10.7 / 72;
const C = { out: H("#3a0806"), deep: H("#6a0e08"), fill: H("#c8321e"), rim: H("#ffd2b8"), glow: H("#fff2e0"), eye: H("#fff8c0"), gourd: H("#b0702a"), gourdD: H("#5a3010"), mirror: H("#f0f4ff"), mirrorD: H("#7a8ab0") };
const SIN = Math.sin((50 * Math.PI) / 180);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x) => Math.max(0, Math.min(1, x));
const L3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const F = { side: [1, 0], left: [-1, 0], front: [0, 1], back: [0, -1] };
function proj(view, [a, b, h]) { const [fx, fz] = F[view], rx = -fz, rz = fx, X = a * fx + b * rx, Z = a * fz + b * rz; return [X, -h + Z * SIN, Z]; }
const near = (q) => q[2] > 4;
function seg3(p, view, layer, a, b, w, col, k) {
  const m = new Mask();
  let any = false;
  for (let i = 0; i < 10; i++) {
    const q0 = proj(view, L3(a, b, i / 10)), q1 = proj(view, L3(a, b, (i + 1) / 10));
    if ((layer === "front") !== ((q0[2] + q1[2]) / 2 > 4)) continue;
    m.seg(q0[0], q0[1], q1[0], q1[1], w); any = true;
  }
  if (any) ink(p, m, k, { fill: col, rim: C.rim, out: C.out, fa: 0.75, ra: 0.95, oa: 0.9 });
}
// a disc in the giant's space (centre c, normal = forward or toward a side), drawn as the polygon of its projected rim
function disc3(p, view, layer, c, R, k, fill, rim, beads, yaw = 0) {
  const pts = [], ca = Math.cos(yaw), sa = Math.sin(yaw);
  for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; pts.push(proj(view, [c[0] + sa * Math.cos(a) * R, c[1] + ca * Math.cos(a) * R, c[2] + Math.sin(a) * R])); }
  const cq = proj(view, c);
  if ((layer === "front") !== near(cq)) return;
  const xs = pts.map((q) => q[0]);
  const m = new Mask();
  if (Math.max(...xs) - Math.min(...xs) < 3) { m.seg(cq[0], cq[1] - R, cq[0], cq[1] + R, 4); }
  else m.poly(pts.map((q) => [q[0], q[1]]));
  ink(p, m, k, { fill, rim, out: C.out, fa: 0.9, ra: 1, oa: 0.95 });
  if (beads) for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, q = proj(view, [c[0] + sa * Math.cos(a) * (R + 2), c[1] + ca * Math.cos(a) * (R + 2), c[2] + Math.sin(a) * (R + 2)]); p.blend(q[0], q[1], C.glow, k); p.blend(q[0] + 1, q[1], C.deep, 0.8 * k); }
}

function bodySide(p, k, flip) {
  const X = (pts) => pts.map(([x, y]) => [flip ? -x : x, y]);
  const fade = (x, y) => k * clamp((-y - 30) / 22);
  ink(p, new Mask().poly(X([[-22, -30], [-28, -70], [-24, -102], [-10, -116], [10, -116], [22, -102], [18, -70], [12, -30]])), fade, { fill: C.fill, out: C.out, rim: C.rim, fa: 0.6 });
  ink(p, new Mask().poly(X([[-12, -118], [16, -118], [28, -106], [20, -98], [-6, -102]])), k, { fill: C.deep, out: C.out, rim: C.rim, fa: 0.7 });
  for (let r = 0; r < 4; r++) { const y = -62 - r * 10; for (let x = -18; x <= 12 - r; x++) p.blend(flip ? -x : x, y + Math.round(((x + 18) / 30) ** 2 * 5), C.rim, 0.6 * k); }
  // the hood, the long chin forward, the eye
  const head = new Mask().poly(X([[-14, -118], [-18, -140], [-6, -154], [10, -152], [16, -138], [14, -122]])).poly(X([[6, -128], [28, -116], [10, -118]]));
  ink(p, head, k, { fill: C.fill, out: C.out, rim: C.rim, fa: 0.62 });
  p.line(flip ? -6 : 6, -136, flip ? -12 : 12, -135, C.eye, k);
}
function bodyFront(p, k, back) {
  const fade = (x, y) => k * clamp((-y - 30) / 22);
  ink(p, new Mask().poly([[-30, -30], [-36, -76], [-30, -106], [-14, -118], [14, -118], [30, -106], [36, -76], [30, -30]]), fade, { fill: C.fill, out: C.out, rim: C.rim, fa: back ? 0.36 : 0.6 });
  for (const sg of [-1, 1]) ink(p, new Mask().poly([[sg * 12, -120], [sg * 36, -112], [sg * 40, -98], [sg * 26, -96]]), k * (back ? 0.8 : 1), { fill: C.deep, out: C.out, rim: C.rim, fa: 0.7 });
  if (!back) for (let r = 0; r < 4; r++) for (const sg of [-1, 1]) for (let x = 3; x <= 24 - r * 2; x++) p.blend(sg * x, -62 - r * 10 + Math.round((x / 24) ** 2 * 5), C.rim, 0.6 * k);
  else for (let y = -110; y <= -40; y += 3) p.blend(0, y, C.rim, 0.6 * k);
  const head = new Mask().poly([[-15, -118], [-18, -140], [-8, -154], [8, -154], [18, -140], [15, -118]]).poly([[-6, -122], [6, -122], [0, -110]]);
  ink(p, head, k * (back ? 0.75 : 1), { fill: C.fill, out: C.out, rim: C.rim, fa: back ? 0.45 : 0.62 });
  if (!back) { p.line(-9, -136, -4, -134, C.eye, k); p.line(4, -134, 9, -136, C.eye, k); }
}

// one layer of one view: s = { form, pose, reach (0..1: the gourd held out), glow (0..1: sealing), raise (mirror up 0..1) }
export function itachi(p, view, layer, s) {
  const kBody = clamp(s.form / 0.6), kArm = clamp((s.form - 0.45) / 0.55);
  const behind = view === "back";
  if ((layer === "front") === behind && kBody > 0.01) { if (view === "side" || view === "left") bodySide(p, kBody, view === "left"); else bodyFront(p, kBody, behind); }
  if (kArm <= 0.01) return;
  const fwdG = GOURD_FROM / SPP, fwdM = MIRROR_FROM / SPP;
  // the right arm with the gourd: at its side, or held out toward the target
  const gRest = [6, 30, 64], gOut = [fwdG - 8, 6, GOURD_LIFT];
  const g = L3(gRest, gOut, s.reach);
  const shR = [0, 26, 108], elR = L3(shR, g, 0.5);
  elR[1] += 8; elR[2] -= 6;
  seg3(p, view, layer, shR, elR, 10, C.fill, kArm); seg3(p, view, layer, elR, g, 9, C.fill, kArm);
  // the gourd: two bulbs, the mouth toward the front (where the blade of liquid comes out)
  disc3(p, view, layer, [g[0] + 2, g[1], g[2] - 5], 6, kArm, C.gourd, C.rim);
  disc3(p, view, layer, [g[0] + 6, g[1], g[2] + 3], 4, kArm, C.gourd, C.rim);
  if (s.glow > 0) { const q = proj(view, [g[0] + 9, g[1], g[2] + 5]); if ((layer === "front") === near(q)) for (let r = 1; r < 3 + 6 * s.glow; r++) for (let a = 0; a < 6.28; a += 0.5) p.blend(q[0] + Math.cos(a + r) * r, q[1] + Math.sin(a + r) * r, C.glow, 0.5 * s.glow * kArm); }
  // the left arm with the mirror: at its side, or held up in front (the shield faces forward)
  const mRest = [4, -34, 72], mUp = [fwdM, -2, MIRROR_LIFT];
  const m = L3(mRest, mUp, s.raise);
  const shL = [0, -26, 108], elL = L3(shL, m, 0.5);
  elL[1] -= 8; elL[2] -= 6;
  seg3(p, view, layer, shL, elL, 10, C.fill, kArm); seg3(p, view, layer, elL, [m[0] - 3, m[1], m[2]], 9, C.fill, kArm);
  // the mirror is turned a little across the body (a shield held at an angle: a disc from the side too)
  disc3(p, view, layer, m, 10 + 8 * s.raise, kArm, C.mirror, C.glow, true, -0.55);
}
const BOOK = { cw: 230, ch: 180, ox: 115, oy: 172, views: true, left: true };
export function itachiBooks(layer) {
  return {
    // Totsuka: rise (seal), aim (the gourd out, loop), thrust (the blade's attack), sealing (the gourd glows), fade
    trise: { ...BOOK, frames: 6, fps: 10, draw(p, u, i, v) { itachi(p, v, layer, { form: u, reach: 0, glow: 0, raise: 0 }); } },
    taim: { ...BOOK, frames: 5, fps: 12, draw(p, u, i, v) { itachi(p, v, layer, { form: 1, reach: u, glow: 0, raise: 0 }); } },
    tseal: { ...BOOK, frames: 4, fps: 10, loop: true, draw(p, u, i, v) { itachi(p, v, layer, { form: 1, reach: 1, glow: 0.5 + 0.5 * Math.sin(u * 6.283), raise: 0 }); } },
    tfade: { ...BOOK, frames: 6, fps: 10, draw(p, u, i, v) { itachi(p, v, layer, { form: 1 - u, reach: 1 - u, glow: 0, raise: 0 }); } },
    // Yata: a quick rise with the mirror coming up, held (loop), fade
    yrise: { ...BOOK, frames: 5, fps: 16, draw(p, u, i, v) { itachi(p, v, layer, { form: Math.min(1, u * 1.4), reach: 0, glow: 0, raise: u }); } },
    yhold: { ...BOOK, frames: 4, fps: 8, loop: true, draw(p, u, i, v) { itachi(p, v, layer, { form: 1, reach: 0, glow: 0, raise: 1 }); } },
    yfade: { ...BOOK, frames: 6, fps: 10, draw(p, u, i, v) { itachi(p, v, layer, { form: 1 - u, reach: 0, glow: 0, raise: 1 - u }); } },
  };
}

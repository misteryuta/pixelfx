// Madara's Perfect Susanoo (flashback, the fight with Hashirama: Manga 620-626; the war scene in the anime's Five Kage
// fight shows its scale) drawn for the 2.5D stage (2026-11-28). Our own pixel drawing after the panels, not a copy: a
// blue armoured giant with a tengu face (a long nose forward), a horned helmet with a crest, layered shoulder plates,
// a skirt of plates, and a great katana in a sheath at its LEFT hip.
// The sword is set in the giant's own space (forward, right, up) and projected per view, so the draw, the wind-up and
// the side cut agree in all four directions: on the draw the sheath stays where it hangs, the hilt comes out along the
// sheath's line and only the bare part of the blade is drawn; the cut sweeps level from its left, across the front, to
// its right, and only the bare blade leaves a trail. Pieces nearer the camera than the caster go to the front layer.
import { H } from "./_fx.js";
import { Mask, ink } from "./_susanoo_bow.js";

const C = { out: H("#0a1238"), deep: H("#1c3490"), fill: H("#3a66e0"), plate: H("#2a4cc0"), rim: H("#d0e2ff"), glow: H("#f2f8ff"), eye: H("#fff0a0"), sheath: H("#141c48"), blade: H("#e8f2ff") };
const SIN = Math.sin((50 * Math.PI) / 180);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x) => Math.max(0, Math.min(1, x));
const L3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
// facing per view (on the floor: x right, z toward the camera); right = forward x up
const F = { side: [1, 0], left: [-1, 0], front: [0, 1], back: [0, -1] };
// a point in the giant's space (a forward, b to its right, h up, px) -> [screen x, screen y, depth toward the camera]
function proj(view, [a, b, h]) { const [fx, fz] = F[view], rx = -fz, rz = fx, X = a * fx + b * rx, Z = a * fz + b * rz; return [X, -h + Z * SIN, Z]; }

// the sword in the giant's space for a state: { d draw 0..1, w wind-up 0..1, phi (cut angle, deg) or null }
const BLADE = 88, HANDLE = 16, R0 = 22, CUT_H = 104;
const S0 = [8, -16, 80]; // the sheath's mouth at its left hip
const V = (() => { const v = [-1, -0.3, -0.22], n = Math.hypot(...v); return v.map((x) => x / n); })(); // into the sheath
const add = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k, p[2] + v[2] * k];
function sword(s) {
  if (s.phi == null && s.w <= 0) {
    // drawing: the hilt slides out along the sheath's line; the bare blade runs from the guard to the mouth
    const guard = add(S0, V, -s.d * BLADE);
    return { guard, tip: S0, pommel: add(guard, V, -HANDLE), bare: s.d };
  }
  const at = (phi) => { const r = (phi * Math.PI) / 180, dir = [Math.cos(r), Math.sin(r), 0]; return { guard: [dir[0] * R0, dir[1] * R0, CUT_H], tip: [dir[0] * (R0 + BLADE), dir[1] * (R0 + BLADE), CUT_H], pommel: [dir[0] * (R0 - HANDLE), dir[1] * (R0 - HANDLE), CUT_H] }; };
  if (s.phi == null) {
    // the wind-up: from the drawn sword (pointing back along the sheath) to level, back over its left side
    const g0 = add(S0, V, -BLADE), a = at(-115);
    return { guard: L3(g0, a.guard, s.w), tip: L3(S0, a.tip, s.w), pommel: L3(add(g0, V, -HANDLE), a.pommel, s.w), bare: 1 };
  }
  return { ...at(s.phi), bare: 1 };
}
// a thick segment split into short pieces, each drawn in the layer its depth belongs to
function seg3(p, view, layer, a, b, w, col, k, rimCol = C.rim) {
  const n = 12, m = new Mask();
  let any = false;
  for (let i = 0; i < n; i++) {
    const q0 = proj(view, L3(a, b, i / n)), q1 = proj(view, L3(a, b, (i + 1) / n));
    const near = (q0[2] + q1[2]) / 2 > 4;
    if ((layer === "front") !== near) continue;
    m.seg(q0[0], q0[1], q1[0], q1[1], w); any = true;
  }
  if (any) ink(p, m, k, { fill: col, rim: rimCol, out: C.out, fa: 0.85, ra: 1, oa: 0.9 });
}

// ---- the body per view (drawn by hand: side / front / back), all in the back layer except seen from behind
function bodySide(p, k, flip) {
  const X = (pts) => pts.map(([x, y]) => [flip ? -x : x, y]);
  const fade = (x, y) => k * clamp((-y + 2) / 30);
  for (const [hx, kx, fx] of [[-10, -14, -12], [4, 10, 12]]) ink(p, new Mask().seg(flip ? -hx : hx, -62, flip ? -kx : kx, -30, 15, 13).seg(flip ? -kx : kx, -30, flip ? -fx : fx, -2, 13, 12), fade, { fill: C.plate, out: C.out, rim: C.rim, fa: 0.6 });
  ink(p, new Mask().poly(X([[-28, -88], [20, -88], [28, -56], [-34, -56]])), k, { fill: C.plate, out: C.out, rim: C.rim, fa: 0.62 });
  for (const y of [-80, -72, -64]) p.line(flip ? 28 : -30, y, flip ? -24 : 22, y, C.deep, 0.8 * k);
  ink(p, new Mask().poly(X([[-26, -88], [-30, -122], [-18, -140], [16, -140], [26, -122], [22, -88]])), k, { fill: C.fill, out: C.out, rim: C.rim, fa: 0.6 });
  for (const y of [-100, -112, -124]) p.line(flip ? 24 : -26, y, flip ? -20 : 22, y + 2, C.deep, 0.7 * k);
  // the layered shoulder plates (three)
  for (let i = 0; i < 3; i++) ink(p, new Mask().poly(X([[-16 + i * 2, -146 + i * 9], [20, -148 + i * 9], [34 - i * 2, -132 + i * 9], [26 - i * 2, -124 + i * 9], [-10, -128 + i * 9]])), k, { fill: i ? C.plate : C.deep, out: C.out, rim: C.rim, fa: 0.75 });
  // the helmet, the crest swept back, the horns forward, the tengu face: a long nose forward, one eye
  const head = new Mask().poly(X([[-14, -146], [-17, -168], [-6, -178], [10, -178], [17, -164], [15, -148]]))
    .poly(X([[6, -174], [30, -194], [16, -170]])).poly(X([[-8, -176], [-32, -184], [-16, -166]])).poly(X([[12, -162], [38, -156], [14, -153]]));
  ink(p, head, k, { fill: C.fill, out: C.out, rim: C.rim, fa: 0.68 });
  p.line(flip ? -6 : 6, -164, flip ? -13 : 13, -163, C.eye, k);
  p.line(flip ? -4 : 4, -150, flip ? -14 : 14, -150, C.out, 0.8 * k);
}
function bodyFront(p, k, back) {
  const fade = (x, y) => k * clamp((-y + 2) / 30);
  for (const sg of [-1, 1]) ink(p, new Mask().seg(sg * 12, -62, sg * 16, -30, 15, 13).seg(sg * 16, -30, sg * 17, -2, 13, 12), fade, { fill: C.plate, out: C.out, rim: C.rim, fa: back ? 0.4 : 0.6 });
  ink(p, new Mask().poly([[-34, -88], [34, -88], [40, -56], [-40, -56]]), k, { fill: C.plate, out: C.out, rim: C.rim, fa: back ? 0.42 : 0.62 });
  for (const y of [-80, -72, -64]) p.line(-36, y, 36, y, C.deep, 0.8 * k);
  ink(p, new Mask().poly([[-32, -88], [-38, -124], [-24, -142], [24, -142], [38, -124], [32, -88]]), k, { fill: C.fill, out: C.out, rim: C.rim, fa: back ? 0.36 : 0.6 });
  if (!back) { p.line(0, -138, 0, -92, C.deep, 0.8 * k); for (const y of [-104, -118]) for (const sg of [-1, 1]) p.line(sg * 4, y, sg * 30, y + 4, C.deep, 0.7 * k); }
  else for (let y = -138; y <= -92; y += 4) p.blend(0, y, C.rim, 0.7 * k);
  for (const sg of [-1, 1]) for (let i = 0; i < 3; i++) ink(p, new Mask().poly([[sg * 20, -150 + i * 9], [sg * 46, -146 + i * 9], [sg * 52 - sg * i * 2, -130 + i * 9], [sg * 30, -126 + i * 9]]), k, { fill: i ? C.plate : C.deep, out: C.out, rim: C.rim, fa: back ? 0.5 : 0.75 });
  const head = new Mask().poly([[-15, -146], [-17, -168], [-8, -178], [8, -178], [17, -168], [15, -146]]);
  for (const sg of [-1, 1]) head.poly([[sg * 8, -174], [sg * 26, -196], [sg * 14, -170]]);
  ink(p, head, k, { fill: C.fill, out: C.out, rim: C.rim, fa: back ? 0.5 : 0.68 });
  if (!back) {
    // the tengu nose comes at the camera: a wedge down the middle of the face
    ink(p, new Mask().poly([[-3, -164], [3, -164], [0, -148]]), k, { fill: C.plate, out: C.out, rim: C.rim, fa: 0.9 });
    p.line(-10, -165, -5, -163, C.eye, k); p.line(5, -163, 10, -165, C.eye, k);
  } else p.line(0, -182, 0, -150, C.rim, 0.6 * k);
}

// one layer of one view: s = { form 0..1, d (draw), w (wind-up), phi (cut angle) | null, trail [phi0, phi1] | null, u }
export function perfect(p, view, layer, s) {
  const kBody = clamp((s.form - 0.1) / 0.6), kArm = clamp((s.form - 0.55) / 0.45);
  const behind = view === "back";
  if ((layer === "front") === behind && kBody > 0.01) { if (view === "side" || view === "left") bodySide(p, kBody, view === "left"); else bodyFront(p, kBody * (behind ? 0.8 : 1), behind); }
  if (kArm <= 0.01) return;
  // the sheath: hangs at its left hip the whole time
  seg3(p, view, layer, S0, add(S0, V, BLADE + 4), 6, C.sheath, kArm, C.deep);
  const sw = sword(s);
  // the trail of the cut: a level band swept by the bare blade only (from the guard to the tip)
  if (s.trail) {
    const [a0, a1] = s.trail;
    for (let ph = a0; ph <= a1; ph += 1.2) {
      const r = (ph * Math.PI) / 180, q = (ph - a0) / Math.max(1, a1 - a0);
      for (let rr = R0 + 4; rr <= R0 + BLADE; rr += 1) {
        const P3 = [Math.cos(r) * rr, Math.sin(r) * rr, CUT_H], q2 = proj(view, P3);
        if ((layer === "front") !== q2[2] > 4) continue;
        p.blend(q2[0], q2[1], rr > R0 + BLADE - 8 ? C.glow : C.rim, (0.15 + 0.45 * q) * kArm);
      }
    }
  }
  // the bare blade (only what is out of the sheath), the guard, the handle
  const bareTip = sw.bare >= 1 ? sw.tip : add(sw.guard, V, sw.bare * BLADE);
  if (sw.bare > 0.02) seg3(p, view, layer, sw.guard, bareTip, 4, C.blade, kArm, C.glow);
  seg3(p, view, layer, sw.pommel, sw.guard, 5, C.deep, kArm);
  // the arms: the right hand on the handle, the left hand holding the sheath at its mouth
  const hand = L3(sw.pommel, sw.guard, 0.55);
  const shR = [0, 26, 130], shL = [0, -26, 130];
  const elR = L3(shR, hand, 0.5); elR[1] += 10; elR[2] -= 8;
  seg3(p, view, layer, shR, elR, 14, C.fill, kArm); seg3(p, view, layer, elR, hand, 12, C.fill, kArm);
  const handL = add(S0, V, 6), elL = [4, -34, 102];
  seg3(p, view, layer, shL, elL, 14, C.fill, kArm); seg3(p, view, layer, elL, handL, 12, C.fill, kArm);
}

// the books per layer: rise (seal), draw (aim), wind-up (tell), cut (blast_go), follow-through (after), fade (recover)
const BOOK = { cw: 320, ch: 240, ox: 160, oy: 232, views: true, left: true };
const CUT = [-115, -70, -20, 30, 80, 115];
export function perfectBooks(layer) {
  return {
    rise: { ...BOOK, frames: 8, fps: 10, draw(p, u, i, v) { perfect(p, v, layer, { form: u, d: 0, w: 0, phi: null, u }); } },
    draw: { ...BOOK, frames: 6, fps: 12, draw(p, u, i, v) { perfect(p, v, layer, { form: 1, d: u, w: 0, phi: null, u }); } },
    wind: { ...BOOK, frames: 6, fps: 12, draw(p, u, i, v) { perfect(p, v, layer, { form: 1, d: 1, w: u, phi: null, u }); } },
    cut: { ...BOOK, frames: 6, fps: 18, draw(p, u, i, v) { perfect(p, v, layer, { form: 1, d: 1, w: 1, phi: CUT[i], trail: i ? [Math.max(-115, CUT[i] - 110), CUT[i]] : null, u }); } },
    hold: { ...BOOK, frames: 4, fps: 8, loop: true, draw(p, u, i, v) { perfect(p, v, layer, { form: 1, d: 1, w: 1, phi: 115 + 3 * Math.sin(u * 6.283), u }); } },
    fade: { ...BOOK, frames: 6, fps: 10, draw(p, u, i, v) { perfect(p, v, layer, { form: 1 - u, d: 1, w: 1, phi: 115, u }); } },
  };
}

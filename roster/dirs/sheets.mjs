// The viewer's left / up / down views as upload sheets (2026-11-29). For each viewer entry the act is rendered in the
// three views with the right-hand clip's fps and frame count (see roster/dirs/bake.mjs); every frame is cut to its
// drawn box, identical frames are kept once, and the boxes of the three views are packed together into sheets of at
// most 1024 x 1024 (Roblox shrinks bigger images).
//   node roster/dirs/sheets.mjs [--dry] [key ...]   (no keys: every viewer entry)
//   -> roster/dirs/sheets/<key>_<n>.png, roster/dirs/sheets/manifest.json
//      { key: { fps, frames, sheets: [file], views: { left|up|down: { fw, fh, feet, fr: [[sheet, sx, sy, w, h, ox, oy] | 0] } } } }
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
const ROOT = "C:/Users/yanni/Downloads/BuildAShinobi_JutsuModels/pixelfx/";
const { loadEffect, renderAct } = await import("file:///" + ROOT + "tools/lib/fxlib.mjs");
const { encodePNG } = await import("file:///" + ROOT + "tools/lib/png.mjs");
const OUT = ROOT + "roster/dirs/sheets/", MAX = 1024;
mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2), dry = args.includes("--dry");
// the viewer's entries: the roster clips (20 fps, records/roblox4 manifest) and the wall's element jutsus (12 fps)
const m4 = JSON.parse(readFileSync(ROOT + "records/roblox4/manifest.json", "utf8"));
const wall = {};
for (const line of readFileSync(ROOT + "records/roblox3/JutsuShowcaseData.lua", "utf8").split(/\r?\n/)) {
  const k = line.match(/^J\("([^"]+)"/);
  if (!k) continue;
  const list = line.match(/\{([0-9,]+)\}\)\s*$/)[1].split(",").map(Number);
  let n = 0;
  for (let i = 1; i < list.length; i += 2) n += list[i];
  wall[k[1]] = { fps: 12, frames: n };
}
const titles = JSON.parse(readFileSync(ROOT + "roster/out/titles50.json", "utf8")).map((t) => t[0]);
const keys = args.filter((a) => !a.startsWith("--")).length ? args.filter((a) => !a.startsWith("--")) : [...new Set([...titles, ...Object.keys(wall)])];
const manifest = existsSync(OUT + "manifest.json") ? JSON.parse(readFileSync(OUT + "manifest.json", "utf8")) : {};
let totalSheets = 0;
for (const key of keys) {
  const ref = wall[key] ?? (m4[key] ? { fps: m4[key].fps, frames: m4[key].frames } : null);
  if (!ref) { console.warn("no right-hand clip:", key); continue; }
  const fx = await loadEffect("jutsu/" + key);
  const outfit = key.startsWith("naruto-") ? { options: { outfit: "naruto" } } : {};
  // the views at half the rate of a 20 fps clip (the viewer shows view frame ceil(n / step) for clip frame n): half the sheets
  const step = ref.fps >= 20 ? 2 : 1, vfps = ref.fps / step, vframes = Math.ceil(ref.frames / step);
  const boxes = [], views = {}, seen = new Map();
  for (const view of ["left", "up", "down"]) {
    const r = renderAct(fx, { fps: vfps, bg: "none", hold: 0.4, seconds: fx.meta.duration + 1, view, ...outfit });
    let x0 = r.w, y0 = r.h, x1 = -1, y1 = -1;
    for (const f of r.frames) for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (f.color[(y * r.w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const fw = x1 - x0 + 1, fh = y1 - y0 + 1, fr = [];
    // the same number of frames as the right-hand clip (the last one held if the render is shorter)
    for (let i = 0; i < vframes; i++) {
      const f = r.frames[Math.min(i, r.n - 1)];
      let a = r.w, b = r.h, c = -1, d = -1;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (f.color[(y * r.w + x) * 4 + 3] > 8) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
      if (c < 0) { fr.push(0); continue; }
      const w = c - a + 1, h = d - b + 1, px = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const s = ((y + b) * r.w + x + a) * 4, t = (y * w + x) * 4;
        if (f.color[s + 3] <= 8) continue;
        px[t] = f.color[s]; px[t + 1] = f.color[s + 1]; px[t + 2] = f.color[s + 2]; px[t + 3] = f.color[s + 3];
      }
      const hash = createHash("md5").update(px).digest("hex") + w + "x" + h;
      let box = seen.get(hash);
      if (!box) { box = { w, h, px }; seen.set(hash, box); boxes.push(box); }
      fr.push({ box, ox: a - x0, oy: b - y0 });
    }
    views[view] = { fw, fh, feet: [r.pivot[0] - x0, r.pivot[1] - y0], fr };
  }
  // shelf packing, tallest first, 1 px apart (no bleeding when the picture is scaled)
  const order = boxes.slice().sort((p, q) => q.h - p.h || q.w - p.w);
  const sheets = [];
  let cur = null;
  for (const bx of order) {
    if (bx.w > MAX || bx.h > MAX) throw new Error(key + " frame larger than a sheet");
    const fits = (s) => {
      if (s.x + bx.w <= MAX && s.shelfY + bx.h <= MAX && (s.x === 0 || bx.h <= s.shelfH)) return true;
      return false;
    };
    if (!cur || !fits(cur)) {
      if (cur && cur.shelfY + cur.shelfH + bx.h + 1 <= MAX) { cur.shelfY += cur.shelfH + 1; cur.x = 0; cur.shelfH = 0; }
      else { cur = { x: 0, shelfY: 0, shelfH: 0, items: [], h: 0 }; sheets.push(cur); }
    }
    if (cur.x === 0) cur.shelfH = bx.h;
    bx.sheet = sheets.length - 1; bx.sx = cur.x; bx.sy = cur.shelfY;
    cur.items.push(bx);
    cur.x += bx.w + 1;
    cur.h = Math.max(cur.h, cur.shelfY + bx.h);
  }
  totalSheets += sheets.length;
  const files = sheets.map((_, i) => `${key}_${i + 1}.png`);
  if (!dry) {
    sheets.forEach((s, i) => {
      const W = Math.max(...s.items.map((b) => b.sx + b.w)), Hh = s.h, img = new Uint8ClampedArray(W * Hh * 4);
      for (const b of s.items) for (let y = 0; y < b.h; y++) img.set(b.px.subarray(y * b.w * 4, (y + 1) * b.w * 4), ((b.sy + y) * W + b.sx) * 4);
      writeFileSync(OUT + files[i], encodePNG(W, Hh, img));
    });
    manifest[key] = { fps: ref.fps, frames: ref.frames, step, sheets: files, views: Object.fromEntries(Object.entries(views).map(([v, d]) => [v, { fw: d.fw, fh: d.fh, feet: d.feet, fr: d.fr.map((e) => (e ? [e.box.sheet, e.box.sx, e.box.sy, e.box.w, e.box.h, e.ox, e.oy] : 0)) }])) };
  }
  console.log(key, "frames", ref.frames, "unique", boxes.length, "sheets", sheets.length);
}
if (!dry) writeFileSync(OUT + "manifest.json", JSON.stringify(manifest));
console.log("entries", keys.length, "sheets", totalSheets);

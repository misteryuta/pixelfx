// The jutsu viewer's other three directions (2026-11-29). The viewer's own clip (uploaded sheets, baked by
// records/roblox4/robloxsheets.mjs) stays the right-hand view. This renders the same act, with the same timing, fps,
// outfit and frame count, seen from the left, from behind (up: the attack goes away from the camera) and from the
// front (down: toward the camera), see viewOf in src/core/act.js, and packs each view's frames for the place itself
// (no upload): per frame the drawn box, RGBA, zstd + base64 ("LIVE" like the arena packs).
//   node roster/dirs/bake.mjs <key>...   (key = the viewer entry, e.g. fire-karyuu-endan; jutsu/<key> in src/fx)
//   -> roster/dirs/packs/<key>.json { key, fps, frames, views: { left|up|down: { fw, fh, feet, b64 } } }
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { zstdCompressSync } from "node:zlib";
const ROOT = "C:/Users/yanni/Downloads/BuildAShinobi_JutsuModels/pixelfx/";
const { loadEffect, renderAct } = await import("file:///" + ROOT + "tools/lib/fxlib.mjs");
mkdirSync(ROOT + "roster/dirs/packs", { recursive: true });
// the right-hand clip's frame count and fps, so the views match frame for frame
const manifests = ["records/roblox4/manifest.json", "records/roblox13/manifest.json"].filter((f) => existsSync(ROOT + f)).map((f) => JSON.parse(readFileSync(ROOT + f, "utf8")));
for (const key of process.argv.slice(2)) {
  const id = key.includes("/") ? key : "jutsu/" + key, name = id.split("/").pop();
  const ref = manifests.map((m) => m[name]).find(Boolean);
  const fps = ref?.fps ?? 20;
  const fx = await loadEffect(id);
  const outfit = id.startsWith("jutsu/naruto-") ? { options: { outfit: "naruto" } } : {};
  const out = { key: name, fps, frames: 0, views: {} };
  for (const view of ["left", "up", "down"]) {
    const r = renderAct(fx, { fps, bg: "none", hold: 0.4, seconds: fx.meta.duration + 1, view, ...outfit });
    if (ref && r.n !== ref.frames) console.warn(name, view, "frames", r.n, "!= right clip", ref.frames);
    // crop to the union of drawn pixels (as the right-hand bake does)
    let x0 = r.w, y0 = r.h, x1 = -1, y1 = -1;
    for (const f of r.frames) for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (f.color[(y * r.w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const fw = x1 - x0 + 1, fh = y1 - y0 + 1;
    // per frame: its own drawn box inside the cropped cell
    const parts = [Buffer.from("LIVE"), Buffer.from(new Uint16Array([r.n]).buffer)];
    for (const f of r.frames) {
      let a = fw, b = fh, c = -1, d = -1;
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (f.color[((y + y0) * r.w + x + x0) * 4 + 3] > 8) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
      if (c < 0) { a = b = 0; c = d = -1; }
      const w = c - a + 1, h = d - b + 1, px = Buffer.alloc(Math.max(0, w * h * 4));
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const s = ((y + b + y0) * r.w + x + a + x0) * 4, t = (y * w + x) * 4;
        const al = f.color[s + 3];
        if (al <= 8) continue;
        px[t] = f.color[s]; px[t + 1] = f.color[s + 1]; px[t + 2] = f.color[s + 2]; px[t + 3] = al;
      }
      parts.push(Buffer.from(new Uint16Array([a, b, Math.max(0, w), Math.max(0, h)]).buffer), px);
    }
    const raw = Buffer.concat(parts);
    out.views[view] = { fw, fh, feet: [r.pivot[0] - x0, r.pivot[1] - y0], b64: zstdCompressSync(raw).toString("base64") };
    out.frames = r.n;
    console.log(name, view, fw + "x" + fh, r.n, "frames, raw", (raw.length / 1e6).toFixed(1), "MB, b64", (out.views[view].b64.length / 1e3).toFixed(0), "KB");
  }
  writeFileSync(ROOT + `roster/dirs/packs/${name}.json`, JSON.stringify(out));
}

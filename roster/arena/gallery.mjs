// The move gallery (2026-11-28): every roster ability with its baked pixel books, for a page that plays them in the
// four directions (the place's own pictures, decoded from roster/summon/packs/*.json).
//   out/data.json        figures (era, slots, test results), moves (timing, look layers, book layout), sprites
//   out/moves/<id>.png   one atlas per move: a row per book, its frames side by side
//   out/chars/<n>_<v>.png the user's turnarounds (Itachi, Madara, Sasuke)
// node roster/arena/gallery.mjs <out dir>
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";
const ROOT = "C:/Users/yanni/Downloads/BuildAShinobi_JutsuModels/pixelfx/";
const OUT = process.argv[2];
const { encodePNG } = await import("file:///" + ROOT + "tools/lib/png.mjs");
const { modelPixels } = await import("file:///" + ROOT + "src/fx/jutsu/_modeldata.js");
mkdirSync(OUT + "/moves", { recursive: true });
mkdirSync(OUT + "/chars", { recursive: true });

// every pack: its moves and books
const moves = {}, books = {}, packOf = {};
for (const f of readdirSync(ROOT + "roster/summon/packs").filter((x) => x.endsWith(".json"))) {
  const j = JSON.parse(readFileSync(ROOT + "roster/summon/packs/" + f, "utf8"));
  for (const [n, b] of Object.entries(j.books)) books[n] = b;
  for (const m of j.moves ?? [j.move]) if (m) { moves[m.id] = m; packOf[m.id] = Object.keys(j.books); }
}
// one book's frames as RGBA cells (cw x ch each)
function frames(b) {
  const raw = zstdDecompressSync(Buffer.from(b.b64, "base64"));
  const n = raw.readUInt16LE(4);
  let o = 6;
  const out = [];
  for (let k = 0; k < n; k++) {
    const x = raw.readUInt16LE(o), y = raw.readUInt16LE(o + 2), w = raw.readUInt16LE(o + 4), h = raw.readUInt16LE(o + 6);
    o += 8;
    const cell = new Uint8ClampedArray(b.cw * b.ch * 4);
    for (let yy = 0; yy < h; yy++) cell.set(raw.subarray(o + yy * w * 4, o + (yy + 1) * w * 4), ((y + yy) * b.cw + x) * 4);
    o += w * h * 4;
    out.push(cell);
  }
  return out;
}
// the books a move's look uses (a views book: its side / front / back and, when drawn, left)
function booksOf(M) {
  if (M.kind !== "arena") return (packOf[M.id] ?? []).filter((n) => books[n]);
  const set = new Set();
  for (const L of M.look ?? []) {
    if (L.views) for (const v of ["side", "front", "back", "left"]) { if (books[L.book + "_" + v]) set.add(L.book + "_" + v); }
    else if (books[L.book]) set.add(L.book);
  }
  return [...set];
}
const roster = JSON.parse(readFileSync(ROOT + "roster/roster.json", "utf8"));
// test results (later lines win) and the extra checks
const results = {}, extras = {};
for (const l of readFileSync(ROOT + "roster/arena/lab_results.txt", "utf8").split(/\r?\n/)) {
  if (l.startsWith("#extra ")) { const [h, r] = l.slice(7).split("="); const [id, what] = h.split("|"); (extras[id] ??= []).push({ what, ok: r[0] === "O", text: r.slice(1) }); }
  else if (l.includes("=") && !l.startsWith("#")) { const [h, c] = l.split("="); results[h.split("|")[0]] = { kind: h.split("|")[1], cells: c.split(",") }; }
}
const data = { chars: {}, figures: [], moves: {} };
for (const name of ["itachi", "madara", "sasuke"]) {
  data.chars[name] = {};
  for (const v of ["front", "back", "left", "right"]) {
    const m = modelPixels(name, v), px = new Uint8ClampedArray(m.w * m.h * 4);
    for (let i = 0; i < m.w * m.h; i++) { const k = m.idx[i]; if (!k) continue; const c = m.pal[k - 1]; px[i * 4] = c & 255; px[i * 4 + 1] = (c >> 8) & 255; px[i * 4 + 2] = (c >> 16) & 255; px[i * 4 + 3] = 255; }
    writeFileSync(`${OUT}/chars/${name}_${v}.png`, encodePNG(m.w, m.h, px));
    data.chars[name][v] = { src: `chars/${name}_${v}.png`, w: m.w, h: m.h };
  }
}
let atlasBytes = 0;
for (const v of roster.variants) {
  const fig = { id: v.id, era: v.era, cell: v.cell, name: v.name, form: v.form, slots: [] };
  v.slots.forEach((s, i) => {
    const id = s.params?.arena ?? s.params?.summon ?? null;
    fig.slots.push({ slot: i + 1, name: s.name, move: id, summon: !!s.params?.summon, status: s.status, result: id ? results[id] ?? null : null, extras: id ? extras[id] ?? [] : [] });
    if (!id || data.moves[id] || !moves[id]) return;
    const M = moves[id];
    const names = booksOf(M);
    const rows = names.map((n) => ({ n, b: books[n], f: frames(books[n]) }));
    const W = Math.max(1, ...rows.map((r) => r.b.cw * r.f.length)), Hh = rows.reduce((a, r) => a + r.b.ch, 0) || 1;
    const img = new Uint8ClampedArray(W * Hh * 4);
    const meta = {};
    let y = 0;
    for (const r of rows) {
      r.f.forEach((cell, k) => { for (let yy = 0; yy < r.b.ch; yy++) img.set(cell.subarray(yy * r.b.cw * 4, (yy + 1) * r.b.cw * 4), ((y + yy) * W + k * r.b.cw) * 4); });
      meta[r.n] = { y, cw: r.b.cw, ch: r.b.ch, pivot: r.b.pivot, frames: r.f.length, fps: r.b.fps, loop: !!r.b.loop, ground: !!r.b.ground };
      y += r.b.ch;
    }
    const png = encodePNG(W, Hh, img);
    atlasBytes += png.length;
    writeFileSync(`${OUT}/moves/${id}.png`, png);
    const st = (M.stages ?? [M]).map((x) => ({ mech: x.mech, aim: x.aim, tell: x.tell, at: x.at, from: x.from, speed: x.speed, reach: x.reach ?? x.reachMax ?? x.len ?? x.range, radius: x.radius, len: x.len, width: x.width, count: x.count, spread: x.spread, dur: x.dur, hold: x.hold, leap: x.leap, to: x.to, skipAim: x.skipAim, noAim: x.noAim }));
    data.moves[id] = { kind: M.kind, seal: M.seal, recover: M.recover, range: M.range, hitKind: (M.stages ?? [M])[0]?.hitKind ?? M.hitKind, stages: st, look: M.kind === "arena" ? M.look : null, sheet: `moves/${id}.png`, books: meta };
  });
  data.figures.push(fig);
}
writeFileSync(OUT + "/data.json", JSON.stringify(data));
console.log("moves", Object.keys(data.moves).length, "atlas MB", (atlasBytes / 1e6).toFixed(1), "data KB", (JSON.stringify(data).length / 1e3).toFixed(0));

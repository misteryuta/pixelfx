// The test bench run in vfx test (PixelArenaStage, through its own menu handlers) -> roster/summon/TESTS.md between the
// TESTPLATZ markers, with the counts and the open cases (figure, ability, direction).
// Input: roster/arena/lab_results.txt, one line per ability as the in-Studio runner exports it:
//   id|kind|variant|slot=<rechts hit>,<rechts miss>,<links hit>,<links miss>,<unten hit>,<unten miss>,<oben hit>,<oben miss>
//   each entry: O<detail> (as expected), F<result> (not as expected), - (no such case: a buff or a healing move)
//   extra lines "#extra id|what=O..." for the summons' abort / target gone / cast again
// node roster/arena/labtests.mjs
import { readFileSync, writeFileSync } from "node:fs";
const ROOT = "C:/Users/yanni/Downloads/BuildAShinobi_JutsuModels/pixelfx/";
const roster = JSON.parse(readFileSync(ROOT + "roster/roster.json", "utf8"));
const V = (id) => roster.variants.find((x) => x.id === id);
const raw = readFileSync(ROOT + "roster/arena/lab_results.txt", "utf8").split(/\r?\n/);
const lines = raw.filter((l) => l.includes("=") && !l.startsWith("#"));
const extras = raw.filter((l) => l.startsWith("#extra ")).map((l) => l.slice(7));
// later lines win (a re-run after a fix replaces the first result)
const byId = new Map();
for (const l of lines) byId.set(l.split("|")[0], l);
const KIND = { attack: "Angriff", guard: "Abwehr", heal: "Heilung", selfheal: "Selbstheilung", buff: "Verstärkung", summon: "Beschwörung" };
const DIRS = ["rechts", "links", "unten", "oben"];
const show = (e, first) => (!e || e === "-" ? "–" : e[0] === "O" ? "✓" + (first && e.length > 1 ? " " + e.slice(1) : "") : "**✗** " + e.slice(1));
let all4 = 0, runs = 0, ok = 0;
const open = [], rows = [];
for (const l of byId.values()) {
  const [head, cells] = l.split("=");
  const [id, kind, vid, slot] = head.split("|");
  const v = V(vid), name = v?.slots[+slot - 1]?.name ?? id, e = cells.split(",");
  let good = true;
  e.forEach((x, i) => {
    if (x === "-") return;
    runs++;
    if (x[0] === "O") ok++;
    else { good = false; open.push(`${v?.cell ?? vid} | ${name} | ${DIRS[i >> 1]} | ${i % 2 ? (kind === "guard" ? "ohne Angriff" : "Ziel weicht aus") : (kind === "guard" ? "Angriff auf den Anwender" : kind === "heal" ? "verletzter Verbündeter" : kind === "selfheal" ? "eigene LP gesenkt" : "Ziel steht")}: ${x.slice(1) || "nichts"}`); }
  });
  if (good) all4++;
  rows.push(`| ${v?.cell ?? vid} | ${slot} | ${name} | ${KIND[kind] ?? kind} | ${[0, 2, 4, 6].map((i) => show(e[i], false) + " / " + show(e[i + 1], false)).join(" | ")} |`);
}
let ex = 0, exOk = 0;
const exRows = extras.map((l) => { const [h, r] = l.split("="); ex++; if (r[0] === "O") exOk++; else open.push(h.replace("|", " | ") + ": " + r.slice(1)); return `- ${h.replace("|", ": ")} ${r[0] === "O" ? "✓" + (r.length > 1 ? " (" + r.slice(1) + ")" : "") : "**✗** " + r.slice(1)}`; });
const date = new Date().toISOString().slice(0, 10);
const section = `<!-- TESTPLATZ:BEGIN -->
## Testplatz in vfx test: jede vorhandene Fähigkeit über das Menü, vier Richtungen

Beim Play öffnet sich in vfx test sofort der 2,5D-Testplatz (\`StarterPlayerScripts.PixelArenaStage\`). Er nutzt denselben Client \`ReplicatedStorage.PixelArena\`, dieselbe Server-Simulation \`PixelArenaServer\` und dieselben gebackenen Packs wie Pixel BAS. Ein Treffer wird also nach denselben Regeln entschieden.

Bedienung:
- **Figur:** durchsuchbare Liste nach Ära, Charakter, Form und Move-Namen, mit Bereit-, Offen- und Fehler-Zählung je Figur.
- **Fähigkeit:** Slot wählen, dann Testrichtung ↑ → ← ↓ oder Blickrichtung, dann **JETZT AUSLÖSEN**. Alternativ WASD und 1–4.
- **Ziel:** steht, quer laufend oder weicht aus. Abstand mit + und −; beim Wählen einer Fähigkeit wird er passend vorbelegt. Versetzen per Klick. Ein einzelner Angriff auf den Anwender testet Schilde.
- **Heilung:** verletzter Verbündeter, eigene Lebenspunkte senken.
- **Zeit:** Pause, 0,25×, 0,5×, 1×, Bild vor und zurück, Aufnahme abspielen, Live.
- **Test zurücksetzen.**
- **Debug:** Ursprung, Hand bzw. Bogen, Zielpunkt, echte Trefferzone, Trefferpunkt jedes Ziels, Server-Treffer mit Zeit und Phase, „knapp vorbei“ mit nächstem Abstand.

Zurückspulen und Abspielen laufen aus einer lokalen Aufnahme der Server-Attribute. Der Server löst dabei keinen Schaden, keine Beschwörung und keinen Status erneut aus.

**Katalog gegen Registry:** 195 Slots. 181 davon sind eigene 2,5D-Moves, 13 sind Beschwörungen, 1 ist offen: Kurenai (Shippūden), kein belegter Ersatz wegen der Doppelungsregel. Kein Slot zeigt auf einen fehlenden Move oder ein fehlendes Bild, und kein Registry-Move ist unzugeordnet. Ein Move, dessen Cast auf dem Server oder dessen Ansicht auf dem Client fehlschlägt, bleibt im Menü als FEHLER sichtbar.

**Ablauf je Fähigkeit und Richtung** (über die Knöpfe des Testplatzes, Zeit 4×):
- **Angriffe und Beschwörungen:** Ziel steht → Treffer; Ziel weicht beim Signal aus → kein Treffer.
- **Abwehr:** Angriff auf den Anwender → abgewehrt; ohne Angriff → nichts abgewehrt.
- **Heilung:** ein verletzter Verbündeter bzw. gesenkte eigene LP → geheilt.
- **Verstärkung:** greift.

**Abnahme (vfx test, ${date}):** ${all4} von ${byId.size} Fähigkeiten bestehen in allen vier Richtungen, ${ok} von ${runs} Läufen verhalten sich wie erwartet.${ex ? ` Zusatzprüfungen: ${exOk} von ${ex}. Dazu gehören je Beschwörung Abbruch, verschwindendes Ziel und erneutes Auslösen, außerdem Yata von vorne und von hinten, der Pfeil nach dem Umdrehen, das Abspielen der Aufnahme und mehrere Casts gleichzeitig.` : ""}

| Variante | Slot | Fähigkeit | Art | rechts | links | unten | oben |
|---|---|---|---|---|---|---|---|
${rows.join("\n")}
${exRows.length ? "\nZusatzprüfungen:\n" + exRows.join("\n") + "\n" : ""}
Im ersten Durchlauf behoben (danach in allen vier Richtungen erneut geprüft):
${raw.filter((l) => l.startsWith("#   ")).map((l) => "- " + l.slice(4)).join("\n")}

**Bildprüfung:** vfx test erlaubt weiterhin kein EditableImage (Game Settings > Security). Dort laufen deshalb Logik und Debug-Ansicht, aber keine Pixelbilder. Die Bilder sind an den gebackenen Blättern geprüft: \`records/summon/<figur>_sheet.png\` sowie die Susanoo-Vorschauen \`records/summon/susanoo_bow_preview.png\`, \`susanoo_perfect_preview.png\` und \`susanoo_itachi_preview.png\` (hintere Ebene, Spiel-Sprite und vordere Ebene in vier Ansichten).

Offene Fälle (Figur | Fähigkeit | Richtung | Fall: beobachtet):
${open.length ? open.map((o) => "- " + o).join("\n") : "- keine"}
<!-- TESTPLATZ:END -->
`;
const f = ROOT + "roster/summon/TESTS.md";
let t = readFileSync(f, "utf8");
t = t.includes("<!-- TESTPLATZ:BEGIN -->") ? t.replace(/<!-- TESTPLATZ:BEGIN -->[\s\S]*<!-- TESTPLATZ:END -->\n?/, section) : t.replace("<!-- ARENA:BEGIN -->", section + "\n<!-- ARENA:BEGIN -->");
writeFileSync(f, t);
console.log("abilities", byId.size, "all four", all4, "runs", runs, "ok", ok, "extras", ex, exOk, "open", open.length);

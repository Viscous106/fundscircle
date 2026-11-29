// Fast-forwards the waiting in the raw recording (marks.json from record-demo.ts) and writes demo.mp4 (target <= 170 s).
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
const OUT = process.env.OUT ?? "/home/viscous/Viscous/hackathon/demo-video";
const TARGET = Number(process.env.TARGET ?? 168);
const { total, marks } = JSON.parse(fs.readFileSync(path.join(OUT, "marks.json"), "utf8"));
const raw = fs.readdirSync(OUT).filter((f) => f.endsWith(".webm")).map((f) => path.join(OUT, f))[0];
const segs = [];
let at = 0;
for (const m of [...marks].sort((a, b) => a.start - b.start)) {
  if (m.start > at) segs.push({ a: at, b: m.start, fast: false });
  if (m.end - m.start > 0.5) segs.push({ a: m.start, b: m.end, fast: true });
  at = Math.max(at, m.end);
}
if (at < total) segs.push({ a: at, b: total, fast: false });
const normal = segs.filter((s) => !s.fast).reduce((n, s) => n + (s.b - s.a), 0);
const fastLen = segs.filter((s) => s.fast).reduce((n, s) => n + (s.b - s.a), 0);
const speed = Math.max(6, fastLen / Math.max(TARGET - normal, 5));
const outLen = normal + fastLen / speed;
console.log(`raw ${total.toFixed(0)}s: ${normal.toFixed(0)}s normal + ${fastLen.toFixed(0)}s fast-forwarded x${speed.toFixed(1)} => ${outLen.toFixed(0)}s`);
const f = segs.map((s, i) => `[0:v]trim=start=${s.a.toFixed(2)}:end=${s.b.toFixed(2)},setpts=(PTS-STARTPTS)/${s.fast ? speed.toFixed(3) : 1}[v${i}]`);
f.push(segs.map((_, i) => `[v${i}]`).join("") + `concat=n=${segs.length}:v=1:a=0,fps=30,format=yuv420p[out]`);
const fp = path.join(OUT, "filter.txt");
fs.writeFileSync(fp, f.join(";\n"));
const outFile = path.join(OUT, "demo.mp4");
execSync(`env -u LD_LIBRARY_PATH nix-shell -p ffmpeg --run 'ffmpeg -y -loglevel error -i "${raw}" -/filter_complex "${fp}" -map "[out]" -c:v libx264 -crf 20 -preset medium -movflags +faststart "${outFile}"'`, { stdio: "inherit" });
console.log("wrote", outFile);

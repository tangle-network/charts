#!/usr/bin/env node
/** Screenshots each deck-proof page at 1600 x 900 with headless Chrome. Usage: node scripts/deck-proof-shots.mjs <htmlDir> <pngDir> */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import os from "node:os";

const [htmlDir, pngDir] = process.argv.slice(2).map((p) => path.resolve(p));
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
fs.mkdirSync(pngDir, { recursive: true });
for (const file of fs.readdirSync(htmlDir).filter((f) => f.endsWith(".html"))) {
  const png = path.join(pngDir, file.replace(/\.html$/, ".png"));
  // Headless Chrome sometimes exits non-zero after writing the file, or fails once on a fresh profile: retry, then judge by the file.
  for (let attempt = 0; attempt < 3 && !fs.existsSync(png); attempt++) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "charts-proof-"));
    try {
      execFileSync(chrome, ["--headless=new", "--disable-gpu", `--user-data-dir=${profile}`, "--window-size=1600,900", "--hide-scrollbars", `--screenshot=${png}`, `file://${path.join(htmlDir, file)}`], { stdio: "ignore", timeout: 60000 });
    } catch { /* judged by the file below */ }
    fs.rmSync(profile, { recursive: true, force: true });
  }
  if (!fs.existsSync(png)) { console.error(`no screenshot for ${file}`); process.exitCode = 1; }
}

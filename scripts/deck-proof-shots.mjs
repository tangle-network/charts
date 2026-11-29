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
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "charts-proof-"));
  execFileSync(chrome, ["--headless=new", "--disable-gpu", `--user-data-dir=${profile}`, "--window-size=1600,900", "--hide-scrollbars", `--screenshot=${path.join(pngDir, file.replace(/\.html$/, ".png"))}`, `file://${path.join(htmlDir, file)}`], { stdio: "ignore" });
  fs.rmSync(profile, { recursive: true, force: true });
}

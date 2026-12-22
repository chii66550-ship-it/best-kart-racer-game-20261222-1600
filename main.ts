// Build entry point for the Lantern Bay Kart Cup make.fun entry.
//
// Copies game/ and screenshots/ into the output directory (the
// MAKEFUN_OUTPUT_DIR environment variable, or /output by default) and
// writes dossier.json describing the entry, using the vendored
// makefun-game helper. Run with Node 22.18+ (native TypeScript):
//
//   node main.ts
//   MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  for (const part of ["game", "screenshots"]) {
    const src = join(root, part);
    if (!existsSync(src)) {
      console.error(`Missing ${part}/ next to main.ts - is the entry complete?`);
      process.exit(1);
    }
  }
  mkdirSync(outDir, { recursive: true });
  cpSync(join(root, "game"), join(outDir, "game"), { recursive: true });
  cpSync(join(root, "screenshots"), join(outDir, "screenshots"), { recursive: true });
  const dossier = buildDossier(root, caps);
  writeFileSync(join(outDir, "dossier.json"), dossier);
  console.log(`Lantern Bay Kart Cup built into ${outDir} (dossier.json ${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Entry does not fit the bounty caps${err.limit ? ` (${err.limit})` : ""}: ${err.message}`);
    console.error("Trim the game files or screenshots and run again.");
  } else {
    console.error(`Build failed: ${err instanceof Error ? err.message : String(err)}`);
  }
  process.exit(1);
}

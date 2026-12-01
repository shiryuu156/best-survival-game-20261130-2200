// Emberfall — the hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ beside it into /output and
// writes /output/dossier.json with the kit's vendored buildDossier, the summary
// the judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The game itself is plain static files (game/index.html and its ES modules, no
// library, no network request) that open in a desktop browser and play offline.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty: 4 screenshots at most 256 KiB each,
// game/ at most 993 files and 48 MiB, dossier text at most 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(src: string, dst: string): void {
  mkdirSync(dst, { recursive: true });
  cpSync(src, dst, { recursive: true });
}

function listProblems(dir: string): string[] {
  // A local pre-flight over the same limits buildDossier enforces, so a
  // refusal prints every problem at once instead of stopping at the first.
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html is missing');
  let entries = 0;
  let bytes = 0;
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      entries++;
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) bytes += lstatSync(p).size;
      else problems.push(`${p} is not a plain file`);
    }
  };
  if (existsSync(gameDir)) walk(gameDir);
  if (entries > 993) problems.push(`game/ has ${entries} entries (max 993)`);
  if (bytes > 50331648) problems.push(`game/ is ${bytes} bytes (max 48 MiB)`);
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (need 3 or 4)`);
    for (const name of shots) {
      const buf = readFileSync(join(shotsDir, name));
      const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither PNG nor JPEG`);
      if (buf.length > 262144) problems.push(`screenshots/${name} is ${buf.length} bytes (max 256 KiB)`);
    }
  }
  return problems;
}

copyTree(join(here, 'game'), join(out, 'game'));
if (existsSync(join(here, 'screenshots'))) copyTree(join(here, 'screenshots'), join(out, 'screenshots'));

const problems = listProblems(out);
if (problems.length > 0) {
  console.error('main.ts: entry fails its local checks:');
  for (const p of problems) console.error(`  - ${p}`);
  process.exitCode = 1;
} else {
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log(`main.ts: wrote ${out}/dossier.json`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: buildDossier refuses this entry: ${err.message}`);
      process.exitCode = 1;
    } else {
      throw err;
    }
  }
}

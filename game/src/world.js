// Emberfall — the world: terrain, gatherable nodes, weather and the day/night cycle.
import { CONFIG } from './config.js';
import { makeRng, range, rangeInt, pick, chance, clamp } from './random.js';

export const TILE_KIND = { GRASS: 0, FOREST: 1, ROCKY: 2, POND: 3, ASH: 4 };

export function createWorld(seed) {
  const rng = makeRng(seed);
  const cols = Math.ceil(CONFIG.WORLD_W / CONFIG.TILE);
  const rows = Math.ceil(CONFIG.WORLD_H / CONFIG.TILE);
  const tiles = new Uint8Array(cols * rows);
  // Base grass, then paint forest groves, a rocky ridge, an ash field and a pond.
  for (let i = 0; i < tiles.length; i++) tiles[i] = TILE_KIND.GRASS;
  const paintBlob = (cx, cy, r, kind) => {
    for (let y = Math.max(0, cy - r); y <= Math.min(rows - 1, cy + r); y++) {
      for (let x = Math.max(0, cx - r); x <= Math.min(cols - 1, cx + r); x++) {
        const d = Math.hypot(x - cx, y - cy) + rng() * 1.6;
        if (d < r) tiles[y * cols + x] = kind;
      }
    }
  };
  for (let i = 0; i < 7; i++) paintBlob(rangeInt(rng, 3, cols - 4), rangeInt(rng, 3, rows - 4), rangeInt(rng, 3, 6), TILE_KIND.FOREST);
  for (let i = 0; i < 3; i++) paintBlob(rangeInt(rng, 3, cols - 4), rangeInt(rng, 3, rows - 4), rangeInt(rng, 2, 4), TILE_KIND.ROCKY);
  paintBlob(rangeInt(rng, 5, cols - 6), rangeInt(rng, 5, rows - 6), rangeInt(rng, 3, 5), TILE_KIND.ASH);
  paintBlob(rangeInt(rng, 4, cols - 5), rangeInt(rng, 4, rows - 5), rangeInt(rng, 2, 4), TILE_KIND.POND);

  const world = {
    seed, cols, rows, tiles, rng,
    nodes: [], structures: [], embers: [], rain: [], leaves: [],
    timeOfDay: 0.12, // 0..1 across the full day cycle; 0 = dawn
    day: 1,
    raining: false,
    rainAmount: 0,
    wind: 0.3,
  };
  // Scatter gatherable nodes, denser in matching terrain.
  const spawnNode = (kind, x, y) => {
    const node = { kind, x, y, hits: kind === 'tree' ? CONFIG.TREE_HITS : kind === 'rock' ? CONFIG.ROCK_HITS : kind === 'bush' ? CONFIG.BUSH_HITS : CONFIG.TUFT_HITS,
      maxHits: kind === 'tree' ? CONFIG.TREE_HITS : kind === 'rock' ? CONFIG.ROCK_HITS : kind === 'bush' ? CONFIG.BUSH_HITS : CONFIG.TUFT_HITS,
      sway: rng() * Math.PI * 2, respawn: 0, id: world.nodes.length };
    world.nodes.push(node);
    return node;
  };
  const tryPlace = (kind, wantTile, count) => {
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 40) {
      const x = range(rng, 90, CONFIG.WORLD_W - 90);
      const y = range(rng, 90, CONFIG.WORLD_H - 90);
      const t = worldTileAt(world, x, y);
      if (wantTile !== null && t !== wantTile) continue;
      if (world.nodes.some(n => Math.hypot(n.x - x, n.y - y) < 70)) continue;
      spawnNode(kind, x, y);
      placed++;
    }
  };
  tryPlace('tree', TILE_KIND.FOREST, 64);
  tryPlace('tree', null, 26);
  tryPlace('rock', TILE_KIND.ROCKY, 30);
  tryPlace('rock', null, 12);
  tryPlace('bush', null, 34);
  tryPlace('tuft', null, 40);
  // A safe clearing near the spawn point (world centre).
  world.spawn = { x: CONFIG.WORLD_W / 2, y: CONFIG.WORLD_H / 2 };
  world.nodes = world.nodes.filter(n => Math.hypot(n.x - world.spawn.x, n.y - world.spawn.y) > 130);
  return world;
}

export function worldTileAt(world, x, y) {
  const cx = Math.floor(x / CONFIG.TILE);
  const cy = Math.floor(y / CONFIG.TILE);
  if (cx < 0 || cy < 0 || cx >= world.cols || cy >= world.rows) return TILE_KIND.GRASS;
  return world.tiles[cy * world.cols + cx];
}

export function worldIsWater(world, x, y) { return worldTileAt(world, x, y) === TILE_KIND.POND; }

export function worldPhase(world) {
  // Returns 'day' | 'dusk' | 'night' plus a 0..1 progress inside the phase.
  const dayFrac = CONFIG.DAY_PART / CONFIG.DAY_LENGTH;
  const duskFrac = CONFIG.DUSK_PART / CONFIG.DAY_LENGTH;
  const t = world.timeOfDay;
  if (t < dayFrac) return { name: 'day', p: t / dayFrac };
  if (t < dayFrac + duskFrac) return { name: 'dusk', p: (t - dayFrac) / duskFrac };
  return { name: 'night', p: (t - dayFrac - duskFrac) / (1 - dayFrac - duskFrac) };
}

export function worldClockText(world) {
  // Map the cycle onto a 06:00–06:00 clock: dawn 06:00, dusk ~19:00, night to 06:00.
  const hours = 6 + world.timeOfDay * 24;
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

export function worldAdvanceTime(world, dt) {
  world.timeOfDay += dt / CONFIG.DAY_LENGTH;
  if (world.timeOfDay >= 1) {
    world.timeOfDay -= 1;
    world.day += 1;
    // Roll the weather for the new day.
    world.raining = world.rng() < CONFIG.RAIN_CHANCE_PER_DAY;
    world.rainAmount = world.raining ? range(world.rng, 0.5, 1) : 0;
    world.wind = range(world.rng, -0.8, 0.8);
  }
}

export function worldUpdateAmbient(world, dt, cam) {
  // Drifting embers and leaves near the camera; rain streaks when raining.
  const spawnNear = (arr, n, init) => {
    for (let i = 0; i < n; i++) {
      if (arr.length > 90) break;
      arr.push(init(range(world.rng, cam.x - 40, cam.x + CONFIG.VIEW_W + 40),
                    range(world.rng, cam.y - 40, cam.y + CONFIG.VIEW_H + 40)));
    }
  };
  spawnNear(world.embers, 2, (x, y) => ({ x, y, vy: -range(world.rng, 12, 30), vx: world.wind * 20, life: range(world.rng, 2, 5), size: range(world.rng, 1.5, 3.5) }));
  if (world.rng() < 0.3) spawnNear(world.leaves, 1, (x, y) => ({ x, y, vy: range(world.rng, 20, 45), vx: world.wind * 30 + range(world.rng, -10, 10), rot: world.rng() * 6.28, vr: range(world.rng, -2, 2), life: range(world.rng, 3, 6) }));
  if (world.raining) spawnNear(world.rain, 6, (x, y) => ({ x, y, vy: range(world.rng, 520, 700), vx: -90, life: 1 }));
  const step = (arr, fn) => { for (let i = arr.length - 1; i >= 0; i--) { const p = arr[i]; p.life -= dt; fn(p, dt); if (p.life <= 0) arr.splice(i, 1); } };
  step(world.embers, (p, d) => { p.y += p.vy * d; p.x += p.vx * d + Math.sin(p.life * 3) * 8 * d; });
  step(world.leaves, (p, d) => { p.y += p.vy * d; p.x += p.vx * d; p.rot += p.vr * d; });
  step(world.rain, (p, d) => { p.y += p.vy * d; p.x += p.vx * d; if (p.y > cam.y + CONFIG.VIEW_H + 20) p.life = 0; });
}

export function worldRespawnNodes(world, dt) {
  for (const n of world.nodes) {
    if (n.hits <= 0) {
      n.respawn -= dt;
      if (n.respawn <= 0) { n.hits = n.maxHits; }
    }
  }
}

export function worldNearestNode(world, x, y, maxDist) {
  let best = null, bestD = maxDist;
  for (const n of world.nodes) {
    if (n.hits <= 0) continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

export function worldNodeYield(kind) {
  if (kind === 'tree') return { item: 'wood', n: 2 };
  if (kind === 'rock') return { item: 'stone', n: 2 };
  if (kind === 'bush') return { item: 'berry', n: 2 };
  return { item: 'fiber', n: 2 };
}

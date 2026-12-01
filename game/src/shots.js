// Emberfall — screenshot staging. ?shot=day|night|craft|storm sets up a real game
// state (seeded world, preset time, inventory and structures) so the cover shots
// show the game at its best. Every pixel is still rendered by the game's own code.
import { CONFIG } from './config.js';
import { createCreature } from './creatures.js';
import { worldPhase } from './world.js';

function placePlayerAtClearing(game, x, y) {
  game.player.x = x; game.player.y = y;
  game.camera.x = x - CONFIG.VIEW_W / 2;
  game.camera.y = y - CONFIG.VIEW_H / 2;
}

function clearSpace(game, x, y) {
  // Nudge the player out from behind a tree so the frame shows them clearly.
  for (let i = 0; i < 6; i++) {
    const blocking = game.world.nodes.find(n => n.kind === 'tree' && n.hits > 0
      && Math.abs(n.x - x) < 42 && n.y < y + 10 && n.y > y - 70);
    if (!blocking) break;
    y += 46;
  }
  return { x, y };
}

function nearestClearingNear(game, cx, cy) {
  // Find a spot with a few trees and a bush nearby for a lively frame.
  let best = null, bestScore = -1;
  for (const n of game.world.nodes) {
    if (n.kind !== 'tree') continue;
    const d = Math.hypot(n.x - cx, n.y - cy);
    if (d > 700) continue;
    const near = game.world.nodes.filter(m => Math.hypot(m.x - n.x, m.y - n.y) < 260).length;
    const score = near - d / 200;
    if (score > bestScore) { bestScore = score; best = n; }
  }
  return best || { x: cx, y: cy };
}

export function applyShot(game, shot) {
  const { world, player } = game;
  game.state = 'playing';
  game.toast = null;
  if (shot === 'day') {
    world.timeOfDay = 0.32; world.day = 1; world.raining = false;
    player.inv = { wood: 12, stone: 8, fiber: 3, berry: 4, meat: 0, cooked: 0 };
    player.gathered = 18;
    const spot = nearestClearingNear(game, world.spawn.x, world.spawn.y);
    const at = clearSpace(game, spot.x + 40, spot.y + 60);
    placePlayerAtClearing(game, at.x, at.y);
    world.structures.push({ kind: 'campfire', x: spot.x - 90, y: spot.y - 40, lit: true, flame: 1.2 });
    game.creatures.push(createCreature('rabbit', spot.x + 180, spot.y + 120));
    game.toast = 'Day 1 — Gather wood & stone, raise a campfire before dark';
    game.toastT = 99;
  } else if (shot === 'night') {
    world.timeOfDay = 0.82; world.day = 2; world.raining = false;
    player.inv = { wood: 9, stone: 6, fiber: 4, berry: 2, meat: 3, cooked: 1 };
    player.hasSpear = true; player.hasTorch = true;
    player.gathered = 42; player.kills = 2;
    player.hunger = 62; player.warmth = 58; player.hp = 84;
    const cx = world.spawn.x, cy = world.spawn.y;
    world.structures.push({ kind: 'campfire', x: cx, y: cy + 30, lit: true, flame: 0.4 });
    world.structures.push({ kind: 'wall', x: cx - 90, y: cy - 60, hp: CONFIG.WALL_HP, maxHp: CONFIG.WALL_HP });
    world.structures.push({ kind: 'wall', x: cx - 90, y: cy + 100, hp: CONFIG.WALL_HP, maxHp: CONFIG.WALL_HP });
    placePlayerAtClearing(game, cx + 60, cy + 30);
    const w1 = createCreature('wolf', cx + 260, cy - 80); w1.state = 'hunt';
    const w2 = createCreature('wolf', cx + 300, cy + 140); w2.state = 'hunt';
    const w3 = createCreature('wolf', cx - 260, cy + 180); w3.state = 'hunt';
    game.creatures.push(w1, w2, w3);
    game.toast = 'Night 2 — Wolves hunt in the dark. Stay by the fire!';
    game.toastT = 99;
  } else if (shot === 'craft') {
    world.timeOfDay = 0.45; world.day = 2; world.raining = false;
    player.inv = { wood: 14, stone: 10, fiber: 6, berry: 5, meat: 2, cooked: 1 };
    player.hasSpear = true;
    player.gathered = 38; player.kills = 1;
    const cx = world.spawn.x, cy = world.spawn.y;
    world.structures.push({ kind: 'campfire', x: cx, y: cy + 20, lit: true, flame: 2.1 });
    world.structures.push({ kind: 'wall', x: cx - 80, y: cy - 70, hp: CONFIG.WALL_HP, maxHp: CONFIG.WALL_HP });
    world.structures.push({ kind: 'wall', x: cx + 80, y: cy - 70, hp: CONFIG.WALL_HP, maxHp: CONFIG.WALL_HP });
    world.structures.push({ kind: 'wall', x: cx - 80, y: cy + 110, hp: 40, maxHp: CONFIG.WALL_HP });
    placePlayerAtClearing(game, cx + 50, cy + 60);
    game.creatures.push(createCreature('deer', cx + 220, cy - 120));
    game.creatures.push(createCreature('rabbit', cx - 200, cy + 140));
    game.toast = 'Day 2 — Craft, cook and fortify before nightfall';
    game.toastT = 99;
  } else if (shot === 'storm') {
    // Dusk, not full day: wolves hunt (they retreat in daylight) and the low
    // orange light makes the storm read on camera.
    world.timeOfDay = 0.68; world.day = 3; world.raining = true; world.rainAmount = 0.9;
    player.inv = { wood: 6, stone: 4, fiber: 2, berry: 1, meat: 1, cooked: 0 };
    player.hasTorch = true; player.hunger = 48;
    player.gathered = 55; player.kills = 3;
    const spot = nearestClearingNear(game, world.spawn.x, world.spawn.y);
    const at = clearSpace(game, spot.x + 30, spot.y + 50);
    placePlayerAtClearing(game, at.x, at.y);
    world.structures.push({ kind: 'campfire', x: spot.x - 120, y: spot.y + 90, lit: true, flame: 3.3 });
    // Spawned far enough that it is mid-approach (not yet biting) at shot time.
    const w = createCreature('wolf', player.x + 520, player.y - 90); w.state = 'hunt';
    game.creatures.push(w);
    game.creatures.push(createCreature('rabbit', spot.x - 180, spot.y - 100));
    // Mid-swing at a tree so the frame reads as action; stand below the tree
    // so the player is drawn in front of it, not hidden behind it.
    const tree = game.world.nodes.find(n => n.kind === 'tree' && Math.hypot(n.x - player.x, n.y - player.y) < 160);
    if (tree) {
      player.x = tree.x + 44; player.y = tree.y + 66;
      game.camera.x = player.x - CONFIG.VIEW_W / 2;
      game.camera.y = player.y - CONFIG.VIEW_H / 2;
      player.swing = CONFIG.SWING_TIME * 0.5;
      player.swingAngle = Math.atan2(tree.y - player.y, tree.x - player.x);
    }
    game.toast = 'Day 3 — A storm rolls in. Keep gathering, keep the fire alive';
    game.toastT = 99;
  }
  // Keep the camera inside the world.
  game.camera.x = Math.max(0, Math.min(CONFIG.WORLD_W - CONFIG.VIEW_W, game.camera.x));
  game.camera.y = Math.max(0, Math.min(CONFIG.WORLD_H - CONFIG.VIEW_H, game.camera.y));
  return worldPhase(world).name;
}

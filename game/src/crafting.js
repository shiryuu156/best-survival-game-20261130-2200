// Emberfall — crafting and building: campfires, torches, walls, spears, cooking.
import { CONFIG, RECIPES } from './config.js';
import { playerHas, playerSpend, playerAddItem } from './player.js';
import { nearestFireDist } from './player.js';
import { dist, clamp } from './random.js';

export function tryCraft(game, recipeId) {
  const { player, world } = game;
  const recipe = RECIPES.find(r => r.id === recipeId);
  if (!recipe || player.dead) return null;
  if (recipe.id === 'cook') {
    if (!playerHas(player, recipe.cost)) return { ok: false, msg: 'Need 1 Raw Meat' };
    if (nearestFireDist(world, player.x, player.y) > CONFIG.CAMPFIRE_LIGHT) {
      return { ok: false, msg: 'Cooking needs a lit campfire nearby' };
    }
    playerSpend(player, recipe.cost);
    playerAddItem(player, 'cooked', 1);
    return { ok: true, msg: 'Cooked meat! +55 hunger when eaten' };
  }
  if (!playerHas(player, recipe.cost)) {
    const missing = Object.entries(recipe.cost).filter(([i, n]) => (player.inv[i] || 0) < n)
      .map(([i, n]) => `${n - (player.inv[i] || 0)} more ${i}`).join(', ');
    return { ok: false, msg: 'Need ' + missing };
  }
  if (recipe.id === 'spear') {
    playerSpend(player, recipe.cost);
    player.hasSpear = true;
    return { ok: true, msg: 'Spear crafted! Longer reach, double damage' };
  }
  if (recipe.id === 'torch') {
    playerSpend(player, recipe.cost);
    player.hasTorch = true;
    return { ok: true, msg: 'Torch lit! Warmth and light follow you' };
  }
  // Placeable structures go in front of the player.
  const a = player.face === 1 ? 0 : Math.PI;
  const px = clamp(player.x + Math.cos(a) * 56, 40, CONFIG.WORLD_W - 40);
  const py = clamp(player.y + Math.sin(a) * 56, 40, CONFIG.WORLD_H - 40);
  if (world.structures.some(s => dist(s.x, s.y, px, py) < 48)) {
    return { ok: false, msg: 'No room here — move a little' };
  }
  playerSpend(player, recipe.cost);
  if (recipe.id === 'campfire') {
    world.structures.push({ kind: 'campfire', x: px, y: py, lit: true, flame: Math.random() * 6 });
    return { ok: true, msg: 'Campfire built! Warmth, light and a cooking spot' };
  }
  world.structures.push({ kind: 'wall', x: px, y: py, hp: CONFIG.WALL_HP, maxHp: CONFIG.WALL_HP });
  return { ok: true, msg: 'Wall raised! Wolves must chew through it' };
}

export function recipeAffordable(player, recipe) {
  return playerHas(player, recipe.cost);
}

export function structureAt(world, x, y, maxD) {
  let best = null, bestD = maxD;
  for (const s of world.structures) {
    const d = dist(x, y, s.x, s.y);
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}

// Emberfall — the survivor: movement, vitals, inventory and tool use.
import { CONFIG, ITEM_DEFS } from './config.js';
import { clamp, dist } from './random.js';
import { worldIsWater, worldNearestNode, worldNodeYield, worldPhase } from './world.js';

export function createPlayer(world) {
  return {
    x: world.spawn.x, y: world.spawn.y,
    vx: 0, vy: 0, face: 1, // -1 left, 1 right
    hp: CONFIG.PLAYER_MAX_HP,
    hunger: CONFIG.PLAYER_MAX_HUNGER,
    warmth: CONFIG.PLAYER_MAX_WARMTH,
    inv: { wood: 0, stone: 0, fiber: 0, berry: 0, meat: 0, cooked: 0 },
    hasSpear: false,
    hasTorch: false,
    swing: 0, swingAngle: 0,
    hurtFlash: 0, stepPhase: 0,
    dead: false,
    gathered: 0, kills: 0,
  };
}

export function playerAddItem(player, item, n) {
  player.inv[item] = (player.inv[item] || 0) + n;
}

export function playerHas(player, cost) {
  return Object.entries(cost).every(([item, n]) => (player.inv[item] || 0) >= n);
}

export function playerSpend(player, cost) {
  for (const [item, n] of Object.entries(cost)) player.inv[item] -= n;
}

export function playerEat(player, item) {
  if (item === 'berry' && player.inv.berry > 0) {
    player.inv.berry -= 1;
    player.hunger = clamp(player.hunger + CONFIG.BERRY_HUNGER, 0, CONFIG.PLAYER_MAX_HUNGER);
    return 'ate a berry';
  }
  if (item === 'cooked' && player.inv.cooked > 0) {
    player.inv.cooked -= 1;
    player.hunger = clamp(player.hunger + CONFIG.COOKED_HUNGER, 0, CONFIG.PLAYER_MAX_HUNGER);
    player.hp = clamp(player.hp + CONFIG.COOKED_HEAL, 0, CONFIG.PLAYER_MAX_HP);
    return 'ate cooked meat';
  }
  if (item === 'meat' && player.inv.meat > 0) {
    player.inv.meat -= 1;
    player.hunger = clamp(player.hunger + CONFIG.RAW_MEAT_HUNGER, 0, CONFIG.PLAYER_MAX_HUNGER);
    return 'ate raw meat (risky)';
  }
  return null;
}

export function playerUpdate(player, world, input, dt, events) {
  if (player.dead) return;
  // Movement (WASD / arrows), slowed in water.
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(mx, my) || 1;
  mx /= len; my /= len;
  const inWater = worldIsWater(world, player.x, player.y);
  const speed = CONFIG.PLAYER_SPEED * (inWater ? 0.55 : 1);
  player.vx = mx * speed; player.vy = my * speed;
  player.x = clamp(player.x + player.vx * dt, 24, CONFIG.WORLD_W - 24);
  player.y = clamp(player.y + player.vy * dt, 24, CONFIG.WORLD_H - 24);
  if (mx !== 0) player.face = mx > 0 ? 1 : -1;
  if (mx !== 0 || my !== 0) player.stepPhase += dt * 9;
  // Walls block movement (simple circle push-out).
  for (const s of world.structures) {
    if (s.kind !== 'wall') continue;
    const d = dist(player.x, player.y, s.x, s.y);
    if (d < 34) {
      const a = Math.atan2(player.y - s.y, player.x - s.x);
      player.x = s.x + Math.cos(a) * 34;
      player.y = s.y + Math.sin(a) * 34;
    }
  }
  // Vitals.
  player.hunger = clamp(player.hunger - CONFIG.HUNGER_DRAIN_PER_SEC * dt, 0, CONFIG.PLAYER_MAX_HUNGER);
  const phase = worldPhase(world).name;
  const nearFire = nearestFireDist(world, player.x, player.y) < CONFIG.CAMPFIRE_LIGHT;
  if (phase === 'night' && !nearFire && !player.hasTorch) {
    player.warmth = clamp(player.warmth - CONFIG.WARMTH_DRAIN_NIGHT_PER_SEC * dt, 0, CONFIG.PLAYER_MAX_WARMTH);
  } else if (nearFire || player.hasTorch) {
    player.warmth = clamp(player.warmth + CONFIG.WARMTH_REGEN_FIRE_PER_SEC * dt, 0, CONFIG.PLAYER_MAX_WARMTH);
  } else if (phase !== 'night') {
    player.warmth = clamp(player.warmth + 2 * dt, 0, CONFIG.PLAYER_MAX_WARMTH);
  }
  if (player.hunger <= 0) player.hp -= CONFIG.STARVE_DAMAGE_PER_SEC * dt;
  if (player.warmth <= 0) player.hp -= CONFIG.FREEZE_DAMAGE_PER_SEC * dt;
  if (player.hurtFlash > 0) player.hurtFlash -= dt;
  if (player.swing > 0) player.swing -= dt;
  if (player.hp <= 0) { player.hp = 0; player.dead = true; events.push({ type: 'died' }); }
}

export function nearestFireDist(world, x, y) {
  let best = Infinity;
  for (const s of world.structures) {
    if (s.kind === 'campfire' && s.lit) best = Math.min(best, dist(x, y, s.x, s.y));
  }
  return best;
}

export function playerTryUse(player, world, targetX, targetY, creatures, events, fx) {
  if (player.dead || player.swing > 0) return;
  const reach = player.hasSpear ? CONFIG.SPEAR_REACH : CONFIG.AXE_REACH;
  const dmg = player.hasSpear ? CONFIG.SPEAR_DAMAGE : CONFIG.AXE_DAMAGE;
  player.swing = CONFIG.SWING_TIME;
  player.swingAngle = Math.atan2(targetY - player.y, targetX - player.x);
  // 1) Attack a creature in reach along the swing.
  let hitCreature = null, hitD = reach;
  for (const c of creatures) {
    if (c.dead) continue;
    const d = dist(player.x, player.y, c.x, c.y);
    if (d < reach + c.radius) {
      const a = Math.atan2(c.y - player.y, c.x - player.x);
      let da = Math.abs(a - player.swingAngle);
      if (da > Math.PI) da = Math.PI * 2 - da;
      if (da < 1.1 && d < hitD) { hitCreature = c; hitD = d; }
    }
  }
  if (hitCreature) {
    hitCreature.hp -= dmg;
    hitCreature.flash = 0.15;
    hitCreature.flee = hitCreature.kind === 'rabbit' || hitCreature.kind === 'deer' ? 2.5 : hitCreature.flee;
    fx.push({ type: 'hit', x: hitCreature.x, y: hitCreature.y });
    fx.push({ type: 'float', x: hitCreature.x, y: hitCreature.y - 20, text: '-' + dmg, color: '#ffd166' });
    events.push({ type: 'swing-hit', creature: hitCreature.kind });
    if (hitCreature.hp <= 0) {
      hitCreature.dead = true;
      player.kills += 1;
      const meat = hitCreature.kind === 'deer' ? 4 : hitCreature.kind === 'rabbit' ? 2 : 1;
      playerAddItem(player, 'meat', meat);
      fx.push({ type: 'float', x: hitCreature.x, y: hitCreature.y - 34, text: '+' + meat + ' Meat', color: '#e8a34c' });
      events.push({ type: 'kill', creature: hitCreature.kind });
    }
    return;
  }
  // 2) Gather / chop / mine the nearest node in reach.
  const node = worldNearestNode(world, targetX, targetY, 46);
  const nodeD = node ? dist(player.x, player.y, node.x, node.y) : Infinity;
  if (node && nodeD < reach + 30) {
    node.hits -= 1;
    const y = worldNodeYield(node.kind);
    playerAddItem(player, y.item, y.n);
    player.gathered += y.n;
    fx.push({ type: 'hit', x: node.x, y: node.y - 10 });
    fx.push({ type: 'float', x: node.x, y: node.y - 26, text: '+' + y.n + ' ' + ITEM_DEFS[y.item].name, color: ITEM_DEFS[y.item].color });
    events.push({ type: 'gather', item: y.item, n: y.n });
    if (node.hits <= 0) node.respawn = CONFIG.NODE_RESPAWN_SEC;
    return;
  }
  // 3) Swing at air.
  events.push({ type: 'swing' });
}

export function playerHurt(player, dmg, fromX, fromY, fx) {
  if (player.dead) return;
  player.hp = clamp(player.hp - dmg, 0, CONFIG.PLAYER_MAX_HP);
  player.hurtFlash = 0.35;
  fx.push({ type: 'float', x: player.x, y: player.y - 30, text: '-' + dmg, color: '#ff5d5d' });
  // Knockback away from the attacker.
  const a = Math.atan2(player.y - fromY, player.x - fromX);
  player.x = clamp(player.x + Math.cos(a) * 14, 24, CONFIG.WORLD_W - 24);
  player.y = clamp(player.y + Math.sin(a) * 14, 24, CONFIG.WORLD_H - 24);
  if (player.hp <= 0) player.dead = true;
}

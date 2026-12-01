// Emberfall — creatures: wolves that hunt at night, rabbits and deer that flee.
import { CONFIG } from './config.js';
import { clamp, dist, range, pick } from './random.js';
import { worldPhase, worldIsWater } from './world.js';

export function createCreature(kind, x, y) {
  const base = {
    kind, x, y, dead: false, flash: 0, flee: 0, biteCd: 0, justBit: false,
    wanderA: 0, wanderT: 0, state: 'wander', targetX: x, targetY: y,
  };
  if (kind === 'wolf') return { ...base, hp: CONFIG.WOLF_HP, maxHp: CONFIG.WOLF_HP, speed: CONFIG.WOLF_SPEED, radius: 15, damage: CONFIG.WOLF_DAMAGE };
  if (kind === 'rabbit') return { ...base, hp: CONFIG.RABBIT_HP, maxHp: CONFIG.RABBIT_HP, speed: CONFIG.RABBIT_SPEED, radius: 10, damage: 0 };
  return { ...base, hp: CONFIG.DEER_HP, maxHp: CONFIG.DEER_HP, speed: CONFIG.DEER_SPEED, radius: 18, damage: 0 }; // deer
}

export function spawnNightWolves(world, player, rng, fx) {
  // Night 1 is a single wolf: 2 wolves x 8 dmg/s = 16 dps killed an unarmed
  // player in ~6 s of contact. One wolf is survivable with basic preparation.
  const count = world.day === 1 ? 1 : CONFIG.WOLVES_BASE + (world.day - 1);
  const spawned = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng() * 0.8;
    const r = range(rng, 620, 780);
    const x = clamp(player.x + Math.cos(a) * r, 60, CONFIG.WORLD_W - 60);
    const y = clamp(player.y + Math.sin(a) * r, 60, CONFIG.WORLD_H - 60);
    spawned.push(createCreature('wolf', x, y));
    fx.push({ type: 'float', x, y: y - 24, text: 'A wolf howls…', color: '#b9c4d6' });
  }
  return spawned;
}

export function spawnAmbientCritters(world, player, rng) {
  // A few rabbits/deer wander the wilds; keep the population topped up.
  const out = [];
  const kinds = ['rabbit', 'rabbit', 'rabbit', 'deer'];
  for (const kind of kinds) {
    if (rng() < 0.5) continue;
    const a = rng() * Math.PI * 2;
    const r = range(rng, 260, 700);
    const x = clamp(player.x + Math.cos(a) * r, 60, CONFIG.WORLD_W - 60);
    const y = clamp(player.y + Math.sin(a) * r, 60, CONFIG.WORLD_H - 60);
    if (worldIsWater(world, x, y)) continue;
    out.push(createCreature(kind, x, y));
  }
  return out;
}

export function creaturesUpdate(creatures, world, player, dt, fx) {
  const phase = worldPhase(world).name;
  for (const c of creatures) {
    if (c.dead) continue;
    if (c.flash > 0) c.flash -= dt;
    if (c.biteCd > 0) c.biteCd -= dt;
    if (c.flee > 0) c.flee -= dt;
    const dPlayer = dist(c.x, c.y, player.x, player.y);
    let mx = 0, my = 0;
    if (c.kind === 'wolf') {
      // Wolves hunt at night; at dawn they slink away.
      if (phase === 'day') {
        const a = Math.atan2(c.y - player.y, c.x - player.x);
        mx = Math.cos(a); my = Math.sin(a);
        c.state = 'retreat';
      } else if (c.flee > 0) {
        const a = Math.atan2(c.y - player.y, c.x - player.x);
        mx = Math.cos(a); my = Math.sin(a);
        c.state = 'flee';
      } else {
        // Keep out of campfire light unless desperate (day 3+).
        let tx = player.x, ty = player.y;
        const fire = nearestFire(world, c.x, c.y);
        if (fire && dist(c.x, c.y, fire.x, fire.y) < CONFIG.WOLF_FIRE_KEEPOUT && world.day < 3) {
          const a = Math.atan2(c.y - fire.y, c.x - fire.x);
          tx = c.x + Math.cos(a) * 100; ty = c.y + Math.sin(a) * 100;
        }
        const a = Math.atan2(ty - c.y, tx - c.x);
        mx = Math.cos(a); my = Math.sin(a);
        c.state = 'hunt';
        // Bite when close. justBit marks the single frame the bite triggers:
        // wolfBiteCheck consumes it, so one bite deals exactly one hit of
        // WOLF_DAMAGE per cooldown (the old biteCd-window check fired ~3x
        // per bite at 60fps, i.e. 24 dps instead of the designed 8).
        if (dPlayer < 34 && c.biteCd <= 0 && !player.dead) {
          c.biteCd = CONFIG.WOLF_BITE_COOLDOWN;
          c.justBit = true;
          fx.push({ type: 'bite', x: player.x, y: player.y });
        }
      }
    } else {
      // Rabbits and deer flee the player (and wolves).
      const threat = dPlayer < 170 ? { x: player.x, y: player.y } : null;
      if (c.flee > 0 || threat) {
        const from = threat || { x: player.x, y: player.y };
        const a = Math.atan2(c.y - from.y, c.x - from.x);
        mx = Math.cos(a); my = Math.sin(a);
        c.state = 'flee';
      } else {
        c.wanderT -= dt;
        if (c.wanderT <= 0) {
          c.wanderA = range(Math.random, 0, Math.PI * 2);
          c.wanderT = range(Math.random, 1.5, 4);
        }
        mx = Math.cos(c.wanderA) * 0.4; my = Math.sin(c.wanderA) * 0.4;
        c.state = 'wander';
      }
    }
    const len = Math.hypot(mx, my) || 1;
    const speed = c.speed * (c.state === 'flee' ? 1.25 : 1) * (c.state === 'retreat' ? 0.9 : 1);
    c.x = clamp(c.x + (mx / len) * speed * dt, 24, CONFIG.WORLD_W - 24);
    c.y = clamp(c.y + (my / len) * speed * dt, 24, CONFIG.WORLD_H - 24);
    // Walls block creatures too.
    for (const s of world.structures) {
      if (s.kind !== 'wall' || s.hp <= 0) continue;
      const d = dist(c.x, c.y, s.x, s.y);
      if (d < 36) {
        const a = Math.atan2(c.y - s.y, c.x - s.x);
        c.x = s.x + Math.cos(a) * 36;
        c.y = s.y + Math.sin(a) * 36;
        if (c.kind === 'wolf') {
          s.hp -= 12 * dt; // wolves chew through walls
          if (s.hp <= 0) fx.push({ type: 'float', x: s.x, y: s.y - 20, text: 'Wall destroyed!', color: '#ff8a5d' });
        }
      }
    }
  }
  // Separation: wolves push apart so they don't stack into a single blob
  // on the player — they should read as individual threats, circling in.
  const wolves = creatures.filter(c => !c.dead && c.kind === 'wolf');
  for (let i = 0; i < wolves.length; i++) {
    for (let j = i + 1; j < wolves.length; j++) {
      const a = wolves[i], b = wolves[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 40;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x = clamp(a.x - nx * push, 24, CONFIG.WORLD_W - 24);
        a.y = clamp(a.y - ny * push, 24, CONFIG.WORLD_H - 24);
        b.x = clamp(b.x + nx * push, 24, CONFIG.WORLD_W - 24);
        b.y = clamp(b.y + ny * push, 24, CONFIG.WORLD_H - 24);
      }
    }
  }
  // Prune the dead and the far-retreated.
  for (let i = creatures.length - 1; i >= 0; i--) {
    const c = creatures[i];
    if (c.dead) { creatures.splice(i, 1); continue; }
    if (c.kind === 'wolf' && phase === 'day' && dist(c.x, c.y, player.x, player.y) > 900) creatures.splice(i, 1);
  }
}

function nearestFire(world, x, y) {
  let best = null, bestD = Infinity;
  for (const s of world.structures) {
    if (s.kind !== 'campfire' || !s.lit) continue;
    const d = dist(x, y, s.x, s.y);
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}

export function wolfBiteCheck(creatures, player, fx, onBite) {
  for (const c of creatures) {
    if (c.kind !== 'wolf' || c.dead) continue;
    if (c.justBit && dist(c.x, c.y, player.x, player.y) < 36 && !player.dead) {
      c.justBit = false;
      onBite(c.damage, c.x, c.y);
    }
  }
}

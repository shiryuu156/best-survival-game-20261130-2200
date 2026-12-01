// Emberfall — everything the eye sees: world, creatures, firelight, weather and HUD.
import { CONFIG, ITEM_DEFS, RECIPES } from './config.js';
import { clamp, lerp, dist } from './random.js';
import { worldPhase, worldClockText, worldTileAt, TILE_KIND } from './world.js';
import { nearestFireDist, playerHas } from './player.js';

const LIGHT_CANVAS = document.createElement('canvas');
LIGHT_CANVAS.width = CONFIG.VIEW_W;
LIGHT_CANVAS.height = CONFIG.VIEW_H;

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label, icon) {
  ctx.fillStyle = 'rgba(12,10,8,0.72)';
  roundRect(ctx, x, y, w, h, 6); ctx.fill();
  ctx.fillStyle = fill;
  roundRect(ctx, x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 4); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(icon + ' ' + label, x + 8, y + h / 2 + 0.5);
}

// --- tiny vector icons (no emoji fonts needed) ---
function drawItemIcon(ctx, item, x, y, s) {
  ctx.save(); ctx.translate(x, y);
  if (item === 'wood') {
    ctx.fillStyle = '#8a5a28'; ctx.fillRect(-s * 0.5, -s * 0.22, s, s * 0.44);
    ctx.fillStyle = '#c99a5b'; ctx.beginPath(); ctx.arc(s * 0.5, 0, s * 0.22, 0, 7); ctx.fill();
    ctx.strokeStyle = '#6e4519'; ctx.beginPath(); ctx.arc(s * 0.5, 0, s * 0.12, 0, 7); ctx.stroke();
  } else if (item === 'stone') {
    ctx.fillStyle = '#9aa0a8'; ctx.beginPath();
    ctx.moveTo(-s * 0.4, s * 0.3); ctx.lineTo(-s * 0.15, -s * 0.35); ctx.lineTo(s * 0.35, -s * 0.3); ctx.lineTo(s * 0.45, s * 0.25); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c6ccd4'; ctx.beginPath(); ctx.moveTo(-s * 0.15, -s * 0.35); ctx.lineTo(s * 0.2, -s * 0.32); ctx.lineTo(s * 0.05, s * 0.05); ctx.closePath(); ctx.fill();
  } else if (item === 'fiber') {
    ctx.strokeStyle = '#d8c25a'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * s * 0.22, s * 0.4); ctx.quadraticCurveTo(i * s * 0.3, 0, i * s * 0.45, -s * 0.4); ctx.stroke(); }
  } else if (item === 'berry') {
    ctx.fillStyle = '#c94f6d';
    for (const [dx, dy] of [[-0.22, 0.1], [0.22, 0.1], [0, -0.25]]) { ctx.beginPath(); ctx.arc(dx * s, dy * s, s * 0.22, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#7ec850'; ctx.fillRect(-s * 0.05, -s * 0.5, s * 0.1, s * 0.18);
  } else if (item === 'meat') {
    ctx.fillStyle = '#d97b6c'; ctx.beginPath(); ctx.ellipse(0, s * 0.05, s * 0.42, s * 0.3, 0.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#f2e8d5'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(s * 0.32, -s * 0.28); ctx.lineTo(s * 0.5, -s * 0.45); ctx.stroke();
  } else { // cooked
    ctx.fillStyle = '#b06a2e'; ctx.beginPath(); ctx.ellipse(0, s * 0.08, s * 0.44, s * 0.28, -0.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8a34c'; ctx.beginPath(); ctx.ellipse(-s * 0.05, s * 0.02, s * 0.3, s * 0.18, -0.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#f2e8d5'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(s * 0.38, -s * 0.22); ctx.lineTo(s * 0.52, -s * 0.42); ctx.stroke();
  }
  ctx.restore();
}

function drawTree(ctx, x, y, sway, hpFrac) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#6e4519'; ctx.fillRect(-4, -6, 8, 22);
  const lean = Math.sin(sway) * 2.5;
  ctx.fillStyle = hpFrac > 0.5 ? '#2f6b2f' : '#3d7a35';
  for (let i = 0; i < 3; i++) {
    const w = 34 - i * 9, yy = -8 - i * 16;
    ctx.beginPath(); ctx.moveTo(lean * (i + 1) * 0.4 - w / 2, yy + 14); ctx.lineTo(lean * (i + 1) * 0.4, yy - 12); ctx.lineTo(lean * (i + 1) * 0.4 + w / 2, yy + 14); ctx.closePath(); ctx.fill();
  }
  if (hpFrac < 1) { // chop marks
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-6, 8); ctx.lineTo(2, 12); ctx.moveTo(2, 8); ctx.lineTo(-6, 12); ctx.stroke();
  }
  ctx.restore();
}

function drawRock(ctx, x, y, hpFrac) {
  ctx.fillStyle = '#8b9096';
  ctx.beginPath(); ctx.moveTo(x - 20, y + 10); ctx.lineTo(x - 12, y - 14); ctx.lineTo(x + 8, y - 18); ctx.lineTo(x + 22, y + 2); ctx.lineTo(x + 14, y + 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b9bec4';
  ctx.beginPath(); ctx.moveTo(x - 12, y - 14); ctx.lineTo(x + 8, y - 18); ctx.lineTo(x + 2, y - 2); ctx.lineTo(x - 8, y + 2); ctx.closePath(); ctx.fill();
  if (hpFrac < 1) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 6, y - 8); ctx.lineTo(x + 4, y + 4); ctx.stroke(); }
}

function drawBush(ctx, x, y, hpFrac) {
  ctx.fillStyle = '#3a7d33';
  for (const [dx, dy, r] of [[-12, 2, 12], [0, -4, 14], [12, 2, 12]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, 7); ctx.fill(); }
  if (hpFrac > 0.3) {
    ctx.fillStyle = '#d94f6d';
    for (const [dx, dy] of [[-10, -4], [4, -10], [12, 4], [-2, 4]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, 3.5, 0, 7); ctx.fill(); }
  }
}

function drawTuft(ctx, x, y) {
  ctx.strokeStyle = '#c9b458'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(x + i * 5, y + 6); ctx.quadraticCurveTo(x + i * 6, y - 8, x + i * 9, y - 14); ctx.stroke();
  }
}

function drawCampfire(ctx, s, t) {
  // Stone ring + logs + animated flame.
  ctx.fillStyle = '#8b9096';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(s.x + Math.cos(a) * 20, s.y + Math.sin(a) * 12, 5, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = '#6e4519'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(s.x - 12, s.y - 2); ctx.lineTo(s.x + 12, s.y + 4); ctx.moveTo(s.x + 12, s.y - 2); ctx.lineTo(s.x - 12, s.y + 4); ctx.stroke();
  const fl = Math.sin(t * 9 + s.flame) * 2;
  const flame = (r, color, h) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(s.x - r, s.y + 2);
    ctx.quadraticCurveTo(s.x - r * 0.7, s.y - h * 0.6, s.x + fl * 0.4, s.y - h);
    ctx.quadraticCurveTo(s.x + r * 0.7, s.y - h * 0.6, s.x + r, s.y + 2);
    ctx.closePath(); ctx.fill();
  };
  flame(13, '#ff7a1a', 30 + fl);
  flame(8, '#ffc21a', 20 + fl * 0.7);
  flame(4, '#fff3b0', 11);
}

function drawWall(ctx, s) {
  ctx.fillStyle = '#8a5a28';
  ctx.fillRect(s.x - 22, s.y - 16, 44, 30);
  ctx.fillStyle = '#a9743a';
  for (let i = 0; i < 4; i++) ctx.fillRect(s.x - 22 + i * 11, s.y - 16, 3, 30);
  ctx.fillStyle = '#6e4519';
  ctx.fillRect(s.x - 24, s.y - 18, 48, 5);
  ctx.fillStyle = '#c9a06a';
  const hpFrac = s.hp / s.maxHp;
  ctx.fillRect(s.x - 22, s.y - 24, 44 * hpFrac, 3);
}

function drawPlayer(ctx, p, t) {
  const bob = Math.sin(p.stepPhase) * (Math.hypot(p.vx, p.vy) > 10 ? 2 : 0);
  ctx.save(); ctx.translate(p.x, p.y + bob * 0.3);
  if (p.hurtFlash > 0) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 40);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(0, 14, 14, 5, 0, 0, 7); ctx.fill();
  // Cloak (hooded survivor, ember-orange trim).
  ctx.fillStyle = '#5b4632';
  ctx.beginPath(); ctx.moveTo(-13, 12); ctx.quadraticCurveTo(-15, -6, -8, -12); ctx.lineTo(8, -12); ctx.quadraticCurveTo(15, -6, 13, 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8a34c'; ctx.fillRect(-13, 8, 26, 3);
  // Hood + face.
  ctx.fillStyle = '#4a3826'; ctx.beginPath(); ctx.arc(0, -12, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#e8c39a'; ctx.beginPath(); ctx.arc(p.face * 2, -11, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.arc(p.face * 4, -12, 1.6, 0, 7); ctx.fill();
  // Tool in hand, mid-swing arc.
  const swing = p.swing > 0 ? Math.sin((1 - p.swing / CONFIG.SWING_TIME) * Math.PI) : 0;
  const armA = p.swingAngle + (p.face === 1 ? -0.9 + swing * 1.6 : 0.9 - swing * 1.6);
  const hx = Math.cos(armA) * 22, hy = Math.sin(armA) * 22;
  ctx.strokeStyle = '#6e4519'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(p.face * 8, 0); ctx.lineTo(hx, hy); ctx.stroke();
  if (p.hasSpear) {
    ctx.strokeStyle = '#c9a06a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx - Math.cos(armA) * 14, hy - Math.sin(armA) * 14); ctx.lineTo(hx + Math.cos(armA) * 16, hy + Math.sin(armA) * 16); ctx.stroke();
    ctx.fillStyle = '#d7dde3'; ctx.beginPath(); ctx.moveTo(hx + Math.cos(armA) * 24, hy + Math.sin(armA) * 24); ctx.lineTo(hx + Math.cos(armA) * 14, hy + Math.sin(armA) * 14 - 4); ctx.lineTo(hx + Math.cos(armA) * 14, hy + Math.sin(armA) * 14 + 4); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = '#b9bec4'; ctx.beginPath(); ctx.arc(hx, hy, 6, 0, 7); ctx.fill();
  }
  // Torch glow in hand.
  if (p.hasTorch) {
    ctx.fillStyle = '#ff7a1a'; ctx.beginPath(); ctx.arc(hx, hy - 8, 4 + Math.sin(t * 10) * 1.5, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawCreature(ctx, c, t) {
  ctx.save(); ctx.translate(c.x, c.y);
  if (c.flash > 0) ctx.globalAlpha = 0.5;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(0, c.radius * 0.8, c.radius, c.radius * 0.35, 0, 0, 7); ctx.fill();
  if (c.kind === 'wolf') {
    const dir = c.state === 'hunt' ? Math.atan2(0, 0) : 0;
    ctx.fillStyle = '#6f7680';
    ctx.beginPath(); ctx.ellipse(0, 0, 18, 10, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(14, -6, 8, 0, 7); ctx.fill(); // head
    ctx.beginPath(); ctx.moveTo(10, -12); ctx.lineTo(13, -20); ctx.lineTo(17, -12); ctx.closePath(); ctx.fill(); // ears
    ctx.beginPath(); ctx.moveTo(10, -12); ctx.lineTo(16, -21); ctx.lineTo(20, -11); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6f7680'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-16, -2); ctx.quadraticCurveTo(-26, -6, -28, 4); ctx.stroke(); // tail
    ctx.fillStyle = c.state === 'hunt' ? '#ff3b30' : '#ffd166';
    ctx.beginPath(); ctx.arc(17, -8, 2, 0, 7); ctx.fill(); // eye
    ctx.fillStyle = '#3a3f46';
    ctx.beginPath(); ctx.arc(21, -4, 2.5, 0, 7); ctx.fill(); // nose
  } else if (c.kind === 'rabbit') {
    ctx.fillStyle = '#a9805a';
    ctx.beginPath(); ctx.ellipse(0, 0, 11, 8, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(8, -5, 5.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath(); ctx.ellipse(6, -14, 2.5, 7, -0.2, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(11, -13, 2.5, 7, 0.25, 0, 7); ctx.fill();
    ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.arc(10, -6, 1.4, 0, 7); ctx.fill();
  } else { // deer
    ctx.fillStyle = '#8a6a42';
    ctx.beginPath(); ctx.ellipse(0, 0, 20, 11, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(17, -9, 7, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d8c49a'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(14, -15); ctx.lineTo(10, -26); ctx.moveTo(14, -15); ctx.lineTo(18, -25); ctx.moveTo(10, -26); ctx.lineTo(6, -28); ctx.moveTo(18, -25); ctx.lineTo(22, -27); ctx.stroke();
    ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.arc(19, -10, 1.6, 0, 7); ctx.fill();
  }
  // HP bar when hurt.
  if (c.hp < c.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(-16, -c.radius - 12, 32, 5);
    ctx.fillStyle = '#ff5d5d'; ctx.fillRect(-15, -c.radius - 11, 30 * (c.hp / c.maxHp), 3);
  }
  ctx.restore();
}

function drawGround(ctx, world, cam) {
  const x0 = Math.max(0, Math.floor(cam.x / CONFIG.TILE));
  const y0 = Math.max(0, Math.floor(cam.y / CONFIG.TILE));
  const x1 = Math.min(world.cols - 1, Math.ceil((cam.x + CONFIG.VIEW_W) / CONFIG.TILE));
  const y1 = Math.min(world.rows - 1, Math.ceil((cam.y + CONFIG.VIEW_H) / CONFIG.TILE));
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const kind = world.tiles[ty * world.cols + tx];
      const px = tx * CONFIG.TILE, py = ty * CONFIG.TILE;
      const v = hash2(tx, ty);
      let base = '#5d7d3a';
      if (kind === TILE_KIND.FOREST) base = '#4c6b31';
      else if (kind === TILE_KIND.ROCKY) base = '#6b6f5e';
      else if (kind === TILE_KIND.POND) base = '#3f6d8e';
      else if (kind === TILE_KIND.ASH) base = '#6e6258';
      ctx.fillStyle = base;
      ctx.fillRect(px, py, CONFIG.TILE, CONFIG.TILE);
      // Speckles for texture.
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(px + v * 40, py + (v * 91 % 40), 5, 3);
      ctx.fillRect(px + ((v * 173) % 50), py + ((v * 57) % 50), 4, 4);
      if (kind === TILE_KIND.POND) {
        ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(px + 10, py + 20 + v * 20); ctx.quadraticCurveTo(px + 32, py + 16 + v * 20, px + 54, py + 22 + v * 20); ctx.stroke();
      }
      if (kind === TILE_KIND.ASH) {
        ctx.fillStyle = 'rgba(30,25,20,0.25)';
        ctx.beginPath(); ctx.arc(px + 20 + v * 24, py + 18 + v * 26, 3, 0, 7); ctx.fill();
      }
    }
  }
  // World edge: dark treeline border.
  ctx.strokeStyle = 'rgba(20,30,16,0.9)'; ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, CONFIG.WORLD_W - 10, CONFIG.WORLD_H - 10);
}

function drawLighting(ctx, game) {
  const { world, player } = game;
  const phase = worldPhase(world);
  let dark = 0;
  if (phase.name === 'dusk') dark = 0.34 * phase.p;
  else if (phase.name === 'night') dark = 0.8;
  if (dark <= 0.01 && !world.raining) return;
  const lctx = LIGHT_CANVAS.getContext('2d');
  lctx.clearRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  lctx.globalCompositeOperation = 'source-over';
  if (phase.name === 'dusk') lctx.fillStyle = `rgba(20,10,40,${dark})`;
  else lctx.fillStyle = `rgba(6,10,28,${dark})`;
  lctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  lctx.globalCompositeOperation = 'destination-out';
  const hole = (sx, sy, r) => {
    const g = lctx.createRadialGradient(sx, sy, 8, sx, sy, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.75, 'rgba(0,0,0,0.85)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath(); lctx.arc(sx, sy, r, 0, 7); lctx.fill();
  };
  const cam = game.camera;
  const toScreen = (x, y) => [x - cam.x, y - cam.y];
  for (const s of world.structures) {
    if (s.kind === 'campfire' && s.lit) { const [sx, sy] = toScreen(s.x, s.y); hole(sx, sy, CONFIG.CAMPFIRE_LIGHT * (0.95 + Math.sin(game.t * 7 + s.flame) * 0.05)); }
  }
  const [px, py] = toScreen(player.x, player.y);
  hole(px, py, player.hasTorch ? CONFIG.TORCH_LIGHT : 70);
  ctx.drawImage(LIGHT_CANVAS, 0, 0);
  if (world.raining) {
    ctx.fillStyle = 'rgba(90,110,140,0.12)';
    ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  }
}

function drawParticles(ctx, game) {
  const cam = game.camera;
  // Embers.
  for (const p of game.world.embers) {
    ctx.fillStyle = 'rgba(255,150,50,0.85)';
    ctx.beginPath(); ctx.arc(p.x - cam.x, p.y - cam.y, p.size, 0, 7); ctx.fill();
  }
  // Leaves.
  for (const p of game.world.leaves) {
    ctx.save(); ctx.translate(p.x - cam.x, p.y - cam.y); ctx.rotate(p.rot);
    ctx.fillStyle = 'rgba(190,160,60,0.8)'; ctx.fillRect(-3, -1.5, 6, 3); ctx.restore();
  }
  // Rain.
  ctx.strokeStyle = 'rgba(180,200,230,0.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const p of game.world.rain) {
    ctx.moveTo(p.x - cam.x, p.y - cam.y);
    ctx.lineTo(p.x - cam.x - 4, p.y - cam.y + 14);
  }
  ctx.stroke();
  // FX: hit sparks, bite flashes, floating texts.
  for (const f of game.fx) {
    const sx = f.x - cam.x, sy = f.y - cam.y;
    if (f.type === 'hit') {
      ctx.strokeStyle = 'rgba(255,220,120,0.9)'; ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + f.age * 6;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.cos(a) * 12 * (1 - f.age * 2), sy + Math.sin(a) * 12 * (1 - f.age * 2)); ctx.stroke();
      }
    } else if (f.type === 'bite') {
      ctx.strokeStyle = 'rgba(255,80,60,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(sx, sy, 14 + f.age * 30, 0, 7); ctx.stroke();
    } else if (f.type === 'float') {
      ctx.globalAlpha = clamp(1 - f.age / 1.1, 0, 1);
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000'; ctx.fillText(f.text, sx + 1, sy - f.age * 34 + 1);
      ctx.fillStyle = f.color; ctx.fillText(f.text, sx, sy - f.age * 34);
      ctx.globalAlpha = 1;
    }
  }
  // Smoke above campfires.
  for (const s of game.world.structures) {
    if (s.kind !== 'campfire' || !s.lit) continue;
    for (let i = 0; i < 3; i++) {
      const age = ((game.t * 0.5 + i / 3 + s.flame) % 1);
      ctx.fillStyle = `rgba(200,200,200,${0.25 * (1 - age)})`;
      ctx.beginPath(); ctx.arc(s.x - cam.x + Math.sin(age * 5 + i) * 6, s.y - cam.y - 18 - age * 46, 4 + age * 7, 0, 7); ctx.fill();
    }
  }
}

function drawMinimap(ctx, game) {
  const w = 148, h = 108, x = CONFIG.VIEW_W - w - 14, y = 96;
  ctx.fillStyle = 'rgba(12,10,8,0.72)';
  roundRect(ctx, x, y, w, h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.strokeRect(x, y, w, h);
  const sx = w / CONFIG.WORLD_W, sy = h / CONFIG.WORLD_H;
  for (const n of game.world.nodes) {
    if (n.hits <= 0) continue;
    ctx.fillStyle = n.kind === 'tree' ? '#4caf50' : n.kind === 'rock' ? '#9aa0a8' : '#e8a34c';
    ctx.fillRect(x + n.x * sx - 1, y + n.y * sy - 1, 2, 2);
  }
  for (const s of game.world.structures) {
    ctx.fillStyle = s.kind === 'campfire' ? '#ff7a1a' : '#c9a06a';
    ctx.beginPath(); ctx.arc(x + s.x * sx, y + s.y * sy, 3, 0, 7); ctx.fill();
  }
  for (const c of game.creatures) {
    if (c.kind !== 'wolf') continue;
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath(); ctx.arc(x + c.x * sx, y + c.y * sy, 3, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(x + game.player.x * sx, y + game.player.y * sy, 3.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x + game.player.x * sx, y + game.player.y * sy, 6, 0, 7); ctx.stroke();
}

function drawHud(ctx, game) {
  const { player, world } = game;
  // Top-left vitals.
  bar(ctx, 14, 14, 250, 22, player.hp / CONFIG.PLAYER_MAX_HP, '#e0483e', Math.ceil(player.hp) + ' HP', '♥');
  bar(ctx, 14, 42, 250, 22, player.hunger / CONFIG.PLAYER_MAX_HUNGER, '#e8912d', Math.ceil(player.hunger) + ' Hunger', '◉');
  bar(ctx, 14, 70, 250, 22, player.warmth / CONFIG.PLAYER_MAX_WARMTH, '#3d9be9', Math.ceil(player.warmth) + ' Warmth', '▲');
  // Warnings.
  ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'left';
  if (player.hunger < 25) { ctx.fillStyle = Math.sin(game.t * 6) > 0 ? '#ffb347' : '#ff7a1a'; ctx.fillText('! STARVING — eat berries or cooked meat (E)', 14, 108); }
  else if (player.warmth < 25 && worldPhase(world).name === 'night') { ctx.fillStyle = Math.sin(game.t * 6) > 0 ? '#7ec8ff' : '#3d9be9'; ctx.fillText('! FREEZING — get to your campfire', 14, 108); }
  // Day + clock (top centre).
  const phase = worldPhase(world);
  ctx.fillStyle = 'rgba(12,10,8,0.72)';
  roundRect(ctx, CONFIG.VIEW_W / 2 - 130, 12, 260, 46, 10); ctx.fill();
  const cx = CONFIG.VIEW_W / 2 - 100, cy = 35;
  ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 15, 0, 7); ctx.stroke();
  const sunA = -Math.PI / 2 + world.timeOfDay * Math.PI * 2;
  const sx = cx + Math.cos(sunA) * 15, sy = cy + Math.sin(sunA) * 15;
  if (phase.name === 'night') { ctx.fillStyle = '#e8e4d0'; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(12,10,8,0.9)'; ctx.beginPath(); ctx.arc(sx + 3, sy - 2, 5, 0, 7); ctx.fill(); }
  else { ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(sx, sy, 7, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 17px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('Day ' + world.day, cx + 26, cy - 8);
  ctx.font = '13px system-ui, sans-serif'; ctx.fillStyle = '#ffd9a0';
  ctx.fillText(worldClockText(world) + '  ·  ' + phase.name.toUpperCase() + (world.raining ? '  ·  RAIN' : ''), cx + 26, cy + 10);
  // Score (top right).
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(12,10,8,0.72)';
  roundRect(ctx, CONFIG.VIEW_W - 264, 12, 250, 46, 10); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('Score ' + game.score, CONFIG.VIEW_W - 26, 30);
  ctx.fillStyle = '#fff'; ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(game.player.kills + ' kills   ·   ' + game.player.gathered + ' gathered', CONFIG.VIEW_W - 26, 48);
  // Buttons: mute / pause.
  game.uiButtons = [];
  const btn = (x, label) => {
    ctx.fillStyle = 'rgba(12,10,8,0.72)'; roundRect(ctx, x, 64, 34, 26, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(label, x + 17, 78);
    game.uiButtons.push({ x, y: 64, w: 34, h: 26, label });
  };
  btn(CONFIG.VIEW_W - 62, game.audio.muted ? 'X' : '♪');
  btn(CONFIG.VIEW_W - 104, 'II');
  // Hotbar (bottom centre).
  const items = ['wood', 'stone', 'fiber', 'berry', 'meat', 'cooked'];
  const bw = 64, gap = 8, total = items.length * bw + (items.length - 1) * gap;
  let bx = (CONFIG.VIEW_W - total) / 2;
  const by = CONFIG.VIEW_H - 78, bh = 66;
  game.hotbarRects = [];
  items.forEach((item, i) => {
    ctx.fillStyle = 'rgba(12,10,8,0.78)';
    roundRect(ctx, bx, by, bw, bh, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(232,220,192,0.5)'; ctx.lineWidth = 1.5;
    roundRect(ctx, bx, by, bw, bh, 8); ctx.stroke();
    drawItemIcon(ctx, item, bx + bw / 2, by + 19, 26);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(String(player.inv[item] || 0), bx + bw / 2, by + 42);
    ctx.fillStyle = '#cbbf9a'; ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(ITEM_DEFS[item].name, bx + bw / 2, by + 58);
    game.hotbarRects.push({ x: bx, y: by, w: bw, h: bh, item });
    bx += bw + gap;
  });
  // Craft panel (right side).
  const px = CONFIG.VIEW_W - 218, py = 212, pw = 204;
  ctx.fillStyle = 'rgba(12,10,8,0.78)';
  roundRect(ctx, px, py, pw, 30 + RECIPES.length * 52, 10); ctx.fill();
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('CRAFT  [C]', px + 12, py + 19);
  game.craftRects = [];
  RECIPES.forEach((r, i) => {
    const ry = py + 30 + i * 52;
    const afford = playerHas(player, r.cost) && !(r.id === 'cook' && nearestFireDist(world, player.x, player.y) > CONFIG.CAMPFIRE_LIGHT) && !(r.id === 'spear' && player.hasSpear) && !(r.id === 'torch' && player.hasTorch);
    ctx.fillStyle = afford ? 'rgba(232,163,76,0.25)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, px + 8, ry, pw - 16, 46, 6); ctx.fill();
    ctx.fillStyle = afford ? '#ffe1a0' : '#bfae8a'; ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(r.key + '  ' + r.name, px + 16, ry + 15);
    ctx.fillStyle = '#d8cdb2'; ctx.font = '11px system-ui, sans-serif';
    const costText = Object.entries(r.cost).map(([it, n]) => n + ' ' + ITEM_DEFS[it].name).join(' + ');
    ctx.fillText(costText, px + 16, ry + 32);
    if ((r.id === 'spear' && player.hasSpear) || (r.id === 'torch' && player.hasTorch)) {
      ctx.fillStyle = '#7ec850'; ctx.fillText('OWNED', px + pw - 58, ry + 15);
    }
    game.craftRects.push({ x: px + 8, y: ry, w: pw - 16, h: 46, recipe: r.id });
  });
  // Objective toast.
  if (game.toast && game.toastT > 0) {
    ctx.globalAlpha = clamp(game.toastT, 0, 1);
    ctx.fillStyle = 'rgba(12,10,8,0.8)';
    const tw = ctx.measureText(game.toast).width + 36;
    roundRect(ctx, CONFIG.VIEW_W / 2 - tw / 2, 66, tw, 30, 8); ctx.fill();
    ctx.fillStyle = '#ffe1a0'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(game.toast, CONFIG.VIEW_W / 2, 82);
    ctx.globalAlpha = 1;
  }
  drawMinimap(ctx, game);
  // Hurt vignette.
  if (player.hurtFlash > 0) {
    const g = ctx.createRadialGradient(CONFIG.VIEW_W / 2, CONFIG.VIEW_H / 2, 200, CONFIG.VIEW_W / 2, CONFIG.VIEW_H / 2, 700);
    g.addColorStop(0, 'rgba(255,0,0,0)');
    g.addColorStop(1, `rgba(255,0,0,${0.45 * player.hurtFlash})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  }
}

function drawStartScreen(ctx, game) {
  ctx.fillStyle = 'rgba(8,8,14,0.82)';
  ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a3c';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('EMBERFALL', CONFIG.VIEW_W / 2, 190);
  ctx.fillStyle = '#ffd9a0';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText('Survive the ashen wilds. Build fire. Outlast the night.', CONFIG.VIEW_W / 2, 232);
  ctx.fillStyle = '#fff'; ctx.font = '16px system-ui, sans-serif';
  const lines = [
    'WASD / Arrows — move      Mouse — chop, mine, gather, fight',
    'E — eat berries / cooked meat      1–5 — craft      C — craft panel      M — mute      P — pause',
    'Gather wood, stone and berries by day. Raise a campfire before dark —',
    'wolves hunt at night, and the cold bites far from the flames.',
    'Cook meat at the fire. Walls hold the wolves back. Survive as many days as you can.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, CONFIG.VIEW_W / 2, 300 + i * 28));
  ctx.fillStyle = Math.sin(game.t * 4) > 0 ? '#ffd166' : '#fff';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText('— CLICK TO BEGIN —', CONFIG.VIEW_W / 2, 500);
  ctx.fillStyle = '#9a8f7a'; ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('A complete survival game: health, hunger, warmth, gathering, crafting, building, day & night.', CONFIG.VIEW_W / 2, 540);
}

function drawGameOver(ctx, game) {
  ctx.fillStyle = 'rgba(8,4,4,0.78)';
  ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5d5d'; ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('THE WILDS CLAIM YOU', CONFIG.VIEW_W / 2, 220);
  ctx.fillStyle = '#fff'; ctx.font = '20px system-ui, sans-serif';
  ctx.fillText(`You survived ${game.world.day} day${game.world.day === 1 ? '' : 's'}  ·  Score ${game.score}`, CONFIG.VIEW_W / 2, 280);
  ctx.fillText(`${game.player.kills} wolves slain  ·  ${game.player.gathered} resources gathered`, CONFIG.VIEW_W / 2, 314);
  ctx.fillStyle = '#ffd166'; ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Press R to try again', CONFIG.VIEW_W / 2, 380);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,8,14,0.6)';
  ctx.fillRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 44px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('PAUSED', CONFIG.VIEW_W / 2, CONFIG.VIEW_H / 2);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Press P to resume', CONFIG.VIEW_W / 2, CONFIG.VIEW_H / 2 + 36);
}

export function render(ctx, game) {
  const { world, player, camera } = game;
  ctx.clearRect(0, 0, CONFIG.VIEW_W, CONFIG.VIEW_H);
  ctx.save();
  // Camera shake on hurt.
  if (player.hurtFlash > 0) {
    ctx.translate((Math.random() - 0.5) * 8 * player.hurtFlash, (Math.random() - 0.5) * 8 * player.hurtFlash);
  }
  ctx.translate(-Math.round(camera.x), -Math.round(camera.y));
  drawGround(ctx, world, camera);
  // Sort drawables by y for a little depth.
  const drawables = [];
  for (const n of world.nodes) if (n.hits > 0) drawables.push({ y: n.y, draw: () => {
    if (n.kind === 'tree') drawTree(ctx, n.x, n.y, game.t + n.sway, n.hits / n.maxHits);
    else if (n.kind === 'rock') drawRock(ctx, n.x, n.y, n.hits / n.maxHits);
    else if (n.kind === 'bush') drawBush(ctx, n.x, n.y, n.hits / n.maxHits);
    else drawTuft(ctx, n.x, n.y);
  } });
  for (const s of world.structures) drawables.push({ y: s.y, draw: () => {
    if (s.kind === 'campfire') drawCampfire(ctx, s, game.t);
    else drawWall(ctx, s);
  } });
  for (const c of game.creatures) drawables.push({ y: c.y, draw: () => drawCreature(ctx, c, game.t) });
  drawables.push({ y: player.y, draw: () => drawPlayer(ctx, player, game.t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  ctx.restore();
  drawParticles(ctx, game);
  drawLighting(ctx, game);
  if (game.state === 'playing' || game.state === 'paused') drawHud(ctx, game);
  if (game.state === 'start') drawStartScreen(ctx, game);
  if (game.state === 'over') drawGameOver(ctx, game);
  if (game.state === 'paused') drawPaused(ctx);
}

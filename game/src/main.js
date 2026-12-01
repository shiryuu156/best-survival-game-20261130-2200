// Emberfall — game loop, input, state machine and scoring. The entry point of the game.
import { CONFIG, RECIPES } from './config.js';
import { createWorld, worldAdvanceTime, worldUpdateAmbient, worldRespawnNodes, worldPhase, worldIsWater } from './world.js';
import { createPlayer, playerUpdate, playerTryUse, playerEat, playerHurt } from './player.js';
import { createCreature, creaturesUpdate, spawnNightWolves, spawnAmbientCritters, wolfBiteCheck } from './creatures.js';
import { tryCraft } from './crafting.js';
import { createAudio } from './audio.js';
import { render } from './render.js';
import { applyShot } from './shots.js';
import { clamp, dist } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = CONFIG.VIEW_W;
canvas.height = CONFIG.VIEW_H;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 1337);

const game = {
  world: createWorld(seed),
  player: null,
  creatures: [],
  fx: [],
  camera: { x: 0, y: 0 },
  input: { up: false, down: false, left: false, right: false, mouseX: 0, mouseY: 0, mouseDown: false },
  audio: createAudio(),
  state: 'start', // start | playing | paused | over
  t: 0,
  score: 0,
  toast: null,
  toastT: 0,
  nightSpawned: false,
  critterTimer: 4,
  uiButtons: [],
  craftRects: [],
  hotbarRects: [],
  fps: 0,
};
game.player = createPlayer(game.world);
game.camera.x = clamp(game.player.x - CONFIG.VIEW_W / 2, 0, CONFIG.WORLD_W - CONFIG.VIEW_W);
game.camera.y = clamp(game.player.y - CONFIG.VIEW_H / 2, 0, CONFIG.WORLD_H - CONFIG.VIEW_H);

// Test / automation handle (also used by the screenshot driver).
window.__emberfall = game;

function setToast(text, secs) {
  game.toast = text;
  game.toastT = secs || 4;
}

function updateScore() {
  game.score = (game.world.day - 1) * CONFIG.SCORE_PER_DAY
    + game.player.kills * CONFIG.SCORE_PER_KILL
    + game.player.gathered * CONFIG.SCORE_PER_GATHER;
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'gather') game.audio.play('gather');
    else if (e.type === 'swing') game.audio.play('swing');
    else if (e.type === 'swing-hit') game.audio.play('hit');
    else if (e.type === 'kill') { game.audio.play('hit'); setToast('Wolf down! +' + (e.creature === 'wolf' ? 1 : 2) + ' meat', 2.5); }
    else if (e.type === 'died') { game.state = 'over'; game.audio.play('die'); }
  }
}

function update(dt) {
  game.t += dt;
  const { world, player } = game;
  if (game.state !== 'playing') return;
  const prevPhase = worldPhase(world).name;
  const prevDay = world.day;
  worldAdvanceTime(world, dt);
  const phase = worldPhase(world).name;
  if (world.day !== prevDay) {
    setToast('The wilds grow hungrier…', 4);
    game.audio.play('day');
    game.nightSpawned = false;
  }
  if (phase === 'night' && !game.nightSpawned) {
    game.nightSpawned = true;
    const wolves = spawnNightWolves(world, player, world.rng, game.fx);
    game.creatures.push(...wolves);
    game.audio.play('howl');
    setToast('Night falls — wolves are hunting!', 4);
  }
  if (phase === 'day') game.nightSpawned = false;
  game.critterTimer -= dt;
  if (game.critterTimer <= 0) {
    game.critterTimer = 14;
    if (game.creatures.filter(c => c.kind !== 'wolf').length < 6) {
      game.creatures.push(...spawnAmbientCritters(world, player, world.rng));
    }
  }
  worldUpdateAmbient(world, dt, game.camera);
  worldRespawnNodes(world, dt);
  const events = [];
  playerUpdate(player, world, game.input, dt, events);
  creaturesUpdate(game.creatures, world, player, dt, game.fx);
  wolfBiteCheck(game.creatures, player, game.fx, (dmg, fx, fy) => {
    playerHurt(player, dmg, fx, fy, game.fx);
    game.audio.play('hurt');
  });
  // Wolf bites kill via playerHurt(), which sets player.dead but emits no
  // 'died' event (playerUpdate() early-returns once dead, so its starve/freeze
  // path never runs again). Without this check the game soft-locks: HP 0,
  // state stays 'playing', R does nothing. Any death while playing ends the game.
  if (player.dead && game.state === 'playing') {
    game.state = 'over';
    game.audio.play('die');
  }
  handleEvents(events);
  // FX lifetimes.
  for (let i = game.fx.length - 1; i >= 0; i--) {
    const f = game.fx[i];
    f.age = (f.age || 0) + dt;
    if (f.age > 1.2) game.fx.splice(i, 1);
  }
  if (game.toastT > 0) game.toastT -= dt;
  // Camera follows the player.
  const tx = clamp(player.x - CONFIG.VIEW_W / 2, 0, CONFIG.WORLD_W - CONFIG.VIEW_W);
  const ty = clamp(player.y - CONFIG.VIEW_H / 2, 0, CONFIG.WORLD_H - CONFIG.VIEW_H);
  game.camera.x += (tx - game.camera.x) * Math.min(1, dt * 5);
  game.camera.y += (ty - game.camera.y) * Math.min(1, dt * 5);
  // Fire crackle volume follows the nearest fire.
  let fireLevel = 0;
  for (const s of world.structures) {
    if (s.kind === 'campfire' && s.lit) {
      fireLevel = Math.max(fireLevel, clamp(1 - dist(player.x, player.y, s.x, s.y) / 500, 0, 1));
    }
  }
  game.audio.setFireLevel(fireLevel);
  updateScore();
}

let last = performance.now();
let fpsCount = 0, fpsTime = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  fpsCount++; fpsTime += dt;
  if (fpsTime >= 1) { game.fps = fpsCount; fpsCount = 0; fpsTime = 0; }
  update(dt);
  render(ctx, game);
  requestAnimationFrame(loop);
}

// --- Input ---
const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
window.addEventListener('keydown', (e) => {
  if (KEYMAP[e.code] !== undefined) { game.input[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (e.code === 'KeyM') { const m = game.audio.toggleMute(); setToast(m ? 'Sound off' : 'Sound on', 1.5); }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (game.state === 'playing') game.state = 'paused';
    else if (game.state === 'paused') game.state = 'playing';
  }
  if (e.code === 'KeyE' && game.state === 'playing') {
    const msg = playerEat(game.player, game.player.inv.cooked > 0 ? 'cooked' : 'berry') || playerEat(game.player, 'meat');
    if (msg) { setToast(msg, 2); game.audio.play('eat'); }
    else setToast('Nothing to eat — gather berries or cook meat', 2);
  }
  if (e.code === 'KeyC' && game.state === 'playing') setToast('Craft with keys 1–5 or click a recipe', 2.5);
  if (e.code === 'KeyR' && game.state === 'over') restart();
  const recipe = RECIPES.find(r => r.key === e.code.replace('Digit', ''));
  if (recipe && game.state === 'playing') {
    const res = tryCraft(game, recipe.id);
    if (res) { setToast(res.msg, 3); game.audio.play(res.ok ? (recipe.id === 'cook' ? 'cook' : 'craft') : 'hit'); }
  }
});
window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.code] !== undefined) game.input[KEYMAP[e.code]] = false;
});

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (CONFIG.VIEW_W / r.width), y: (e.clientY - r.top) * (CONFIG.VIEW_H / r.height) };
}
canvas.addEventListener('mousemove', (e) => {
  const p = canvasPos(e);
  game.input.mouseX = p.x; game.input.mouseY = p.y;
});
canvas.addEventListener('mousedown', (e) => {
  const p = canvasPos(e);
  game.input.mouseX = p.x; game.input.mouseY = p.y;
  game.audio.ensure();
  if (game.state === 'start') { game.state = 'playing'; setToast('Gather wood & stone — build a campfire before dark!', 5); return; }
  if (game.state === 'over') return;
  if (game.state === 'paused') return;
  // UI buttons.
  for (const b of game.uiButtons || []) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      if (b.label === 'II') game.state = 'paused';
      else { const m = game.audio.toggleMute(); setToast(m ? 'Sound off' : 'Sound on', 1.5); }
      return;
    }
  }
  // Craft panel clicks.
  for (const c of game.craftRects || []) {
    if (p.x >= c.x && p.x <= c.x + c.w && p.y >= c.y && p.y <= c.y + c.h) {
      const res = tryCraft(game, c.recipe);
      if (res) { setToast(res.msg, 3); game.audio.play(res.ok ? 'craft' : 'hit'); }
      return;
    }
  }
  // Hotbar clicks: eat from the slot.
  for (const h of game.hotbarRects || []) {
    if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) {
      if (h.item === 'berry' || h.item === 'cooked' || h.item === 'meat') {
        const msg = playerEat(game.player, h.item);
        if (msg) { setToast(msg, 2); game.audio.play('eat'); }
      }
      return;
    }
  }
  // Otherwise: use the tool toward the click.
  const wx = p.x + game.camera.x, wy = p.y + game.camera.y;
  const events = [];
  playerTryUse(game.player, game.world, wx, wy, game.creatures, events, game.fx);
  handleEvents(events);
});

function restart() {
  game.world = createWorld(seed + Math.floor(Math.random() * 100000));
  game.player = createPlayer(game.world);
  game.creatures = [];
  game.fx = [];
  game.score = 0;
  game.nightSpawned = false;
  game.state = 'playing';
  setToast('A new dawn. Gather, build, survive.', 4);
}

// Staged screenshot mode: skip the start screen, deterministic scene.
if (shot) {
  applyShot(game, shot);
} else {
  setToast('Click to begin', 99);
}
requestAnimationFrame(loop);

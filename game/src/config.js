// Emberfall — tuning constants. One place for every number the game balances on.
export const CONFIG = {
  // World
  WORLD_W: 2600,
  WORLD_H: 1900,
  TILE: 64,
  // Canvas
  VIEW_W: 1280,
  VIEW_H: 720,
  // Time: one full day is 150 s (day 95 s, dusk 10 s, night 45 s)
  DAY_LENGTH: 150,
  DAY_PART: 95,
  DUSK_PART: 10,
  NIGHT_PART: 45,
  // Player
  PLAYER_SPEED: 175,
  PLAYER_RADIUS: 16,
  PLAYER_MAX_HP: 100,
  PLAYER_MAX_HUNGER: 100,
  PLAYER_MAX_WARMTH: 100,
  HUNGER_DRAIN_PER_SEC: 0.42, // ~4 minutes from full to empty
  WARMTH_DRAIN_NIGHT_PER_SEC: 1.6, // cold bites at night away from fire
  WARMTH_REGEN_FIRE_PER_SEC: 9,
  STARVE_DAMAGE_PER_SEC: 2.5,
  FREEZE_DAMAGE_PER_SEC: 3,
  AXE_DAMAGE: 9,
  SPEAR_DAMAGE: 18,
  AXE_REACH: 78,
  SPEAR_REACH: 104,
  SWING_TIME: 0.32,
  // Nodes
  TREE_HITS: 3,
  ROCK_HITS: 3,
  BUSH_HITS: 2,
  TUFT_HITS: 1,
  NODE_RESPAWN_SEC: 90,
  // Creatures
  WOLF_HP: 30,
  WOLF_SPEED: 132,
  WOLF_DAMAGE: 8,
  WOLF_BITE_COOLDOWN: 1.0,
  WOLF_FIRE_KEEPOUT: 130,
  RABBIT_HP: 10,
  RABBIT_SPEED: 150,
  DEER_HP: 25,
  DEER_SPEED: 120,
  WOLVES_BASE: 2, // +1 per night survived
  // Crafting
  CAMPFIRE_COST: { wood: 5, stone: 3 },
  TORCH_COST: { wood: 2, fiber: 1 },
  WALL_COST: { wood: 4 },
  SPEAR_COST: { wood: 3, stone: 2 },
  CAMPFIRE_LIGHT: 270,
  TORCH_LIGHT: 150,
  WALL_HP: 60,
  // Food
  BERRY_HUNGER: 22,
  COOKED_HUNGER: 55,
  COOKED_HEAL: 12,
  RAW_MEAT_HUNGER: 8,
  // Weather
  RAIN_CHANCE_PER_DAY: 0.35,
  // Scoring
  SCORE_PER_DAY: 100,
  SCORE_PER_KILL: 15,
  SCORE_PER_GATHER: 2,
};

export const ITEM_DEFS = {
  wood:   { name: 'Wood',   color: '#b07a3e', icon: '🪵' },
  stone:  { name: 'Stone',  color: '#9aa0a8', icon: '🪨' },
  fiber:  { name: 'Fiber',  color: '#c9b458', icon: '🌾' },
  berry:  { name: 'Berry',  color: '#c94f6d', icon: '🫐' },
  meat:   { name: 'Raw Meat', color: '#d97b6c', icon: '🥩' },
  cooked: { name: 'Cooked', color: '#e8a34c', icon: '🍖' }, // short name: 'Cooked Meat' overflowed the 64px hotbar slot
};

export const RECIPES = [
  { key: '1', id: 'campfire', name: 'Campfire', cost: { wood: 5, stone: 3 },
    desc: 'Light, warmth & cooking. Wolves keep their distance.' },
  { key: '2', id: 'torch', name: 'Torch', cost: { wood: 2, fiber: 1 },
    desc: 'Portable light. Keeps you warm on the move.' },
  { key: '3', id: 'wall', name: 'Wood Wall', cost: { wood: 4 },
    desc: 'Blocks wolves. Place it between you and them.' },
  { key: '4', id: 'spear', name: 'Spear', cost: { wood: 3, stone: 2 },
    desc: 'Long reach, double damage. Replaces your hatchet.' },
  { key: '5', id: 'cook', name: 'Cook Meat', cost: { meat: 1 },
    desc: 'Needs a campfire nearby. +55 hunger, +12 health.' },
];

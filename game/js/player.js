// player.js — the castaway: movement, axe swings, gathering, inventory,
// crafting and building. One castaway, one axe, one isle.

import { clamp, dist2 } from './rng.js';

export const RECIPES = {
  torch: { name: 'Torch', cost: { wood: 2, fiber: 1 }, desc: 'Light for the dark' },
  campfire: { name: 'Campfire', cost: { wood: 5, stone: 3 }, desc: 'Light, warmth, healing' },
  wall: { name: 'Log Wall', cost: { wood: 4 }, desc: 'Blocks the wolves' },
  axe: { name: 'Stone Axe', cost: { wood: 3, stone: 2 }, desc: 'Faster, harder swings' },
  bandage: { name: 'Bandage', cost: { fiber: 2, berry: 1 }, desc: '+30 health' },
};

const SWING_TIME = 0.28;
const SWING_RANGE = 66;

export class Player {
  constructor(world, spawn) {
    this.world = world;
    this.x = spawn.x;
    this.y = spawn.y;
    this.r = 13;
    this.speed = 175;
    this.hp = 100;
    this.maxHp = 100;
    this.hunger = 100;
    this.maxHunger = 100;
    this.inv = { wood: 0, stone: 0, berry: 0, fiber: 0 };
    this.facing = -Math.PI / 2;
    this.moving = false;
    this.swingT = 0;
    this.swingAngle = 0;
    this.swingHit = false;
    this.hasTorch = false;
    this.hasAxe = false;
    this.invulnT = 0;
    this.gathered = 0;
    this.crafted = 0;
    this.kills = 0;
    this.structures = { campfires: [], walls: [] };
    this.stepT = 0;
  }

  get axeDamage() {
    return this.hasAxe ? 38 : 25;
  }

  get gatherPower() {
    return this.hasAxe ? 2 : 1;
  }

  move(dx, dy, dt) {
    if (dx === 0 && dy === 0) {
      this.moving = false;
      return;
    }
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    this.facing = Math.atan2(dy, dx);
    this.moving = true;
    const sp = this.speed * dt;
    this.tryMove(dx * sp, 0);
    this.tryMove(0, dy * sp);
    this.stepT += dt;
  }

  tryMove(dx, dy) {
    const nx = this.x + dx;
    const ny = this.y + dy;
    if (!this.world.walkable(nx, ny)) return;
    if (this.hitsSolid(nx, ny)) return;
    this.x = nx;
    this.y = ny;
  }

  hitsSolid(x, y) {
    // Trees and rocks are solid; walls block wolves and the player alike.
    for (const t of this.world.trees) {
      if (!t.alive) continue;
      if (dist2(x, y, t.x, t.y + 6) < 20 * 20) return true;
    }
    for (const r of this.world.rocks) {
      if (!r.alive) continue;
      if (dist2(x, y, r.x, r.y) < (r.r + 8) * (r.r + 8)) return true;
    }
    for (const w of this.structures.walls) {
      if (dist2(x, y, w.x, w.y) < 22 * 22) return true;
    }
    return false;
  }

  swing(angle) {
    if (this.swingT > 0) return false;
    this.swingT = SWING_TIME;
    this.swingAngle = angle;
    this.swingHit = false;
    this.facing = angle;
    return true;
  }

  // Called every frame while a swing is active; returns a hit report or null.
  swingUpdate(dt, wolves) {
    if (this.swingT <= 0) return null;
    this.swingT -= dt;
    if (this.swingHit || this.swingT > SWING_TIME * 0.55) return null;
    this.swingHit = true;
    const tx = this.x + Math.cos(this.swingAngle) * SWING_RANGE;
    const ty = this.y + Math.sin(this.swingAngle) * SWING_RANGE;
    // Wolves first: a swing that can hurt, should.
    for (const w of wolves) {
      if (w.hp <= 0) continue;
      if (dist2(tx, ty, w.x, w.y) < 46 * 46 || dist2(this.x, this.y, w.x, w.y) < 44 * 44) {
        return { type: 'wolf', target: w };
      }
    }
    const res = this.world.nearestResource(tx, ty, 52);
    if (res && dist2(this.x, this.y, res.x, res.y) < 78 * 78) {
      return { type: 'resource', target: res };
    }
    return { type: 'whiff' };
  }

  applyGather(res) {
    res.hp -= this.gatherPower;
    this.gathered++;
    if (res.kind === 'tree') {
      this.inv.wood++;
      if (res.hp <= 0) {
        res.alive = false;
        this.inv.wood++;
        return { item: 'wood', n: 2, text: '+2 Wood' };
      }
      return { item: 'wood', n: 1, text: '+1 Wood' };
    }
    if (res.kind === 'rock') {
      this.inv.stone++;
      if (res.hp <= 0) {
        res.alive = false;
        this.inv.stone++;
        return { item: 'stone', n: 2, text: '+2 Stone' };
      }
      return { item: 'stone', n: 1, text: '+1 Stone' };
    }
    if (res.kind === 'tuft') {
      res.alive = false;
      this.inv.fiber++;
      return { item: 'fiber', n: 1, text: '+1 Fiber' };
    }
    return null;
  }

  gatherBush() {
    const b = this.world.nearestResource(this.x, this.y, 60);
    if (!b || b.kind !== 'bush' || !b.alive) return null;
    b.alive = false;
    b.hp = 0;
    this.inv.berry += 2;
    this.inv.fiber += 1;
    this.gathered++;
    return { text: '+2 Berries, +1 Fiber' };
  }

  canCraft(key) {
    const r = RECIPES[key];
    if (!r) return false;
    if (key === 'torch' && this.hasTorch) return false;
    if (key === 'axe' && this.hasAxe) return false;
    for (const [k, v] of Object.entries(r.cost)) {
      if (this.inv[k] < v) return false;
    }
    return true;
  }

  craft(key) {
    if (!this.canCraft(key)) return null;
    const r = RECIPES[key];
    for (const [k, v] of Object.entries(r.cost)) this.inv[k] -= v;
    this.crafted++;
    if (key === 'torch') {
      this.hasTorch = true;
      return { text: 'Torch crafted — the dark is less dark' };
    }
    if (key === 'axe') {
      this.hasAxe = true;
      return { text: 'Stone Axe crafted — swings hit harder' };
    }
    if (key === 'bandage') {
      this.hp = clamp(this.hp + 30, 0, this.maxHp);
      return { text: '+30 Health' };
    }
    if (key === 'campfire') {
      const fx = this.x + Math.cos(this.facing) * 40;
      const fy = this.y + Math.sin(this.facing) * 40;
      this.structures.campfires.push({ x: fx, y: fy, lit: true });
      return { text: 'Campfire built — warmth and light' };
    }
    if (key === 'wall') {
      const wx = this.x + Math.cos(this.facing) * 44;
      const wy = this.y + Math.sin(this.facing) * 44;
      if (!this.world.walkable(wx, wy)) return { text: 'No room for a wall here' };
      this.structures.walls.push({ x: wx, y: wy });
      return { text: 'Log Wall raised' };
    }
    return null;
  }

  eatBerry() {
    if (this.inv.berry <= 0) return null;
    this.inv.berry--;
    this.hunger = clamp(this.hunger + 25, 0, this.maxHunger);
    this.hp = clamp(this.hp + 5, 0, this.maxHp);
    return { text: 'Ate a berry (+25 food)' };
  }

  nearCampfire() {
    for (const c of this.structures.campfires) {
      if (dist2(this.x, this.y, c.x, c.y) < 150 * 150) return true;
    }
    return false;
  }

  takeDamage(amount, fromX, fromY) {
    if (this.invulnT > 0 || this.hp <= 0) return false;
    this.hp = clamp(this.hp - amount, 0, this.maxHp);
    this.invulnT = 0.6;
    const dx = this.x - fromX;
    const dy = this.y - fromY;
    const len = Math.hypot(dx, dy) || 1;
    this.x += (dx / len) * 16;
    this.y += (dy / len) * 16;
    return true;
  }

  update(dt, world) {
    this.invulnT = Math.max(0, this.invulnT - dt);
    // Hunger always falls; an empty belly eats your health.
    this.hunger = clamp(this.hunger - dt * 0.45, 0, this.maxHunger);
    if (this.hunger <= 0) {
      this.hp = clamp(this.hp - dt * 1.2, 0, this.maxHp);
    } else if (this.hunger > 70 && this.nearCampfire()) {
      this.hp = clamp(this.hp + dt * 1.5, 0, this.maxHp);
    }
  }

  get score() {
    return 0;
  }
}

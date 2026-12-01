// wolves.js — the threat. Grey wolves come out of the dark at dusk, hunt
// the castaway, and fear fire: they will not cross a campfire's light.

import { clamp, dist2, randRange } from './rng.js';
import { WORLD_PX_W, WORLD_PX_H } from './world.js';

export class Wolf {
  constructor(x, y, day) {
    this.x = x;
    this.y = y;
    this.r = 13;
    this.hp = 75;
    this.maxHp = 75;
    this.speed = 118 + Math.min(28, day * 4);
    this.bite = 8;
    this.attackCd = 0;
    this.fleeing = false;
    this.hurtT = 0;
    this.animT = randRange(Math.random, 0, 1);
  }

  get alive() {
    return this.hp > 0;
  }

  takeDamage(amount, fromX, fromY) {
    this.hp -= amount;
    this.hurtT = 0.25;
    const dx = this.x - fromX;
    const dy = this.y - fromY;
    const len = Math.hypot(dx, dy) || 1;
    this.x += (dx / len) * 14;
    this.y += (dy / len) * 14;
    return this.hp <= 0;
  }
}

export class WolfPack {
  constructor(world, rng) {
    this.world = world;
    this.rng = rng;
    this.wolves = [];
    this.spawnedTonight = false;
  }

  resetNight() {
    this.spawnedTonight = false;
  }

  spawnNight(day) {
    if (this.spawnedTonight) return;
    this.spawnedTonight = true;
    const count = Math.min(2 + day, 6);
    for (let i = 0; i < count; i++) {
      const edge = Math.floor(this.rng() * 4);
      let x;
      let y;
      const m = 70;
      if (edge === 0) {
        x = randRange(this.rng, m, WORLD_PX_W - m);
        y = m;
      } else if (edge === 1) {
        x = randRange(this.rng, m, WORLD_PX_W - m);
        y = WORLD_PX_H - m;
      } else if (edge === 2) {
        x = m;
        y = randRange(this.rng, m, WORLD_PX_H - m);
      } else {
        x = WORLD_PX_W - m;
        y = randRange(this.rng, m, WORLD_PX_H - m);
      }
      if (!this.world.walkable(x, y)) {
        const p = this.world.randomLandPoint(this.rng);
        x = p.x;
        y = p.y;
      }
      this.wolves.push(new Wolf(x, y, day));
    }
  }

  campfireNear(x, y, campfires) {
    for (const c of campfires) {
      if (dist2(x, y, c.x, c.y) < 165 * 165) return true;
    }
    return false;
  }

  update(dt, player, campfires, walls) {
    const px = player.x;
    const py = player.y;
    for (const w of this.wolves) {
      if (!w.alive) continue;
      w.attackCd = Math.max(0, w.attackCd - dt);
      w.hurtT = Math.max(0, w.hurtT - dt);
      w.animT += dt;
      const d = Math.hypot(px - w.x, py - w.y);
      // Fire holds them at the edge of the light.
      if (this.campfireNear(w.x, w.y, campfires) && d > 60) {
        // Circle the fire instead of crossing it.
        const ang = Math.atan2(w.y - py, w.x - px) + dt * 0.9;
        const nx = px + Math.cos(ang) * 150;
        const ny = py + Math.sin(ang) * 150;
        w.x += (nx - w.x) * dt * 1.4;
        w.y += (ny - w.y) * dt * 1.4;
        continue;
      }
      if (w.fleeing || d > 700) {
        // Dawn, or the player is far away: drift off.
        w.fleeing = true;
        const cx = WORLD_PX_W / 2;
        const cy = WORLD_PX_H / 2;
        const away = Math.atan2(w.y - cy, w.x - cx);
        w.x += Math.cos(away) * w.speed * 0.7 * dt;
        w.y += Math.sin(away) * w.speed * 0.7 * dt;
        continue;
      }
      // Hunt.
      const ang = Math.atan2(py - w.y, px - w.x);
      const step = w.speed * dt;
      const nx = w.x + Math.cos(ang) * step;
      const ny = w.y + Math.sin(ang) * step;
      if (this.world.walkable(nx, w.y) && !this.blockedByWall(nx, w.y, walls)) w.x = nx;
      if (this.world.walkable(w.x, ny) && !this.blockedByWall(w.x, ny, walls)) w.y = ny;
      if (d < 30 && w.attackCd <= 0) {
        w.attackCd = 1.0;
        player.takeDamage(w.bite, w.x, w.y);
      }
    }
    // Clear the dead and the fled.
    this.wolves = this.wolves.filter(
      (w) => w.alive && !(w.fleeing && (w.x < 40 || w.y < 40 || w.x > WORLD_PX_W - 40 || w.y > WORLD_PX_H - 40)),
    );
  }

  blockedByWall(x, y, walls) {
    for (const w of walls || []) {
      if (dist2(x, y, w.x, w.y) < 22 * 22) return true;
    }
    return false;
  }

  count() {
    return this.wolves.filter((w) => w.alive).length;
  }

  fleeAll() {
    for (const w of this.wolves) w.fleeing = true;
  }
}

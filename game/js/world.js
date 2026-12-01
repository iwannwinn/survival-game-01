// world.js — the isle itself: island terrain, trees, rocks, berry bushes,
// and the day/night cycle with weather. Generated once per seed, then read
// by the player, the wolves and the renderer.

import { mulberry32, makeNoise, fbm, randRange, randInt, clamp } from './rng.js';

export const TILE = 32;
export const WORLD_W = 80;
export const WORLD_H = 60;
export const WORLD_PX_W = WORLD_W * TILE;
export const WORLD_PX_H = WORLD_H * TILE;

export const T_WATER = 0;
export const T_SAND = 1;
export const T_GRASS = 2;
export const T_FOREST = 3;

// A full day lasts 150 seconds: long bright days, short dangerous nights.
export const DAY_SECONDS = 150;
export const DUSK_AT = 92;
export const NIGHT_AT = 108;
export const DAWN_AT = 142;

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    this.tiles = new Uint8Array(WORLD_W * WORLD_H);
    this.trees = [];
    this.rocks = [];
    this.bushes = [];
    this.tufts = [];
    this.flowers = [];
    this.day = 1;
    this.time = 18; // seconds into the current day; start in the morning
    this.rain = 0; // 0..1 rain strength right now
    this.rainTimer = randRange(this.rng, 25, 60);
    this.nextRainIn = randRange(this.rng, 40, 90);
    this.generate();
  }

  generate() {
    const elev = makeNoise(this.seed + 11);
    const moist = makeNoise(this.seed + 77);
    const cx = WORLD_W / 2;
    const cy = WORLD_H / 2;
    for (let ty = 0; ty < WORLD_H; ty++) {
      for (let tx = 0; tx < WORLD_W; tx++) {
        const dx = (tx - cx) / (WORLD_W / 2);
        const dy = (ty - cy) / (WORLD_H / 2);
        const fall = Math.sqrt(dx * dx + dy * dy);
        const e = fbm(elev, tx * 0.055, ty * 0.055, 3) * 0.75 + (1 - fall) * 0.45;
        const m = fbm(moist, tx * 0.09, ty * 0.09, 2);
        let t;
        if (e < 0.34) t = T_WATER;
        else if (e < 0.42) t = T_SAND;
        else if (m > 0.6) t = T_FOREST;
        else t = T_GRASS;
        this.tiles[ty * WORLD_W + tx] = t;
      }
    }
    // Scatter resources on land.
    for (let i = 0; i < 2600; i++) {
      const tx = randInt(this.rng, 2, WORLD_W - 3);
      const ty = randInt(this.rng, 2, WORLD_H - 3);
      const t = this.tiles[ty * WORLD_W + tx];
      if (t === T_WATER || t === T_SAND) continue;
      const x = tx * TILE + TILE / 2 + randRange(this.rng, -8, 8);
      const y = ty * TILE + TILE / 2 + randRange(this.rng, -8, 8);
      const roll = this.rng();
      if (t === T_FOREST && roll < 0.34 && this.trees.length < 150) {
        this.trees.push({ kind: 'tree', x, y, hp: 3, maxHp: 3, alive: true, sway: randRange(this.rng, 0, 6.28) });
      } else if (roll < 0.42 && this.rocks.length < 64) {
        this.rocks.push({ kind: 'rock', x, y, hp: 3, maxHp: 3, alive: true, r: randRange(this.rng, 13, 18) });
      } else if (roll < 0.5 && this.bushes.length < 46) {
        this.bushes.push({ kind: 'bush', x, y, hp: 1, maxHp: 1, alive: true, berries: 2 });
      } else if (roll < 0.72 && this.tufts.length < 220) {
        this.tufts.push({ kind: 'tuft', x, y, hp: 1, maxHp: 1, alive: true });
      } else if (roll < 0.78 && this.flowers.length < 90) {
        this.flowers.push({ x, y, color: ['#e86a8a', '#f2d06b', '#c9a7ff'][randInt(this.rng, 0, 2)] });
      }
    }
  }

  tileAt(px, py) {
    const tx = Math.floor(px / TILE);
    const ty = Math.floor(py / TILE);
    if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return T_WATER;
    return this.tiles[ty * WORLD_W + tx];
  }

  walkable(px, py) {
    return this.tileAt(px, py) !== T_WATER;
  }

  // --- day / night ---------------------------------------------------------
  phase() {
    if (this.time < DUSK_AT) return 'day';
    if (this.time < NIGHT_AT) return 'dusk';
    if (this.time < DAWN_AT) return 'night';
    return 'dawn';
  }

  isNight() {
    const p = this.phase();
    return p === 'night' || p === 'dusk';
  }

  // light level 1 = full daylight, 0.22 = deep night.
  lightLevel() {
    const t = this.time;
    if (t < DUSK_AT) return 1;
    if (t < NIGHT_AT) return 1 - (0.45 * (t - DUSK_AT)) / (NIGHT_AT - DUSK_AT);
    if (t < DAWN_AT) return 0.55 - (0.33 * (t - NIGHT_AT)) / (DAWN_AT - NIGHT_AT);
    return 0.22 + (0.78 * (t - DAWN_AT)) / (DAY_SECONDS - DAWN_AT);
  }

  // 0..1 across the day, for the sun/moon dial in the HUD.
  dayFraction() {
    return this.time / DAY_SECONDS;
  }

  update(dt) {
    this.time += dt;
    if (this.time >= DAY_SECONDS) {
      this.time -= DAY_SECONDS;
      this.day++;
      // Berry bushes fruit again at dawn.
      for (const b of this.bushes) {
        b.alive = true;
        b.hp = 1;
        b.berries = 2;
      }
    }
    // Weather: rain comes and goes on its own schedule.
    this.rainTimer -= dt;
    if (this.rainTimer <= 0) {
      if (this.rain > 0) {
        this.rain = 0;
        this.nextRainIn = randRange(this.rng, 50, 110);
        this.rainTimer = this.nextRainIn;
      } else {
        this.rain = randRange(this.rng, 0.35, 0.8);
        this.rainTimer = randRange(this.rng, 18, 40);
      }
    }
  }

  // Nearest living resource of any kind within radius of (x, y).
  nearestResource(x, y, radius) {
    let best = null;
    let bestD = radius * radius;
    const lists = [this.trees, this.rocks, this.bushes, this.tufts];
    for (const list of lists) {
      for (const o of list) {
        if (!o.alive) continue;
        const dx = o.x - x;
        const dy = o.y - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = o;
        }
      }
    }
    return best;
  }

  // Random dry-land point, used for spawns.
  randomLandPoint(rng) {
    for (let i = 0; i < 40; i++) {
      const x = randRange(rng, 80, WORLD_PX_W - 80);
      const y = randRange(rng, 80, WORLD_PX_H - 80);
      if (this.walkable(x, y)) return { x, y };
    }
    return { x: WORLD_PX_W / 2, y: WORLD_PX_H / 2 };
  }

  spawnPoint() {
    // Near the middle of the isle, on grass.
    for (let i = 0; i < 60; i++) {
      const x = WORLD_PX_W / 2 + randRange(this.rng, -160, 160);
      const y = WORLD_PX_H / 2 + randRange(this.rng, -120, 120);
      if (this.tileAt(x, y) === T_GRASS) return { x, y };
    }
    return { x: WORLD_PX_W / 2, y: WORLD_PX_H / 2 };
  }
}

export { clamp };

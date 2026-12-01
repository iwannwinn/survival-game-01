// particles.js — the small stuff that makes the isle feel alive: floating
// pickup text, axe-hit sparks, drifting leaves, campfire embers and rain.

import { randRange } from './rng.js';

export class Particles {
  constructor() {
    this.parts = [];
    this.texts = [];
  }

  burst(x, y, n, color, speed = 90, life = 0.5, size = 3) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = randRange(Math.random, speed * 0.3, speed);
      this.parts.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 30,
        life: randRange(Math.random, life * 0.6, life),
        maxLife: life,
        size: randRange(Math.random, size * 0.6, size * 1.4),
        color,
        gravity: 220,
      });
    }
  }

  embers(x, y, dt) {
    if (Math.random() < dt * 22) {
      this.parts.push({
        x: x + randRange(Math.random, -8, 8),
        y: y - 4,
        vx: randRange(Math.random, -8, 8),
        vy: randRange(Math.random, -70, -35),
        life: randRange(Math.random, 0.5, 1.1),
        maxLife: 1.1,
        size: randRange(Math.random, 1.5, 3),
        color: Math.random() < 0.5 ? '#ffb347' : '#ff7b2f',
        gravity: -40,
      });
    }
  }

  leaves(x, y, dt, wind) {
    if (Math.random() < dt * 6) {
      this.parts.push({
        x: x + randRange(Math.random, -300, 300),
        y: y + randRange(Math.random, -200, 200),
        vx: wind + randRange(Math.random, -12, 12),
        vy: randRange(Math.random, 12, 30),
        life: randRange(Math.random, 2, 4),
        maxLife: 4,
        size: randRange(Math.random, 2, 4),
        color: ['#7fae4c', '#a8c66c', '#5d8f3e'][Math.floor(Math.random() * 3)],
        gravity: 0,
        sway: Math.random() * 6.28,
      });
    }
  }

  rain(x, y, strength) {
    const n = Math.floor(strength * 3);
    for (let i = 0; i < n; i++) {
      this.parts.push({
        x: x + randRange(Math.random, -640, 640),
        y: y + randRange(Math.random, -360, 0),
        vx: -40,
        vy: 520,
        life: 0.7,
        maxLife: 0.7,
        size: 1.5,
        color: '#9db8d6',
        gravity: 0,
        rain: true,
      });
    }
  }

  floatText(x, y, text, color = '#ffffff') {
    this.texts.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
  }

  update(dt) {
    for (const p of this.parts) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.gravity || 0) * dt;
      if (p.sway !== undefined) {
        p.sway += dt * 3;
        p.x += Math.sin(p.sway) * 12 * dt;
      }
    }
    this.parts = this.parts.filter((p) => p.life > 0);
    for (const t of this.texts) {
      t.life -= dt;
      t.y -= 34 * dt;
    }
    this.texts = this.texts.filter((t) => t.life > 0);
  }
}

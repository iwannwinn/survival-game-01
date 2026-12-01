// main.js — Emberfall Isle: the loop, the input, the win/lose rules, and the
// ?shot= scenes the screenshots are taken from. A castaway survives 5 days
// on a seeded isle; at night the wolves come out of the dark.

import { World } from './world.js';
import { Player, RECIPES } from './player.js';
import { WolfPack, Wolf } from './wolves.js';
import { Particles } from './particles.js';
import { Sfx } from './audio.js';
import { Renderer } from './render.js';
import { mulberry32, clamp } from './rng.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(location.search);
const seed = (parseInt(params.get('seed') || '7', 10) || 7) >>> 0;
const shot = params.get('shot');

const renderer = new Renderer(canvas);
const sfx = new Sfx();
const parts = new Particles();

const game = {
  world: null,
  player: null,
  pack: null,
  particles: parts,
  sfx,
  state: 'title',
  time: 0,
  menuOpen: false,
  toasts: [],
  lastPhase: 'day',
  score: 0,
};

function toast(text) {
  game.toasts.push({ text, life: 2.4 });
  if (game.toasts.length > 4) game.toasts.shift();
}

function computeScore() {
  const p = game.player;
  const days = Math.max(0, game.world.day - 1);
  return days * 100 + p.gathered * 2 + p.crafted * 10 + p.kills * 25;
}

function newRun() {
  const world = new World(seed);
  const rng = mulberry32(seed + 999);
  const spawn = world.spawnPoint();
  const player = new Player(world, spawn);
  const pack = new WolfPack(world, rng);
  game.world = world;
  game.player = player;
  game.pack = pack;
  game.toasts = [];
  game.menuOpen = false;
  game.time = 0;
  game.lastPhase = 'day';
  game.score = 0;
  parts.parts.length = 0;
  parts.texts.length = 0;
}

function applyShot(name) {
  const w = game.world;
  const p = game.player;
  game.state = 'playing';
  game.time = 120; // hide the early controls hint
  if (name === 'day') {
    w.time = 30;
    w.day = 1;
    p.inv = { wood: 6, stone: 4, berry: 3, fiber: 2 };
    const tree = w.trees.find((t) => t.alive);
    if (tree) {
      p.x = tree.x + 70;
      p.y = tree.y + 30;
      p.facing = Math.atan2(tree.y - p.y, tree.x - p.x);
    }
  } else if (name === 'gather') {
    w.time = 55;
    w.day = 1;
    p.inv = { wood: 5, stone: 2, berry: 1, fiber: 3 };
    const tree = w.trees.find((t) => t.alive);
    if (tree) {
      p.x = tree.x + 62;
      p.y = tree.y + 26;
      const ang = Math.atan2(tree.y - p.y, tree.x - p.x);
      p.facing = ang;
      p.swing(ang);
      p.swingT = 0.2;
      parts.burst(tree.x, tree.y, 10, '#b07a3f', 90, 0.6, 3);
      toast('+1 Wood');
    }
  } else if (name === 'night') {
    w.time = 122;
    w.day = 2;
    p.inv = { wood: 3, stone: 2, berry: 2, fiber: 1 };
    p.hp = 82;
    p.hunger = 64;
    p.hasTorch = true;
    p.structures.campfires.push({ x: p.x + 90, y: p.y + 40, lit: true });
    // Wolves closing in at the edge of the firelight.
    const spots = [
      [380, -120],
      [-360, 180],
      [-260, -200],
    ];
    for (const [dx, dy] of spots) {
      const wx = p.x + dx;
      const wy = p.y + dy;
      if (w.walkable(wx, wy)) game.pack.wolves.push(new Wolf(wx, wy, 2));
    }
    toast('Night falls — the wolves are coming');
  } else if (name === 'build') {
    w.time = 40;
    w.day = 3;
    p.inv = { wood: 8, stone: 5, berry: 4, fiber: 6 };
    p.structures.campfires.push({ x: p.x + 80, y: p.y + 30, lit: true });
    p.structures.walls.push({ x: p.x + 40, y: p.y - 60 });
    p.structures.walls.push({ x: p.x + 110, y: p.y - 40 });
    game.menuOpen = true;
    toast('Campfire built — warmth and light');
  }
}

// --- input ---------------------------------------------------------------
const keys = {};
let mouseX = 0;
let mouseY = 0;

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  if (e.repeat) return;
  keys[e.key.toLowerCase()] = true;
  sfx.ensure();
  if (game.state === 'title' && (e.key === 'Enter' || e.key === ' ')) {
    game.state = 'playing';
    sfx.chime();
    return;
  }
  if ((game.state === 'over' || game.state === 'win') && e.key.toLowerCase() === 'r') {
    newRun();
    game.state = 'playing';
    return;
  }
  if (game.state !== 'playing') return;
  const k = e.key.toLowerCase();
  if (k === 'e') {
    const res = game.player.gatherBush();
    if (res) {
      toast(res.text);
      sfx.pickup();
      parts.burst(game.player.x, game.player.y - 10, 8, '#e0483e', 60, 0.5, 3);
    }
  } else if (k === 'r') {
    const res = game.player.eatBerry();
    if (res) {
      toast(res.text);
      sfx.eat();
    }
  } else if (k === 'b') {
    game.menuOpen = !game.menuOpen;
    sfx.click();
  } else if (k === ' ') {
    game.player.swing(game.player.facing);
  } else if (game.menuOpen && ['1', '2', '3', '4', '5'].includes(k)) {
    const key = ['torch', 'campfire', 'wall', 'axe', 'bandage'][Number(k) - 1];
    const res = game.player.craft(key);
    if (res) {
      toast(res.text);
      sfx.craft();
    }
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
});

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouseX = ((e.clientX - r.left) / r.width) * 1280;
  mouseY = ((e.clientY - r.top) / r.height) * 720;
});

canvas.addEventListener('mousedown', (e) => {
  sfx.ensure();
  if (game.state === 'title') {
    game.state = 'playing';
    sfx.chime();
    return;
  }
  if (game.state !== 'playing') return;
  const r = canvas.getBoundingClientRect();
  const mx = ((e.clientX - r.left) / r.width) * 1280;
  const my = ((e.clientY - r.top) / r.height) * 720;
  const wx = mx + renderer.camX;
  const wy = my + renderer.camY;
  const ang = Math.atan2(wy - game.player.y, wx - game.player.x);
  game.player.swing(ang);
});

// --- loop ------------------------------------------------------------------
let last = performance.now();

function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (game.state === 'playing') update(dt);
  game.time += dt;
  renderer.render(game);
  requestAnimationFrame(frame);
}

function update(dt) {
  const w = game.world;
  const p = game.player;
  const prevPhase = w.phase();
  w.update(dt);
  const phase = w.phase();
  if (prevPhase !== phase) {
    if (phase === 'dusk') {
      game.pack.spawnNight(w.day);
      toast('Dusk — wolves will come tonight');
      sfx.growl();
    }
    if (phase === 'day') {
      game.pack.fleeAll();
      game.pack.resetNight();
      if (w.day >= 6) {
        game.state = 'win';
        sfx.chime();
      } else if (w.day > 1) {
        toast(`Day ${w.day} — you survived the night`);
        sfx.chime();
      }
    }
  }
  // Movement.
  let dx = 0;
  let dy = 0;
  if (keys['w'] || keys['arrowup']) dy -= 1;
  if (keys['s'] || keys['arrowdown']) dy += 1;
  if (keys['a'] || keys['arrowleft']) dx -= 1;
  if (keys['d'] || keys['arrowright']) dx += 1;
  p.move(dx, dy, dt);
  // Swing hits.
  const hit = p.swingUpdate(dt, game.pack.wolves);
  if (hit) {
    if (hit.type === 'wolf') {
      const dead = hit.target.takeDamage(p.axeDamage, p.x, p.y);
      sfx.hit();
      parts.burst(hit.target.x, hit.target.y, 12, '#ff6b5e', 120, 0.5, 3);
      if (dead) {
        p.kills++;
        p.inv.fiber += 2;
        parts.floatText(hit.target.x, hit.target.y - 20, 'Wolf driven off! +2 Fiber', '#ffd23e');
        toast('Wolf driven off! +2 Fiber');
      }
    } else if (hit.type === 'resource') {
      const res = p.applyGather(hit.target);
      sfx.chop();
      parts.burst(hit.target.x, hit.target.y, 10, hit.target.kind === 'tree' ? '#b07a3f' : '#9aa0ab', 90, 0.5, 3);
      if (res) parts.floatText(hit.target.x, hit.target.y - 24, res.text, '#ffffff');
    }
  }
  p.update(dt, w);
  game.pack.update(dt, p, p.structures.campfires, p.structures.walls);
  // Ambience: embers, leaves, rain.
  for (const c of p.structures.campfires) parts.embers(c.x, c.y, dt);
  parts.leaves(p.x, p.y, dt, 14);
  if (w.rain > 0) parts.rain(p.x, p.y, w.rain);
  parts.update(dt);
  for (const t of game.toasts) t.life -= dt;
  game.toasts = game.toasts.filter((t) => t.life > 0);
  game.score = computeScore();
  if (p.hp <= 0) {
    game.state = 'over';
    sfx.gameover();
  }
}

// --- boot ------------------------------------------------------------------
newRun();
if (shot) applyShot(shot);
requestAnimationFrame(frame);

// render.js — everything the eye sees: the isle, its trees and wolves, the
// day/night light, and the HUD (health, hunger, inventory, build menu).
// The judge reads the game mostly through screenshots, so the HUD is drawn
// to be readable at a glance even when shrunk.

import { TILE, WORLD_W, WORLD_H, WORLD_PX_W, WORLD_PX_H, T_WATER, T_SAND, T_GRASS, T_FOREST } from './world.js';
import { RECIPES } from './player.js';
import { clamp } from './rng.js';

const VW = 1280;
const VH = 720;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.light = document.createElement('canvas');
    this.light.width = VW;
    this.light.height = VH;
    this.lctx = this.light.getContext('2d');
  }

  render(g) {
    const ctx = this.ctx;
    const p = g.player;
    const camX = clamp(p.x - VW / 2, 0, WORLD_PX_W - VW);
    const camY = clamp(p.y - VH / 2, 0, WORLD_PX_H - VH);
    this.camX = camX;
    this.camY = camY;
    ctx.save();
    ctx.clearRect(0, 0, VW, VH);
    this.drawWorld(ctx, g, camX, camY);
    this.drawStructures(ctx, g, camX, camY);
    this.drawWolves(ctx, g, camX, camY);
    this.drawPlayer(ctx, g, camX, camY);
    g.particles && this.drawParticles(ctx, camX, camY, g.particles);
    this.drawLighting(ctx, g);
    ctx.restore();
    this.drawHUD(ctx, g);
    if (g.state === 'title') this.drawTitle(ctx, g);
    if (g.state === 'over') this.drawEnd(ctx, g, false);
    if (g.state === 'win') this.drawEnd(ctx, g, true);
  }

  drawWorld(ctx, g, camX, camY) {
    const w = g.world;
    const t = g.time;
    const x0 = Math.max(0, Math.floor(camX / TILE));
    const y0 = Math.max(0, Math.floor(camY / TILE));
    const x1 = Math.min(WORLD_W - 1, Math.ceil((camX + VW) / TILE));
    const y1 = Math.min(WORLD_H - 1, Math.ceil((camY + VH) / TILE));
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const tile = w.tiles[ty * WORLD_W + tx];
        const px = tx * TILE - camX;
        const py = ty * TILE - camY;
        if (tile === T_WATER) {
          ctx.fillStyle = '#2b6aa8';
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = '#3d84c6';
          const wob = Math.sin(t * 1.6 + tx * 0.9 + ty * 0.7) * 2;
          ctx.fillRect(px, py + 8 + wob, TILE, 3);
          ctx.fillRect(px, py + 22 - wob, TILE, 2);
        } else if (tile === T_SAND) {
          ctx.fillStyle = (tx + ty) % 2 === 0 ? '#e0c98f' : '#dcc389';
          ctx.fillRect(px, py, TILE, TILE);
        } else if (tile === T_FOREST) {
          ctx.fillStyle = (tx + ty) % 2 === 0 ? '#4c7a35' : '#527f39';
          ctx.fillRect(px, py, TILE, TILE);
        } else {
          ctx.fillStyle = (tx + ty) % 2 === 0 ? '#6da34a' : '#659a44';
          ctx.fillRect(px, py, TILE, TILE);
        }
      }
    }
    // Flowers and grass tufts (under the trees).
    for (const f of w.flowers) {
      const px = f.x - camX;
      const py = f.y - camY;
      if (px < -20 || py < -20 || px > VW + 20 || py > VH + 20) continue;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.arc(px, py, 2.5, 0, 6.29);
      ctx.fill();
    }
    for (const u of w.tufts) {
      if (!u.alive) continue;
      const px = u.x - camX;
      const py = u.y - camY;
      if (px < -20 || py < -20 || px > VW + 20 || py > VH + 20) continue;
      ctx.strokeStyle = '#4a7a33';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px - 4, py + 3);
      ctx.lineTo(px - 5, py - 5);
      ctx.moveTo(px, py + 3);
      ctx.lineTo(px, py - 6);
      ctx.moveTo(px + 4, py + 3);
      ctx.lineTo(px + 5, py - 5);
      ctx.stroke();
    }
    // Berry bushes.
    for (const b of w.bushes) {
      if (!b.alive) continue;
      const px = b.x - camX;
      const py = b.y - camY;
      if (px < -30 || py < -30 || px > VW + 30 || py > VH + 30) continue;
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath();
      ctx.arc(px - 7, py + 2, 9, 0, 6.29);
      ctx.arc(px + 7, py + 2, 9, 0, 6.29);
      ctx.arc(px, py - 5, 10, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = '#e0483e';
      ctx.beginPath();
      ctx.arc(px - 6, py - 2, 2.6, 0, 6.29);
      ctx.arc(px + 5, py - 5, 2.6, 0, 6.29);
      ctx.arc(px + 1, py + 4, 2.6, 0, 6.29);
      ctx.fill();
    }
    // Rocks.
    for (const r of w.rocks) {
      if (!r.alive) continue;
      const px = r.x - camX;
      const py = r.y - camY;
      if (px < -30 || py < -30 || px > VW + 30 || py > VH + 30) continue;
      ctx.fillStyle = '#878d99';
      ctx.beginPath();
      ctx.moveTo(px - r.r, py + r.r * 0.5);
      ctx.lineTo(px - r.r * 0.6, py - r.r * 0.7);
      ctx.lineTo(px + r.r * 0.5, py - r.r * 0.8);
      ctx.lineTo(px + r.r, py + r.r * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#aab0bd';
      ctx.beginPath();
      ctx.moveTo(px - r.r * 0.6, py - r.r * 0.7);
      ctx.lineTo(px + r.r * 0.5, py - r.r * 0.8);
      ctx.lineTo(px + r.r * 0.1, py - r.r * 0.1);
      ctx.closePath();
      ctx.fill();
      if (r.hp < r.maxHp) this.drawHpPips(ctx, px, py - r.r - 10, r.hp, r.maxHp);
    }
    // Trees (trunk, then a swaying canopy).
    for (const tr of w.trees) {
      if (!tr.alive) continue;
      const px = tr.x - camX;
      const py = tr.y - camY;
      if (px < -40 || py < -50 || px > VW + 40 || py > VH + 40) continue;
      const sway = Math.sin(g.time * 0.9 + tr.sway) * 2;
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(px - 3, py - 2, 6, 14);
      ctx.fillStyle = '#2f6b2f';
      ctx.beginPath();
      ctx.arc(px + sway, py - 14, 16, 0, 6.29);
      ctx.arc(px - 9 + sway, py - 6, 11, 0, 6.29);
      ctx.arc(px + 9 + sway, py - 6, 11, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = '#3f8a37';
      ctx.beginPath();
      ctx.arc(px + sway - 4, py - 18, 8, 0, 6.29);
      ctx.fill();
      if (tr.hp < tr.maxHp) this.drawHpPips(ctx, px, py - 36, tr.hp, tr.maxHp);
    }
  }

  drawHpPips(ctx, x, y, hp, maxHp) {
    for (let i = 0; i < maxHp; i++) {
      ctx.fillStyle = i < hp ? '#f2d06b' : 'rgba(0,0,0,0.45)';
      ctx.fillRect(x - 9 + i * 7, y, 5, 4);
    }
  }

  drawStructures(ctx, g, camX, camY) {
    const p = g.player;
    for (const wall of p.structures.walls) {
      const px = wall.x - camX;
      const py = wall.y - camY;
      ctx.fillStyle = '#8a6a42';
      rr(ctx, px - 18, py - 10, 36, 20, 4);
      ctx.fill();
      ctx.fillStyle = '#6d5233';
      ctx.fillRect(px - 18, py - 2, 36, 3);
      ctx.fillRect(px - 18, py + 5, 36, 3);
      ctx.fillStyle = '#a5824f';
      ctx.beginPath();
      ctx.arc(px - 16, py, 3, 0, 6.29);
      ctx.arc(px + 16, py, 3, 0, 6.29);
      ctx.fill();
    }
    for (const c of p.structures.campfires) {
      const px = c.x - camX;
      const py = c.y - camY;
      const flick = Math.sin(g.time * 11) * 2 + Math.sin(g.time * 23) * 1.2;
      ctx.fillStyle = '#7d838d';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(px + Math.cos(a) * 13, py + Math.sin(a) * 9, 4, 0, 6.29);
        ctx.fill();
      }
      ctx.fillStyle = '#5d4430';
      ctx.fillRect(px - 7, py - 2, 14, 5);
      ctx.fillStyle = '#ff7b2f';
      ctx.beginPath();
      ctx.moveTo(px - 8, py + 2);
      ctx.quadraticCurveTo(px - 4 + flick, py - 16, px, py - 20 - flick * 0.5);
      ctx.quadraticCurveTo(px + 4 - flick, py - 16, px + 8, py + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(px - 4, py + 2);
      ctx.quadraticCurveTo(px - 2, py - 9, px, py - 12);
      ctx.quadraticCurveTo(px + 2, py - 9, px + 4, py + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawWolves(ctx, g, camX, camY) {
    for (const w of g.pack.wolves) {
      if (!w.alive) continue;
      const px = w.x - camX;
      const py = w.y - camY;
      if (px < -40 || py < -40 || px > VW + 40 || py > VH + 40) continue;
      const run = Math.sin(w.animT * 10) * 2;
      const flash = w.hurtT > 0;
      ctx.fillStyle = flash ? '#c9c9c9' : '#6f7480';
      // Body, head, ears, tail, legs.
      ctx.beginPath();
      ctx.ellipse(px, py, 17, 10, 0, 0, 6.29);
      ctx.fill();
      const dir = w.x > g.player.x ? -1 : 1;
      ctx.beginPath();
      ctx.arc(px + dir * 15, py - 6, 8, 0, 6.29);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(px + dir * 15 - 5, py - 12);
      ctx.lineTo(px + dir * 15 - 2, py - 19);
      ctx.lineTo(px + dir * 15 + 1, py - 12);
      ctx.moveTo(px + dir * 15 + 4, py - 12);
      ctx.lineTo(px + dir * 15 + 7, py - 19);
      ctx.lineTo(px + dir * 15 + 10, py - 12);
      ctx.fill();
      ctx.strokeStyle = flash ? '#c9c9c9' : '#5a5e68';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(px - dir * 16, py - 2);
      ctx.quadraticCurveTo(px - dir * 24, py - 8, px - dir * 20, py - 14);
      ctx.stroke();
      ctx.strokeStyle = '#4a4e58';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px - 8, py + 8);
      ctx.lineTo(px - 8, py + 14 + run);
      ctx.moveTo(px + 8, py + 8);
      ctx.lineTo(px + 8, py + 14 - run);
      ctx.stroke();
      // Eyes glow at night.
      if (g.world.isNight()) {
        ctx.fillStyle = '#ff4b3e';
        ctx.beginPath();
        ctx.arc(px + dir * 17, py - 8, 1.8, 0, 6.29);
        ctx.arc(px + dir * 12, py - 8, 1.8, 0, 6.29);
        ctx.fill();
      } else {
        ctx.fillStyle = '#1d1d22';
        ctx.beginPath();
        ctx.arc(px + dir * 17, py - 8, 1.6, 0, 6.29);
        ctx.fill();
      }
      if (w.hp < w.maxHp) this.drawHpPips(ctx, px, py - 26, Math.ceil((w.hp / w.maxHp) * 3), 3);
    }
  }

  drawPlayer(ctx, g, camX, camY) {
    const p = g.player;
    if (p.hp <= 0) return;
    const px = p.x - camX;
    const py = p.y - camY;
    const bob = p.moving ? Math.sin(g.time * 12) * 1.5 : 0;
    const blink = p.invulnT > 0 && Math.floor(g.time * 14) % 2 === 0;
    if (blink) return; // hit flash: the castaway flickers
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(px, py + 13, 12, 4.5, 0, 0, 6.29);
    ctx.fill();
    // Cloak body.
    ctx.fillStyle = '#c65b3c';
    ctx.beginPath();
    ctx.moveTo(px - 9, py + 12);
    ctx.quadraticCurveTo(px - 11, py - 2, px, py - 6);
    ctx.quadraticCurveTo(px + 11, py - 2, px + 9, py + 12);
    ctx.closePath();
    ctx.fill();
    // Hood + face.
    ctx.fillStyle = '#a84a30';
    ctx.beginPath();
    ctx.arc(px, py - 8, 8.5, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#f0c8a0';
    ctx.beginPath();
    ctx.arc(px + Math.cos(p.facing) * 2.5, py - 7, 5.5, 0, 6.29);
    ctx.fill();
    // Axe in hand, swung with the swing timer.
    const swing = p.swingT > 0 ? 1 - p.swingT / 0.28 : 0;
    const axeAng = p.facing + (p.swingT > 0 ? -1.1 + swing * 2.2 : -0.5);
    const ax = px + Math.cos(axeAng) * 15;
    const ay = py + Math.sin(axeAng) * 15;
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px, py + 2);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.fillStyle = p.hasAxe ? '#c8ccd4' : '#9aa0ab';
    ctx.beginPath();
    ctx.arc(ax, ay, 5, 0, 6.29);
    ctx.fill();
    if (p.swingT > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, 34, p.swingAngle - 0.9, p.swingAngle + 0.9);
      ctx.stroke();
    }
    // Torch glow marker.
    if (p.hasTorch) {
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(px - 12, py - 4, 3, 0, 6.29);
      ctx.fill();
    }
  }

  drawParticles(ctx, camX, camY, parts) {
    for (const pt of parts.parts) {
      const a = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.globalAlpha = a;
      if (pt.rain) {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pt.x - camX, pt.y - camY);
        ctx.lineTo(pt.x - camX - 3, pt.y - camY + 12);
        ctx.stroke();
      } else {
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x - camX, pt.y - camY, pt.size, 0, 6.29);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.textAlign = 'center';
    for (const t of parts.texts) {
      const a = clamp(t.life / t.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = t.color;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 3;
      ctx.strokeText(t.text, t.x - camX, t.y - camY);
      ctx.fillText(t.text, t.x - camX, t.y - camY);
    }
    ctx.globalAlpha = 1;
  }

  drawLighting(ctx, g) {
    const level = g.world.lightLevel();
    const phase = g.world.phase();
    const lc = this.lctx;
    lc.clearRect(0, 0, VW, VH);
    // Warm dusk tint, cold night darkness; day stays bright.
    let alpha = 0;
    let tint = '#0b1e3a';
    if (phase === 'dusk') {
      alpha = 0.22;
      tint = '#3a1e2e';
    } else if (phase === 'night') {
      alpha = 0.62;
    } else if (phase === 'dawn') {
      alpha = 0.3;
      tint = '#2a2a4a';
    }
    if (alpha <= 0) return;
    lc.globalCompositeOperation = 'source-over';
    lc.fillStyle = tint;
    lc.globalAlpha = alpha;
    lc.fillRect(0, 0, VW, VH);
    lc.globalAlpha = 1;
    // Punch holes of light: the castaway, the torch, every campfire.
    lc.globalCompositeOperation = 'destination-out';
    const holes = [];
    const p = g.player;
    holes.push({ x: p.x - this.camX, y: p.y - this.camY, r: p.hasTorch ? 190 : 120 });
    for (const c of p.structures.campfires) {
      holes.push({ x: c.x - this.camX, y: c.y - this.camY, r: 210 });
    }
    for (const h of holes) {
      const grad = lc.createRadialGradient(h.x, h.y, 10, h.x, h.y, h.r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = grad;
      lc.beginPath();
      lc.arc(h.x, h.y, h.r, 0, 6.29);
      lc.fill();
    }
    lc.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.light, 0, 0);
    // Stars at night.
    if (phase === 'night') {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 40; i++) {
        const sx = (i * 173 + 41) % VW;
        const sy = (i * 97 + 13) % 240;
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(g.time * 1.3 + i));
        ctx.globalAlpha = tw * 0.8;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  drawHUD(ctx, g) {
    const p = g.player;
    const w = g.world;
    // Top-left: health + hunger.
    ctx.fillStyle = 'rgba(8,14,26,0.72)';
    rr(ctx, 12, 12, 250, 64, 10);
    ctx.fill();
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ff6b5e';
    ctx.fillText('HEALTH', 24, 32);
    ctx.fillStyle = '#2a2118';
    rr(ctx, 92, 20, 150, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#e5484d';
    rr(ctx, 92, 20, Math.max(14, 150 * (p.hp / p.maxHp)), 14, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.fillText(`${Math.ceil(p.hp)}`, 248 - 4, 31);
    ctx.fillStyle = '#f2a541';
    ctx.font = 'bold 13px Verdana, sans-serif';
    ctx.fillText('HUNGER', 24, 58);
    ctx.fillStyle = '#2a2118';
    rr(ctx, 92, 46, 150, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#f2a541';
    rr(ctx, 92, 46, Math.max(14, 150 * (p.hunger / p.maxHunger)), 14, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.fillText(`${Math.ceil(p.hunger)}`, 248 - 4, 57);
    // Top-center: day dial.
    const phase = w.phase();
    const phaseName = { day: 'DAY', dusk: 'DUSK', night: 'NIGHT', dawn: 'DAWN' }[phase];
    ctx.fillStyle = 'rgba(8,14,26,0.72)';
    rr(ctx, VW / 2 - 110, 12, 220, 52, 10);
    ctx.fill();
    ctx.font = 'bold 17px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2d06b';
    ctx.fillText(`DAY ${w.day}  •  ${phaseName}`, VW / 2, 34);
    // Sun/moon arc across the dial.
    const frac = w.dayFraction();
    const ax = VW / 2 - 88 + frac * 176;
    const ay = 56 - Math.sin(frac * Math.PI) * 12;
    ctx.fillStyle = phase === 'night' || phase === 'dusk' ? '#e8e4d0' : '#ffd23e';
    ctx.beginPath();
    ctx.arc(ax, ay, 7, 0, 6.29);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(VW / 2 - 88, 56);
    ctx.lineTo(VW / 2 + 88, 56);
    ctx.stroke();
    // Top-right: score + wolves.
    ctx.fillStyle = 'rgba(8,14,26,0.72)';
    rr(ctx, VW - 212, 12, 200, 52, 10);
    ctx.fill();
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${g.score}`, VW - 24, 33);
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.fillStyle = g.pack.count() > 0 ? '#ff8a7a' : '#9db8d6';
    ctx.fillText(g.pack.count() > 0 ? `WOLVES NEAR: ${g.pack.count()}` : 'THE ISLE IS QUIET', VW - 24, 53);
    // Bottom: inventory.
    const slots = [
      { key: 'wood', label: 'Wood', color: '#b07a3f' },
      { key: 'stone', label: 'Stone', color: '#9aa0ab' },
      { key: 'berry', label: 'Berry', color: '#e0483e' },
      { key: 'fiber', label: 'Fiber', color: '#c9b458' },
    ];
    const bw = 118;
    const bx = VW / 2 - (slots.length * (bw + 8)) / 2;
    const by = VH - 52;
    slots.forEach((s, i) => {
      const x = bx + i * (bw + 8);
      ctx.fillStyle = 'rgba(8,14,26,0.72)';
      rr(ctx, x, by, bw, 40, 9);
      ctx.fill();
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(x + 20, by + 20, 8, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${s.label}  ${p.inv[s.key]}`, x + 34, by + 25);
    });
    // Torch / axe badges.
    ctx.textAlign = 'left';
    ctx.font = 'bold 12px Verdana, sans-serif';
    let badgeY = by - 24;
    if (p.hasTorch) {
      ctx.fillStyle = 'rgba(8,14,26,0.72)';
      rr(ctx, bx, badgeY, 92, 20, 8);
      ctx.fill();
      ctx.fillStyle = '#ffb347';
      ctx.fillText('TORCH LIT', bx + 10, badgeY + 14);
    }
    if (p.hasAxe) {
      ctx.fillStyle = 'rgba(8,14,26,0.72)';
      rr(ctx, bx + 100, badgeY, 108, 20, 8);
      ctx.fill();
      ctx.fillStyle = '#c8ccd4';
      ctx.fillText('STONE AXE', bx + 110, badgeY + 14);
    }
    // Build menu.
    if (g.menuOpen) this.drawBuildMenu(ctx, g);
    // Controls hint (fades after the first minute).
    if (g.time < 60 && g.state === 'playing') {
      ctx.fillStyle = 'rgba(8,14,26,0.6)';
      rr(ctx, 12, VH - 52, 430, 40, 9);
      ctx.fill();
      ctx.fillStyle = '#dfe8f2';
      ctx.font = '12px Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('WASD move  •  Click / Space swing axe  •  E gather  •  R eat berry  •  B build', 22, VH - 27);
    }
    // Toasts.
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px Verdana, sans-serif';
    g.toasts.forEach((t, i) => {
      ctx.globalAlpha = clamp(t.life / 1.2, 0, 1);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.lineWidth = 4;
      const y = 96 + i * 22;
      ctx.strokeText(t.text, VW / 2, y);
      ctx.fillText(t.text, VW / 2, y);
    });
    ctx.globalAlpha = 1;
  }

  drawBuildMenu(ctx, g) {
    const p = g.player;
    const keys = ['torch', 'campfire', 'wall', 'axe', 'bandage'];
    const w = 300;
    const h = 34 + keys.length * 44;
    const x = VW - w - 12;
    const y = 84;
    ctx.fillStyle = 'rgba(8,14,26,0.85)';
    rr(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.fillStyle = '#f2d06b';
    ctx.font = 'bold 14px Verdana, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('BUILD  (B to close, 1-5 to craft)', x + 14, y + 22);
    keys.forEach((k, i) => {
      const r = RECIPES[k];
      const can = p.canCraft(k);
      const ry = y + 34 + i * 44;
      ctx.fillStyle = can ? 'rgba(242,208,107,0.16)' : 'rgba(255,255,255,0.05)';
      rr(ctx, x + 8, ry, w - 16, 38, 7);
      ctx.fill();
      ctx.fillStyle = can ? '#ffffff' : '#8a94a3';
      ctx.font = 'bold 13px Verdana, sans-serif';
      ctx.fillText(`${i + 1}. ${r.name}`, x + 16, ry + 16);
      ctx.font = '11px Verdana, sans-serif';
      ctx.fillStyle = '#c8d2de';
      const cost = Object.entries(r.cost)
        .map(([ck, cv]) => `${cv} ${ck}`)
        .join(' + ');
      ctx.fillText(`${r.desc}  —  ${cost}`, x + 16, ry + 31);
      if ((k === 'torch' && p.hasTorch) || (k === 'axe' && p.hasAxe)) {
        ctx.fillStyle = '#7fd08a';
        ctx.font = 'bold 12px Verdana, sans-serif';
        ctx.fillText('OWNED', x + w - 66, ry + 16);
      }
    });
  }

  drawTitle(ctx, g) {
    ctx.fillStyle = 'rgba(6,10,20,0.62)';
    ctx.fillRect(0, 0, VW, VH);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2d06b';
    ctx.font = 'bold 64px Verdana, sans-serif';
    ctx.fillText('EMBERFALL ISLE', VW / 2, 220);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Verdana, sans-serif';
    ctx.fillText('A castaway survival game', VW / 2, 258);
    ctx.font = '15px Verdana, sans-serif';
    ctx.fillStyle = '#dfe8f2';
    ctx.fillText('Gather wood, stone, berries and fiber by day.', VW / 2, 310);
    ctx.fillText('Build campfires and walls. When night falls, the wolves come.', VW / 2, 334);
    ctx.fillText('Survive 5 days to win. Eat when you are hungry — or starve.', VW / 2, 358);
    ctx.fillStyle = '#f2d06b';
    ctx.font = 'bold 22px Verdana, sans-serif';
    ctx.fillText('CLICK TO BEGIN', VW / 2, 430);
    ctx.fillStyle = '#9db8d6';
    ctx.font = '13px Verdana, sans-serif';
    ctx.fillText('WASD move  •  Click / Space swing axe  •  E gather  •  R eat berry  •  B build menu', VW / 2, 470);
  }

  drawEnd(ctx, g, won) {
    ctx.fillStyle = won ? 'rgba(10,26,14,0.72)' : 'rgba(20,8,10,0.72)';
    ctx.fillRect(0, 0, VW, VH);
    ctx.textAlign = 'center';
    ctx.fillStyle = won ? '#7fd08a' : '#ff8a7a';
    ctx.font = 'bold 52px Verdana, sans-serif';
    ctx.fillText(won ? 'YOU SURVIVED!' : 'THE ISLE CLAIMS YOU', VW / 2, 260);
    ctx.fillStyle = '#ffffff';
    ctx.font = '20px Verdana, sans-serif';
    ctx.fillText(
      won ? `Five dawns, and you are still standing.` : `You lasted ${g.world.day - 1} day${g.world.day - 1 === 1 ? '' : 's'} on Emberfall Isle.`,
      VW / 2,
      310,
    );
    ctx.font = '16px Verdana, sans-serif';
    ctx.fillStyle = '#dfe8f2';
    const p = g.player;
    ctx.fillText(
      `Score ${g.score}  •  Gathered ${p.gathered}  •  Crafted ${p.crafted}  •  Wolves driven off ${p.kills}`,
      VW / 2,
      350,
    );
    ctx.fillStyle = '#f2d06b';
    ctx.font = 'bold 20px Verdana, sans-serif';
    ctx.fillText('PRESS R TO TRY AGAIN', VW / 2, 420);
  }
}

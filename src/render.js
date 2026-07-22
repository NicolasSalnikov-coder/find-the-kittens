import { ZONES, zoneAt } from './level.js';
import { meowPulseStrength, nearestUncollectedKitten, TRAIL_VISIBLE_RADIUS } from './kittens.js';
import { PICKUP_ANIM_DURATION, JUMP_DURATION } from './player.js';

function sx(camera, worldX) {
  return worldX - camera.x;
}

/** Lighten (positive percent) or darken (negative percent) a "#rrggbb" color. */
function shade(hex, percent) {
  const num = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((num >> 16) + Math.round(255 * percent));
  const g = clamp(((num >> 8) & 0xff) + Math.round(255 * percent));
  const b = clamp((num & 0xff) + Math.round(255 * percent));
  return `#${(0x1000000 + r * 0x10000 + g * 0x100 + b).toString(16).slice(1)}`;
}

/** Deterministic 0..1 pseudo-random value from an index, so decoration
 * layouts are stable across frames/restarts without storing state. */
function pseudoRandom01(n) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Radial "lit sphere" gradient for rounded shapes (heads, bodies, foliage,
 * creature backs): a soft highlight toward the upper-left, fading through
 * the base color to a darker rim. Used instead of flat fills so rounded
 * shapes read as having actual volume.
 */
function litRadial(ctx, cx, cy, r, baseColor, lightBoost = 0.32, darkBoost = -0.28) {
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.08, cx, cy, r * 1.15);
  g.addColorStop(0, shade(baseColor, lightBoost));
  g.addColorStop(0.55, baseColor);
  g.addColorStop(1, shade(baseColor, darkBoost));
  return g;
}

/** Directional linear gradient for flatter/blocky shapes (limbs, trunks,
 * crates), simulating a single light source from one side. */
function litLinear(ctx, x0, y0, x1, y1, baseColor, lightBoost = 0.22, darkBoost = -0.2) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, shade(baseColor, lightBoost));
  g.addColorStop(1, shade(baseColor, darkBoost));
  return g;
}

/** Soft, fading contact shadow to ground a character/object on the floor
 * beneath it — a cheap but high-impact depth cue. */
function drawGroundShadow(ctx, cx, cy, rx, ry, intensity = 1) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
  g.addColorStop(0, `rgba(0,0,0,${(0.32 * intensity).toFixed(2)})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawZoneBackgrounds(ctx, camera) {
  for (const zone of ZONES) {
    const left = Math.max(zone.start, camera.x);
    const right = Math.min(zone.end, camera.x + camera.width);
    if (right <= left) continue;
    const g = ctx.createLinearGradient(0, 0, 0, camera.height);
    g.addColorStop(0, shade(zone.bg, 0.16));
    g.addColorStop(0.55, zone.bg);
    g.addColorStop(1, shade(zone.bg, -0.16));
    ctx.fillStyle = g;
    ctx.fillRect(sx(camera, left), 0, right - left, camera.height);
  }
}

// --- Cosmetic ground clutter (no collision) to make each zone read as a
// distinct, detailed place rather than a flat color band. Positions are
// generated once at module load using a deterministic hash, not per frame.
function buildDecorations() {
  // Bounds track the actual zone extents from level.js (ZONES), not fixed
  // numbers, so decoration coverage automatically follows however long
  // each zone currently is instead of falling short/overshooting it.
  const meadowEnd = ZONES[0].end - 50;
  const tunnelStart = ZONES[1].start + 50;
  const tunnelEnd = ZONES[1].end - 50;
  const bridgeStart = ZONES[2].start + 50;
  const bridgeEnd = ZONES[2].end - 50;

  const grass = [];
  for (let i = 0; i < 100; i++) {
    const gx = 80 + i * 40 + pseudoRandom01(i) * 20;
    if (gx > meadowEnd) break;
    grass.push({ x: gx, y: 40 + pseudoRandom01(i * 2.7) * 440, scale: 0.7 + pseudoRandom01(i * 5.1) * 0.6 });
  }
  const hills = [];
  for (let i = 0; i < 14; i++) {
    hills.push({
      x: -400 + i * 320 + pseudoRandom01(i * 6.6) * 100,
      r: 160 + pseudoRandom01(i * 8.8) * 90,
    });
  }
  const pebbles = [];
  for (let i = 0; i < 60; i++) {
    const px = tunnelStart + i * 60 + pseudoRandom01(i * 3.3) * 30;
    if (px > tunnelEnd) break;
    pebbles.push({ x: px, y: 160 + pseudoRandom01(i * 7.7) * 220, r: 3 + pseudoRandom01(i * 1.9) * 4 });
  }
  const reeds = [];
  for (let i = 0; i < 70; i++) {
    const rx = bridgeStart + i * 50 + pseudoRandom01(i * 4.4) * 20;
    if (rx > bridgeEnd) break;
    reeds.push({ x: rx, top: pseudoRandom01(i * 9.1) > 0.5 });
  }
  return { grass, hills, pebbles, reeds };
}
const DECOR = buildDecorations();

function drawGrassTuft(ctx, x, y, scale) {
  ctx.strokeStyle = 'rgba(20,70,20,0.8)';
  ctx.lineWidth = 2;
  for (const dx of [-4, 0, 4]) {
    ctx.beginPath();
    ctx.moveTo(x + dx * scale, y);
    ctx.quadraticCurveTo(x + dx * scale * 1.5, y - 10 * scale, x + dx * scale * 0.5, y - 16 * scale);
    ctx.stroke();
  }
}

function drawPebble(ctx, x, y, r) {
  ctx.fillStyle = litRadial(ctx, x, y, r, '#4a4a54', 0.35, -0.3);
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawReed(ctx, x, top) {
  const baseY = top ? 170 : 370; // matches the water-top/water-bottom hazard edges in level.js
  const dir = top ? 1 : -1;
  ctx.strokeStyle = '#3d6b3f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x + 4, baseY + dir * 14, x - 3, baseY + dir * 24);
  ctx.stroke();
}

// Distant, slow-parallax rolling hills for the meadow — gives the
// background actual depth instead of a flat color band.
function drawHills(ctx, camera) {
  const parallax = 0.35;
  const horizonY = 470;
  for (const hill of DECOR.hills) {
    const screenX = hill.x - camera.x * parallax;
    if (screenX + hill.r < 0 || screenX - hill.r > camera.width) continue;
    ctx.fillStyle = litRadial(ctx, screenX, horizonY, hill.r, '#4a8a35', 0.18, -0.14);
    ctx.beginPath();
    ctx.ellipse(screenX, horizonY, hill.r, hill.r * 0.55, 0, Math.PI, 0);
    ctx.fill();
  }
}

function drawDecorations(ctx, camera) {
  for (const g of DECOR.grass) {
    const x = sx(camera, g.x);
    if (x < -20 || x > camera.width + 20) continue;
    drawGrassTuft(ctx, x, g.y, g.scale);
  }
  for (const p of DECOR.pebbles) {
    const x = sx(camera, p.x);
    if (x < -20 || x > camera.width + 20) continue;
    drawPebble(ctx, x, p.y, p.r);
  }
  for (const r of DECOR.reeds) {
    const x = sx(camera, r.x);
    if (x < -20 || x > camera.width + 20) continue;
    drawReed(ctx, x, r.top);
  }
}

// A wooden signpost with the zone's name on it, planted near the start of
// each zone so it's readable in-world (not just in the small HUD text) as
// the player crosses into a new area.
function drawSignpost(ctx, camera, worldX, groundY, text) {
  const x = sx(camera, worldX);
  if (x < -160 || x > camera.width + 160) return;

  const postH = 60;
  drawGroundShadow(ctx, x, groundY + 6, 30, 7);
  ctx.fillStyle = litLinear(ctx, x - 4, 0, x + 4, 0, '#5c4530', 0.2, -0.2);
  ctx.fillRect(x - 4, groundY - postH, 8, postH);

  const boardW = Math.max(84, text.length * 11 + 26);
  const boardH = 30;
  const boardX = x - boardW / 2;
  const boardY = groundY - postH - boardH + 10;
  const r = 6;
  ctx.fillStyle = litLinear(ctx, boardX, boardY, boardX + boardW, boardY, '#c99a5e', 0.16, -0.14);
  ctx.beginPath();
  ctx.moveTo(boardX + r, boardY);
  ctx.lineTo(boardX + boardW - r, boardY);
  ctx.quadraticCurveTo(boardX + boardW, boardY, boardX + boardW, boardY + r);
  ctx.lineTo(boardX + boardW, boardY + boardH - r);
  ctx.quadraticCurveTo(boardX + boardW, boardY + boardH, boardX + boardW - r, boardY + boardH);
  ctx.lineTo(boardX + r, boardY + boardH);
  ctx.quadraticCurveTo(boardX, boardY + boardH, boardX, boardY + boardH - r);
  ctx.lineTo(boardX, boardY + r);
  ctx.quadraticCurveTo(boardX, boardY, boardX + r, boardY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#6b4a25';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#3d2712';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, boardY + boardH / 2 + 1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

// One signpost near the entrance of each of the first three zones, planted
// at a y that's always inside that zone's open/reachable area. Home Den
// gets its label on the den structure itself (drawDen) instead of a
// separate post.
const ZONE_SIGNS = [
  { zoneIndex: 0, groundY: 490 }, // Meadow: near the ground
  { zoneIndex: 1, groundY: 370 }, // Tunnel: near the corridor floor
  { zoneIndex: 2, groundY: 355 }, // Flooded Bridge: near the walkway floor
];

function drawZoneLabels(ctx, camera) {
  for (const sign of ZONE_SIGNS) {
    const zone = ZONES[sign.zoneIndex];
    drawSignpost(ctx, camera, zone.start + 90, sign.groundY, zone.name);
  }
}

function drawSolid(ctx, camera, s) {
  const x = sx(camera, s.x);
  if (x + s.width < 0 || x > camera.width) return;
  switch (s.kind) {
    case 'tree': {
      drawGroundShadow(ctx, x + s.width * 0.5, s.y + s.height, s.width * 0.42, s.height * 0.08);
      // trunk with a lit/shadow bark gradient
      ctx.fillStyle = litLinear(
        ctx,
        x + s.width * 0.42,
        0,
        x + s.width * 0.58,
        0,
        '#4a3320',
        0.22,
        -0.2
      );
      ctx.fillRect(x + s.width * 0.42, s.y + s.height * 0.55, s.width * 0.16, s.height * 0.45);
      ctx.strokeStyle = '#3a2718';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + s.width * 0.5, s.y + s.height * 0.58);
      ctx.lineTo(x + s.width * 0.5, s.y + s.height * 0.95);
      ctx.stroke();
      // layered foliage clumps, each individually lit for volume
      for (const c of [
        { dx: -0.18, dy: 0.32, r: 0.38 },
        { dx: 0.2, dy: 0.3, r: 0.36 },
        { dx: 0.0, dy: 0.14, r: 0.44 },
      ]) {
        const cx = x + s.width * (0.5 + c.dx);
        const cy = s.y + s.height * c.dy;
        const cr = s.width * c.r;
        ctx.fillStyle = litRadial(ctx, cx, cy, cr, '#2e5f1e', 0.3, -0.22);
        ctx.beginPath();
        ctx.ellipse(cx, cy, cr, cr * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'tunnel-wall':
      ctx.fillStyle = litLinear(ctx, x, s.y, x, s.y + s.height, '#14141a', 0.06, -0.08);
      ctx.fillRect(x, s.y, s.width, s.height);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      for (let i = 0; i < s.width; i += 60) {
        ctx.beginPath();
        ctx.ellipse(x + i + 20, s.y + s.height / 2, 18, s.height * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'debris':
      ctx.fillStyle = litLinear(ctx, x, s.y, x + s.width, s.y + s.height, '#5c4a3a', 0.2, -0.22);
      ctx.fillRect(x, s.y, s.width, s.height);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(x + 2, s.y + 2, s.width - 4, 3);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      for (let i = 0; i < Math.floor(s.height / 20); i++) {
        ctx.beginPath();
        ctx.moveTo(x + s.width * 0.3, s.y + 10 + i * 20);
        ctx.lineTo(x + s.width * 0.7, s.y + 18 + i * 20);
        ctx.stroke();
      }
      break;
    case 'crate':
      drawGroundShadow(ctx, x + s.width * 0.5, s.y + s.height, s.width * 0.6, s.height * 0.16);
      ctx.fillStyle = litLinear(ctx, x, s.y, x + s.width, s.y + s.height, '#a9793f', 0.16, -0.16);
      ctx.fillRect(x, s.y, s.width, s.height);
      ctx.strokeStyle = '#6b4a25';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 2, s.y + 2, s.width - 4, s.height - 4);
      ctx.beginPath();
      ctx.moveTo(x + s.width / 2, s.y + 2);
      ctx.lineTo(x + s.width / 2, s.y + s.height - 2);
      ctx.moveTo(x + 2, s.y + s.height / 2);
      ctx.lineTo(x + s.width - 2, s.y + s.height / 2);
      ctx.stroke();
      ctx.fillStyle = '#4a3218';
      for (const [bx, by] of [[4, 4], [s.width - 6, 4], [4, s.height - 6], [s.width - 6, s.height - 6]]) {
        ctx.fillRect(x + bx, s.y + by, 2, 2);
      }
      break;
    default:
      ctx.fillStyle = '#777';
      ctx.fillRect(x, s.y, s.width, s.height);
  }
}

function drawHazard(ctx, camera, h) {
  const x = sx(camera, h.x);
  if (x + h.width < 0 || x > camera.width) return;
  const facingRight = h.dir === undefined ? true : h.dir >= 0;
  switch (h.type) {
    case 'dog': {
      drawGroundShadow(ctx, x + h.width / 2, h.y + h.height * 0.95, h.width * 0.55, h.height * 0.16);
      ctx.fillStyle = litRadial(ctx, x + h.width / 2, h.y + h.height * 0.55, h.width / 2, '#7a3b1e');
      ctx.beginPath();
      ctx.ellipse(x + h.width / 2, h.y + h.height * 0.55, h.width / 2, h.height * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5c2c14';
      for (const lx of [0.15, 0.4, 0.6, 0.85]) {
        ctx.fillRect(x + h.width * lx - 2, h.y + h.height * 0.75, 4, h.height * 0.35);
      }
      const headX = facingRight ? x + h.width * 0.85 : x + h.width * 0.15;
      ctx.fillStyle = litRadial(ctx, headX, h.y + h.height * 0.35, h.height * 0.32, '#7a3b1e');
      ctx.beginPath();
      ctx.arc(headX, h.y + h.height * 0.35, h.height * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5c2c14';
      ctx.fillRect(headX + (facingRight ? 4 : -12), h.y - 4, 8, 12);
      ctx.fillRect(headX + (facingRight ? h.height * 0.25 : -h.height * 0.25 - 8), h.y + h.height * 0.3, 8, 6);
      ctx.strokeStyle = '#5c2c14';
      ctx.lineWidth = 3;
      ctx.beginPath();
      const tailX = facingRight ? x : x + h.width;
      ctx.moveTo(tailX, h.y + h.height * 0.5);
      ctx.quadraticCurveTo(tailX + (facingRight ? -14 : 14), h.y + h.height * 0.2, tailX + (facingRight ? -10 : 10), h.y - h.height * 0.1);
      ctx.stroke();
      break;
    }
    case 'rats': {
      drawGroundShadow(ctx, x + h.width / 2, h.y + h.height * 0.85, h.width * 0.55, h.height * 0.18);
      ctx.fillStyle = litRadial(ctx, x + h.width / 2, h.y + h.height / 2, h.width / 2, '#3a2a2a');
      ctx.beginPath();
      ctx.ellipse(x + h.width / 2, h.y + h.height / 2, h.width / 2, h.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3a2a2a';
      ctx.beginPath();
      ctx.arc(x + h.width * (facingRight ? 0.7 : 0.3), h.y + h.height * 0.15, h.height * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a6a6a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const tailStart = facingRight ? x : x + h.width;
      ctx.moveTo(tailStart, h.y + h.height * 0.5);
      ctx.lineTo(tailStart + (facingRight ? -h.width * 0.8 : h.width * 0.8), h.y + h.height * 0.6);
      ctx.stroke();
      ctx.fillStyle = '#e8b3b3';
      ctx.beginPath();
      ctx.arc(x + h.width * (facingRight ? 0.75 : 0.25), h.y + h.height * 0.4, 1.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'puddle':
      ctx.fillStyle = litRadial(ctx, x + h.width / 2, h.y + h.height / 2, h.width / 2, '#4c7bb0', 0.3, -0.15);
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(x + h.width / 2, h.y + h.height / 2, h.width / 2, h.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(220,235,255,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x + h.width / 2, h.y + h.height / 2, h.width / 2 - 4, h.height / 2 - 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'water-top':
    case 'water-bottom': {
      const g = ctx.createLinearGradient(0, h.y, 0, h.y + h.height);
      if (h.id === 'water-top') {
        g.addColorStop(0, 'rgba(10,35,70,0.92)');
        g.addColorStop(1, 'rgba(50,120,180,0.75)');
      } else {
        g.addColorStop(0, 'rgba(50,120,180,0.75)');
        g.addColorStop(1, 'rgba(10,35,70,0.92)');
      }
      ctx.fillStyle = g;
      ctx.fillRect(x, h.y, h.width, h.height);

      const waveY = h.id === 'water-top' ? h.y + h.height - 14 : h.y + 14;
      // bright specular streak near the surface
      ctx.strokeStyle = 'rgba(230,245,255,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let wx = 0; wx < h.width; wx += 24) {
        ctx.moveTo(x + wx, waveY);
        ctx.quadraticCurveTo(x + wx + 12, waveY - 6, x + wx + 24, waveY);
      }
      ctx.stroke();
      const waveY2 = waveY + (h.id === 'water-top' ? -10 : 10);
      ctx.strokeStyle = 'rgba(180,210,255,0.22)';
      ctx.beginPath();
      for (let wx = 12; wx < h.width; wx += 24) {
        ctx.moveTo(x + wx, waveY2);
        ctx.quadraticCurveTo(x + wx + 12, waveY2 + 5, x + wx + 24, waveY2);
      }
      ctx.stroke();
      break;
    }
    case 'alligator': {
      // Drawn full-body (tail, legs, torso, continuous dorsal ridge, snout)
      // in a local space centered on the hitbox with +x = facing/snout
      // direction, mirrored via scale(-1,1) for the other direction — the
      // same technique drawCat/drawHuman use. The hitbox itself (h.x/y/
      // width/height, used for collision in game.js) is untouched; the
      // tail and snout simply extend the art beyond it, same as before.
      const cx = x + h.width / 2;
      const cy = h.y + h.height / 2;
      const bw = h.width;
      const bh = h.height;
      const flip = !facingRight;

      ctx.save();
      ctx.translate(cx, cy);
      if (flip) ctx.scale(-1, 1);

      drawGroundShadow(ctx, -bw * 0.15, bh * 0.62, bw * 1.15, bh * 0.32);

      // tail: tapers away behind the body
      ctx.fillStyle = litRadial(ctx, -bw * 0.3, 0, bw * 0.6, '#3a6b34');
      ctx.beginPath();
      ctx.moveTo(-bw * 0.4, -bh * 0.42);
      ctx.quadraticCurveTo(-bw * 1.1, -bh * 0.2, -bw * 1.7, 0);
      ctx.quadraticCurveTo(-bw * 1.1, bh * 0.2, -bw * 0.4, bh * 0.42);
      ctx.closePath();
      ctx.fill();

      // legs: two stubby legs beneath the body with tiny clawed feet
      for (const lx of [-bw * 0.15, bw * 0.2]) {
        ctx.fillStyle = shade('#3a6b34', -0.22);
        ctx.beginPath();
        ctx.ellipse(lx, bh * 0.42, bw * 0.09, bh * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f2f2e6';
        for (const clawDx of [-3, 0, 3]) {
          ctx.fillRect(lx + clawDx, bh * 0.58, 2, 3);
        }
      }

      // body: main torso, lit gradient for volume
      ctx.fillStyle = litRadial(ctx, 0, 0, Math.max(bw, bh) * 0.6, '#3a6b34');
      ctx.beginPath();
      ctx.ellipse(0, 0, bw * 0.58, bh / 2, 0, 0, Math.PI * 2);
      ctx.fill();

      // dorsal ridge: continuous line of bumps from the tail up onto the back
      ctx.fillStyle = '#2a5024';
      for (let i = 0; i < 5; i++) {
        const bx = -bw * 1.05 + i * bw * 0.28;
        const bumpH = bh * (0.4 + (i / 4) * 0.24); // taller toward the head
        ctx.beginPath();
        ctx.moveTo(bx, -bh * 0.3);
        ctx.lineTo(bx + bw * 0.07, -bumpH);
        ctx.lineTo(bx + bw * 0.14, -bh * 0.3);
        ctx.closePath();
        ctx.fill();
      }

      // snout, pointing forward (local +x)
      ctx.fillStyle = '#3a6b34';
      ctx.beginPath();
      ctx.moveTo(bw * 0.55, -bh * 0.25);
      ctx.lineTo(bw * 1.05, 0);
      ctx.lineTo(bw * 0.55, bh * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2a5024';
      ctx.beginPath();
      ctx.arc(bw * 0.92, -bh * 0.05, 1.6, 0, Math.PI * 2);
      ctx.fill();

      // teeth
      ctx.fillStyle = '#f2f2e6';
      for (let t = 0; t < 3; t++) {
        ctx.fillRect(bw * 0.58 + t * 4, -bh * 0.02, 3, 4);
      }

      // eye, on top of the head just behind the snout
      ctx.fillStyle = '#e8d34a';
      ctx.beginPath();
      ctx.arc(bw * 0.28, -bh * 0.32, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1a1a1a';
      ctx.beginPath();
      ctx.arc(bw * 0.29, -bh * 0.32, 1.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      break;
    }
    default:
      ctx.fillStyle = '#a33';
      ctx.fillRect(x, h.y, h.width, h.height);
  }
}

/**
 * Layered cat sprite: separate head/body/ears/legs/tail/face instead of a
 * single blob, so it reads as an actual cat rather than a circle with
 * triangle ears. Body and head are lit-gradient fills for volume, and the
 * ears are single curved strokes (a soft point) instead of hard-cornered
 * triangles. Everything is drawn in a local space centered on the entity
 * and mirrored via ctx.scale(-1,1) for left-facing, so the same shape code
 * covers both directions.
 *
 * opts.isKitten gives smaller, big-headed "chibi" proportions distinct
 * from the adult cats. opts.injured draws a small bandage, used for the
 * mother cat while she's still waiting on kittens to be delivered.
 */
function drawCat(ctx, x, y, width, height, color, facing, opts = {}) {
  const { isKitten = false, injured = false } = opts;
  const dark = shade(color, -0.28);
  const light = shade(color, 0.22);
  const flip = facing === 'left';

  ctx.save();
  ctx.translate(x + width / 2, y + height / 2);
  if (flip) ctx.scale(-1, 1);

  const w = width;
  const h = height;
  const bodyRX = isKitten ? w * 0.34 : w * 0.42;
  const bodyRY = isKitten ? h * 0.32 : h * 0.38;
  const headR = isKitten ? w * 0.4 : w * 0.32;
  const headX = isKitten ? w * 0.2 : w * 0.28;
  const headY = isKitten ? -h * 0.24 : -h * 0.18;

  drawGroundShadow(ctx, 0, h * 0.5, bodyRX * 1.1, h * 0.1);

  // tail: curls up and back behind the cat
  ctx.strokeStyle = dark;
  ctx.lineWidth = Math.max(2.5, w * 0.1);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-bodyRX * 0.9, h * 0.05);
  ctx.quadraticCurveTo(-bodyRX * 1.8, h * 0.05, -bodyRX * 1.65, -h * 0.35);
  ctx.quadraticCurveTo(-bodyRX * 1.5, -h * 0.55, -bodyRX * 1.05, -h * 0.5);
  ctx.stroke();

  // back legs
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.ellipse(-w * 0.16, h * 0.4, w * 0.1, h * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w * 0.08, h * 0.42, w * 0.09, h * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();

  // body: lit-gradient fill for volume instead of a flat color
  ctx.fillStyle = litRadial(ctx, -w * 0.02, h * 0.1, Math.max(bodyRX, bodyRY), color);
  ctx.beginPath();
  ctx.ellipse(-w * 0.02, h * 0.1, bodyRX, bodyRY, 0, 0, Math.PI * 2);
  ctx.fill();

  // belly patch
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.ellipse(-w * 0.05, h * 0.26, bodyRX * 0.56, bodyRY * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  // front leg/paw
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(w * 0.26, h * 0.38, w * 0.1, h * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.ellipse(w * 0.26, h * 0.46, w * 0.075, h * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();

  // head: lit-gradient fill
  ctx.fillStyle = litRadial(ctx, headX, headY, headR, color);
  ctx.beginPath();
  ctx.arc(headX, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // ears: a single curved stroke per ear instead of a hard-cornered
  // triangle, so the tip reads as a soft point rather than a sharp corner
  for (const side of [-1, 1]) {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(headX + side * headR * 0.9, headY - headR * 0.55);
    ctx.quadraticCurveTo(
      headX + side * headR * 1.55,
      headY - headR * 1.5,
      headX + side * headR * 0.15,
      headY - headR * 0.95
    );
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4b8c4';
    ctx.beginPath();
    ctx.moveTo(headX + side * headR * 0.82, headY - headR * 0.68);
    ctx.quadraticCurveTo(
      headX + side * headR * 1.25,
      headY - headR * 1.25,
      headX + side * headR * 0.35,
      headY - headR * 0.95
    );
    ctx.closePath();
    ctx.fill();
  }

  // face (eye, nose, whiskers), placed toward the forward edge of the head
  const faceX = headX + headR * 0.35;
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.ellipse(faceX, headY - headR * 0.05, headR * 0.14, headR * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(faceX + headR * 0.04, headY - headR * 0.12, headR * 0.045, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f4b8c4';
  ctx.beginPath();
  ctx.moveTo(faceX + headR * 0.55, headY + headR * 0.14);
  ctx.lineTo(faceX + headR * 0.75, headY + headR * 0.14);
  ctx.lineTo(faceX + headR * 0.65, headY + headR * 0.26);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1;
  for (const wy of [-0.02, 0.1]) {
    ctx.beginPath();
    ctx.moveTo(faceX + headR * 0.5, headY + headR * wy);
    ctx.lineTo(faceX + headR * 1.15, headY + headR * (wy - 0.06));
    ctx.stroke();
  }

  if (injured) {
    ctx.fillStyle = '#f4ede1';
    ctx.fillRect(-w * 0.12, h * 0.0, w * 0.22, h * 0.14);
    ctx.strokeStyle = '#c9bda8';
    ctx.lineWidth = 1;
    ctx.strokeRect(-w * 0.12, h * 0.0, w * 0.22, h * 0.14);
  }

  ctx.restore();
}

/**
 * The player is the kittens' human rescuer, not a cat — a figure with
 * legs, a shaded tunic, a satchel, arms, and a head with hair and a face,
 * mirrored the same way as drawCat for left/right facing. Skin, cloth, and
 * hair are lit-gradient fills, and the torso has softly bowed sides
 * instead of straight trapezoid edges, for a less rigid silhouette.
 *
 * opts.kneel (0..1) drives a crouch: the hips/torso/head sink and
 * compress while the front arm bends down to reach the ground, then
 * springs back up — used for the "kneel down and pick up the kitten"
 * animation. At kneel=0 the front arm instead rests near the hip as if
 * cradling a carried kitten.
 *
 * opts.walkCycle/opts.walkAmount drive a walk animation: each leg and the
 * back arm pivot from their actual joint (hip/shoulder) in alternating
 * phase, fading out fast whenever kneel kicks in.
 */
function drawHuman(ctx, x, y, width, height, opts = {}) {
  const { facing = 'right', jumping = false, kneel = 0, jumpArc = 0, walkCycle = 0, walkAmount = 0 } = opts;
  const skin = '#e8b48c';
  const hair = '#4a2f1c';
  const shirtBase = jumping ? shade('#3b6ea5', 0.25) : '#3b6ea5';
  const pants = '#33475e';
  const shoe = '#2a2018';
  const bag = '#7a4a2a';
  const flip = facing === 'left';

  ctx.save();
  ctx.translate(x + width / 2, y + height / 2);
  if (flip) ctx.scale(-1, 1);

  const w = width;
  const h = height;
  const crouchDrop = kneel * h * 0.22; // how far the hips/torso sink
  const crouchSquash = 1 - kneel * 0.18; // vertical compression of the torso/head group

  // jump hop: the whole body rises off the ground (drawn after the shadow,
  // which stays ground-anchored and shrinks/fades with height for depth)
  const jumpLift = jumpArc * h * 0.4;
  drawGroundShadow(ctx, 0, h * 0.52, w * 0.32 * (1 - jumpArc * 0.3), h * 0.08 * (1 - jumpArc * 0.3), 1 - jumpArc * 0.45);
  ctx.translate(0, -jumpLift);

  // walk cycle: fades out fast as kneel or a jump kick in, so the walking
  // gait, kneel pose, and jump pose never fight for the same limbs. Each
  // limb rotates from its actual joint (hip/shoulder) rather than sliding
  // sideways as a rigid block, so it stays visually attached to the body
  // at every point in the swing.
  const swing = walkAmount * (1 - Math.min(1, kneel * 3)) * (1 - Math.min(1, jumpArc * 3));
  const LEG_SWING_MAX = 0.45; // radians (~26°), a natural walking stride
  const ARM_SWING_MAX = 0.4; // radians (~23°)
  const legAngleA = Math.sin(walkCycle) * swing * LEG_SWING_MAX;
  const legAngleB = Math.sin(walkCycle + Math.PI) * swing * LEG_SWING_MAX;
  const armAngleB = legAngleB * (ARM_SWING_MAX / LEG_SWING_MAX);

  // jump pose: both legs tuck up and trail behind together (unlike the
  // alternating walk swing), and the back arm pumps forward for momentum
  const legTuckAngle = -jumpArc * 0.4;
  const legLenScale = 1 - jumpArc * 0.4;
  const armPumpAngle = jumpArc * 0.6;

  // legs: pivot from a fixed hip point, swinging fore/aft in alternating
  // phase while walking or tucking up together mid-jump; each foot/boot is
  // drawn in the same rotated space so it always stays exactly at the end
  // of its leg
  const hipY = h * 0.12 + crouchDrop;
  const legBottom = h * 0.5;
  const legH = Math.max(h * 0.1, legBottom - hipY) * legLenScale;
  const legW = w * 0.14 * (1 + kneel * 0.3);
  const bootH = h * 0.08;

  function drawLeg(hipX, angle) {
    ctx.save();
    ctx.translate(hipX, hipY);
    ctx.rotate(angle + legTuckAngle);
    ctx.fillStyle = litLinear(ctx, -legW / 2, 0, legW / 2, 0, pants, 0.2, -0.18);
    ctx.fillRect(-legW / 2, 0, legW, legH);
    ctx.fillStyle = shoe;
    ctx.fillRect(-legW / 2 - legW * 0.15, legH, legW * 1.3, bootH);
    ctx.restore();
  }
  drawLeg(-w * 0.13, legAngleA);
  drawLeg(w * 0.11, legAngleB);

  // upper body (torso, neck, head, hair, face) sinks + compresses together
  // as one group while kneeling
  ctx.save();
  ctx.translate(0, crouchDrop);
  ctx.scale(1, crouchSquash);

  // back arm, pivoting from the shoulder, swinging opposite the front leg
  // while walking or pumping forward for momentum mid-jump
  ctx.save();
  ctx.translate(-w * 0.28, -h * 0.08);
  ctx.rotate(armAngleB + armPumpAngle);
  ctx.fillStyle = litLinear(ctx, -w * 0.05, 0, w * 0.05, 0, skin, 0.15, -0.1);
  ctx.fillRect(-w * 0.05, 0, w * 0.1, h * 0.26);
  ctx.restore();

  // torso: tunic with softly bowed sides (not a rigid trapezoid) and a
  // lit-gradient fill for shading instead of two flat color panels
  ctx.fillStyle = litLinear(ctx, -w * 0.24, 0, w * 0.24, 0, shirtBase, 0.22, -0.22);
  ctx.beginPath();
  ctx.moveTo(-w * 0.24, h * 0.16);
  ctx.quadraticCurveTo(-w * 0.27, -h * 0.02, -w * 0.19, -h * 0.18);
  ctx.lineTo(w * 0.19, -h * 0.18);
  ctx.quadraticCurveTo(w * 0.27, -h * 0.02, w * 0.24, h * 0.16);
  ctx.closePath();
  ctx.fill();

  // belt
  ctx.fillStyle = '#2a2018';
  ctx.fillRect(-w * 0.24, h * 0.1, w * 0.48, h * 0.035);

  // satchel: strap across the chest + a small pouch at the hip
  ctx.strokeStyle = bag;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-w * 0.17, -h * 0.16);
  ctx.lineTo(w * 0.06, h * 0.14);
  ctx.stroke();
  ctx.fillStyle = litLinear(ctx, -w * 0.01, h * 0.08, w * 0.13, h * 0.2, bag, 0.2, -0.18);
  ctx.fillRect(-w * 0.01, h * 0.08, w * 0.14, h * 0.12);
  ctx.strokeStyle = shade(bag, -0.2);
  ctx.lineWidth = 1;
  ctx.strokeRect(-w * 0.01, h * 0.08, w * 0.14, h * 0.12);

  // neck + head
  ctx.fillStyle = skin;
  ctx.fillRect(-w * 0.06, -h * 0.24, w * 0.12, h * 0.09);
  const headY = -h * 0.36;
  const headR = w * 0.22;
  ctx.fillStyle = litRadial(ctx, 0, headY, headR, skin, 0.28, -0.15);
  ctx.beginPath();
  ctx.arc(0, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // hair, swept back off the forehead, with a lit-gradient sheen and a parting line
  ctx.fillStyle = litRadial(ctx, -headR * 0.1, headY - headR * 0.3, headR * 1.1, hair, 0.28, -0.18);
  ctx.beginPath();
  ctx.arc(0, headY, headR * 1.05, Math.PI * 1.02, Math.PI * 1.98);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-headR * 0.15, headY - headR * 0.1, headR * 1.0, headR * 0.6, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shade(hair, -0.15);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-headR * 0.1, headY - headR * 0.9);
  ctx.lineTo(headR * 0.05, headY - headR * 0.55);
  ctx.stroke();

  // face: eye, brow, nose hint, mouth
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(headR * 0.35, headY - headR * 0.05, headR * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = hair;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(headR * 0.2, headY - headR * 0.28);
  ctx.lineTo(headR * 0.48, headY - headR * 0.3);
  ctx.stroke();
  ctx.strokeStyle = '#c98a5a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(headR * 0.42, headY - headR * 0.02);
  ctx.lineTo(headR * 0.5, headY + headR * 0.1);
  ctx.stroke();
  ctx.strokeStyle = '#8a5a3a';
  ctx.beginPath();
  ctx.arc(headR * 0.3, headY + headR * 0.32, headR * 0.28, 0.15, Math.PI - 0.15);
  ctx.stroke();

  ctx.restore(); // end upper-body group

  // front arm: bends down toward the ground while kneeling (the reach for
  // the kitten); otherwise rests near the hip as if cradling one already
  // being carried. Drawn as a curved, rounded-cap stroke so it reads as a
  // jointed limb rather than a blob.
  const shoulderX = w * 0.16;
  const shoulderY = -h * 0.06 + crouchDrop;
  const handX = w * 0.3 + kneel * w * 0.05;
  const handY = h * 0.04 + kneel * h * 0.42;
  const elbowX = w * 0.34;
  const elbowY = (shoulderY + handY) / 2;
  ctx.strokeStyle = litLinear(ctx, shoulderX, shoulderY, handX, handY, skin, 0.15, -0.1);
  ctx.lineWidth = Math.max(3, w * 0.1);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(shoulderX, shoulderY);
  ctx.quadraticCurveTo(elbowX, elbowY, handX, handY);
  ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(handX, handY, w * 0.06, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawKitten(ctx, camera, k, elapsed, player) {
  if (k.collected) return;
  const x = sx(camera, k.x);
  if (x + k.width < -TRAIL_VISIBLE_RADIUS || x > camera.width + TRAIL_VISIBLE_RADIUS) return;

  const px = player.x + player.width / 2;
  const py = player.y + player.height / 2;
  const kx = k.x + k.width / 2;
  const ky = k.y + k.height / 2;
  const dist = Math.hypot(kx - px, ky - py);

  // scent trail: paw prints fade in as the player gets close
  if (dist < TRAIL_VISIBLE_RADIUS) {
    const strength = 1 - dist / TRAIL_VISIBLE_RADIUS;
    ctx.fillStyle = `rgba(255,255,255,${(0.15 + strength * 0.5).toFixed(2)})`;
    for (const dot of k.pawTrail) {
      const dx = sx(camera, dot.x);
      ctx.beginPath();
      ctx.ellipse(dx, dot.y, 4, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // meow ripple: periodic, visible regardless of distance
  const pulse = meowPulseStrength(elapsed + hashOffset(k.id));
  if (pulse > 0) {
    ctx.strokeStyle = `rgba(255,255,150,${(pulse * 0.8).toFixed(2)})`;
    ctx.lineWidth = 2;
    for (let r = 0; r < 2; r++) {
      const radius = (1 - pulse) * 60 + r * 18;
      ctx.beginPath();
      ctx.arc(x + k.width / 2, k.y + k.height / 2, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawCat(ctx, x, k.y, k.width, k.height, '#e0a35c', 'right', { isKitten: true });
}

function hashOffset(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h += id.charCodeAt(i);
  return h * 0.37;
}

function drawOffscreenIndicator(ctx, camera, level, player, elapsed) {
  const target = nearestUncollectedKitten(level, player);
  if (!target) return;
  const screenX = sx(camera, target.x + target.width / 2);
  if (screenX >= -20 && screenX <= camera.width + 20) return; // already on screen

  const pulse = meowPulseStrength(elapsed + hashOffset(target.id));
  const margin = 24;
  const clampedX = Math.min(Math.max(screenX, margin), camera.width - margin);
  const y = camera.height / 2;
  const pointingRight = screenX > camera.width;

  ctx.save();
  ctx.translate(clampedX, y);
  ctx.rotate(pointingRight ? 0 : Math.PI);
  ctx.fillStyle = `rgba(255,255,150,${0.6 + pulse * 0.4})`;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-10, -10);
  ctx.lineTo(-10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDen(ctx, camera, den, delivered, total) {
  const x = sx(camera, den.x);
  if (x + den.width < 0 || x > camera.width) return;
  drawGroundShadow(ctx, x + den.width * 0.5, den.y + den.height, den.width * 0.55, 12);
  ctx.fillStyle = litLinear(ctx, x, den.y, x + den.width, den.y, '#5c3d20', 0.16, -0.16);
  ctx.fillRect(x, den.y, den.width, den.height);
  ctx.fillStyle = '#3d2712';
  ctx.beginPath();
  ctx.moveTo(x - 10, den.y);
  ctx.lineTo(x + den.width / 2, den.y - 40);
  ctx.lineTo(x + den.width + 10, den.y);
  ctx.closePath();
  ctx.fill();
  const healed = delivered >= total;
  drawCat(ctx, x + den.width / 2 - 16, den.y + den.height - 40, 32, 32, healed ? '#e0a35c' : '#b5804a', 'right', {
    injured: !healed,
  });

  ctx.fillStyle = '#f4ede1';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Mother Cat’s Home', x + den.width / 2, den.y - 52);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

/** Darkens the whole scene toward the edges while leaving a lit circle
 * around the player, for the "dark, torch-lit tunnel" feel. Only applied
 * while the player is actually inside the Tunnel zone. */
function drawTunnelVignette(ctx, camera, player) {
  const px = sx(camera, player.x + player.width / 2);
  const py = player.y + player.height / 2;
  const g = ctx.createRadialGradient(px, py, camera.height * 0.22, px, py, camera.width * 0.6);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, camera.width, camera.height);
}

export function draw(ctx, game) {
  const { level, player, camera, elapsed } = game;

  ctx.clearRect(0, 0, camera.width, camera.height);
  drawZoneBackgrounds(ctx, camera);
  drawHills(ctx, camera);
  drawDecorations(ctx, camera);
  drawZoneLabels(ctx, camera);

  for (const s of level.solids) drawSolid(ctx, camera, s);
  for (const h of level.hazards) drawHazard(ctx, camera, h);
  drawDen(ctx, camera, level.den, level.delivered, level.totalKittens);
  for (const k of level.kittens) drawKitten(ctx, camera, k, elapsed, player);
  drawOffscreenIndicator(ctx, camera, level, player, elapsed);

  // dim everything except a lit circle around the player while they're in
  // the tunnel, drawn before the player so the rescuer themself stays
  // fully lit against the dark
  if (zoneAt(player.x).name === 'Tunnel') {
    drawTunnelVignette(ctx, camera, player);
  }

  // player (the kittens' human rescuer), with any carried kittens cradled
  // in front of them. The on-screen sprite is a fixed size, independent of
  // the (smaller, more forgiving) collision hitbox in player.js — anchored
  // so the feet sit on the hitbox's bottom center, growing upward from
  // where the player is actually standing.
  const px = sx(camera, player.x);
  const PLAYER_VISUAL_SIZE = 80; // unchanged from the original 32px hitbox * 2.5 scale
  const visualW = PLAYER_VISUAL_SIZE;
  const visualH = PLAYER_VISUAL_SIZE;
  const visualX = px + player.width / 2 - visualW / 2;
  const visualY = player.y + player.height - visualH;

  // 0 (standing) -> 1 (fully kneeling, mid-animation) -> 0 (back up) over
  // the course of the pickup animation timer counting down to zero
  const kneel = player.pickupAnim > 0 ? Math.sin(Math.PI * (player.pickupAnim / PICKUP_ANIM_DURATION)) : 0;
  // same 0 -> 1 -> 0 shape over the jump timer: rises off the ground at
  // the start of the jump, peaks mid-air, and lands by the time the
  // jumpable-hazard immunity window (jumpTimer) runs out
  const jumpArc = player.isJumping ? Math.sin(Math.PI * (player.jumpTimer / JUMP_DURATION)) : 0;

  const facingSign = player.facing === 'left' ? -1 : 1;
  player.carrying.forEach((id, i) => {
    const handX = visualX + visualW / 2 + facingSign * (visualW * 0.3 - i * 6) - jumpArc * facingSign * visualW * 0.05;
    const handY = visualY + visualH * 0.52 - i * 5 - jumpArc * visualH * 0.4;
    drawCat(ctx, handX - 9, handY - 9, 18, 18, '#e0a35c', player.facing, { isKitten: true });
  });
  drawHuman(ctx, visualX, visualY, visualW, visualH, {
    facing: player.facing,
    jumping: player.isJumping,
    kneel,
    jumpArc,
    walkCycle: player.walkCycle,
    walkAmount: player.walkAmount,
  });
}

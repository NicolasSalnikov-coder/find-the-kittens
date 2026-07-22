import { ZONES } from './level.js';
import { meowPulseStrength, nearestUncollectedKitten, TRAIL_VISIBLE_RADIUS } from './kittens.js';
import { PICKUP_ANIM_DURATION } from './player.js';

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

function drawZoneBackgrounds(ctx, camera) {
  for (const zone of ZONES) {
    const left = Math.max(zone.start, camera.x);
    const right = Math.min(zone.end, camera.x + camera.width);
    if (right <= left) continue;
    ctx.fillStyle = zone.bg;
    ctx.fillRect(sx(camera, left), 0, right - left, camera.height);
  }
}

// --- Cosmetic ground clutter (no collision) to make each zone read as a
// distinct, detailed place rather than a flat color band. Positions are
// generated once at module load using a deterministic hash, not per frame.
function buildDecorations() {
  const grass = [];
  for (let i = 0; i < 40; i++) {
    const gx = 80 + i * 40 + pseudoRandom01(i) * 20;
    if (gx > 1650) break;
    grass.push({ x: gx, y: 40 + pseudoRandom01(i * 2.7) * 440, scale: 0.7 + pseudoRandom01(i * 5.1) * 0.6 });
  }
  const pebbles = [];
  for (let i = 0; i < 24; i++) {
    const px = 1750 + i * 60 + pseudoRandom01(i * 3.3) * 30;
    if (px > 3250) break;
    pebbles.push({ x: px, y: 160 + pseudoRandom01(i * 7.7) * 220, r: 3 + pseudoRandom01(i * 1.9) * 4 });
  }
  const reeds = [];
  for (let i = 0; i < 30; i++) {
    const rx = 3350 + i * 50 + pseudoRandom01(i * 4.4) * 20;
    if (rx > 4850) break;
    reeds.push({ x: rx, top: pseudoRandom01(i * 9.1) > 0.5 });
  }
  return { grass, pebbles, reeds };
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
  ctx.fillStyle = '#3a3a42';
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.3, y - r * 0.3, r * 0.35, r * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawReed(ctx, x, top) {
  const baseY = top ? 200 : 340; // matches the water-top/water-bottom hazard edges in level.js
  const dir = top ? 1 : -1;
  ctx.strokeStyle = '#3d6b3f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x + 4, baseY + dir * 14, x - 3, baseY + dir * 24);
  ctx.stroke();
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

function drawSolid(ctx, camera, s) {
  const x = sx(camera, s.x);
  if (x + s.width < 0 || x > camera.width) return;
  switch (s.kind) {
    case 'tree': {
      // trunk with a bark seam
      ctx.fillStyle = '#4a3320';
      ctx.fillRect(x + s.width * 0.42, s.y + s.height * 0.55, s.width * 0.16, s.height * 0.45);
      ctx.strokeStyle = '#3a2718';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + s.width * 0.5, s.y + s.height * 0.58);
      ctx.lineTo(x + s.width * 0.5, s.y + s.height * 0.95);
      ctx.stroke();
      // layered foliage clumps for a fuller canopy than a single circle
      ctx.fillStyle = '#2e5f1e';
      for (const c of [
        { dx: -0.18, dy: 0.32, r: 0.38 },
        { dx: 0.2, dy: 0.3, r: 0.36 },
        { dx: 0.0, dy: 0.14, r: 0.44 },
      ]) {
        ctx.beginPath();
        ctx.ellipse(x + s.width * (0.5 + c.dx), s.y + s.height * c.dy, s.width * c.r, s.height * c.r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#3f7a29';
      ctx.beginPath();
      ctx.ellipse(x + s.width * 0.38, s.y + s.height * 0.22, s.width * 0.2, s.height * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      // ground shadow
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.ellipse(x + s.width * 0.5, s.y + s.height, s.width * 0.4, s.height * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'tunnel-wall':
      ctx.fillStyle = '#0d0d10';
      ctx.fillRect(x, s.y, s.width, s.height);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      for (let i = 0; i < s.width; i += 60) {
        ctx.beginPath();
        ctx.ellipse(x + i + 20, s.y + s.height / 2, 18, s.height * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'debris':
      ctx.fillStyle = '#5c4a3a';
      ctx.fillRect(x, s.y, s.width, s.height);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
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
      ctx.fillStyle = '#a9793f';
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
  switch (h.id) {
    case 'dog': {
      ctx.fillStyle = '#7a3b1e';
      ctx.beginPath();
      ctx.ellipse(x + h.width / 2, h.y + h.height * 0.55, h.width / 2, h.height * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5c2c14';
      for (const lx of [0.15, 0.4, 0.6, 0.85]) {
        ctx.fillRect(x + h.width * lx - 2, h.y + h.height * 0.75, 4, h.height * 0.35);
      }
      const headX = facingRight ? x + h.width * 0.85 : x + h.width * 0.15;
      ctx.fillStyle = '#7a3b1e';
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
      ctx.fillStyle = '#3a2a2a';
      ctx.beginPath();
      ctx.ellipse(x + h.width / 2, h.y + h.height / 2, h.width / 2, h.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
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
      ctx.fillStyle = 'rgba(90,140,190,0.55)';
      ctx.beginPath();
      ctx.ellipse(x + h.width / 2, h.y + h.height / 2, h.width / 2, h.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(220,235,255,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x + h.width / 2, h.y + h.height / 2, h.width / 2 - 4, h.height / 2 - 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'water-top':
    case 'water-bottom': {
      ctx.fillStyle = 'rgba(20,60,110,0.9)';
      ctx.fillRect(x, h.y, h.width, h.height);
      ctx.fillStyle = 'rgba(40,100,160,0.5)';
      const bandY = h.id === 'water-top' ? h.y + h.height - 40 : h.y;
      ctx.fillRect(x, bandY, h.width, 40);
      const waveY = h.id === 'water-top' ? h.y + h.height - 14 : h.y + 14;
      ctx.strokeStyle = 'rgba(200,225,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let wx = 0; wx < h.width; wx += 24) {
        ctx.moveTo(x + wx, waveY);
        ctx.quadraticCurveTo(x + wx + 12, waveY - 6, x + wx + 24, waveY);
      }
      ctx.stroke();
      const waveY2 = waveY + (h.id === 'water-top' ? -10 : 10);
      ctx.strokeStyle = 'rgba(180,210,255,0.2)';
      ctx.beginPath();
      for (let wx = 12; wx < h.width; wx += 24) {
        ctx.moveTo(x + wx, waveY2);
        ctx.quadraticCurveTo(x + wx + 12, waveY2 + 5, x + wx + 24, waveY2);
      }
      ctx.stroke();
      break;
    }
    case 'alligator': {
      ctx.fillStyle = '#3a6b34';
      ctx.beginPath();
      ctx.ellipse(x + h.width / 2, h.y + h.height / 2, h.width / 2, h.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a5024';
      for (let i = 0; i < 3; i++) {
        const bx = x + h.width * (0.25 + i * 0.18);
        ctx.beginPath();
        ctx.moveTo(bx, h.y + h.height * 0.1);
        ctx.lineTo(bx + 5, h.y);
        ctx.lineTo(bx + 10, h.y + h.height * 0.1);
        ctx.closePath();
        ctx.fill();
      }
      const snoutX = facingRight ? x + h.width : x;
      const snoutTip = facingRight ? x + h.width + 16 : x - 16;
      ctx.fillStyle = '#3a6b34';
      ctx.beginPath();
      ctx.moveTo(snoutX, h.y + h.height * 0.25);
      ctx.lineTo(snoutTip, h.y + h.height / 2);
      ctx.lineTo(snoutX, h.y + h.height * 0.75);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f2f2e6';
      const teethX = facingRight ? snoutX + 2 : snoutX - 10;
      for (let t = 0; t < 3; t++) {
        ctx.fillRect(teethX + t * (facingRight ? 4 : -4), h.y + h.height / 2 - 1, 3, 4);
      }
      ctx.fillStyle = '#e8d34a';
      ctx.beginPath();
      ctx.arc(x + h.width * (facingRight ? 0.7 : 0.3), h.y + h.height * 0.15, 3, 0, Math.PI * 2);
      ctx.fill();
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
 * triangle ears. Everything is drawn in a local space centered on the
 * entity and mirrored via ctx.scale(-1,1) for left-facing, so the same
 * shape code covers both directions.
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

  // body
  ctx.fillStyle = color;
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

  // head
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(headX, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // ears (two-tone)
  for (const side of [-1, 1]) {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(headX + side * headR * 0.9, headY - headR * 0.55);
    ctx.lineTo(headX + side * headR * 1.45, headY - headR * 1.45);
    ctx.lineTo(headX + side * headR * 0.15, headY - headR * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4b8c4';
    ctx.beginPath();
    ctx.moveTo(headX + side * headR * 0.85, headY - headR * 0.68);
    ctx.lineTo(headX + side * headR * 1.2, headY - headR * 1.22);
    ctx.lineTo(headX + side * headR * 0.35, headY - headR * 0.95);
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
 * mirrored the same way as drawCat for left/right facing.
 *
 * opts.kneel (0..1) drives a crouch: the hips/torso/head sink and
 * compress while the front arm bends down to reach the ground, then
 * springs back up — used for the "kneel down and pick up the kitten"
 * animation. At kneel=0 the front arm instead rests near the hip as if
 * cradling a carried kitten.
 */
function drawHuman(ctx, x, y, width, height, opts = {}) {
  const { facing = 'right', jumping = false, kneel = 0 } = opts;
  const skin = '#e8b48c';
  const hair = '#4a2f1c';
  const shirtBase = jumping ? shade('#3b6ea5', 0.25) : '#3b6ea5';
  const shirtShadow = shade(shirtBase, -0.18);
  const pants = '#33475e';
  const pantsLight = shade(pants, 0.15);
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

  // legs: bend (shorten from the hip, widen the stance) as kneel increases
  const legTop = h * 0.12 + crouchDrop;
  const legBottom = h * 0.5;
  const legH = Math.max(h * 0.1, legBottom - legTop);
  const legW = w * 0.14 * (1 + kneel * 0.3);
  ctx.fillStyle = pants;
  ctx.fillRect(-w * 0.2, legTop, legW, legH);
  ctx.fillRect(w * 0.04, legTop, legW, legH);
  ctx.fillStyle = pantsLight;
  ctx.fillRect(-w * 0.2, legTop, legW, Math.min(3, legH * 0.25));
  ctx.fillRect(w * 0.04, legTop, legW, Math.min(3, legH * 0.25));

  // boots
  ctx.fillStyle = shoe;
  ctx.fillRect(-w * 0.22, legBottom, legW + w * 0.04, h * 0.08);
  ctx.fillRect(w * 0.02, legBottom, legW + w * 0.04, h * 0.08);

  // upper body (torso, neck, head, hair, face) sinks + compresses together
  // as one group while kneeling
  ctx.save();
  ctx.translate(0, crouchDrop);
  ctx.scale(1, crouchSquash);

  // back arm, trailing at the side
  ctx.fillStyle = skin;
  ctx.fillRect(-w * 0.32, -h * 0.08, w * 0.1, h * 0.26);

  // torso: tunic with a shaded near-side panel for depth
  ctx.fillStyle = shirtBase;
  ctx.beginPath();
  ctx.moveTo(-w * 0.24, h * 0.16);
  ctx.lineTo(w * 0.24, h * 0.16);
  ctx.lineTo(w * 0.19, -h * 0.18);
  ctx.lineTo(-w * 0.19, -h * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = shirtShadow;
  ctx.beginPath();
  ctx.moveTo(-w * 0.24, h * 0.16);
  ctx.lineTo(-w * 0.04, h * 0.16);
  ctx.lineTo(-w * 0.01, -h * 0.18);
  ctx.lineTo(-w * 0.19, -h * 0.18);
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
  ctx.fillStyle = bag;
  ctx.fillRect(-w * 0.01, h * 0.08, w * 0.14, h * 0.12);
  ctx.strokeStyle = shade(bag, -0.2);
  ctx.lineWidth = 1;
  ctx.strokeRect(-w * 0.01, h * 0.08, w * 0.14, h * 0.12);

  // neck + head
  ctx.fillStyle = skin;
  ctx.fillRect(-w * 0.06, -h * 0.24, w * 0.12, h * 0.09);
  const headY = -h * 0.36;
  const headR = w * 0.22;
  ctx.beginPath();
  ctx.arc(0, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // hair, swept back off the forehead, with a parting line
  ctx.fillStyle = hair;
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
  ctx.strokeStyle = skin;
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
  ctx.fillStyle = '#5c3d20';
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
}

export function draw(ctx, game) {
  const { level, player, camera, elapsed } = game;

  ctx.clearRect(0, 0, camera.width, camera.height);
  drawZoneBackgrounds(ctx, camera);
  drawDecorations(ctx, camera);

  for (const s of level.solids) drawSolid(ctx, camera, s);
  for (const h of level.hazards) drawHazard(ctx, camera, h);
  drawDen(ctx, camera, level.den, level.delivered, level.totalKittens);
  for (const k of level.kittens) drawKitten(ctx, camera, k, elapsed, player);
  drawOffscreenIndicator(ctx, camera, level, player, elapsed);

  // player (the kittens' human rescuer), with any carried kittens cradled
  // in front of them. Drawn 2.5x larger than the actual collision box
  // (which stays untouched so tunnel gaps/obstacles still fit the way
  // they were designed), anchored so the feet sit on the hitbox's bottom
  // center — the sprite grows upward from where the player is standing.
  const px = sx(camera, player.x);
  const VISUAL_SCALE = 2.5;
  const visualW = player.width * VISUAL_SCALE;
  const visualH = player.height * VISUAL_SCALE;
  const visualX = px + player.width / 2 - visualW / 2;
  const visualY = player.y + player.height - visualH;

  // 0 (standing) -> 1 (fully kneeling, mid-animation) -> 0 (back up) over
  // the course of the pickup animation timer counting down to zero
  const kneel = player.pickupAnim > 0 ? Math.sin(Math.PI * (player.pickupAnim / PICKUP_ANIM_DURATION)) : 0;

  const facingSign = player.facing === 'left' ? -1 : 1;
  player.carrying.forEach((id, i) => {
    const handX = visualX + visualW / 2 + facingSign * (visualW * 0.3 - i * 6);
    const handY = visualY + visualH * 0.52 - i * 5;
    drawCat(ctx, handX - 9, handY - 9, 18, 18, '#e0a35c', player.facing, { isKitten: true });
  });
  drawHuman(ctx, visualX, visualY, visualW, visualH, { facing: player.facing, jumping: player.isJumping, kneel });
}

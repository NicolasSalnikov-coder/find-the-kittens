// Level data: world size, the four zones (Meadow -> Tunnel -> Flooded Bridge
// -> Home Den), solid obstacles, hazards, and the mother's den.
// createLevel() returns a *fresh* deep copy every time so the game can be
// fully reset after a death without reloading the page. Kitten positions
// are randomized (within safe, reachable bounds for their zone) on every
// call, so each run/restart hides them somewhere new.
import { rectsIntersect } from './collision.js';

const MEADOW_END = 2600;
const TUNNEL_END = 5000;
const BRIDGE_END = 7600;
const DEN_END = 8000;

export const WORLD_WIDTH = DEN_END;
export const WORLD_HEIGHT = 540;

export const PLAYER_START = { x: 40, y: 254 };

export const ZONES = [
  { name: 'Meadow', start: 0, end: MEADOW_END, bg: '#5b8f3a' },
  { name: 'Tunnel', start: MEADOW_END, end: TUNNEL_END, bg: '#1c1c22' },
  { name: 'Flooded Bridge', start: TUNNEL_END, end: BRIDGE_END, bg: '#2b4d6b' },
  { name: 'Home Den', start: BRIDGE_END, end: WORLD_WIDTH, bg: '#7a5230' },
];

export function zoneAt(x) {
  return ZONES.find((z) => x >= z.start && x < z.end) ?? ZONES[ZONES.length - 1];
}

function buildPawTrail(from, to, count) {
  const dots = [];
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1);
    dots.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  }
  return dots;
}

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function overlapsAny(rect, others, margin) {
  const padded = { x: rect.x - margin, y: rect.y - margin, width: rect.width + margin * 2, height: rect.height + margin * 2 };
  return others.some((o) => rectsIntersect(padded, o));
}

/**
 * Pick a random, reachable spot for a kitten inside [zoneStart, zoneEnd),
 * within the given safe vertical band for that zone (its open corridor/
 * walkway), retrying a handful of times if it lands on top of a solid or
 * hazard so kittens don't spawn stuck inside a wall or a crate.
 */
function pickKittenSpot(zoneStart, zoneEnd, yTop, yBottom, size, avoidRects) {
  const marginX = 160; // keep clear of the zone's entrance/exit
  const xMin = zoneStart + marginX;
  const xMax = Math.max(xMin + 1, zoneEnd - marginX - size);
  const yMax = Math.max(yTop + 1, yBottom - size);
  for (let attempt = 0; attempt < 40; attempt++) {
    const kx = randRange(xMin, xMax);
    const ky = randRange(yTop, yMax);
    const rect = { x: kx, y: ky, width: size, height: size };
    if (!overlapsAny(rect, avoidRects, 26)) return { x: kx, y: ky };
  }
  return { x: randRange(xMin, xMax), y: randRange(yTop, yMax) };
}

/** Paw-print scent trail leading up to a kitten's (randomized) spot, laid
 * out a bit further back toward the start of the zone. */
function buildTrailFor(spot, size) {
  const to = { x: spot.x, y: spot.y + size / 2 };
  const from = { x: spot.x - 220, y: spot.y + size / 2 - 10 };
  return buildPawTrail(from, to, 5);
}

/**
 * Fresh level state. Called at game start and on every restart so hazard
 * patrol positions, kitten collected-flags, and kitten spawn spots are
 * never carried over from a previous attempt.
 */
export function createLevel() {
  const solids = [
    // --- Meadow: trees to walk around ---
    { x: 500, y: 80, width: 60, height: 60, kind: 'tree' },
    { x: 1300, y: 380, width: 70, height: 90, kind: 'tree' },
    { x: 2100, y: 140, width: 55, height: 55, kind: 'tree' },

    // --- Tunnel: walls forming the corridor, plus debris inside it ---
    { x: MEADOW_END, y: 0, width: TUNNEL_END - MEADOW_END, height: 150, kind: 'tunnel-wall' },
    { x: MEADOW_END, y: 390, width: TUNNEL_END - MEADOW_END, height: 150, kind: 'tunnel-wall' },
    { x: 3000, y: 150, width: 40, height: 140, kind: 'debris' }, // pillar; gap below
    { x: 3900, y: 300, width: 220, height: 40, kind: 'debris' }, // low debris; gap above

    // Funnel: narrows the tunnel's 240px-tall corridor (y150-390) down to
    // the bridge's 200px walkway (y170-370) *before* the exit, so the
    // player can't cross into the Flooded Bridge zone at a y that instantly
    // overlaps the water hazard.
    { x: TUNNEL_END - 100, y: 150, width: 100, height: 20, kind: 'tunnel-wall' },
    { x: TUNNEL_END - 100, y: 370, width: 100, height: 20, kind: 'tunnel-wall' },

    // --- Flooded Bridge: a crate blocking part of the walkway ---
    { x: 6450, y: 220, width: 40, height: 40, kind: 'crate' },
  ];

  // `type` selects the sprite/rendering in render.js; `id` stays unique
  // per-instance (used as a React-key-style identity); `label` is the
  // human-readable phrase used in the "Caught by ___" death message.
  const hazards = [
    // --- Meadow: two dogs patrolling different stretches/heights ---
    {
      id: 'dog-1',
      type: 'dog',
      label: 'the dog',
      kind: 'patrol-x',
      lethal: true,
      jumpable: true,
      penalty: false,
      width: 50,
      height: 36,
      y: 300,
      minX: 1000,
      maxX: 1800,
      x: 1000,
      speed: 90,
      dir: 1,
    },
    {
      id: 'dog-2',
      type: 'dog',
      label: 'a second dog',
      kind: 'patrol-x',
      lethal: true,
      jumpable: true,
      penalty: false,
      width: 50,
      height: 36,
      y: 120,
      minX: 2050,
      maxX: 2500,
      x: 2050,
      speed: 110,
      dir: 1,
    },

    // --- Tunnel: two rat packs at different heights in the corridor ---
    {
      id: 'rats-1',
      type: 'rats',
      label: 'the rats',
      kind: 'patrol-x',
      lethal: true,
      jumpable: true,
      penalty: false,
      width: 28,
      height: 20,
      y: 350,
      minX: 3300,
      maxX: 4400,
      x: 3300,
      speed: 160,
      dir: 1,
    },
    {
      id: 'rats-2',
      type: 'rats',
      label: 'more rats',
      kind: 'patrol-x',
      lethal: true,
      jumpable: true,
      penalty: false,
      width: 28,
      height: 20,
      y: 180,
      minX: 2700,
      maxX: 3200,
      x: 2700,
      speed: 190,
      dir: 1,
    },
    {
      id: 'puddle',
      type: 'puddle',
      label: 'the puddle',
      kind: 'static',
      lethal: false,
      jumpable: false,
      penalty: true,
      x: 3450,
      y: 200,
      width: 70,
      height: 70,
    },

    // --- Flooded Bridge: the water bands plus two lunging alligators.
    // The walkway between them is y170-370 (200px tall, widened from the
    // original 140px for more room to maneuver around the alligators). ---
    {
      id: 'water-top',
      type: 'water-top',
      label: 'the flood water',
      kind: 'static',
      lethal: true,
      jumpable: false,
      penalty: false,
      x: TUNNEL_END,
      y: 0,
      width: BRIDGE_END - TUNNEL_END,
      height: 170,
    },
    {
      id: 'water-bottom',
      type: 'water-bottom',
      label: 'the flood water',
      kind: 'static',
      lethal: true,
      jumpable: false,
      penalty: false,
      x: TUNNEL_END,
      y: 370,
      width: BRIDGE_END - TUNNEL_END,
      height: 170,
    },
    {
      id: 'alligator-1',
      type: 'alligator',
      label: 'the alligator',
      kind: 'patrol-sine',
      lethal: true,
      jumpable: true,
      penalty: false,
      width: 46,
      height: 30,
      minX: 5300,
      maxX: 7300,
      x: 5300,
      baseY: 270,
      amplitudeY: 40,
      speed: 140,
      dir: 1,
      oscFreq: 1.2,
      elapsed: 0,
      y: 270,
    },
    {
      id: 'alligator-2',
      type: 'alligator',
      label: 'a second alligator',
      kind: 'patrol-sine',
      lethal: true,
      jumpable: true,
      penalty: false,
      width: 46,
      height: 30,
      minX: 5300,
      maxX: 7300,
      x: 7300,
      baseY: 250,
      amplitudeY: 35,
      speed: 130,
      dir: -1,
      oscFreq: 1.6,
      elapsed: 0,
      y: 250,
    },
  ];

  const avoidRects = [...solids, ...hazards.map((h) => ({ x: h.x, y: h.y, width: h.width, height: h.height }))];
  const kittenSize = 24;

  const meadowSpot = pickKittenSpot(ZONES[0].start, ZONES[0].end, 30, 494, kittenSize, avoidRects);
  const tunnelSpot = pickKittenSpot(ZONES[1].start, ZONES[1].end, 160, 380, kittenSize, avoidRects);
  const bridgeSpot = pickKittenSpot(ZONES[2].start, ZONES[2].end, 185, 355, kittenSize, avoidRects);

  const kittens = [
    {
      id: 'k1',
      x: meadowSpot.x,
      y: meadowSpot.y,
      width: kittenSize,
      height: kittenSize,
      zone: 'Meadow',
      collected: false,
      pawTrail: buildTrailFor(meadowSpot, kittenSize),
    },
    {
      id: 'k2',
      x: tunnelSpot.x,
      y: tunnelSpot.y,
      width: kittenSize,
      height: kittenSize,
      zone: 'Tunnel',
      collected: false,
      pawTrail: buildTrailFor(tunnelSpot, kittenSize),
    },
    {
      id: 'k3',
      x: bridgeSpot.x,
      y: bridgeSpot.y,
      width: kittenSize,
      height: kittenSize,
      zone: 'Flooded Bridge',
      collected: false,
      pawTrail: buildTrailFor(bridgeSpot, kittenSize),
    },
  ];

  const den = { x: BRIDGE_END + 150, y: 220, width: 120, height: 100 };

  return {
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    solids,
    hazards,
    kittens,
    den,
    delivered: 0,
    totalKittens: kittens.length,
  };
}

/** Advance patrolling hazards. Static hazards (water, puddle) are no-ops. */
export function updateHazards(level, dt) {
  for (const h of level.hazards) {
    if (h.kind === 'patrol-x') {
      h.x += h.dir * h.speed * dt;
      if (h.x <= h.minX) {
        h.x = h.minX;
        h.dir = 1;
      } else if (h.x + h.width >= h.maxX) {
        h.x = h.maxX - h.width;
        h.dir = -1;
      }
    } else if (h.kind === 'patrol-sine') {
      h.elapsed += dt;
      h.x += h.dir * h.speed * dt;
      if (h.x <= h.minX) {
        h.x = h.minX;
        h.dir = 1;
      } else if (h.x + h.width >= h.maxX) {
        h.x = h.maxX - h.width;
        h.dir = -1;
      }
      h.y = h.baseY + Math.sin(h.elapsed * h.oscFreq * Math.PI) * h.amplitudeY;
    }
  }
}

export function hazardRect(h) {
  return { x: h.x, y: h.y, width: h.width, height: h.height };
}

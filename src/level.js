// Level data: world size, the four zones (Meadow -> Tunnel -> Flooded Bridge
// -> Home Den), solid obstacles, hazards, kittens, and the mother's den.
// createLevel() returns a *fresh* deep copy every time so the game can be
// fully reset after a death without reloading the page.

export const WORLD_WIDTH = 5300;
export const WORLD_HEIGHT = 540;

export const PLAYER_START = { x: 40, y: 254 };

export const ZONES = [
  { name: 'Meadow', start: 0, end: 1700, bg: '#5b8f3a' },
  { name: 'Tunnel', start: 1700, end: 3300, bg: '#1c1c22' },
  { name: 'Flooded Bridge', start: 3300, end: 4900, bg: '#2b4d6b' },
  { name: 'Home Den', start: 4900, end: WORLD_WIDTH, bg: '#7a5230' },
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

/**
 * Fresh level state. Called at game start and on every restart so hazard
 * patrol positions, kitten collected-flags, etc. are never carried over
 * from a previous attempt.
 */
export function createLevel() {
  const solids = [
    // --- Meadow: trees to walk around ---
    { x: 420, y: 80, width: 60, height: 60, kind: 'tree' },
    { x: 760, y: 380, width: 70, height: 90, kind: 'tree' },
    { x: 1150, y: 140, width: 55, height: 55, kind: 'tree' },

    // --- Tunnel: walls forming the corridor, plus debris inside it ---
    { x: 1700, y: 0, width: 1600, height: 150, kind: 'tunnel-wall' },
    { x: 1700, y: 390, width: 1600, height: 150, kind: 'tunnel-wall' },
    { x: 2050, y: 150, width: 40, height: 140, kind: 'debris' }, // pillar; gap below
    { x: 2650, y: 300, width: 220, height: 40, kind: 'debris' }, // low debris; gap above

    // Funnel: narrows the tunnel's 240px-tall corridor (y150-390) down to
    // the bridge's 140px walkway (y200-340) *before* the exit, so the
    // player can't cross into the Flooded Bridge zone at a y that instantly
    // overlaps the water hazard.
    { x: 3200, y: 150, width: 100, height: 50, kind: 'tunnel-wall' },
    { x: 3200, y: 340, width: 100, height: 50, kind: 'tunnel-wall' },

    // --- Flooded Bridge: a crate blocking part of the walkway (leaves a
    // ~48px gap below it: crate bottom y260 to walkway bottom y340-32) ---
    { x: 4200, y: 220, width: 40, height: 40, kind: 'crate' },
  ];

  const hazards = [
    {
      id: 'dog',
      kind: 'patrol-x',
      lethal: true,
      jumpable: false,
      penalty: false,
      width: 50,
      height: 36,
      y: 300,
      minX: 850,
      maxX: 1300,
      x: 850,
      speed: 90,
      dir: 1,
    },
    {
      id: 'rats',
      kind: 'patrol-x',
      lethal: true,
      jumpable: false,
      penalty: false,
      width: 28,
      height: 20,
      y: 350,
      minX: 2150,
      maxX: 2950,
      x: 2150,
      speed: 160,
      dir: 1,
    },
    {
      id: 'puddle',
      kind: 'static',
      lethal: false,
      jumpable: false,
      penalty: true,
      x: 2350,
      y: 200,
      width: 70,
      height: 70,
    },
    {
      id: 'water-top',
      kind: 'static',
      lethal: true,
      jumpable: false,
      penalty: false,
      x: 3300,
      y: 0,
      width: 1600,
      height: 200,
    },
    {
      id: 'water-bottom',
      kind: 'static',
      lethal: true,
      jumpable: false,
      penalty: false,
      x: 3300,
      y: 340,
      width: 1600,
      height: 200,
    },
    {
      id: 'alligator',
      kind: 'patrol-sine',
      lethal: true,
      jumpable: true,
      penalty: false,
      width: 46,
      height: 30,
      minX: 3450,
      maxX: 4750,
      x: 3450,
      baseY: 270,
      amplitudeY: 40,
      speed: 140,
      dir: 1,
      oscFreq: 1.2,
      elapsed: 0,
      y: 270,
    },
  ];

  const kittens = [
    {
      id: 'k1',
      x: 1520,
      y: 250,
      width: 24,
      height: 24,
      zone: 'Meadow',
      collected: false,
      pawTrail: buildPawTrail({ x: 1280, y: 300 }, { x: 1520, y: 262 }, 5),
    },
    {
      id: 'k2',
      x: 3020,
      y: 260,
      width: 24,
      height: 24,
      zone: 'Tunnel',
      collected: false,
      pawTrail: buildPawTrail({ x: 2780, y: 250 }, { x: 3020, y: 272 }, 5),
    },
    {
      id: 'k3',
      x: 4680,
      y: 260,
      width: 24,
      height: 24,
      zone: 'Flooded Bridge',
      collected: false,
      pawTrail: buildPawTrail({ x: 4440, y: 260 }, { x: 4680, y: 272 }, 5),
    },
  ];

  const den = { x: 5050, y: 220, width: 120, height: 100 };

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

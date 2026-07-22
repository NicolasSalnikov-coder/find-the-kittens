// Plain-JS assertion tests for collision logic — no browser, no test runner
// dependency. Run with: node tests/collision.test.js  (or: npm test)

import assert from 'node:assert/strict';
import { rectsIntersect, clamp, resolveAxisMovement } from '../src/collision.js';
import { computeCarrySpeed, BASE_SPEED, MIN_SPEED_FACTOR, SPEED_PENALTY_PER_KITTEN } from '../src/player.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`ok - ${name}`);
  } catch (err) {
    console.error(`FAIL - ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

// --- rectsIntersect -------------------------------------------------------

test('overlapping rects intersect', () => {
  const player = { x: 10, y: 10, width: 32, height: 32 };
  const obstacle = { x: 20, y: 20, width: 32, height: 32 };
  assert.equal(rectsIntersect(player, obstacle), true);
});

test('fully disjoint rects do not intersect', () => {
  const player = { x: 0, y: 0, width: 32, height: 32 };
  const obstacle = { x: 500, y: 500, width: 32, height: 32 };
  assert.equal(rectsIntersect(player, obstacle), false);
});

test('rects that only touch edges do not intersect', () => {
  const a = { x: 0, y: 0, width: 32, height: 32 };
  const b = { x: 32, y: 0, width: 32, height: 32 }; // flush against a's right edge
  assert.equal(rectsIntersect(a, b), false);
});

test('one rect fully containing another intersects', () => {
  const big = { x: 0, y: 0, width: 100, height: 100 };
  const small = { x: 40, y: 40, width: 10, height: 10 };
  assert.equal(rectsIntersect(big, small), true);
});

test('intersection check is order-independent', () => {
  const a = { x: 5, y: 5, width: 20, height: 20 };
  const b = { x: 15, y: 15, width: 20, height: 20 };
  assert.equal(rectsIntersect(a, b), rectsIntersect(b, a));
});

test('rects overlapping with negative coordinates intersect', () => {
  const a = { x: -50, y: -50, width: 40, height: 40 }; // spans -50..-10
  const b = { x: -20, y: -20, width: 40, height: 40 }; // spans -20..20
  assert.equal(rectsIntersect(a, b), true);
});

test('zero-size rect does not intersect an adjacent rect', () => {
  const point = { x: 10, y: 10, width: 0, height: 0 };
  const rect = { x: 10, y: 10, width: 10, height: 10 };
  assert.equal(rectsIntersect(point, rect), false);
});

test('a rect just barely overlapping by 1px intersects', () => {
  const a = { x: 0, y: 0, width: 32, height: 32 };
  const b = { x: 31, y: 0, width: 32, height: 32 };
  assert.equal(rectsIntersect(a, b), true);
});

// --- clamp ------------------------------------------------------------

test('clamp keeps in-range values unchanged', () => {
  assert.equal(clamp(5, 0, 10), 5);
});

test('clamp pulls low values up to min', () => {
  assert.equal(clamp(-5, 0, 10), 0);
});

test('clamp pulls high values down to max', () => {
  assert.equal(clamp(15, 0, 10), 10);
});

// --- resolveAxisMovement (wall sliding against solid obstacles) -------

test('movement with no solids nearby is unobstructed', () => {
  const player = { x: 0, y: 0, width: 32, height: 32 };
  const result = resolveAxisMovement(player, 10, 0, []);
  assert.deepEqual(result, { x: 10, y: 0 });
});

test('moving right into a solid stops the player at its left edge', () => {
  const player = { x: 0, y: 0, width: 32, height: 32 };
  const wall = { x: 40, y: 0, width: 32, height: 32 };
  const result = resolveAxisMovement(player, 20, 0, [wall]); // would land at x=20, overlapping wall at x=40..72? no overlap yet
  // player at x=20 spans 20..52, wall spans 40..72 -> overlap, so clamp to wall.x - width
  assert.equal(result.x, wall.x - player.width);
});

test('moving down into a solid stops the player at its top edge', () => {
  const player = { x: 0, y: 0, width: 32, height: 32 };
  const floorObstacle = { x: 0, y: 40, width: 32, height: 32 };
  const result = resolveAxisMovement(player, 0, 20, [floorObstacle]);
  assert.equal(result.y, floorObstacle.y - player.height);
});

test('sliding along a wall: blocked horizontally but free vertically', () => {
  const player = { x: 0, y: 0, width: 32, height: 32 };
  const wall = { x: 40, y: 0, width: 32, height: 100 };
  const result = resolveAxisMovement(player, 20, 20, [wall]);
  assert.equal(result.x, wall.x - player.width); // blocked
  assert.equal(result.y, 20); // still moves down freely
});

// --- computeCarrySpeed (speed penalty for carrying kittens) -----------

test('carrying zero kittens gives base speed', () => {
  assert.equal(computeCarrySpeed(BASE_SPEED, 0), BASE_SPEED);
});

test('each carried kitten reduces speed', () => {
  const one = computeCarrySpeed(BASE_SPEED, 1);
  const two = computeCarrySpeed(BASE_SPEED, 2);
  assert.ok(one < BASE_SPEED);
  assert.ok(two < one);
  assert.equal(BASE_SPEED - one, SPEED_PENALTY_PER_KITTEN);
});

test('speed never drops below the configured minimum factor', () => {
  const heavilyLoaded = computeCarrySpeed(BASE_SPEED, 10);
  assert.equal(heavilyLoaded, BASE_SPEED * MIN_SPEED_FACTOR);
});

console.log(`\n${passed} test(s) passed.`);
if (process.exitCode) {
  console.error('Some tests FAILED.');
} else {
  console.log('All tests passed.');
}

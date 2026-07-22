// Kitten pickup / carry / deliver logic, plus the two "find the kitten"
// cues: a fading paw-print scent trail (visual, short range) and a
// periodic meow pulse with an off-screen directional arrow (audio-style,
// works at any range).
import { rectsIntersect } from './collision.js';
import { playerRect } from './player.js';

export const MEOW_PERIOD = 2.5; // seconds between meows
export const MEOW_PULSE_DURATION = 1.0; // seconds a ripple is visible
export const TRAIL_VISIBLE_RADIUS = 260; // px from kitten within which paw prints show

export function kittenRect(k) {
  return { x: k.x, y: k.y, width: k.width, height: k.height };
}

/**
 * On the interact key's edge (justPressed), pick up every uncollected
 * kitten the player is currently standing on.
 * @returns {string[]} ids of kittens picked up this call
 */
export function tryPickupKittens(player, level, input) {
  if (!input.justPressed('e')) return [];
  const picked = [];
  const pRect = playerRect(player);
  for (const k of level.kittens) {
    if (!k.collected && rectsIntersect(pRect, kittenRect(k))) {
      k.collected = true;
      player.carrying.push(k.id);
      picked.push(k.id);
    }
  }
  return picked;
}

/**
 * On the interact key's edge, if the player is standing at the den and
 * carrying at least one kitten, deliver all carried kittens at once.
 * @returns {number} how many kittens were delivered by this call (0 if none)
 */
export function tryDeliverKittens(player, level, input) {
  if (!input.justPressed('e')) return 0;
  if (player.carrying.length === 0) return 0;
  const pRect = playerRect(player);
  if (!rectsIntersect(pRect, level.den)) return 0;

  const count = player.carrying.length;
  level.delivered += count;
  player.carrying = [];
  return count;
}

export function nearestUncollectedKitten(level, player) {
  let nearest = null;
  let nearestDist = Infinity;
  const px = player.x + player.width / 2;
  const py = player.y + player.height / 2;
  for (const k of level.kittens) {
    if (k.collected) continue;
    const kx = k.x + k.width / 2;
    const ky = k.y + k.height / 2;
    const dist = Math.hypot(kx - px, ky - py);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = k;
    }
  }
  return nearest;
}

/** Returns a 0..1 pulse strength for the meow ripple animation at time t (seconds). */
export function meowPulseStrength(elapsedSeconds) {
  const phase = elapsedSeconds % MEOW_PERIOD;
  if (phase > MEOW_PULSE_DURATION) return 0;
  return 1 - phase / MEOW_PULSE_DURATION;
}

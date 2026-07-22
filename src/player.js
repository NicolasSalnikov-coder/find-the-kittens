import { resolveAxisMovement, clamp } from './collision.js';

export const PLAYER_WIDTH = 32;
export const PLAYER_HEIGHT = 32;
export const BASE_SPEED = 220; // px/sec
export const SPEED_PENALTY_PER_KITTEN = 40; // px/sec lost per carried kitten
export const MIN_SPEED_FACTOR = 0.35; // never slower than this fraction of base speed
export const PENALTY_HAZARD_SPEED_FACTOR = 0.5; // extra slow while standing in a penalty hazard (e.g. puddle)
export const JUMP_DURATION = 0.5; // seconds a jump keeps jumpable-hazard immunity active
export const PICKUP_ANIM_DURATION = 0.4; // seconds the kneel-and-grab animation plays for

/**
 * Pure function: effective movement speed given how many kittens are being
 * carried right now. Exported separately from the update loop so it can be
 * unit tested without any canvas/DOM state.
 */
export function computeCarrySpeed(baseSpeed, carryingCount) {
  const minSpeed = baseSpeed * MIN_SPEED_FACTOR;
  const speed = baseSpeed - carryingCount * SPEED_PENALTY_PER_KITTEN;
  return Math.max(speed, minSpeed);
}

export function createPlayer(startX, startY) {
  return {
    x: startX,
    y: startY,
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    carrying: [], // array of kitten ids currently being carried
    isJumping: false,
    jumpTimer: 0,
    facing: 'down',
    pickupAnim: 0, // counts down from PICKUP_ANIM_DURATION after a pickup; drives the kneel pose
  };
}

export function playerRect(player) {
  return { x: player.x, y: player.y, width: player.width, height: player.height };
}

/**
 * Advance the player one frame: read input, move (with wall sliding against
 * solids), clamp to world bounds, and tick the jump timer.
 */
export function updatePlayer(player, input, dt, level, inPenaltyHazard) {
  let vx = 0;
  let vy = 0;
  if (input.isDown('w') || input.isDown('arrowup')) vy -= 1;
  if (input.isDown('s') || input.isDown('arrowdown')) vy += 1;
  if (input.isDown('a') || input.isDown('arrowleft')) vx -= 1;
  if (input.isDown('d') || input.isDown('arrowright')) vx += 1;

  if (vx !== 0 && vy !== 0) {
    // normalize diagonal movement so it isn't faster than cardinal movement
    const inv = Math.SQRT1_2;
    vx *= inv;
    vy *= inv;
  }

  if (vx > 0) player.facing = 'right';
  else if (vx < 0) player.facing = 'left';
  else if (vy > 0) player.facing = 'down';
  else if (vy < 0) player.facing = 'up';

  let speed = computeCarrySpeed(BASE_SPEED, player.carrying.length);
  if (inPenaltyHazard) speed *= PENALTY_HAZARD_SPEED_FACTOR;

  const dx = vx * speed * dt;
  const dy = vy * speed * dt;

  const resolved = resolveAxisMovement(playerRect(player), dx, dy, level.solids);
  player.x = clamp(resolved.x, 0, level.worldWidth - player.width);
  player.y = clamp(resolved.y, 0, level.worldHeight - player.height);

  if (input.justPressed('space') && !player.isJumping) {
    player.isJumping = true;
    player.jumpTimer = JUMP_DURATION;
  }

  if (player.isJumping) {
    player.jumpTimer -= dt;
    if (player.jumpTimer <= 0) {
      player.isJumping = false;
      player.jumpTimer = 0;
    }
  }

  if (player.pickupAnim > 0) {
    player.pickupAnim = Math.max(0, player.pickupAnim - dt);
  }
}

import { resolveAxisMovement, clamp } from './collision.js';

// Collision hitbox — kept smaller than the on-screen sprite (see
// PLAYER_VISUAL_SIZE in render.js) so hit detection feels more forgiving
// than the character's visual footprint would suggest.
export const PLAYER_WIDTH = 22;
export const PLAYER_HEIGHT = 22;
export const BASE_SPEED = 220; // px/sec
export const SPEED_PENALTY_PER_KITTEN = 30; // px/sec lost per carried kitten
export const MIN_SPEED_FACTOR = 0.35; // never slower than this fraction of base speed
export const PENALTY_HAZARD_SPEED_FACTOR = 0.5; // extra slow while standing in a penalty hazard (e.g. puddle)
export const JUMP_DURATION = 0.8; // seconds a jump keeps jumpable-hazard immunity active
export const PICKUP_ANIM_DURATION = 0.4; // seconds the kneel-and-grab animation plays for
export const WALK_STRIDE = 0.12; // walk-cycle radians advanced per pixel actually traveled
export const WALK_BLEND_RATE = 8; // how fast the walk-pose blend ramps in/out (per second)
export const SPRINT_SPEED_MULTIPLIER = 1.6; // speed multiplier while sprinting
export const SPRINT_DURATION = 5; // seconds of full stamina drained by holding Shift continuously
export const SPRINT_RECHARGE_DELAY = 2; // seconds after releasing/running out before it starts refilling
export const SPRINT_RECHARGE_DURATION = 5; // seconds to refill from empty back to full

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
    walkCycle: 0, // radians; advances with distance traveled, drives the leg/arm swing
    walkAmount: 0, // 0..1 blend, ramps up while actually moving and back down when stopped/blocked
    sprintMeter: 1, // 0..1 stamina; drains while sprinting, refills after the cooldown delay
    sprintCooldown: 0, // seconds left before stamina starts refilling
    isSprinting: false,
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

  // Sprint (Shift): stamina drains over SPRINT_DURATION seconds of
  // continuous hold; once released or fully drained, it waits
  // SPRINT_RECHARGE_DELAY seconds before refilling over
  // SPRINT_RECHARGE_DURATION seconds. Held-but-empty doesn't sprint (no
  // speed boost) but also doesn't block the recharge from starting.
  const isSprinting = input.isDown('shift') && player.sprintMeter > 0;
  if (isSprinting) {
    player.sprintMeter = Math.max(0, player.sprintMeter - dt / SPRINT_DURATION);
    player.sprintCooldown = SPRINT_RECHARGE_DELAY;
  } else if (player.sprintCooldown > 0) {
    player.sprintCooldown = Math.max(0, player.sprintCooldown - dt);
  } else if (player.sprintMeter < 1) {
    player.sprintMeter = Math.min(1, player.sprintMeter + dt / SPRINT_RECHARGE_DURATION);
  }
  player.isSprinting = isSprinting;

  let speed = computeCarrySpeed(BASE_SPEED, player.carrying.length);
  if (isSprinting) speed *= SPRINT_SPEED_MULTIPLIER;
  if (inPenaltyHazard) speed *= PENALTY_HAZARD_SPEED_FACTOR;

  const dx = vx * speed * dt;
  const dy = vy * speed * dt;

  const prevX = player.x;
  const prevY = player.y;
  const resolved = resolveAxisMovement(playerRect(player), dx, dy, level.solids);
  player.x = clamp(resolved.x, 0, level.worldWidth - player.width);
  player.y = clamp(resolved.y, 0, level.worldHeight - player.height);

  // Walk animation is driven by actual distance traveled (not held input),
  // so it naturally matches the current speed (including the carry-speed
  // penalty) and stops if the player is blocked by a wall.
  const movedDist = Math.hypot(player.x - prevX, player.y - prevY);
  if (movedDist > 0.01) {
    player.walkCycle += movedDist * WALK_STRIDE;
    player.walkAmount = Math.min(1, player.walkAmount + dt * WALK_BLEND_RATE);
  } else {
    player.walkAmount = Math.max(0, player.walkAmount - dt * WALK_BLEND_RATE);
  }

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

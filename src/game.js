import { rectsIntersect } from './collision.js';
import { createPlayer, playerRect, updatePlayer, PICKUP_ANIM_DURATION } from './player.js';
import { createLevel, updateHazards, hazardRect, PLAYER_START } from './level.js';
import { createCamera, updateCamera } from './camera.js';
import { tryPickupKittens, tryDeliverKittens } from './kittens.js';

export function createGame(canvasWidth, canvasHeight) {
  const game = {
    level: createLevel(),
    player: createPlayer(PLAYER_START.x, PLAYER_START.y),
    camera: createCamera(canvasWidth, canvasHeight),
    state: 'playing', // 'playing' | 'dead' | 'win'
    elapsed: 0,
    deathCause: null,
    lastPickup: [],
  };
  updateCamera(game.camera, game.player, game.level.worldWidth);
  return game;
}

export function resetGame(game) {
  game.level = createLevel();
  game.player = createPlayer(PLAYER_START.x, PLAYER_START.y);
  game.state = 'playing';
  game.elapsed = 0;
  game.deathCause = null;
  game.lastPickup = [];
  updateCamera(game.camera, game.player, game.level.worldWidth);
}

export function updateGame(game, input, dt) {
  if (game.state !== 'playing') {
    if (input.justPressed('r')) {
      resetGame(game);
    }
    input.endFrame();
    return;
  }

  game.elapsed += dt;

  const { level, player } = game;

  const beforeRect = playerRect(player);
  const inPenaltyHazard = level.hazards.some(
    (h) => h.penalty && rectsIntersect(beforeRect, hazardRect(h))
  );

  updateHazards(level, dt);
  updatePlayer(player, input, dt, level, inPenaltyHazard);

  const afterRect = playerRect(player);
  for (const h of level.hazards) {
    if (!h.lethal) continue;
    const immune = player.isJumping && h.jumpable;
    if (!immune && rectsIntersect(afterRect, hazardRect(h))) {
      game.state = 'dead';
      game.deathCause = h.label ?? h.id;
      break;
    }
  }

  if (game.state === 'playing') {
    game.lastPickup = tryPickupKittens(player, level, input);
    if (game.lastPickup.length > 0) {
      player.pickupAnim = PICKUP_ANIM_DURATION;
    }
    tryDeliverKittens(player, level, input);
    if (level.delivered >= level.totalKittens) {
      game.state = 'win';
    }
  }

  updateCamera(game.camera, player, level.worldWidth);
  input.endFrame();
}

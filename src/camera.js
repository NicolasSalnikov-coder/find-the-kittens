// Horizontal side-scrolling camera. World height equals canvas height, so
// the camera only ever needs to track the player's x position.
import { clamp } from './collision.js';

export function createCamera(canvasWidth, canvasHeight) {
  return { x: 0, y: 0, width: canvasWidth, height: canvasHeight };
}

export function updateCamera(camera, player, worldWidth) {
  const target = player.x + player.width / 2 - camera.width / 2;
  camera.x = clamp(target, 0, Math.max(0, worldWidth - camera.width));
}

export function worldToScreen(camera, x, y) {
  return { x: x - camera.x, y: y - camera.y };
}

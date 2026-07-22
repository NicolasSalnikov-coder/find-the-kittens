import { createInput } from './input.js';
import { createGame, updateGame } from './game.js';
import { draw } from './render.js';
import { createHudRefs, updateHud } from './hud.js';

const CANVAS_WIDTH = 960;
const CANVAS_HEIGHT = 540;
const MAX_DT = 1 / 20; // clamp so a stalled/backgrounded tab can't cause a huge simulation jump

const canvas = document.getElementById('game');
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

const ctx = canvas.getContext('2d');

const input = createInput();
const game = createGame(CANVAS_WIDTH, CANVAS_HEIGHT);
const hud = createHudRefs();

let lastTime = performance.now();

function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, MAX_DT);
  lastTime = now;

  updateGame(game, input, dt);
  draw(ctx, game);
  updateHud(hud, game);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

import { createInput } from './input.js';
import { createGame, updateGame, resetGame } from './game.js';
import { draw } from './render.js';
import { createHudRefs, updateHud } from './hud.js';
import { createMusic } from './music.js';
import { zoneAt } from './level.js';

// The game's logical/camera size never changes — all gameplay, collision,
// and HUD math is written in this fixed 960x540 coordinate space. Only the
// on-screen *presentation* of the canvas scales to fill the browser
// window, via resizeCanvas() below, so nothing about how the world is
// simulated depends on the actual screen size.
const CANVAS_WIDTH = 960;
const CANVAS_HEIGHT = 540;
const MAX_DT = 1 / 20; // clamp so a stalled/backgrounded tab can't cause a huge simulation jump

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

/**
 * Fills the browser window with the canvas, letterboxed to preserve the
 * game's 960:540 aspect ratio (so the world is never cropped or
 * distorted), and renders at devicePixelRatio-scaled resolution so it
 * stays crisp on high-DPI screens. Safe to call repeatedly (e.g. on
 * window resize) since it resets the transform each time instead of
 * compounding it.
 */
function resizeCanvas() {
  const aspect = CANVAS_WIDTH / CANVAS_HEIGHT;
  let displayWidth = window.innerWidth;
  let displayHeight = displayWidth / aspect;
  if (displayHeight > window.innerHeight) {
    displayHeight = window.innerHeight;
    displayWidth = displayHeight * aspect;
  }

  canvas.style.width = `${displayWidth}px`;
  canvas.style.height = `${displayHeight}px`;

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(displayWidth * dpr);
  canvas.height = Math.round(displayHeight * dpr);

  const scale = canvas.width / CANVAS_WIDTH;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}

window.addEventListener('resize', resizeCanvas);
resizeCanvas();

const fullscreenBtn = document.getElementById('fullscreen-btn');
fullscreenBtn.addEventListener('click', () => {
  if (document.fullscreenElement) {
    document.exitFullscreen();
  } else {
    document.getElementById('screen').requestFullscreen().catch(() => {
      // Fullscreen can be denied (e.g. no user-gesture context, or the
      // browser/OS blocks it); the game already fills the window via
      // resizeCanvas() either way, so there's nothing else to do here.
    });
  }
});
document.addEventListener('fullscreenchange', () => {
  fullscreenBtn.textContent = document.fullscreenElement ? 'Exit Fullscreen' : 'Fullscreen';
  resizeCanvas();
});

const input = createInput();
const game = createGame(CANVAS_WIDTH, CANVAS_HEIGHT);
const hud = createHudRefs();

let lastTime;

function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, MAX_DT);
  lastTime = now;

  updateGame(game, input, dt);
  draw(ctx, game);
  updateHud(hud, game);
  music.setZone(zoneAt(game.player.x).name);

  requestAnimationFrame(frame);
}

// The game loop doesn't start until the player dismisses the splash
// screen, so nothing is simulating (and no input is being consumed as
// gameplay) while it's up.
const splash = document.getElementById('splash');
const startBtn = document.getElementById('start-btn');

// Ambient background music (see music.js) — procedurally generated via the
// Web Audio API, no audio files involved. Browsers block audio until a
// user gesture, so it only starts here, from the same click/Enter that
// dismisses the splash screen.
const music = createMusic();

function startGame() {
  if (splash.classList.contains('hidden')) return;
  splash.classList.add('hidden');
  music.start();
  lastTime = performance.now();
  requestAnimationFrame(frame);
}

startBtn.addEventListener('click', startGame);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !splash.classList.contains('hidden')) {
    e.preventDefault();
    startGame();
  }
});

const musicBtn = document.getElementById('music-btn');
musicBtn.addEventListener('click', () => {
  const muted = music.toggleMute();
  musicBtn.textContent = muted ? 'Unmute Music' : 'Mute Music';
});

// Same idea as the splash's Start button: a clickable Restart alongside
// the existing `R` key, on both the death and win overlays.
document.getElementById('restart-btn').addEventListener('click', () => {
  if (game.state === 'playing') return;
  resetGame(game);
});

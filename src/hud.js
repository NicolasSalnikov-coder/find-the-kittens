// HUD and win/death overlay, rendered as normal DOM text on top of the
// game canvas rather than drawn onto it.
import { zoneAt } from './level.js';

export function createHudRefs() {
  return {
    zone: document.getElementById('hud-zone'),
    kittens: document.getElementById('hud-kittens'),
    carrying: document.getElementById('hud-carrying'),
    sprintFill: document.getElementById('hud-sprint-fill'),
    overlay: document.getElementById('overlay'),
    overlayTitle: document.getElementById('overlay-title'),
    overlaySubtitle: document.getElementById('overlay-subtitle'),
  };
}

export function updateHud(refs, game) {
  const zone = zoneAt(game.player.x);
  refs.zone.textContent = `Zone: ${zone.name}`;
  refs.kittens.textContent = `Kittens: ${game.level.delivered}/${game.level.totalKittens}`;
  refs.carrying.textContent = `Carrying: ${game.player.carrying.length}`;
  refs.sprintFill.style.width = `${Math.round(game.player.sprintMeter * 100)}%`;
  refs.sprintFill.classList.toggle('depleted', game.player.sprintMeter <= 0);

  if (game.state === 'dead') {
    refs.overlay.classList.remove('hidden');
    refs.overlayTitle.textContent = 'The kittens are still lost...';
    refs.overlaySubtitle.textContent = `Caught by ${game.deathCause}.`;
  } else if (game.state === 'win') {
    refs.overlay.classList.remove('hidden');
    refs.overlayTitle.textContent = 'All kittens are safe!';
    refs.overlaySubtitle.textContent = 'The mother cat is healing.';
  } else {
    refs.overlay.classList.add('hidden');
  }
}

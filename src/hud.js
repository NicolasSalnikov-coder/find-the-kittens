// HUD and win/death overlay, rendered as normal DOM text on top of the
// game canvas rather than drawn onto it.
import { zoneAt } from './level.js';

export function createHudRefs() {
  return {
    zone: document.getElementById('hud-zone'),
    kittens: document.getElementById('hud-kittens'),
    carrying: document.getElementById('hud-carrying'),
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

  if (game.state === 'dead') {
    refs.overlay.classList.remove('hidden');
    refs.overlayTitle.textContent = 'The kittens are still lost...';
    refs.overlaySubtitle.textContent = `Caught by the ${game.deathCause}. Press R to restart.`;
  } else if (game.state === 'win') {
    refs.overlay.classList.remove('hidden');
    refs.overlayTitle.textContent = 'All kittens are safe!';
    refs.overlaySubtitle.textContent = 'The mother cat is healing. Press R to play again.';
  } else {
    refs.overlay.classList.add('hidden');
  }
}

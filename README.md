# Find the Kittens

The mother cat is injured. Her three kittens went looking for food to help
her get better and got lost. You play the kittens' rescuer: track them down
across a meadow, a dark tunnel, and a flooded bridge, then carry them home to
their mother.

## How to run it

No dependencies to install — this is a zero-build project, but ES module
imports need to be served over `http://`, not opened directly as a `file://`
path (browsers block module imports over `file://`).

```
npm install   # no-op, there are no dependencies — included for convenience
npm run dev
```

Then open the printed URL (default: `http://localhost:5173`).

If you'd rather not use npm at all, `node server.js` does the same thing.
Any other static file server (e.g. `npx serve .`, `python -m http.server`)
also works, since the whole game is plain static files.

The canvas automatically scales to fill the browser window (letterboxed to
keep its aspect ratio, so nothing is ever cropped or stretched), and the
**Fullscreen** button in the top-right of the HUD toggles true OS-level
fullscreen.

The soundtrack (procedurally generated with the Web Audio API — no audio
files) starts when you click **Start** and crossfades between three themes
based on where you are: a happy, wandering theme (bright major-key drone +
sparse melody) in the Meadow and, since it's a hopeful "made it home"
moment, the Home Den too; a wandering, *mysterious* theme (the same idea,
but a darker, harmonically-unresolved drone in a minor key) in the Tunnel;
and a fast-paced, bright-but-dissonant "happy/scary" theme in the Flooded
Bridge. Turn it off with the **Mute Music** button in the HUD.

## Controls

| Key | Action |
|---|---|
| `W` / `A` / `S` / `D` or Arrow keys | Move |
| `E` | Pick up a kitten you're standing next to; deliver all carried kittens when standing at the mother's den |
| `Space` | Jump — briefly lets you leap over the dogs, rats, and lunging alligators |
| `Shift` | Sprint — up to 5 seconds of extra speed; empties on continuous use, then waits 2 seconds before refilling (see the meter in the HUD) |
| `R` | Restart (shown after you die or win) |

## How to play

1. Follow the **paw-print scent trail** near each kitten — the dots fade in
   the closer you get.
2. When a kitten is out of sight, listen for the **meow**: a pulsing ring
   animation, plus a directional arrow at the edge of the screen pointing
   toward the nearest kitten still to be found.
3. Press `E` next to a kitten to pick it up. Each kitten you're carrying
   slows you down a bit more.
4. Get all three kittens to the den at the far end and press `E` to deliver
   them and win.
5. Touching a lethal hazard (a dog, the rats, the flood water, or an
   alligator without jumping) restarts the whole run — kittens you were
   carrying are lost and have to be found again. Dogs, rats, and alligators
   are all jumpable with `Space`; the flood water isn't.

## World layout

The world is one long horizontal map, in order. Each kitten's exact hiding
spot is randomized within its zone on every run/restart, so it's never in
the same place twice.

1. **Meadow** — open grass with trees to walk around and two patrolling
   dogs at different heights (lethal on contact, jumpable). First kitten
   hides somewhere in here.
2. **Tunnel** — a wide, dark corridor with debris to squeeze past, two fast
   packs of patrolling rats (lethal, jumpable), and a puddle (non-lethal,
   but slows you while you're standing in it). Second kitten is here.
3. **Flooded Bridge** — a walkway with room to maneuver, lethal water on
   both sides, and two lunging alligators patrolling it from opposite ends
   (lethal, but jumpable with `Space`). Third kitten is here.
4. **Home Den** — a city alley (lit skyline, streetlamps, trash cans) where
   the mother cat shelters in an open cardboard box. Reach it carrying all
   three kittens and press `E` to win.

## Project structure

```
index.html          canvas element + entry point script tag
server.js            zero-dependency static file server (Node core only)
package.json          npm scripts: dev, test
src/
  collision.js        pure AABB collision helpers (rectsIntersect, resolveAxisMovement) — no DOM, unit-testable
  input.js              keyboard state: held keys + edge-triggered "just pressed" keys
  player.js              player creation, movement + wall-sliding collision, carry-speed penalty (pure & testable)
  camera.js               horizontal side-scroll camera that follows the player
  level.js                  world/zone/obstacle/hazard/kitten/den data, hazard patrol updates, level reset
  kittens.js                 pickup/deliver logic, scent-trail + meow-cue helpers
  game.js                     state machine (playing/dead/win), per-frame update, reset
  render.js                    all canvas drawing (backgrounds, obstacles, hazards, cats, den)
  hud.js                        DOM HUD + win/death overlay text, updated from game state each frame
  music.js                        procedural ambient soundtrack via the Web Audio API — no audio files
  main.js                          canvas bootstrap, resize/fullscreen handling, splash gate, requestAnimationFrame loop
tests/
  collision.test.js            plain Node `assert` tests for collision + speed-penalty logic
```

`collision.js` and the pure parts of `player.js` have no dependency on the
DOM or canvas, so they can be — and are — unit tested directly under Node.

## Tests

```
npm test
```

Runs `tests/collision.test.js`: rectangle-intersection cases (overlap,
disjoint, edge-touching, containment, negative coordinates), wall-sliding
collision resolution, and the per-kitten speed-penalty calculation.

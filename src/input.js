// Keyboard input: tracks which keys are currently held, plus an
// edge-triggered "just pressed this frame" set for actions like interact,
// jump, and restart that must fire once per key-down rather than repeat
// while held.

export function createInput() {
  const down = new Set();
  const justPressedThisFrame = new Set();

  function normalize(key) {
    return key.length === 1 ? key.toLowerCase() : key.toLowerCase();
  }

  function onKeyDown(e) {
    const key = normalize(e.key === ' ' ? 'space' : e.key);
    if (!down.has(key)) {
      justPressedThisFrame.add(key);
    }
    down.add(key);
    // prevent the page from scrolling on space/arrow keys
    if (['space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      e.preventDefault();
    }
  }

  function onKeyUp(e) {
    const key = normalize(e.key === ' ' ? 'space' : e.key);
    down.delete(key);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  return {
    isDown(key) {
      return down.has(key);
    },
    justPressed(key) {
      return justPressedThisFrame.has(key);
    },
    /** Call once per frame, after game logic has read this frame's input. */
    endFrame() {
      justPressedThisFrame.clear();
    },
  };
}

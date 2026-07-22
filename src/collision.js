// Pure geometry helpers. No DOM/canvas references, so this module can be
// imported directly by Node for unit testing (see tests/collision.test.js).

/**
 * Axis-aligned bounding box.
 * @typedef {{x:number,y:number,width:number,height:number}} Rect
 */

/**
 * True if two rects overlap. Edges that merely touch (a.x === b.x + b.width,
 * etc.) do NOT count as intersecting — this matches how the game treats a
 * player sliding flush against a wall as "not colliding".
 * @param {Rect} a
 * @param {Rect} b
 * @returns {boolean}
 */
export function rectsIntersect(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/**
 * Clamp a value between min and max.
 */
export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Resolve a moving rect against a list of static solid rects, one axis at a
 * time, so the mover slides along a wall instead of sticking on contact.
 * Mutates nothing; returns the corrected {x, y}.
 * @param {Rect} mover current rect (before this frame's movement)
 * @param {number} dx horizontal displacement to apply this frame
 * @param {number} dy vertical displacement to apply this frame
 * @param {Rect[]} solids
 */
export function resolveAxisMovement(mover, dx, dy, solids) {
  let { x, y, width, height } = mover;

  x += dx;
  for (const s of solids) {
    if (rectsIntersect({ x, y, width, height }, s)) {
      if (dx > 0) x = s.x - width;
      else if (dx < 0) x = s.x + s.width;
    }
  }

  y += dy;
  for (const s of solids) {
    if (rectsIntersect({ x, y, width, height }, s)) {
      if (dy > 0) y = s.y - height;
      else if (dy < 0) y = s.y + s.height;
    }
  }

  return { x, y };
}

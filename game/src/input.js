// EMBER GP — input.js
// Keyboard and mouse, in one place. The game reads this, never the DOM
// directly, so the same input drives real play, the menu and the screenshots.

export function makeInput(canvas) {
  const keys = new Set();
  const input = {
    keys,
    mouseX: 0,
    mouseY: 0,
    clicked: false, // set on mousedown, consumed by the menu once per frame
    clickX: 0,
    clickY: 0,
    // Keyboard state, read every frame by the race.
    get up() { return keys.has('ArrowUp') || keys.has('KeyW'); },
    get down() { return keys.has('ArrowDown') || keys.has('KeyS'); },
    get left() { return keys.has('ArrowLeft') || keys.has('KeyA'); },
    get right() { return keys.has('ArrowRight') || keys.has('KeyD'); },
    get handbrake() { return keys.has('Space'); },
    /** Racing input for stepCar: throttle, brake, steer, handbrake. */
    raceInput() {
      return {
        throttle: this.up ? 1 : 0,
        brake: this.down ? 1 : 0,
        steer: (this.left ? -1 : 0) + (this.right ? 1 : 0),
        handbrake: this.handbrake,
      };
    },
    consumeClick() {
      if (!this.clicked) return null;
      this.clicked = false;
      return { x: this.clickX, y: this.clickY };
    },
  };

  const onKeyDown = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
  };
  const onKeyUp = (e) => keys.delete(e.code);
  const onMouseMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - rect.left) * (canvas.width / rect.width);
    input.mouseY = (e.clientY - rect.top) * (canvas.height / rect.height);
  };
  const onMouseDown = (e) => {
    onMouseMove(e);
    input.clicked = true;
    input.clickX = input.mouseX;
    input.clickY = input.mouseY;
  };
  const onBlur = () => keys.clear();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  return input;
}

/** True when the point (x, y) is inside rect {x, y, w, h}. */
export function insideRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

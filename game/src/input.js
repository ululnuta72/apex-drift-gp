// Keyboard and mouse input. Keys drive the car directly; holding the mouse
// on the left or right half of the screen steers that way and accelerates,
// so the game is playable with either device alone.

export function createInput(canvas) {
  const control = { left: false, right: false, up: false, down: false, nitro: false };
  const keys = new Set();
  const mouse = { down: false, x: 0 };
  const pressHandlers = [];
  const clickHandlers = [];

  function applyKeys() {
    control.left = keys.has('ArrowLeft') || keys.has('KeyA');
    control.right = keys.has('ArrowRight') || keys.has('KeyD');
    control.up = keys.has('ArrowUp') || keys.has('KeyW');
    control.down = keys.has('ArrowDown') || keys.has('KeyS');
    control.nitro = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
    if (mouse.down) {
      control.up = true;
      if (mouse.x < 0.42) control.left = true;
      if (mouse.x > 0.58) control.right = true;
    }
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
    if (!keys.has(event.code)) {
      for (const handler of pressHandlers) handler(event.code);
    }
    keys.add(event.code);
    applyKeys();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    applyKeys();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    mouse.down = false;
    applyKeys();
  });

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
  }

  canvas.addEventListener('pointerdown', (event) => {
    const pos = pointerPosition(event);
    mouse.down = true;
    mouse.x = pos.x;
    applyKeys();
    for (const handler of clickHandlers) handler(pos);
  });
  canvas.addEventListener('pointermove', (event) => {
    mouse.x = pointerPosition(event).x;
    applyKeys();
  });
  window.addEventListener('pointerup', () => {
    mouse.down = false;
    applyKeys();
  });

  return {
    control,
    onPress(handler) { pressHandlers.push(handler); },
    onClick(handler) { clickHandlers.push(handler); },
  };
}

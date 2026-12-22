// Emberlantern Grand Prix: keyboard and mouse input.
// WASD/arrows drive, SHIFT or SPACE drifts, E or a click fires the item.
export class Input {
  constructor(canvas, onAction) {
    this.keys = new Set();
    this.onAction = onAction;
    this.mouse = { x: 0, y: 0, clicked: false };
    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      if (!event.repeat) this.onAction(key);
      this.keys.add(key);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.key.toLowerCase()));
    canvas.addEventListener('pointermove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('pointerdown', () => {
      this.mouse.clicked = true;
      this.onAction('click');
    });
  }

  read() {
    const k = this.keys;
    const left = k.has('a') || k.has('arrowleft');
    const right = k.has('d') || k.has('arrowright');
    return {
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      throttle: k.has('w') || k.has('arrowup'),
      brake: k.has('s') || k.has('arrowdown'),
      drift: k.has('shift') || k.has(' '),
    };
  }
}

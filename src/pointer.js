// A cursor that follows the index fingertip. Holding it still over a button presses that button.

const DWELL_MS = 900;
// Only the middle of the camera image maps to the screen, so the edges are reachable without
// moving the hand out of view.
const MARGIN = 0.15;

const clamp01 = v => Math.min(1, Math.max(0, v));

// Image landmark (unmirrored, normalized) -> page coordinates, mirrored like the preview.
export function toScreen(p) {
  return {
    x: clamp01((1 - p.x - MARGIN) / (1 - 2 * MARGIN)) * window.innerWidth,
    y: clamp01((p.y - MARGIN) / (1 - 2 * MARGIN)) * window.innerHeight,
  };
}

export class FingerPointer {
  target = null;
  since = 0;
  fired = false;

  constructor(element) {
    this.el = element;
  }

  // tip: index fingertip landmark or null. active: the hand is in the pointing pose.
  // Returns the button that was pressed this frame, if any.
  update(now, tip, active) {
    if (!tip) {
      this.el.style.display = 'none';
      this.setTarget(null, now);
      return null;
    }
    const { x, y } = toScreen(tip);
    this.el.style.display = 'block';
    this.el.style.transform = `translate(${x}px, ${y}px)`;
    this.el.classList.toggle('idle', !active);

    const hit = active ? document.elementFromPoint(x, y)?.closest('button:not(:disabled)') : null;
    if (hit !== this.target) this.setTarget(hit, now);

    let progress = 0;
    let pressed = null;
    if (this.target && !this.fired) {
      progress = Math.min(1, (now - this.since) / DWELL_MS);
      if (progress >= 1) {
        this.target.click();
        this.fired = true;
        pressed = this.target;
      }
    }
    this.el.style.setProperty('--p', progress);
    return pressed;
  }

  setTarget(target, now) {
    this.target?.classList.remove('dwell-target');
    this.target = target;
    this.since = now;
    // A button is pressed once per hover; move off and back to press again.
    this.fired = false;
    target?.classList.add('dwell-target');
  }
}

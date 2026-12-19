// One-hand gestures other than the pinch: open-palm swipe left/right, a held fist, and pointing.

// [PIP, TIP] for index, middle, ring, pinky.
const FINGERS = [[6, 8], [10, 12], [14, 16], [18, 20]];
const PALM_CENTER = 9;

const SWIPE_WINDOW_MS = 450;
const SWIPE_DISTANCE = 0.24; // fraction of the preview width
const SWIPE_COOLDOWN_MS = 1200;
// Letting go of a pinch moves the hand too; that must not count as a swipe.
const AFTER_PINCH_QUIET_MS = 700;
const FIST_HOLD_MS = 700;

function distFromWrist(world, i) {
  const w = world[0];
  const p = world[i];
  return Math.hypot(p.x - w.x, p.y - w.y, p.z - w.z);
}

// A finger is extended when its tip is clearly farther from the wrist than its middle joint.
function fingerStates(world) {
  return FINGERS.map(([pip, tip]) => {
    const ratio = distFromWrist(world, tip) / distFromWrist(world, pip);
    if (ratio > 1.1) return 'extended';
    if (ratio < 0.95) return 'curled';
    return 'between';
  });
}

// A swipe does not need a perfectly flat hand: three straight fingers are enough, which
// is what a relaxed hand does while it moves fast.
function swipeReady(world, pinched) {
  return !pinched && fingerStates(world).filter(s => s === 'extended').length >= 3;
}

export function handPose(world, pinched) {
  if (pinched) return 'pinch';
  const states = fingerStates(world);
  if (states.every(s => s === 'extended')) return 'open';
  if (states.every(s => s === 'curled')) return 'fist';
  if (states[0] === 'extended' && states.slice(1).every(s => s === 'curled')) return 'point';
  return 'other';
}

export class GestureDetector {
  history = [];
  cooldownUntil = 0;
  fistSince = null;
  fistFired = false;
  lastPinchAt = -Infinity;

  // Returns { pose, event } where event is 'swipe-left', 'swipe-right', 'reset' or null.
  update(now, landmarks, world, pinched) {
    const pose = handPose(world, pinched);
    let event = null;
    if (pinched) this.lastPinchAt = now;

    // Mirrored x, so "right" means right in the preview the user is looking at.
    this.history.push({ t: now, x: 1 - landmarks[PALM_CENTER].x, y: landmarks[PALM_CENTER].y, open: swipeReady(world, pinched) });
    while (this.history.length && this.history[0].t < now - SWIPE_WINDOW_MS) this.history.shift();

    if (now >= this.cooldownUntil && now - this.lastPinchAt > AFTER_PINCH_QUIET_MS && swipeReady(world, pinched) && this.history.length >= 4) {
      const first = this.history[0];
      const last = this.history[this.history.length - 1];
      const dx = last.x - first.x;
      const dy = last.y - first.y;
      const openShare = this.history.filter(h => h.open).length / this.history.length;
      if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dy) < Math.abs(dx) * 0.7 && openShare >= 0.7) {
        event = dx > 0 ? 'swipe-right' : 'swipe-left';
        this.history = [];
        this.cooldownUntil = now + SWIPE_COOLDOWN_MS;
      }
    }

    if (pose === 'fist') {
      this.fistSince ??= now;
      if (!this.fistFired && now - this.fistSince >= FIST_HOLD_MS) {
        event = 'reset';
        this.fistFired = true;
      }
    } else {
      this.fistSince = null;
      this.fistFired = false;
    }

    return { pose, event };
  }

  clear() {
    this.history = [];
    this.fistSince = null;
    this.fistFired = false;
  }
}

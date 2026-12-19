import * as THREE from 'three';

const WRIST = 0;
const THUMB_TIP = 4;
const INDEX_MCP = 5;
const INDEX_TIP = 8;
const MIDDLE_MCP = 9;
const PINKY_MCP = 17;

// MediaPipe world landmarks use image axes: x right, y down, z away from the camera.
// three.js view axes are x right, y up, z toward the viewer. Negating x as well mirrors the
// hand the same way the preview is mirrored, so the molecule turns the way the on-screen hand turns.
function toMirroredView(p) {
  return new THREE.Vector3(-p.x, -p.y, -p.z);
}

// Thumb-index distance normalized by palm length (wrist to middle MCP), so it does not depend on
// hand size or distance from the camera.
export function pinchRatio(world) {
  const tipGap = toMirroredView(world[THUMB_TIP]).distanceTo(toMirroredView(world[INDEX_TIP]));
  const palm = toMirroredView(world[WRIST]).distanceTo(toMirroredView(world[MIDDLE_MCP]));
  return palm > 1e-6 ? tipGap / palm : Infinity;
}

// Orientation of the palm in view space, or null if the three points are nearly collinear.
export function palmQuaternion(world) {
  const wrist = toMirroredView(world[WRIST]);
  const u = toMirroredView(world[INDEX_MCP]).sub(wrist);
  const v = toMirroredView(world[PINKY_MCP]).sub(wrist);
  const normal = new THREE.Vector3().crossVectors(u, v);
  if (normal.lengthSq() < 1e-10) return null;
  normal.normalize();
  // u + v points from the wrist toward the knuckles and is already perpendicular to the normal.
  const x = u.clone().add(v).normalize();
  const y = new THREE.Vector3().crossVectors(normal, x);
  const basis = new THREE.Matrix4().makeBasis(x, y, normal);
  return new THREE.Quaternion().setFromRotationMatrix(basis);
}

// Apparent hand size in the image divided by its true size, i.e. proportional to 1 / distance.
// Both lengths are projected onto the image plane, so tilting the palm changes neither ratio much.
// Returns null when the palm points at the camera and the projected length is too short to trust.
export function handScale(landmarks, world, aspect) {
  const img = Math.hypot((landmarks[WRIST].x - landmarks[MIDDLE_MCP].x) * aspect,
    landmarks[WRIST].y - landmarks[MIDDLE_MCP].y);
  const real = Math.hypot(world[WRIST].x - world[MIDDLE_MCP].x, world[WRIST].y - world[MIDDLE_MCP].y);
  return real > 0.03 ? img / real : null;
}

export class PinchDetector {
  constructor(closeThreshold, releaseThreshold) {
    this.closeThreshold = closeThreshold;
    this.releaseThreshold = releaseThreshold;
    this.pinched = false;
  }

  update(ratio) {
    if (this.pinched && ratio > this.releaseThreshold) this.pinched = false;
    else if (!this.pinched && ratio < this.closeThreshold) this.pinched = true;
    return this.pinched;
  }

  reset() {
    this.pinched = false;
  }
}

// Exponential slerp toward each new sample. tau is the time constant in seconds; 0 disables smoothing.
export class QuaternionSmoother {
  constructor(tau) {
    this.tau = tau;
    this.value = null;
  }

  update(sample, dt) {
    if (!this.value) {
      this.value = sample.clone();
    } else {
      const alpha = this.tau > 0 ? 1 - Math.exp(-dt / this.tau) : 1;
      this.value.slerp(sample, alpha);
    }
    return this.value;
  }

  reset() {
    this.value = null;
  }
}

// A wrist cannot turn far, so the molecule turns this much more than the hand does.
// Above about 1.6 a 115 degree wrist turn would wrap past half a turn and flip direction.
const ROTATION_GAIN = 1.5;

// Rotation q turned by `gain` times as far around the same axis.
function amplify(q, gain) {
  const sign = q.w < 0 ? -1 : 1;
  const w = Math.min(1, sign * q.w);
  const sin = Math.sqrt(1 - w * w);
  if (sin < 1e-6) return q;
  const half = Math.acos(w) * gain;
  const k = Math.sin(half) / sin * sign;
  return new THREE.Quaternion(q.x * k, q.y * k, q.z * k, Math.cos(half));
}

const ZOOM_DEAD_ZONE = 0.08;
const MIN_SCALE = 0.4;
const MAX_SCALE = 2.5;

// While pinched, applies the palm's rotation since the pinch began to the target object,
// and scales it by how much closer to or farther from the camera the hand has moved.
export class HandRotationController {
  constructor(target, camera, { closeThreshold, releaseThreshold, smoothing }) {
    this.target = target;
    this.camera = camera;
    this.pinch = new PinchDetector(closeThreshold, releaseThreshold);
    this.smoother = new QuaternionSmoother(smoothing);
    this.startPalm = new THREE.Quaternion();
    this.startTarget = new THREE.Quaternion();
    this.startHandScale = null;
    this.startTargetScale = 1;
    this.ratio = null;
    // While locked, the pinch is still tracked but does not move the target
    // (another control, such as two-hand zoom or dragging a domain, owns it).
    this.locked = false;
    this.needsRebase = false;
  }

  // Unlocks and restarts the pinch from the current pose, so the target does not jump.
  unlock() {
    this.locked = false;
    this.needsRebase = true;
  }

  get pinched() {
    return this.pinch.pinched;
  }

  setThresholds(closeThreshold, releaseThreshold) {
    this.pinch.closeThreshold = closeThreshold;
    this.pinch.releaseThreshold = releaseThreshold;
  }

  setSmoothing(tau) {
    this.smoother.tau = tau;
  }

  // world: worldLandmarks of one hand, or null when no hand is visible.
  // scale: handScale() for the same frame, or null if unavailable.
  update(world, dt, scale = null) {
    if (!world) {
      this.ratio = null;
      this.pinch.reset();
      this.smoother.reset();
      return;
    }

    this.ratio = pinchRatio(world);
    const raw = palmQuaternion(world);
    if (!raw) return;
    const palmView = this.smoother.update(raw, dt);
    // View space -> world space, in case OrbitControls moved the camera before the pinch.
    const palmWorld = this.camera.quaternion.clone().multiply(palmView);

    const wasPinched = this.pinch.pinched;
    const isPinched = this.pinch.update(this.ratio);

    if (isPinched && (!wasPinched || this.needsRebase)) {
      this.needsRebase = false;
      this.startPalm.copy(palmWorld);
      this.startTarget.copy(this.target.quaternion);
      this.startHandScale = scale;
      this.startTargetScale = this.target.scale.x;
    } else if (isPinched && !this.locked) {
      const delta = amplify(palmWorld.multiply(this.startPalm.clone().invert()), ROTATION_GAIN);
      this.target.quaternion.copy(delta.multiply(this.startTarget));
      this.updateZoom(scale, dt);
    }
  }

  updateZoom(scale, dt) {
    if (scale === null) return;
    if (this.startHandScale === null) {
      // The pinch started with the palm edge-on; measure from the first usable frame instead.
      this.startHandScale = scale;
      this.startTargetScale = this.target.scale.x;
      return;
    }
    let r = scale / this.startHandScale;
    // Ignore small changes so rotating the hand does not also zoom.
    if (Math.abs(r - 1) < ZOOM_DEAD_ZONE) r = 1;
    else r -= Math.sign(r - 1) * ZOOM_DEAD_ZONE;
    const goal = THREE.MathUtils.clamp(this.startTargetScale * r, MIN_SCALE, MAX_SCALE);
    const tau = this.smoother.tau;
    const alpha = tau > 0 ? 1 - Math.exp(-dt / tau) : 1;
    const current = this.target.scale.x;
    this.target.scale.setScalar(current + (goal - current) * alpha);
  }
}

import * as THREE from 'three';

const MIN_SCALE = 0.4;
const MAX_SCALE = 2.5;

// Both hands pinched: pulling apart zooms, turning the line between the hands twists the molecule.
export class TwoHandController {
  active = false;

  // pinchA, pinchB: screen points of each pinch, or null. both: both hands are pinching.
  // Returns 'started', 'ended' or null.
  update(both, pinchA, pinchB, target, camera, dt, tau) {
    if (!both || !pinchA || !pinchB) {
      if (!this.active) return null;
      this.active = false;
      return 'ended';
    }
    // Order the points left to right so a swap in MediaPipe's hand order does not flip the angle.
    const [l, r] = pinchA.x <= pinchB.x ? [pinchA, pinchB] : [pinchB, pinchA];
    const dist = Math.hypot(r.x - l.x, r.y - l.y);
    const angle = Math.atan2(r.y - l.y, r.x - l.x);

    if (!this.active) {
      this.active = true;
      this.start = { dist, angle, scale: target.scale.x, quaternion: target.quaternion.clone() };
      return 'started';
    }

    let twist = angle - this.start.angle;
    twist = Math.atan2(Math.sin(twist), Math.cos(twist));
    // Screen y points down, so a clockwise turn on screen is a negative rotation about the view axis.
    const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(camera.quaternion);
    const goal = new THREE.Quaternion().setFromAxisAngle(axis, -twist).multiply(this.start.quaternion);
    const goalScale = THREE.MathUtils.clamp(this.start.scale * (dist / Math.max(this.start.dist, 1)), MIN_SCALE, MAX_SCALE);

    const alpha = tau > 0 ? 1 - Math.exp(-dt / tau) : 1;
    target.quaternion.slerp(goal, alpha);
    target.scale.setScalar(THREE.MathUtils.lerp(target.scale.x, goalScale, alpha));
    return null;
  }
}

// Angle between the two index fingers (knuckle to tip) as seen in the mirrored preview, in degrees.
// Both hands must be pointing. Returns null otherwise.
export function fingerVAngle(hands, aspect) {
  if (hands.length !== 2) return null;
  const dirs = hands.map(({ landmarks }) => {
    const mcp = landmarks[5];
    const tip = landmarks[8];
    return new THREE.Vector2(-(tip.x - mcp.x) * aspect, tip.y - mcp.y).normalize();
  });
  return (Math.acos(THREE.MathUtils.clamp(dirs[0].dot(dirs[1]), -1, 1)) * 180) / Math.PI;
}

import * as THREE from 'three';

// A unit vector perpendicular to dir. Used to offset the two lines of a double bond.
export function perpendicular(dir) {
  const ref = Math.abs(dir.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  return new THREE.Vector3().crossVectors(dir, ref).normalize();
}

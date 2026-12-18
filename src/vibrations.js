import * as THREE from 'three';
import { perpendicular } from './vecutil.js';

// Illustrative vibrations for a molecule with the central atom at index 0.
// These are hand-built motion patterns, not normal modes computed from force constants.
export const VIBRATION_MODES = ['Symmetric stretch', 'Asymmetric stretch', 'Bend'];

// Returns one displacement direction per atom; the scene scales and oscillates them.
export function vibrationDisplacements(mol, mode) {
  const disp = mol.atoms.map(() => new THREE.Vector3());
  const dirs = mol.atoms.map(a => new THREE.Vector3(...a.pos).normalize());
  const ligands = mol.atoms.map((_, i) => i).slice(1);

  if (mode === 'Symmetric stretch') {
    ligands.forEach(i => disp[i].copy(dirs[i]));
  } else if (mode === 'Asymmetric stretch') {
    ligands.forEach((i, k) => disp[i].copy(dirs[i]).multiplyScalar(k % 2 === 0 ? 1 : -1));
  } else if (mode === 'Bend') {
    const [a, b] = ligands;
    const dot = dirs[a].dot(dirs[b]);
    if (dot < -0.99) {
      // Linear: both ends move the same way, sideways.
      const side = perpendicular(dirs[a]);
      disp[a].copy(side);
      disp[b].copy(side);
    } else {
      // The two atoms swing toward each other in their shared plane.
      disp[a].copy(dirs[b]).addScaledVector(dirs[a], -dot).normalize();
      disp[b].copy(dirs[a]).addScaledVector(dirs[b], -dot).normalize();
    }
  } else {
    throw new Error(`Unknown vibration ${mode}`);
  }

  // The central atom recoils a little so the molecule as a whole does not drift.
  const total = ligands.reduce((sum, i) => sum.add(disp[i]), new THREE.Vector3());
  disp[0].copy(total).multiplyScalar(-0.3);
  return disp;
}

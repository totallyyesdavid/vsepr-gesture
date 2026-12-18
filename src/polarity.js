import * as THREE from 'three';
import { element } from './elements.js';

// Weight of the lone-pair contribution, in the same units as an electronegativity difference. Without it,
// PH3 (P and H have nearly equal electronegativity) would come out nonpolar, but its lone pair makes it polar.
const LONE_PAIR_WEIGHT = 0.3;

// Bond dipoles from the electronegativity difference, pointing toward the more electronegative atom
// (chemistry convention: the arrow points to δ−).
export function bondDipoles(mol) {
  return mol.bonds.map(([i, j]) => {
    const start = new THREE.Vector3(...mol.atoms[i].pos);
    const end = new THREE.Vector3(...mol.atoms[j].pos);
    const diff = element(mol.atoms[j].el).en - element(mol.atoms[i].el).en;
    return { i, j, start, end, vector: end.clone().sub(start).normalize().multiplyScalar(diff) };
  });
}

// Bond dipoles plus a smaller term along each lone pair (lone pairs are negative charge away from the nucleus).
export function netDipole(mol) {
  const sum = bondDipoles(mol).reduce((s, d) => s.add(d.vector), new THREE.Vector3());
  for (const { dir } of mol.lonePairs ?? []) sum.add(new THREE.Vector3(...dir).multiplyScalar(LONE_PAIR_WEIGHT));
  return sum;
}

export function isPolar(mol) {
  return netDipole(mol).length() > 0.05;
}

// Positive means δ+ (the atom gives up electron density to its neighbours).
export function partialCharges(mol) {
  const q = mol.atoms.map(() => 0);
  for (const [i, j] of mol.bonds) {
    const d = element(mol.atoms[j].el).en - element(mol.atoms[i].el).en;
    q[i] += d;
    q[j] -= d;
  }
  return q;
}

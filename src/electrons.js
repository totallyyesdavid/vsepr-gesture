import * as THREE from 'three';
import { element } from './elements.js';
import { perpendicular } from './vecutil.js';

export const BOND_HEX = 0x3fd7ff;
export const LONE_PAIR_HEX = 0xff4fd8;
const BOND_COLOR = new THREE.Color(BOND_HEX);
const LONE_PAIR_COLOR = new THREE.Color(LONE_PAIR_HEX);
const MULTI_BOND_OFFSET = 0.12;
// Size of the per-atom displacement array in the shader; molecules here have at most 7 atoms.
const MAX_ATOMS = 8;
// How far shared electrons move toward the more electronegative atom, as a fraction of the bond.
const EN_SHIFT = 0.18;

// Seeded so a molecule's cloud looks the same each time it is shown.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h;
}

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uGrid;
  uniform float uScale;
  uniform vec3 uDisp[${MAX_ATOMS}];
  attribute vec3 aColor;
  attribute float aSeed;
  attribute float aAmp;
  attribute float aOwnerA;
  attribute float aOwnerB;
  attribute float aMix;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    // Follow the atoms during vibrations; bond electrons blend between their two atoms.
    vec3 p = position + mix(uDisp[int(aOwnerA)], uDisp[int(aOwnerB)], aMix);
    p += aAmp * vec3(
      sin(uTime * 1.7 + aSeed * 40.0),
      sin(uTime * 2.3 + aSeed * 71.0),
      sin(uTime * 1.3 + aSeed * 23.0));
    // Snap to a voxel grid in molecule space: this is what gives the pixel look.
    p = floor(p / uGrid + 0.5) * uGrid;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float modelScale = length(modelViewMatrix[0].xyz);
    // Slightly smaller than a voxel so the grid of pixels stays visible.
    gl_PointSize = max(1.0, 0.8 * uGrid * modelScale * uScale / -mv.z);

    vColor = aColor;
    vAlpha = 0.11 + 0.08 * sin(uTime * 3.0 + aSeed * 100.0);
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    gl_FragColor = vec4(vColor, vAlpha);
  }
`;

export function buildElectronCloud(mol) {
  if (mol.atoms.length > MAX_ATOMS) throw new Error(`Electron cloud supports up to ${MAX_ATOMS} atoms`);
  const random = mulberry32(hashString(mol.id ?? mol.formula));
  const gauss = () => {
    const u = Math.max(random(), 1e-9);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
  };
  const randomUnit = () => {
    const z = 2 * random() - 1;
    const phi = 2 * Math.PI * random();
    const r = Math.sqrt(1 - z * z);
    return new THREE.Vector3(r * Math.cos(phi), r * Math.sin(phi), z);
  };

  const positions = [];
  const colors = [];
  const seeds = [];
  const amps = [];
  const ownersA = [];
  const ownersB = [];
  const mixes = [];
  function add(p, color, amp, ownerA, ownerB = ownerA, mixValue = 0) {
    positions.push(p.x, p.y, p.z);
    colors.push(color.r, color.g, color.b);
    seeds.push(random());
    amps.push(amp);
    ownersA.push(ownerA);
    ownersB.push(ownerB);
    mixes.push(mixValue);
  }

  const atomPos = mol.atoms.map(a => new THREE.Vector3(...a.pos));

  // Core density plus a thin valence shell per atom.
  mol.atoms.forEach((atom, i) => {
    const { color, radius } = element(atom.el);
    // Dimmed because additive blending stacks many points in the same voxel near the nucleus.
    const c = new THREE.Color(color).multiplyScalar(0.5);
    const shell = c.clone().multiplyScalar(0.8);
    for (let n = 0; n < 380; n++) {
      const offset = new THREE.Vector3(gauss(), gauss(), gauss()).multiplyScalar(radius * 0.42);
      add(atomPos[i].clone().add(offset), c, 0.01, i);
    }
    for (let n = 0; n < 420; n++) {
      const r = radius * (1.15 + 0.06 * gauss());
      add(atomPos[i].clone().addScaledVector(randomUnit(), r), shell, 0.02, i);
    }
  });

  // Bonding density: a lens between the two nuclei, pulled toward the more electronegative one.
  for (const [i, j, order = 1] of mol.bonds) {
    const a = atomPos[i];
    const b = atomPos[j];
    const dir = new THREE.Vector3().subVectors(b, a);
    const side = perpendicular(dir.clone().normalize());
    const shift = EN_SHIFT * Math.tanh(element(mol.atoms[j].el).en - element(mol.atoms[i].el).en);
    for (let line = 0; line < order; line++) {
      const offset = order === 1 ? 0 : (line - (order - 1) / 2) * 2 * MULTI_BOND_OFFSET;
      for (let n = 0; n < 900; n++) {
        const u = (random() + random()) / 2;
        // Moves the peak by `shift` while keeping both ends fixed at the nuclei.
        const t = u + shift * 4 * u * (1 - u);
        const sigma = 0.035 + 0.07 * Math.sin(Math.PI * t);
        const p = a.clone().addScaledVector(dir, t).addScaledVector(side, offset);
        p.add(new THREE.Vector3(gauss(), gauss(), gauss()).multiplyScalar(sigma));
        add(p, BOND_COLOR, 0.025, i, j, t);
      }
    }
  }

  // Lone pairs: a teardrop that widens away from the atom.
  for (const { atom, dir } of mol.lonePairs ?? []) {
    const origin = atomPos[atom];
    const axis = new THREE.Vector3(...dir);
    const start = element(mol.atoms[atom].el).radius * 0.6;
    for (let n = 0; n < 1200; n++) {
      const u = Math.pow(random(), 0.8);
      const sigma = 0.03 + 0.13 * Math.sin(Math.PI * Math.min(u * 0.85 + 0.1, 1));
      const p = origin.clone().addScaledVector(axis, start + 0.75 * u);
      p.add(new THREE.Vector3(gauss(), gauss(), gauss()).multiplyScalar(sigma));
      add(p, LONE_PAIR_COLOR, 0.04, atom);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  geometry.setAttribute('aAmp', new THREE.Float32BufferAttribute(amps, 1));
  geometry.setAttribute('aOwnerA', new THREE.Float32BufferAttribute(ownersA, 1));
  geometry.setAttribute('aOwnerB', new THREE.Float32BufferAttribute(ownersB, 1));
  geometry.setAttribute('aMix', new THREE.Float32BufferAttribute(mixes, 1));

  const disp = Array.from({ length: MAX_ATOMS }, () => new THREE.Vector3());
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uGrid: { value: 0.05 },
      uScale: { value: 1000 },
      uDisp: { value: disp },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  return {
    points,
    // scale: pixels per world unit at distance 1, so a point covers one voxel.
    // atomOffsets: current displacement of each atom (vibrations), or null.
    update(time, scale, grid, atomOffsets) {
      material.uniforms.uTime.value = time;
      material.uniforms.uScale.value = scale;
      material.uniforms.uGrid.value = grid;
      disp.forEach((d, i) => (atomOffsets?.[i] ? d.copy(atomOffsets[i]) : d.set(0, 0, 0)));
    },
  };
}

// VSEPR rules as data: ideal electron-domain directions and shape names.

const DEG = Math.PI / 180;
const R = Math.sqrt(8) / 3;
const tetra = phi => [R * Math.cos(phi * DEG), -1 / 3, R * Math.sin(phi * DEG)];

// Lone pairs take the first slots, bonded atoms the rest. The order encodes the VSEPR placement rules:
// for 5 domains lone pairs go equatorial first; for 6 the first two lone pairs sit opposite each other.
export const DOMAIN_DIRECTIONS = {
  2: [[0, 1, 0], [0, -1, 0]],
  3: [[0, 1, 0], [Math.sqrt(3) / 2, -0.5, 0], [-Math.sqrt(3) / 2, -0.5, 0]],
  4: [[0, 1, 0], tetra(90), tetra(210), tetra(330)],
  5: [[1, 0, 0], [-0.5, 0, Math.sqrt(3) / 2], [-0.5, 0, -Math.sqrt(3) / 2], [0, 1, 0], [0, -1, 0]],
  6: [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]],
};

export const ELECTRON_GEOMETRY = {
  2: 'Linear',
  3: 'Trigonal planar',
  4: 'Tetrahedral',
  5: 'Trigonal bipyramidal',
  6: 'Octahedral',
};

// Keyed by "bonding,lone".
const SHAPES = {
  '2,0': 'Linear',
  '3,0': 'Trigonal planar',
  '2,1': 'Bent',
  '4,0': 'Tetrahedral',
  '3,1': 'Trigonal pyramidal',
  '2,2': 'Bent',
  '5,0': 'Trigonal bipyramidal',
  '4,1': 'Seesaw',
  '3,2': 'T-shaped',
  '2,3': 'Linear',
  '6,0': 'Octahedral',
  '5,1': 'Square pyramidal',
  '4,2': 'Square planar',
  '3,3': 'T-shaped',
  '2,4': 'Linear',
};

export function shapeName(bonding, lone) {
  if (bonding === 1) return 'Linear (two atoms)';
  return SHAPES[`${bonding},${lone}`] ?? null;
}

export const ALL_SHAPES = [...new Set(Object.values(SHAPES))];

export function axeNotation(bonding, lone) {
  const x = bonding === 1 ? 'X' : `X${bonding}`;
  const e = lone === 0 ? '' : lone === 1 ? 'E' : `E${lone}`;
  return `A${x}${e}`;
}

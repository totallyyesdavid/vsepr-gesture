// Molecule data only. Positions are in angstroms, central atom at the origin.
// Bonds are [i, j] or [i, j, order]. Lone pairs are unit directions from an atom.
// Angles are measured from these coordinates, one entry per distinct value.

const DEG = Math.PI / 180;

function unit(v) {
  const n = Math.hypot(v[0], v[1], v[2]);
  return v.map(c => c / n);
}

function angleBetween(a, b) {
  const [ua, ub] = [unit(a), unit(b)];
  const dot = Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1] + ua[2] * ub[2]));
  return Math.acos(dot) / DEG;
}

// ligands: [{ el, len, dir, order? }]; lonePairs: directions from the central atom.
export function molecule({ id, name, formula, central, ligands, lonePairs = [], electronGeometry, shape, polar, charge = 0, ideal = false, note = null }) {
  const atoms = [{ el: central, pos: [0, 0, 0] }];
  const bonds = [];
  ligands.forEach(({ el, len, dir, order = 1 }) => {
    const u = unit(dir);
    atoms.push({ el, pos: u.map(c => c * len) });
    const i = atoms.length - 1;
    bonds.push(order === 1 ? [0, i] : [0, i, order]);
  });

  const angles = [];
  const seen = new Set();
  for (let i = 1; i < atoms.length; i++) {
    for (let k = i + 1; k < atoms.length; k++) {
      const value = Math.round(angleBetween(atoms[i].pos, atoms[k].pos) * 10) / 10;
      if (seen.has(value)) continue;
      seen.add(value);
      angles.push({ atoms: [i, 0, k], value });
    }
  }

  return {
    id, name, formula, atoms, bonds, angles,
    lonePairs: lonePairs.map(dir => ({ atom: 0, dir: unit(dir) })),
    electronGeometry, shape, polar, charge, ideal, note,
  };
}

// Directions at a given angle from the -y axis, spread evenly around it.
function coneDown(halfAngleDeg, count, phase = 0) {
  const s = Math.sin(halfAngleDeg * DEG);
  const c = Math.cos(halfAngleDeg * DEG);
  return Array.from({ length: count }, (_, n) => {
    const phi = phase + (2 * Math.PI * n) / count;
    return [s * Math.cos(phi), -c, s * Math.sin(phi)];
  });
}

// Polar angle of three bonds around an axis that gives the requested bond angle between them.
function pyramidHalfAngle(bondAngleDeg) {
  const cosA = Math.cos(bondAngleDeg * DEG);
  return Math.acos(Math.sqrt((cosA + 0.5) / 1.5)) / DEG;
}

// Axial positions use the y axis (vertical on screen); equatorial ones lie in the xz plane.
const TRIGONAL = [[1, 0, 0], [-0.5, Math.sqrt(3) / 2, 0], [-0.5, -Math.sqrt(3) / 2, 0]];
const EQUATORIAL = [[1, 0, 0], [-0.5, 0, Math.sqrt(3) / 2], [-0.5, 0, -Math.sqrt(3) / 2]];
const TETRAHEDRAL = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];

function bentInPlane(angleDeg) {
  const h = (angleDeg / 2) * DEG;
  return [[Math.sin(h), -Math.cos(h), 0], [-Math.sin(h), -Math.cos(h), 0]];
}

const nh3Half = pyramidHalfAngle(106.7);

export const MOLECULES = [
  molecule({
    id: 'co2', name: 'Carbon dioxide', formula: 'CO2', central: 'C',
    ligands: [{ el: 'O', len: 1.16, dir: [1, 0, 0], order: 2 }, { el: 'O', len: 1.16, dir: [-1, 0, 0], order: 2 }],
    electronGeometry: 'Linear', shape: 'Linear', polar: false,
  }),
  molecule({
    id: 'bf3', name: 'Boron trifluoride', formula: 'BF3', central: 'B',
    ligands: TRIGONAL.map(dir => ({ el: 'F', len: 1.313, dir })),
    electronGeometry: 'Trigonal planar', shape: 'Trigonal planar', polar: false,
  }),
  molecule({
    id: 'so2', name: 'Sulfur dioxide', formula: 'SO2', central: 'S',
    ligands: bentInPlane(119.0).map(dir => ({ el: 'O', len: 1.431, dir, order: 2 })),
    lonePairs: [[0, 1, 0]],
    electronGeometry: 'Trigonal planar', shape: 'Bent', polar: true,
  }),
  molecule({
    id: 'ch4', name: 'Methane', formula: 'CH4', central: 'C',
    ligands: TETRAHEDRAL.map(dir => ({ el: 'H', len: 1.087, dir })),
    electronGeometry: 'Tetrahedral', shape: 'Tetrahedral', polar: false,
  }),
  molecule({
    id: 'nh3', name: 'Ammonia', formula: 'NH3', central: 'N',
    ligands: coneDown(nh3Half, 3, Math.PI / 2).map(dir => ({ el: 'H', len: 1.012, dir })),
    lonePairs: [[0, 1, 0]],
    electronGeometry: 'Tetrahedral', shape: 'Trigonal pyramidal', polar: true,
  }),
  molecule({
    id: 'water', name: 'Water', formula: 'H2O', central: 'O',
    ligands: bentInPlane(104.5).map(dir => ({ el: 'H', len: 0.958, dir })),
    // Out of the H-O-H plane, opposite the hydrogens.
    lonePairs: [[0, Math.cos(57 * DEG), Math.sin(57 * DEG)], [0, Math.cos(57 * DEG), -Math.sin(57 * DEG)]],
    electronGeometry: 'Tetrahedral', shape: 'Bent', polar: true,
  }),
  molecule({
    id: 'pcl5', name: 'Phosphorus pentachloride', formula: 'PCl5', central: 'P',
    ligands: [
      { el: 'Cl', len: 2.14, dir: [0, 1, 0] },
      { el: 'Cl', len: 2.14, dir: [0, -1, 0] },
      ...EQUATORIAL.map(dir => ({ el: 'Cl', len: 2.02, dir })),
    ],
    electronGeometry: 'Trigonal bipyramidal', shape: 'Trigonal bipyramidal', polar: false,
  }),
  molecule({
    id: 'sf4', name: 'Sulfur tetrafluoride', formula: 'SF4', central: 'S',
    // Equatorial lone pair along +x pushes the axial F atoms toward -x.
    ligands: [
      { el: 'F', len: 1.646, dir: [-Math.sin(3.45 * DEG), Math.cos(3.45 * DEG), 0] },
      { el: 'F', len: 1.646, dir: [-Math.sin(3.45 * DEG), -Math.cos(3.45 * DEG), 0] },
      { el: 'F', len: 1.545, dir: [-Math.cos(50.8 * DEG), 0, Math.sin(50.8 * DEG)] },
      { el: 'F', len: 1.545, dir: [-Math.cos(50.8 * DEG), 0, -Math.sin(50.8 * DEG)] },
    ],
    lonePairs: [[1, 0, 0]],
    electronGeometry: 'Trigonal bipyramidal', shape: 'Seesaw', polar: true,
  }),
  molecule({
    id: 'clf3', name: 'Chlorine trifluoride', formula: 'ClF3', central: 'Cl',
    // Two equatorial lone pairs on the +x side bend the axial F atoms toward the equatorial F.
    ligands: [
      { el: 'F', len: 1.698, dir: [-Math.cos(87.5 * DEG), Math.sin(87.5 * DEG), 0] },
      { el: 'F', len: 1.698, dir: [-Math.cos(87.5 * DEG), -Math.sin(87.5 * DEG), 0] },
      { el: 'F', len: 1.598, dir: [-1, 0, 0] },
    ],
    lonePairs: [[0.5, 0, Math.sqrt(3) / 2], [0.5, 0, -Math.sqrt(3) / 2]],
    electronGeometry: 'Trigonal bipyramidal', shape: 'T-shaped', polar: true,
  }),
  molecule({
    id: 'xef2', name: 'Xenon difluoride', formula: 'XeF2', central: 'Xe',
    ligands: [{ el: 'F', len: 2.0, dir: [0, 1, 0] }, { el: 'F', len: 2.0, dir: [0, -1, 0] }],
    lonePairs: EQUATORIAL,
    electronGeometry: 'Trigonal bipyramidal', shape: 'Linear', polar: false,
  }),
  molecule({
    id: 'sf6', name: 'Sulfur hexafluoride', formula: 'SF6', central: 'S',
    ligands: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
      .map(dir => ({ el: 'F', len: 1.564, dir })),
    electronGeometry: 'Octahedral', shape: 'Octahedral', polar: false,
  }),
  molecule({
    id: 'xef4', name: 'Xenon tetrafluoride', formula: 'XeF4', central: 'Xe',
    ligands: [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]].map(dir => ({ el: 'F', len: 1.95, dir })),
    lonePairs: [[0, 1, 0], [0, -1, 0]],
    electronGeometry: 'Octahedral', shape: 'Square planar', polar: false,
  }),
];

// Builds a molecule from a formula with VSEPR rules: one central atom, ideal angles, estimated bond lengths.
import { t } from './i18n.js';
import { ELEMENTS } from './elements.js';
import { DOMAIN_DIRECTIONS, ELECTRON_GEOMETRY, shapeName } from './vsepr.js';
import { molecule } from './molecules.js';
import { isPolar } from './polarity.js';

// Electrons the central atom puts into the bond with each kind of outer atom (= bond order drawn).
const LIGAND_ELECTRONS = { H: 1, F: 1, Cl: 1, Br: 1, I: 1, O: 2, S: 2, Se: 2, N: 3 };
// Multiple bonds are shorter than the sum of single-bond radii.
const BOND_SCALE = { 1: 1, 2: 0.87, 3: 0.78 };

// Accepts e.g. "SF4", "NH4+", "SO4^2-", "SO4 2-", "[SO4]2-".
export function parseFormula(input) {
  let s = input.trim();
  let charge = 0;
  const sign = s.match(/([+-])$/);
  if (sign) {
    s = s.slice(0, -1);
    let magnitude = 1;
    // A charge number must be separated from the formula, otherwise "SO42-" would be ambiguous.
    const mag = s.match(/(\^|\s|\])(\d*)$/);
    if (mag) {
      if (mag[2]) magnitude = Number(mag[2]);
      s = s.slice(0, s.length - mag[0].length) + (mag[1] === ']' ? ']' : '');
    }
    charge = sign[1] === '+' ? magnitude : -magnitude;
  }
  s = s.replace(/^\[|\]$/g, '').replace(/\s/g, '');
  if (!/^([A-Z][a-z]?\d*)+$/.test(s)) {
    throw new Error(t('Could not read "{input}". Try SF4, NH4+ or SO4^2-.', { input }));
  }
  const counts = new Map();
  for (const [, el, n] of s.matchAll(/([A-Z][a-z]?)(\d*)/g)) {
    if (!ELEMENTS[el]) throw new Error(t('{el} is not supported.', { el }));
    counts.set(el, (counts.get(el) ?? 0) + (n ? Number(n) : 1));
  }
  return { body: s, counts, charge };
}

function chargeText(charge) {
  if (!charge) return '';
  return `${Math.abs(charge) > 1 ? Math.abs(charge) : ''}${charge > 0 ? '+' : '−'}`;
}

export function buildFromFormula(input) {
  const { body, counts, charge } = parseFormula(input);

  // Central atom: appears once, not hydrogen, least electronegative of those.
  const candidates = [...counts].filter(([el, n]) => n === 1 && el !== 'H').map(([el]) => el);
  if (!candidates.length) throw new Error(t('Needs one central atom: an element that appears once.'));
  const central = candidates.sort((a, b) => ELEMENTS[a].en - ELEMENTS[b].en)[0];

  const outer = [];
  for (const [el, n] of counts) {
    for (let k = 0; k < (el === central ? n - 1 : n); k++) outer.push(el);
  }
  if (outer.length < 2) throw new Error(t('Needs at least two atoms around the central atom.'));

  let used = 0;
  for (const el of outer) {
    if (!LIGAND_ELECTRONS[el]) throw new Error(t('{el} as an outer atom is not supported.', { el }));
    used += LIGAND_ELECTRONS[el];
  }
  const free = ELEMENTS[central].valence - used - charge;
  if (free < 0) {
    throw new Error(t('{central} has too few electrons for these bonds. This molecule probably has more than one central atom.', { central }));
  }
  // An odd leftover electron still occupies a domain.
  const lone = Math.ceil(free / 2);
  const total = outer.length + lone;
  if (total > 6) throw new Error(t('{total} electron domains; only up to 6 are supported.', { total }));

  // Multiple-bonded atoms first, so e.g. the O of XeOF4 takes the slot opposite the lone pair.
  outer.sort((a, b) => LIGAND_ELECTRONS[b] - LIGAND_ELECTRONS[a]);
  const dirs = DOMAIN_DIRECTIONS[total];
  const ligands = outer.map((el, i) => {
    const order = LIGAND_ELECTRONS[el];
    return { el, order, len: (ELEMENTS[central].cov + ELEMENTS[el].cov) * BOND_SCALE[order], dir: dirs[lone + i] };
  });

  const mol = molecule({
    id: `custom-${body}${charge}`,
    name: `${body}${chargeText(charge)}`,
    formula: body,
    central,
    ligands,
    lonePairs: dirs.slice(0, lone),
    electronGeometry: ELECTRON_GEOMETRY[total],
    shape: shapeName(outer.length, lone),
    polar: false,
    charge,
    ideal: true,
    note: free % 2 === 1 ? 'Odd electron count: one domain holds a single electron.' : null,
  });
  mol.polar = isPolar(mol);
  return mol;
}

// Per-element data.
// color: CPK. radius: display sphere size in angstroms (not a physical radius).
// en: Pauling electronegativity. valence: valence electrons. cov: single-bond covalent radius in angstroms.
export const ELEMENTS = {
  H: { name: 'Hydrogen', color: 0xffffff, radius: 0.22, en: 2.20, valence: 1, cov: 0.31 },
  Be: { name: 'Beryllium', color: 0xc2ff00, radius: 0.30, en: 1.57, valence: 2, cov: 0.96 },
  B: { name: 'Boron', color: 0xffb5b5, radius: 0.30, en: 2.04, valence: 3, cov: 0.84 },
  C: { name: 'Carbon', color: 0x909090, radius: 0.32, en: 2.55, valence: 4, cov: 0.76 },
  N: { name: 'Nitrogen', color: 0x3050f8, radius: 0.32, en: 3.04, valence: 5, cov: 0.71 },
  O: { name: 'Oxygen', color: 0xff0d0d, radius: 0.33, en: 3.44, valence: 6, cov: 0.66 },
  F: { name: 'Fluorine', color: 0x90e050, radius: 0.27, en: 3.98, valence: 7, cov: 0.57 },
  Al: { name: 'Aluminium', color: 0xbfa6a6, radius: 0.42, en: 1.61, valence: 3, cov: 1.21 },
  Si: { name: 'Silicon', color: 0xf0c8a0, radius: 0.42, en: 1.90, valence: 4, cov: 1.11 },
  P: { name: 'Phosphorus', color: 0xff8000, radius: 0.45, en: 2.19, valence: 5, cov: 1.07 },
  S: { name: 'Sulfur', color: 0xffff30, radius: 0.45, en: 2.58, valence: 6, cov: 1.05 },
  Cl: { name: 'Chlorine', color: 0x1ff01f, radius: 0.42, en: 3.16, valence: 7, cov: 1.02 },
  Ge: { name: 'Germanium', color: 0x668f8f, radius: 0.45, en: 2.01, valence: 4, cov: 1.20 },
  As: { name: 'Arsenic', color: 0xbd80e3, radius: 0.45, en: 2.18, valence: 5, cov: 1.19 },
  Se: { name: 'Selenium', color: 0xffa100, radius: 0.45, en: 2.55, valence: 6, cov: 1.20 },
  Br: { name: 'Bromine', color: 0xa62929, radius: 0.45, en: 2.96, valence: 7, cov: 1.20 },
  Kr: { name: 'Krypton', color: 0x5cb8d1, radius: 0.45, en: 3.00, valence: 8, cov: 1.16 },
  Sb: { name: 'Antimony', color: 0x9e63b5, radius: 0.50, en: 2.05, valence: 5, cov: 1.39 },
  Te: { name: 'Tellurium', color: 0xd47a00, radius: 0.50, en: 2.10, valence: 6, cov: 1.38 },
  I: { name: 'Iodine', color: 0x940094, radius: 0.50, en: 2.66, valence: 7, cov: 1.39 },
  Xe: { name: 'Xenon', color: 0x429eb0, radius: 0.50, en: 2.60, valence: 8, cov: 1.40 },
};

export function element(el) {
  const data = ELEMENTS[el];
  if (!data) throw new Error(`No data for element ${el}`);
  return data;
}

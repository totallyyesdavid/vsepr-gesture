// A short guided tour of the side panels: the page is dimmed, one panel is lit up, and a card explains it.
import { t } from './i18n.js';

const $ = id => document.getElementById(id);

// A bullet is either plain text or [label, text], shown as a bold label followed by its explanation.
const PANEL_STEPS = [
  {
    target: 'tools',
    title: 'Tools panel',
    bullets: [
      ['Dipoles', 'Arrows for each bond\'s pull and for the whole molecule.'],
      ['Electric field', 'Charged plates that turn polar molecules to line up.'],
      ['Vibrate', 'Makes the atoms move.'],
      ['Create', 'Type any formula, then press it to build the molecule.'],
    ],
  },
  {
    target: 'info',
    title: 'Info panel',
    bullets: [
      'The VSEPR notation, like AX2E2.',
      'How many bonding and lone-pair domains there are.',
      'The electron geometry and the shape.',
      'The bond angles.',
      'Whether the molecule is polar.',
    ],
  },
  {
    target: 'debug',
    title: 'Settings sliders',
    bullets: [
      ['Pinch close', 'How tightly you pinch to grab.'],
      ['Pinch release', 'How far you open to let go (keep it higher than close).'],
      ['Smoothing', 'Steadier rotation, but slower.'],
      ['Pixel size', 'How blocky the electron cloud looks.'],
    ],
  },
];

const PAD = 8; // space between a lit-up panel and its outline
const GAP = 16; // space between the panel and the card
const EDGE = 12; // minimum distance from the window edge

// Lesson steps can also pick a molecule (mol: molecule id) and a view (view: 'stick' | 'electron').
const LESSON_STEPS = [
  {
    target: 'info', mol: 'water', view: 'stick',
    title: 'Read the molecule code',
    bullets: [
      ['A', 'The central atom. In water, oxygen.'],
      ['X', 'Atoms bonded to A. Water has 2 hydrogens.'],
      ['E', 'Lone pairs on A. Water has 2.'],
      'So water is AX2E2. Find it on the VSEPR row.',
    ],
  },
  {
    target: 'info', mol: 'water',
    title: 'Count the electron domains',
    bullets: [
      'Domains = X + E.',
      'Each bond counts once, even a double or triple bond.',
      'Each lone pair counts once.',
      'Water: 2 + 2 = 4 domains.',
    ],
  },
  {
    target: 'info', mol: 'water', view: 'electron',
    title: 'Electron geometry',
    bullets: [
      'The arrangement of all the domains, bonds and lone pairs together.',
      'Domains spread as far apart as they can.',
      'Water: 4 domains point to the corners of a tetrahedron.',
      'Magenta clouds are lone pairs.',
    ],
  },
  {
    target: 'info', mol: 'water', view: 'stick',
    title: 'Molecular geometry',
    bullets: [
      'The shape made by the atoms only.',
      'Lone pairs still push the atoms, but they are not part of the shape.',
      'Water: two atoms on oxygen make a bent shape, 104.5°.',
    ],
  },
  {
    target: 'info', mol: 'ch4',
    title: 'Same electron geometry, three shapes',
    bullets: [
      ['CH4 (AX4)', 'No lone pairs. Tetrahedral electron geometry and a tetrahedral shape, 109.5°.'],
    ],
  },
  {
    target: 'info', mol: 'nh3',
    title: 'One lone pair',
    bullets: [
      ['NH3 (AX3E)', 'Still tetrahedral electron geometry, but one corner is a lone pair.'],
      'The shape is trigonal pyramidal, about 107°.',
    ],
  },
  {
    target: 'info', mol: 'water',
    title: 'Two lone pairs',
    bullets: [
      ['H2O (AX2E2)', 'Still tetrahedral electron geometry, but two corners are lone pairs.'],
      'The shape is bent, 104.5°.',
      'Lone pairs push harder than bonds, so the angle shrinks.',
    ],
  },
  {
    target: 'info', mol: 'sf4',
    title: 'More domains',
    bullets: [
      ['2', 'linear'],
      ['3', 'trigonal planar'],
      ['4', 'tetrahedral'],
      ['5', 'trigonal bipyramidal'],
      ['6', 'octahedral'],
      'SF4 (AX4E) has 5 domains, so its electron geometry is trigonal bipyramidal. The lone pair makes the shape a seesaw.',
    ],
  },
  {
    target: 'modetabs',
    title: 'Now try it',
    bullets: [
      ['Build', 'Add bonds and lone pairs and watch the shape form.'],
      ['Quiz', 'Name the shape from a formula.'],
      'In Explore, type any formula to get its code.',
    ],
  },
];

export class Tour {
  index = -1;

  steps = PANEL_STEPS;

  // beforeStart runs first, so the caller can bring up the screen where the panels are visible.
  // onStep runs before each step is drawn, so the caller can pick the molecule or view it names.
  constructor({ beforeStart, onStep } = {}) {
    this.beforeStart = beforeStart;
    this.onStep = onStep;
    $('tour-next').addEventListener('click', () => this.next());
    $('tour-back').addEventListener('click', () => this.back());
    $('tour-skip').addEventListener('click', () => this.close());
    window.addEventListener('resize', () => this.place());
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.active) this.close();
    });
  }

  get active() {
    return this.index >= 0;
  }

  start() {
    this.begin(PANEL_STEPS);
  }

  startLesson() {
    this.begin(LESSON_STEPS);
  }

  begin(steps) {
    this.beforeStart?.();
    this.steps = steps;
    this.index = 0;
    $('tour').hidden = false;
    this.render();
  }

  close() {
    this.index = -1;
    $('tour').hidden = true;
  }

  next() {
    if (this.index >= this.steps.length - 1) this.close();
    else {
      this.index++;
      this.render();
    }
  }

  back() {
    if (this.index <= 0) return;
    this.index--;
    this.render();
  }

  relabel() {
    if (this.active) this.render();
  }

  render() {
    const step = this.steps[this.index];
    this.onStep?.(step);
    const last = this.index === this.steps.length - 1;
    $('tour-count').textContent = t('Step {n} of {total}', { n: this.index + 1, total: this.steps.length });
    $('tour-title').textContent = t(step.title);
    $('tour-list').replaceChildren(...step.bullets.map(bullet => {
      const li = document.createElement('li');
      if (Array.isArray(bullet)) {
        const label = document.createElement('b');
        label.textContent = t(bullet[0]);
        li.append(label, ` – ${t(bullet[1])}`);
      } else {
        li.textContent = t(bullet);
      }
      return li;
    }));
    $('tour-back').disabled = this.index === 0;
    $('tour-next').textContent = last ? t('Done') : t('Next');
    $('tour-dots').innerHTML = this.steps.map((_, i) =>
      `<span class="${i < this.index ? 'past' : i === this.index ? 'now' : ''}"></span>`).join('');
    this.place();
  }

  // Lights up the panel and puts the card on whichever side has room.
  place() {
    if (!this.active) return;
    const r = $(this.steps[this.index].target).getBoundingClientRect();
    const spot = $('tour-spot').style;
    spot.left = `${r.left - PAD}px`;
    spot.top = `${r.top - PAD}px`;
    spot.width = `${r.width + 2 * PAD}px`;
    spot.height = `${r.height + 2 * PAD}px`;

    const card = $('tour-card');
    const width = card.offsetWidth;
    const height = card.offsetHeight;
    let left = r.right + PAD + GAP;
    if (left + width > window.innerWidth - EDGE) left = r.left - PAD - GAP - width;
    left = Math.min(Math.max(left, EDGE), window.innerWidth - width - EDGE);
    const top = Math.min(Math.max(r.top, EDGE), window.innerHeight - height - EDGE);
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }
}

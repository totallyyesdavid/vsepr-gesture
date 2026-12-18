// A short guided tour of the side panels: the page is dimmed, one panel is lit up, and a card explains it.
import { t } from './i18n.js';

const $ = id => document.getElementById(id);

// A bullet is either plain text or [label, text], shown as a bold label followed by its explanation.
const STEPS = [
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

export class Tour {
  index = -1;

  // beforeStart runs first, so the caller can bring up the screen where the panels are visible.
  constructor({ beforeStart } = {}) {
    this.beforeStart = beforeStart;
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
    this.beforeStart?.();
    this.index = 0;
    $('tour').hidden = false;
    this.render();
  }

  close() {
    this.index = -1;
    $('tour').hidden = true;
  }

  next() {
    if (this.index >= STEPS.length - 1) this.close();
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
    const step = STEPS[this.index];
    const last = this.index === STEPS.length - 1;
    $('tour-count').textContent = t('Step {n} of {total}', { n: this.index + 1, total: STEPS.length });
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
    $('tour-dots').innerHTML = STEPS.map((_, i) =>
      `<span class="${i < this.index ? 'past' : i === this.index ? 'now' : ''}"></span>`).join('');
    this.place();
  }

  // Lights up the panel and puts the card on whichever side has room.
  place() {
    if (!this.active) return;
    const r = $(STEPS[this.index].target).getBoundingClientRect();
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

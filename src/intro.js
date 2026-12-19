// Three-card intro shown first: a spinning molecule on a clean stage, with a short explanation beside it.
import { t } from './i18n.js';

const $ = id => document.getElementById(id);

// A bullet is plain text, or [label, text] shown as a bold label followed by its explanation.
const STEPS = [
  {
    mol: 'sf4',
    title: 'Have you heard of VSEPR?',
    bullets: [
      'Say "vesper". Electron pairs around an atom repel each other.',
      'They spread out as far apart as they can.',
      'That gives every molecule its shape. This one is a seesaw.',
      'The angles between the bonds are labeled.',
    ],
  },
  {
    mol: 'nh3',
    title: 'The notation: AXE',
    bullets: [
      ['A', 'The central atom. Here, nitrogen.'],
      ['X', 'Atoms bonded to A. Here, 3 hydrogens.'],
      ['E', 'Lone pairs on A. Here, 1.'],
      'Ammonia is AX3E: a pyramid.',
    ],
  },
  {
    mol: 'water',
    title: 'How it helps',
    bullets: [
      'Count X + E to see how many pairs push apart.',
      'All pairs together give the electron geometry.',
      'Only the atoms give the molecular geometry, the shape you see.',
      'Lone pairs squeeze the angle: 104.5° in water, not 109.5°.',
    ],
  },
];

export class Intro {
  index = -1;

  // beforeStart prepares the screen. onStep picks the molecule a step shows. onFinish runs on Skip, Esc or the last Next.
  constructor({ beforeStart, onStep, onFinish } = {}) {
    Object.assign(this, { beforeStart, onStep, onFinish });
    $('intro-next').addEventListener('click', () => this.next());
    $('intro-back').addEventListener('click', () => this.back());
    $('intro-skip').addEventListener('click', () => this.finish());
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.active) this.finish();
    });
  }

  get active() {
    return this.index >= 0;
  }

  start() {
    this.beforeStart?.();
    this.index = 0;
    $('intro').hidden = false;
    document.body.classList.add('intro-on');
    this.render();
  }

  finish() {
    this.index = -1;
    $('intro').hidden = true;
    document.body.classList.remove('intro-on');
    this.onFinish?.();
  }

  next() {
    if (this.index >= STEPS.length - 1) this.finish();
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
    this.onStep?.(step);
    $('intro-count').textContent = t('Step {n} of {total}', { n: this.index + 1, total: STEPS.length });
    $('intro-title').textContent = t(step.title);
    $('intro-list').replaceChildren(...step.bullets.map(bullet => {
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
    $('intro-back').disabled = this.index === 0;
    $('intro-next').textContent = this.index === STEPS.length - 1 ? t('Start tutorial') : t('Next');
    $('intro-dots').innerHTML = STEPS.map((_, i) =>
      `<span class="${i < this.index ? 'past' : i === this.index ? 'now' : ''}"></span>`).join('');
  }
}

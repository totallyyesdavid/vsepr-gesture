// Three-card intro shown first: a clean stage with a word forming as an electron cloud, a molecule that follows the cursor, and a short explanation.
import { t } from './i18n.js';
import { createCloud } from './cloud.js';

const $ = id => document.getElementById(id);

// A bullet is plain text, or [label, text] shown as a bold label followed by its explanation.
const STEPS = [
  {
    mol: 'sf4',
    big: 'VSEPR',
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
    big: 'AXE',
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
    big: 'SHAPE',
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

  // beforeStart prepares the screen. onStep(step, first) picks the molecule a step shows. onFinish runs on Skip, Esc or the last Next.
  constructor({ beforeStart, onStep, onFinish } = {}) {
    Object.assign(this, { beforeStart, onStep, onFinish });
    $('intro-next').addEventListener('click', () => this.next());
    $('intro-back').addEventListener('click', () => this.back());
    $('intro-skip').addEventListener('click', () => this.finish());
    this.cloud = createCloud($('intro-cloud'));
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.active) this.finish();
    });
  }

  get active() {
    return this.index >= 0;
  }

  start() {
    clearTimeout(this.exitTimer);
    $('intro').classList.remove('leaving');
    document.body.classList.remove('intro-exit');
    this.beforeStart?.();
    this.index = 0;
    this.first = true;
    $('intro').hidden = false;
    document.body.classList.add('intro-on');
    this.cloud.start();
    this.render();
  }

  // The card and cloud fade out while the page chrome fades in, so the app is not a sudden jump.
  finish() {
    if (!this.active) return;
    this.index = -1;
    $('intro').classList.add('leaving');
    document.body.classList.remove('intro-on');
    document.body.classList.add('intro-exit');
    this.onFinish?.();
    this.exitTimer = setTimeout(() => {
      this.cloud.stop();
      $('intro').hidden = true;
      $('intro').classList.remove('leaving');
      document.body.classList.remove('intro-exit');
    }, 1200);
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
    if (this.active) this.render(false);
  }

  // animate is false when only the language changed.
  render(animate = true) {
    const step = STEPS[this.index];
    if (animate) {
      const first = this.first;
      this.first = false;
      this.onStep?.(step, first);
      $('intro-card').style.setProperty('--delay', first ? '1.4s' : '0s');
      const card = $('intro-card');
      card.classList.remove('swap');
      void card.offsetWidth;
      card.classList.add('swap');
    }
    this.cloud.setWord(t(step.big));
    $('intro-count').textContent = t('Step {n} of {total}', { n: this.index + 1, total: STEPS.length });
    $('intro-title').textContent = t(step.title);
    $('intro-list').replaceChildren(...step.bullets.map((bullet, i) => {
      const li = document.createElement('li');
      li.style.setProperty('--i', i);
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

// Step-by-step tutorial. Each step finishes when the user actually does the thing it asks for.

import { t } from './i18n.js';

const $ = id => document.getElementById(id);

const STEPS = [
  {
    title: 'Show your hand',
    text: 'Hold one hand up in front of the camera, palm facing the screen. Dots and lines appear on it in the preview at the bottom right.',
    needsCamera: true,
    done: s => s.hand,
  },
  {
    title: 'Pinch to grab',
    text: 'Touch your thumb tip to your index fingertip. The lines on your hand turn green while you hold the molecule.',
    needsCamera: true,
    done: s => s.pinched,
  },
  {
    title: 'Turn your hand to rotate',
    text: 'Keep pinching and turn your wrist. The molecule follows your hand. Open your fingers to let go; it stays where you left it.',
    needsCamera: true,
    done: (s, start) => s.rotation.angleTo(start.rotation) > (40 * Math.PI) / 180,
  },
  {
    title: 'Move closer or farther to zoom',
    text: 'Pinch again, then move your hand toward the camera to zoom in, or away from it to zoom out.',
    needsCamera: true,
    done: (s, start) => Math.abs(s.scale / start.scale - 1) > 0.2,
  },
  {
    title: 'Use both hands',
    text: 'Pinch with both hands at once. Pull them apart to zoom, or turn them like a steering wheel to twist the molecule.',
    needsCamera: true,
    event: 'twohand',
  },
  {
    title: 'Point to press buttons',
    text: 'Point with only your index finger (other fingers curled). A ring follows your fingertip. Hold it on a button for about a second to press it. Try "Electron cloud" at the top.',
    needsCamera: true,
    event: 'dwell',
  },
  {
    title: 'Swipe to change molecule',
    text: 'Open your hand flat, fingers spread, and swipe quickly left or right across the camera view.',
    needsCamera: true,
    event: 'swipe',
  },
  {
    title: 'Make a fist to reset',
    text: 'Close your hand into a fist and hold it for about a second. The molecule turns back to its starting view.',
    needsCamera: true,
    event: 'reset',
  },
  {
    title: 'Want to explore more?',
    text: 'Click "Advanced" at the top right. It unlocks Build, Morph and Quiz, plus the dipole, electric field, vibration and formula tools and the settings sliders.',
    event: 'advanced',
    final: true,
  },
];

export class Tutorial {
  index = -1;
  start = null;
  cameraOk = true;
  completing = false;
  // After Back, a step whose goal is already true (e.g. electron view is on) waits until it is undone and redone.
  hold = false;

  constructor() {
    $('tut-skip').addEventListener('click', () => this.next());
    $('tut-back').addEventListener('click', () => this.back());
    $('tut-close').addEventListener('click', () => this.close());
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.active) this.close();
    });
  }

  get active() {
    return this.index >= 0;
  }

  open() {
    this.index = 0;
    this.start = null;
    $('tutorial').hidden = false;
    this.render();
  }

  close() {
    this.index = -1;
    $('tutorial').hidden = true;
  }

  next() {
    if (this.index >= STEPS.length - 1) {
      this.close();
      return;
    }
    this.index++;
    this.start = null;
    this.hold = false;
    this.render();
  }

  back() {
    if (this.index <= 0) return;
    this.index--;
    this.start = null;
    this.hold = true;
    this.render();
  }

  relabel() {
    if (this.active) this.render();
  }

  setCameraAvailable(ok) {
    this.cameraOk = ok;
    if (this.active) this.render();
  }

  // state: { hand, pinched, rotation (Quaternion), scale, view, mode, dipoles, buildCount, morphT }
  update(state) {
    if (!this.active) return;
    const step = STEPS[this.index];
    this.start ??= { rotation: state.rotation.clone(), scale: state.scale };
    const met = step.done?.(state, this.start) ?? false;
    if (this.hold) {
      if (!met) this.hold = false;
      return;
    }
    if (met) this.complete();
  }

  notify(name) {
    if (this.active && STEPS[this.index].event === name) this.complete();
  }

  // Shows the step as done briefly, then moves on.
  complete() {
    if (this.completing) return;
    this.completing = true;
    $('tutorial').classList.add('step-done');
    const finished = this.index;
    setTimeout(() => {
      this.completing = false;
      $('tutorial').classList.remove('step-done');
      if (this.index === finished) this.next();
    }, 600);
  }

  render() {
    const step = STEPS[this.index];
    $('tut-count').textContent = t('Step {n} of {total}', { n: this.index + 1, total: STEPS.length });
    $('tut-title').textContent = t(step.title);
    $('tut-text').textContent = t(step.text);
    $('tut-note').hidden = !(step.needsCamera && !this.cameraOk);
    $('tut-back').disabled = this.index === 0;
    $('tut-skip').textContent = step.final ? t('Done') : t('Skip step');
    $('tut-dots').innerHTML = STEPS.map((_, i) =>
      `<span class="${i < this.index ? 'past' : i === this.index ? 'now' : ''}"></span>`).join('');
  }
}

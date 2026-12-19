// Step-by-step tutorial. Each step finishes when the user actually does the thing it asks for.

import { t } from './i18n.js';

const $ = id => document.getElementById(id);

const STEPS = [
  {
    title: 'Show your hand',
    bullets: [
      'Hold one hand up in front of the camera, palm facing the screen.',
      'Dots and lines appear on it in the preview at the bottom right.',
    ],
    needsCamera: true,
    done: s => s.hand,
  },
  {
    title: 'Pinch to grab',
    bullets: [
      'Touch your thumb tip to your index fingertip.',
      'The lines on your hand turn green while you hold the molecule.',
    ],
    needsCamera: true,
    done: s => s.pinched,
  },
  {
    title: 'Turn your hand to rotate',
    bullets: [
      'Keep pinching and turn your wrist. The molecule follows your hand.',
      'Open your fingers to let go. It stays where you left it.',
    ],
    needsCamera: true,
    done: (s, start) => s.rotation.angleTo(start.rotation) > (40 * Math.PI) / 180,
  },
  {
    title: 'Move closer or farther to zoom',
    bullets: [
      'Pinch again.',
      'Move your hand toward the camera to zoom in, or away from it to zoom out.',
    ],
    needsCamera: true,
    done: (s, start) => Math.abs(s.scale / start.scale - 1) > 0.2,
  },
  {
    title: 'Use both hands',
    bullets: [
      'Pinch with both hands at once.',
      'Pull them apart to zoom.',
      'Turn them like a steering wheel to twist the molecule.',
    ],
    needsCamera: true,
    event: 'twohand',
  },
  {
    title: 'Point to press buttons',
    bullets: [
      'Point with only your index finger, other fingers curled.',
      'A ring follows your fingertip.',
      'Hold it on a button for about a second to press it. Try "Electron cloud" at the top.',
    ],
    needsCamera: true,
    event: 'dwell',
  },
  {
    title: 'Swipe to change molecule',
    bullets: [
      'Open your hand flat, fingers spread.',
      'Swipe quickly left or right across the camera view.',
    ],
    needsCamera: true,
    event: 'swipe',
  },
  {
    title: 'Make a fist to reset',
    bullets: [
      'Close your hand into a fist and hold it for about a second.',
      'The molecule turns back to its starting view.',
    ],
    needsCamera: true,
    event: 'reset',
  },
  {
    title: 'Want to explore more?',
    bullets: [
      'Click "Advanced" at the top right.',
      'It unlocks Build, Morph and Quiz, the Tools panel and the settings sliders.',
    ],
    event: 'advanced',
    final: true,
  },
];

// Shown after Advanced is switched on, in three sections. Each step spotlights its `target`
// and puts the card beside `anchor` (placed right, left or below). A step with `click` ends when
// that element is clicked (a dwell press counts); a step with `manual` is read and moved past with Next.
// `mode` switches to that mode first, so the panel being pointed at is on screen.
export const ADVANCED_STEPS = [
  {
    title: 'Advanced mode is on',
    bullets: [
      'Three new areas opened up: Tools, Modes and Settings.',
      'Press Next and each one is pointed out in turn.',
    ],
    manual: true,
  },
  {
    section: 'Tools', mode: 'explore', target: '#t-dipoles', anchor: '#tools', place: 'right',
    title: 'Dipoles',
    bullets: [
      'Click "Dipoles".',
      'Arrows show which way each bond pulls electrons.',
      'The large arrow is the whole molecule. If it is zero, the molecule is nonpolar.',
    ],
    click: '#t-dipoles',
  },
  {
    section: 'Tools', mode: 'explore', target: '#t-field', anchor: '#tools', place: 'right',
    title: 'Electric field',
    bullets: [
      'Click "Electric field".',
      'Polar molecules turn to line up with the field; nonpolar ones do not.',
      'Move "Field direction" to change the field.',
    ],
    click: '#t-field',
  },
  {
    section: 'Tools', mode: 'explore', target: '#t-vib', anchor: '#tools', place: 'right',
    title: 'Vibrations',
    bullets: [
      'Pick a motion, such as Symmetric stretch or Bend.',
      'Watch the atoms move.',
      'Pick Off to stop.',
    ],
    click: '#t-vib button',
  },
  {
    section: 'Tools', mode: 'explore', target: '#f-form', anchor: '#tools', place: 'right',
    title: 'Build from a formula',
    bullets: [
      'Type a formula such as XeOF4 or NH4+ in the box.',
      'Click Create.',
      'The app works out its shape from the VSEPR rules.',
    ],
    click: '#f-form button',
  },
  {
    section: 'Modes', target: '[data-mode="build"]', anchor: '#modetabs', place: 'below',
    title: 'Build mode',
    bullets: [
      'Click "Build".',
      'Add bonds and lone pairs around a central atom.',
      'Watch them push apart into a VSEPR shape.',
    ],
    click: '[data-mode="build"]',
  },
  {
    section: 'Modes', target: '[data-mode="morph"]', anchor: '#modetabs', place: 'below',
    title: 'Morph mode',
    bullets: [
      'Click "Morph".',
      'CH4 turns into NH3, then H2O. One bond at a time becomes a lone pair.',
      'The bond angle shrinks.',
    ],
    click: '[data-mode="morph"]',
  },
  {
    section: 'Modes', target: '[data-mode="quiz"]', anchor: '#modetabs', place: 'below',
    title: 'Quiz mode',
    bullets: [
      'Click "Quiz" to test yourself.',
      'Predict the shape from a formula, or show a bond angle with your fingers.',
    ],
    click: '[data-mode="quiz"]',
  },
  {
    section: 'Settings', mode: 'explore', target: '#debug', place: 'left',
    title: 'Settings sliders',
    bullets: [
      'Pinch close and Pinch release: how tight a pinch must be to grab and to let go. Release must be at least as large as close.',
      'Smoothing: steadier movement or a faster response.',
      'Pixel size: the size of the dots in electron cloud view.',
    ],
    manual: true,
    final: true,
  },
];

export class Tutorial {
  steps = STEPS;
  onStep = null; // set by main.js: called with each step as it is shown
  index = -1;
  start = null;
  cameraOk = true;
  completing = false;
  // After Back, a step whose goal is already true (e.g. electron view is on) waits until it is undone and redone.
  hold = false;

  constructor() {
    $('tut-skip').addEventListener('click', () => this.next());
    // Clicks and dwell presses both arrive here, so one listener covers mouse and hand.
    document.addEventListener('click', e => {
      const sel = this.active && this.steps[this.index].click;
      if (sel && e.target.closest(sel)) this.complete();
    });
    $('tut-back').addEventListener('click', () => this.back());
    $('tut-close').addEventListener('click', () => this.close());
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this.active) this.close();
    });
    window.addEventListener('resize', () => this.active && this.place());
  }

  get active() {
    return this.index >= 0;
  }

  open(steps = STEPS) {
    this.steps = steps;
    this.index = 0;
    this.start = null;
    $('tutorial').hidden = false;
    this.render();
  }

  close() {
    this.index = -1;
    $('tutorial').hidden = true;
    $('tut-spot').hidden = true;
    document.querySelector('.tut-target')?.classList.remove('tut-target');
  }

  // Closes only if the Advanced tour is the one showing.
  closeAdvanced() {
    if (this.active && this.steps === ADVANCED_STEPS) this.close();
  }

  next() {
    if (this.index >= this.steps.length - 1) {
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
    const step = this.steps[this.index];
    this.start ??= { rotation: state.rotation.clone(), scale: state.scale };
    const met = step.done?.(state, this.start) ?? false;
    if (this.hold) {
      if (!met) this.hold = false;
      return;
    }
    if (met) this.complete();
  }

  notify(name) {
    if (this.active && this.steps[this.index].event === name) this.complete();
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

  // Lights the step's whole section (the anchor panel) and rings the control to use inside it, then puts
  // the card beside the section. With no target the card stays centered.
  place() {
    const step = this.steps[this.index];
    const card = $('tutorial');
    const spot = $('tut-spot');
    document.querySelector('.tut-target')?.classList.remove('tut-target');
    const el = step.target && document.querySelector(step.anchor ?? step.target);
    const r = el?.getBoundingClientRect();
    if (step.anchor && r?.width) document.querySelector(step.target).classList.add('tut-target');
    card.classList.toggle('anchored', !!r?.width);
    if (!r?.width) {
      spot.hidden = true;
      card.style.left = card.style.top = card.style.transform = '';
      return;
    }
    const pad = 6;
    Object.assign(spot.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`,
      width: `${r.width + 2 * pad}px`, height: `${r.height + 2 * pad}px` });
    spot.hidden = false;
    const a = r;
    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const gap = 18;
    let left = step.place === 'left' ? a.left - w - gap : step.place === 'below' ? a.left + a.width / 2 - w / 2 : a.right + gap;
    let top = step.place === 'below' ? a.bottom + gap : a.top;
    left = Math.min(Math.max(8, left), innerWidth - w - 8);
    top = Math.min(Math.max(8, top), innerHeight - h - 8);
    Object.assign(card.style, { left: `${left}px`, top: `${top}px`, transform: 'none' });
  }

  render() {
    const step = this.steps[this.index];
    this.onStep?.(step);
    const count = t('Step {n} of {total}', { n: this.index + 1, total: this.steps.length });
    $('tut-count').textContent = step.section ? `${t(step.section)} · ${count}` : count;
    $('tut-title').textContent = t(step.title);
    $('tut-text').replaceChildren(...step.bullets.map(b => {
      const li = document.createElement('li');
      li.textContent = t(b);
      return li;
    }));
    $('tut-note').hidden = !(step.needsCamera && !this.cameraOk);
    $('tut-back').disabled = this.index === 0;
    $('tut-skip').textContent = step.final ? t('Done') : step.manual ? t('Next') : t('Skip step');
    $('tut-dots').innerHTML = this.steps.map((_, i) =>
      `<span class="${i < this.index ? 'past' : i === this.index ? 'now' : ''}"></span>`).join('');
    this.place();
    // Panels may still be sliding in after a mode change, so settle the position once more.
    clearTimeout(this.placeTimer);
    this.placeTimer = setTimeout(() => this.active && this.place(), 500);
  }
}

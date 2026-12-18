// Quiz: alternates "predict the shape from the formula" and "show the bond angle with your fingers".
// The question state lives in `q`; renderText() draws it, so it can be redrawn when the language changes.
import { MOLECULES } from '../molecules.js';
import { buildFromFormula } from '../formula.js';
import { buildMolecule } from '../scene.js';
import { ALL_SHAPES, ELECTRON_GEOMETRY, axeNotation } from '../vsepr.js';
import { formulaHTML, moleculeInfoHTML, legendFor } from '../ui.js';
import { t } from '../i18n.js';

const $ = id => document.getElementById(id);

const EXTRA_FORMULAS = ['BeCl2', 'SiH4', 'PF5', 'BrF5', 'IF5', 'KrF2', 'SeF6', 'AsF5', 'H2S', 'PH3', 'NF3', 'SO3',
  'XeO3', 'BrF3', 'ICl4-', 'ClO3-', 'NO2-', 'NH4+', 'SO4^2-', 'CO3^2-', 'TeCl4', 'XeOF4', 'HCN', 'CH2O'];
const ANGLE_TOLERANCE = 5; // degrees
const LOCK_MS = 1500;
const LOCK_JITTER = 3; // degrees the V may wobble while holding still

const pick = list => list[Math.floor(Math.random() * list.length)];

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function reasoning(mol) {
  const n = mol.bonds.length;
  const m = mol.lonePairs.length;
  return t('Bonding domains: {n}. Lone pairs: {m}. Total {total} domains, so the electron geometry is {geo} and the shape is {shape} ({axe}).', {
    n,
    m,
    total: n + m,
    geo: t(ELECTRON_GEOMETRY[n + m]).toLowerCase(),
    shape: t(mol.shape).toLowerCase(),
    axe: axeNotation(n, m),
  });
}

export function createQuizMode(ctx) {
  const { root, ui } = ctx;
  const shapePool = [...MOLECULES, ...EXTRA_FORMULAS.map(f => buildFromFormula(f))];
  let handle = null;
  let q = null;
  let nextKind = 'shape';
  const score = { right: 0, total: 0 };

  const card = $('quiz-card');
  const panel = $('quiz-panel');

  function clearMolecule() {
    if (!handle) return;
    root.remove(handle.group);
    handle.dispose();
    handle = null;
  }

  function showMolecule(mol) {
    clearMolecule();
    handle = buildMolecule(mol);
    handle.setView(ctx.currentView());
    root.add(handle.group);
  }

  function next() {
    root.quaternion.identity();
    root.scale.setScalar(1);
    if (nextKind === 'shape') {
      clearMolecule();
      const mol = pick(shapePool);
      const options = shuffle([mol.shape, ...shuffle(ALL_SHAPES.filter(s => s !== mol.shape)).slice(0, 3)]);
      q = { kind: 'shape', mol, options, answered: false, chosen: null };
    } else {
      const mol = pick(MOLECULES);
      const index = Math.floor(Math.random() * mol.angles.length);
      q = { kind: 'angle', mol, index, value: mol.angles[index].value, answered: false, guess: null,
        slider: 90, live: null, anchor: null, since: 0 };
      showMolecule(mol);
      handle.setAngleDisplay({ index, reveal: false });
    }
    nextKind = nextKind === 'shape' ? 'angle' : 'shape';
    renderText();
  }

  function renderText() {
    ui.setTitle(`${t('Quiz')} <span class="formula">${t('Score: {right} / {total}', score)}</span>`);
    if (q.kind === 'shape') renderShape();
    else renderAngle();
    $('q-next').addEventListener('click', next);
  }

  function renderShape() {
    const { mol, options, answered, chosen } = q;
    const right = chosen === mol.shape;
    ui.setLegend(answered ? legendFor(mol) : null);
    ui.setInfo(answered
      ? moleculeInfoHTML(mol)
      : `<h2>${t('Predict the shape')}</h2><p class="hint">${t('Count the electron domains around the central atom: bonds (single, double or triple each count once) plus lone pairs.')}</p>`);
    const verdict = right ? t('Correct.') : t('Not quite: it is {shape}.', { shape: t(mol.shape).toLowerCase() });
    card.innerHTML = `<div class="q-kind">${t('What shape is')}</div>
      <div class="q-formula">${formulaHTML(mol.formula, mol.charge)}</div>
      <div id="q-result">${answered ? `<p class="${right ? 'good' : 'bad'}">${verdict}</p><p>${reasoning(mol)}</p>` : ''}</div>`;
    panel.innerHTML = `<div class="row">${options.map(o => {
      const cls = answered ? (o === mol.shape ? 'right' : o === chosen ? 'wrong' : '') : '';
      return `<button data-answer="${o}" class="${cls}" ${answered ? 'disabled' : ''}>${t(o)}</button>`;
    }).join('')}</div>
      <div class="row"><button id="q-next" ${answered ? '' : 'hidden'}>${t('Next question')}</button></div>`;
    panel.querySelectorAll('[data-answer]').forEach(b => b.addEventListener('click', () => answerShape(b.dataset.answer)));
  }

  function answerShape(choice) {
    if (q.answered) return;
    q.answered = true;
    q.chosen = choice;
    score.total++;
    if (choice === q.mol.shape) score.right++;
    showMolecule(q.mol);
    renderText();
    ctx.notify('quiz-answer');
  }

  function liveText() {
    if (!q.live) return t('Your angle: — (point both index fingers)');
    const base = t('Your angle: {a}°', { a: Math.round(q.live.angle) });
    return q.live.held > 0.1 ? `${base} — ${t('hold still {p}%', { p: Math.round(q.live.held * 100) })}` : base;
  }

  function renderAngle() {
    const { mol, index, answered, guess, value } = q;
    const [i, j, k] = mol.angles[index].atoms;
    const name = `${mol.atoms[i].el}–${mol.atoms[j].el}–${mol.atoms[k].el}`;
    ui.setLegend(legendFor(mol));
    ui.setInfo(answered
      ? moleculeInfoHTML(mol)
      : `<h2>${t('Show the angle')}</h2><p class="hint">${t('Point both index fingers up and apart to make a V. The angle between your fingers is your answer. Hold still for a moment to lock it in, or use the slider.')}</p>`);
    const off = answered ? Math.abs(guess - value) : 0;
    const right = off <= ANGLE_TOLERANCE;
    const result = answered
      ? t(right ? 'You: {guess}°. Actual: {actual}°. Off by {off}° — within 5°.' : 'You: {guess}°. Actual: {actual}°. Off by {off}°.',
        { guess: Math.round(guess), actual: value, off: off.toFixed(1) })
      : '';
    card.innerHTML = `<div class="q-kind">${t('Estimate the {name} angle in', { name })}</div>
      <div class="q-formula">${formulaHTML(mol.formula)}</div>
      <div id="q-live">${answered ? '' : liveText()}</div>
      <div id="q-result">${answered ? `<p class="${right ? 'good' : 'bad'}">${result}</p>` : ''}</div>`;
    panel.innerHTML = `<div class="row"><input id="q-slider" type="range" min="0" max="180" step="1" value="${q.slider}">
      <output id="q-slider-out">${q.slider}°</output>
      <button id="q-submit" ${answered ? 'hidden' : ''}>${t('Submit')}</button>
      <button id="q-next" ${answered ? '' : 'hidden'}>${t('Next question')}</button></div>`;
    $('q-slider').addEventListener('input', e => {
      q.slider = Number(e.target.value);
      $('q-slider-out').textContent = `${q.slider}°`;
    });
    $('q-submit').addEventListener('click', () => submitAngle(q.slider));
  }

  function submitAngle(guess) {
    if (q.answered) return;
    q.answered = true;
    q.guess = guess;
    score.total++;
    if (Math.abs(guess - q.value) <= ANGLE_TOLERANCE) score.right++;
    handle.setAngleDisplay({ index: q.index, reveal: true });
    renderText();
    ctx.notify('quiz-answer');
  }

  // Locks the finger V once it has stayed within LOCK_JITTER degrees for LOCK_MS.
  function trackFingerV(now, v) {
    if (v === null) {
      if (q.live === null) return;
      q.anchor = null;
      q.live = null;
      $('q-live').textContent = liveText();
      return;
    }
    if (q.anchor === null || Math.abs(v - q.anchor) > LOCK_JITTER) {
      q.anchor = v;
      q.since = now;
    }
    const held = Math.min(1, (now - q.since) / LOCK_MS);
    q.live = { angle: v, held };
    q.slider = Math.round(v);
    $('q-slider').value = q.slider;
    $('q-slider-out').textContent = `${q.slider}°`;
    $('q-live').textContent = liveText();
    if (held >= 1) submitAngle(q.anchor);
  }

  return {
    viewAllowed: true,
    enter() { next(); },
    exit() {
      clearMolecule();
      card.innerHTML = '';
      panel.innerHTML = '';
      q = null;
    },
    setView(v) { handle?.setView(v); },
    relabel() { if (q) renderText(); },
    swipe() { if (q?.answered) next(); },
    update(dt, now, input) {
      handle?.update(now / 1000, ctx.view3d.pixelScale(), ctx.grid());
      if (q.kind === 'angle' && !q.answered) trackFingerV(now, input.fingerV);
    },
    state() { return {}; },
  };
}

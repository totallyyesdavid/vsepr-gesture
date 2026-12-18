// Quiz: alternates "predict the shape from the formula" and "show the bond angle with your fingers".
import { MOLECULES } from '../molecules.js';
import { buildFromFormula } from '../formula.js';
import { buildMolecule } from '../scene.js';
import { ALL_SHAPES, ELECTRON_GEOMETRY, axeNotation } from '../vsepr.js';
import { formulaHTML, moleculeInfoHTML, legendFor } from '../ui.js';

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
  return `${n} bonding domain${n === 1 ? '' : 's'} + ${m} lone pair${m === 1 ? '' : 's'} = ${n + m} domains, so the
    electron geometry is ${ELECTRON_GEOMETRY[n + m].toLowerCase()} and the shape is ${mol.shape.toLowerCase()} (${axeNotation(n, m)}).`;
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
    ui.setLegend(legendFor(mol));
  }

  function scoreText() {
    return `Score: ${score.right} / ${score.total}`;
  }

  function next() {
    root.quaternion.identity();
    root.scale.setScalar(1);
    if (nextKind === 'shape') shapeQuestion();
    else angleQuestion();
    nextKind = nextKind === 'shape' ? 'angle' : 'shape';
  }

  function shapeQuestion() {
    clearMolecule();
    const mol = pick(shapePool);
    const options = shuffle([mol.shape, ...shuffle(ALL_SHAPES.filter(s => s !== mol.shape)).slice(0, 3)]);
    q = { kind: 'shape', mol, answered: false };
    ui.setTitle(`Quiz <span class="formula">${scoreText()}</span>`);
    ui.setLegend(null);
    ui.setInfo(`<h2>Predict the shape</h2><p class="hint">Count the electron domains around the central atom:
      bonds (single, double or triple each count once) plus lone pairs.</p>`);
    card.innerHTML = `<div class="q-kind">What shape is</div><div class="q-formula">${formulaHTML(mol.formula, mol.charge)}</div>
      <div id="q-result"></div>`;
    panel.innerHTML = `<div class="row">${options.map(o => `<button data-answer="${o}">${o}</button>`).join('')}</div>
      <div class="row"><button id="q-next" hidden>Next question</button></div>`;
    panel.querySelectorAll('[data-answer]').forEach(b => b.addEventListener('click', () => answerShape(b)));
    $('q-next').addEventListener('click', next);
  }

  function answerShape(button) {
    if (q.answered) return;
    q.answered = true;
    const right = button.dataset.answer === q.mol.shape;
    score.total++;
    if (right) score.right++;
    panel.querySelectorAll('[data-answer]').forEach(b => {
      b.classList.toggle('right', b.dataset.answer === q.mol.shape);
      b.classList.toggle('wrong', b === button && !right);
      b.disabled = true;
    });
    $('q-result').innerHTML = `<p class="${right ? 'good' : 'bad'}">${right ? 'Correct.' : `Not quite: it is ${q.mol.shape.toLowerCase()}.`}</p>
      <p>${reasoning(q.mol)}</p>`;
    $('q-next').hidden = false;
    ui.setTitle(`Quiz <span class="formula">${scoreText()}</span>`);
    showMolecule(q.mol);
    ui.setInfo(moleculeInfoHTML(q.mol));
    ctx.notify('quiz-answer');
  }

  function angleQuestion() {
    const mol = pick(MOLECULES);
    const index = Math.floor(Math.random() * mol.angles.length);
    const angle = mol.angles[index];
    const [i, j, k] = angle.atoms;
    const name = `${mol.atoms[i].el}–${mol.atoms[j].el}–${mol.atoms[k].el}`;
    q = { kind: 'angle', mol, index, value: angle.value, answered: false, anchor: null, since: 0 };
    showMolecule(mol);
    handle.setAngleDisplay({ index, reveal: false });
    ui.setTitle(`Quiz <span class="formula">${scoreText()}</span>`);
    ui.setInfo(`<h2>Show the angle</h2><p class="hint">Point both index fingers up and apart to make a V. The angle
      between your fingers is your answer. Hold still for a moment to lock it in, or use the slider.</p>`);
    card.innerHTML = `<div class="q-kind">Estimate the ${name} angle in</div>
      <div class="q-formula">${formulaHTML(mol.formula)}</div>
      <div id="q-live">Your angle: —</div><div id="q-result"></div>`;
    panel.innerHTML = `<div class="row"><input id="q-slider" type="range" min="0" max="180" step="1" value="90">
      <output id="q-slider-out">90°</output><button id="q-submit">Submit</button><button id="q-next" hidden>Next question</button></div>`;
    $('q-slider').addEventListener('input', e => { $('q-slider-out').textContent = `${e.target.value}°`; });
    $('q-submit').addEventListener('click', () => submitAngle(Number($('q-slider').value)));
    $('q-next').addEventListener('click', next);
  }

  function submitAngle(guess) {
    if (q.answered) return;
    q.answered = true;
    const off = Math.abs(guess - q.value);
    const right = off <= ANGLE_TOLERANCE;
    score.total++;
    if (right) score.right++;
    handle.setAngleDisplay({ index: q.index, reveal: true });
    $('q-result').innerHTML = `<p class="${right ? 'good' : 'bad'}">You: ${Math.round(guess)}°. Actual: ${q.value}°.
      Off by ${off.toFixed(1)}°${right ? ' — within 5°.' : '.'}</p>`;
    $('q-submit').hidden = true;
    $('q-next').hidden = false;
    ui.setTitle(`Quiz <span class="formula">${scoreText()}</span>`);
    ui.setInfo(moleculeInfoHTML(q.mol));
    ctx.notify('quiz-answer');
  }

  // Locks the finger V once it has stayed within LOCK_JITTER degrees for LOCK_MS.
  function trackFingerV(now, v) {
    if (v === null) {
      q.anchor = null;
      $('q-live').textContent = 'Your angle: — (point both index fingers)';
      return;
    }
    if (q.anchor === null || Math.abs(v - q.anchor) > LOCK_JITTER) {
      q.anchor = v;
      q.since = now;
    }
    const held = Math.min(1, (now - q.since) / LOCK_MS);
    $('q-slider').value = Math.round(v);
    $('q-slider-out').textContent = `${Math.round(v)}°`;
    $('q-live').textContent = `Your angle: ${Math.round(v)}°${held > 0.1 ? ` — hold still ${Math.round(held * 100)}%` : ''}`;
    if (held >= 1) submitAngle(q.anchor);
  }

  return {
    viewAllowed: true,
    enter() { next(); },
    exit() {
      clearMolecule();
      card.innerHTML = '';
      panel.innerHTML = '';
    },
    setView(v) { handle?.setView(v); },
    swipe() { if (q.answered) next(); },
    update(dt, now, input) {
      handle?.update(now / 1000, ctx.view3d.pixelScale(), ctx.grid());
      if (q.kind === 'angle' && !q.answered) trackFingerV(now, input.fingerV);
    },
    state() { return {}; },
  };
}

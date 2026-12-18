// Explore: browse molecules, build one from a formula, show dipoles, an electric field and vibrations.
import * as THREE from 'three';
import { MOLECULES } from '../molecules.js';
import { buildFromFormula } from '../formula.js';
import { buildMolecule, makeArrow, makeLabel, setCSSVisible } from '../scene.js';
import { VIBRATION_MODES, vibrationDisplacements } from '../vibrations.js';
import { netDipole } from '../polarity.js';
import { formulaHTML, moleculeInfoHTML, legendFor } from '../ui.js';
import { t } from '../i18n.js';

const $ = id => document.getElementById(id);
// How quickly a polar molecule turns to line up with the field (1/s).
const FIELD_TORQUE = 1.5;

// Two charged plates with field arrows between them, drawn for field direction +x and rotated in the view plane.
function makeFieldGroup() {
  const group = new THREE.Group();
  const plateMaterial = new THREE.MeshStandardMaterial({ color: 0x8899aa, transparent: true, opacity: 0.25, depthWrite: false });
  const plateGeometry = new THREE.BoxGeometry(0.06, 3.2, 1.6);
  for (const [x, sign] of [[-2.3, '+'], [2.3, '−']]) {
    const plate = new THREE.Mesh(plateGeometry, plateMaterial);
    plate.position.set(x, 0, -0.4);
    group.add(plate, makeLabel(sign, new THREE.Vector3(x, 1.85, -0.4), 'plate-label'));
  }
  for (const y of [-1.2, -0.6, 0, 0.6, 1.2]) {
    group.add(makeArrow(new THREE.Vector3(-2.1, y, -0.9), new THREE.Vector3(2.1, y, -0.9), 0x55606e, 0.012));
  }
  return group;
}

export function createExploreMode(ctx) {
  const { root, ui } = ctx;
  let index = MOLECULES.findIndex(m => m.id === 'water');
  let custom = null;
  let handle = null;
  let dipoles = false;
  let field = false;
  let fieldAngle = 0;
  let vibration = 'Off';

  const pickerButtons = MOLECULES.map((mol, i) => {
    const button = document.createElement('button');
    button.innerHTML = formulaHTML(mol.formula);
    button.title = t(mol.name);
    button.addEventListener('click', () => { custom = null; index = i; display(); });
    $('picker').appendChild(button);
    return button;
  });

  const vibButtons = ['Off', ...VIBRATION_MODES].map(name => {
    const button = document.createElement('button');
    button.textContent = t(name);
    button.dataset.v = name;
    button.addEventListener('click', () => { vibration = name; applyVibration(); refreshTools(); });
    $('t-vib').appendChild(button);
    return button;
  });

  const fieldGroup = makeFieldGroup();
  ctx.scene.add(fieldGroup);

  $('t-dipoles').addEventListener('click', () => {
    dipoles = !dipoles;
    handle.setPolarity(dipoles);
    refreshTools();
  });
  $('t-field').addEventListener('click', () => {
    field = !field;
    showField(field);
    refreshTools();
    if (field && netDipole(currentMol()).length() <= 0.05) ctx.flash(t('Nonpolar: the field cannot turn it'));
  });
  $('t-field-angle').addEventListener('input', e => {
    fieldAngle = (Number(e.target.value) * Math.PI) / 180;
    fieldGroup.rotation.z = fieldAngle;
    refreshTools();
  });
  $('f-form').addEventListener('submit', e => {
    e.preventDefault();
    try {
      custom = buildFromFormula($('f-input').value);
      $('f-error').textContent = '';
      display();
    } catch (err) {
      $('f-error').textContent = err.message;
    }
  });

  function currentMol() {
    return custom ?? MOLECULES[index];
  }

  function showField(on) {
    fieldGroup.visible = on;
    setCSSVisible(fieldGroup, on);
  }

  function applyVibration() {
    handle?.setVibration(vibration === 'Off' ? null : vibrationDisplacements(currentMol(), vibration));
  }

  function refreshTools() {
    $('t-dipoles').classList.toggle('active', dipoles);
    $('t-field').classList.toggle('active', field);
    $('t-field-row').hidden = !field;
    $('o-field').textContent = `${Math.round((fieldAngle * 180) / Math.PI)}°`;
    vibButtons.forEach(b => b.classList.toggle('active', b.dataset.v === vibration));
  }

  function display() {
    if (handle) {
      root.remove(handle.group);
      handle.dispose();
    }
    const mol = currentMol();
    handle = buildMolecule(mol);
    handle.setView(ctx.currentView());
    handle.setPolarity(dipoles);
    root.add(handle.group);
    applyVibration();
    pickerButtons.forEach((b, i) => b.classList.toggle('active', !custom && i === index));
    text();
  }

  // Everything that depends on the language; also called when the language changes.
  function text() {
    const mol = currentMol();
    ui.setTitle(`${mol.ideal ? t('Built from formula') : t(mol.name)} <span class="formula">${formulaHTML(mol.formula, mol.charge)}</span>`);
    ui.setInfo(moleculeInfoHTML(mol));
    ui.setLegend(legendFor(mol));
  }

  // Turns the molecule so its δ− end faces the + plate (dipole moment along the field).
  function alignWithField(dt) {
    const net = netDipole(currentMol());
    if (net.length() <= 0.05) return;
    handle.group.updateWorldMatrix(true, false);
    const dipoleWorld = net.transformDirection(handle.group.matrixWorld);
    const toward = new THREE.Vector3(-Math.cos(fieldAngle), -Math.sin(fieldAngle), 0);
    const full = new THREE.Quaternion().setFromUnitVectors(dipoleWorld, toward);
    root.quaternion.premultiply(new THREE.Quaternion().slerp(full, 1 - Math.exp(-dt * FIELD_TORQUE)));
  }

  refreshTools();
  showField(false);

  return {
    viewAllowed: true,
    enter() {
      display();
      showField(field);
    },
    exit() {
      root.remove(handle.group);
      handle.dispose();
      handle = null;
      showField(false);
    },
    setView(v) { handle?.setView(v); },
    relabel() {
      pickerButtons.forEach((b, i) => { b.title = t(MOLECULES[i].name); });
      vibButtons.forEach(b => { b.textContent = t(b.dataset.v); });
      $('f-error').textContent = '';
      if (handle) text();
    },
    swipe(step) {
      custom = null;
      index = (index + step + MOLECULES.length) % MOLECULES.length;
      display();
    },
    update(dt, now, input) {
      handle.update(now / 1000, ctx.view3d.pixelScale(), ctx.grid());
      if (field && !input.handControl) alignWithField(dt);
    },
    state() { return { dipoles }; },
  };
}

// Morph: CH4 -> NH3 -> H2O. One bond at a time turns into a lone pair and the H–X–H angle shrinks.
// End points use the real angles (109.5°, 106.7°, 104.5°); in between is a straight interpolation.
import * as THREE from 'three';
import { DomainRig } from '../domainRig.js';
import { element } from '../elements.js';
import { formulaHTML } from '../ui.js';
import { t as tr } from '../i18n.js';

const $ = id => document.getElementById(id);
const DEG = Math.PI / 180;
const SPEED = 0.4; // stages per second

function tetrahedral() {
  const r = Math.sqrt(8) / 3;
  const at = phi => new THREE.Vector3(r * Math.cos(phi * DEG), -1 / 3, r * Math.sin(phi * DEG));
  return [new THREE.Vector3(0, 1, 0), at(90), at(210), at(330)];
}

// Lone pair up, three bonds below it at the given H–N–H angle, in the same azimuths as the tetrahedron.
function pyramidal(angleDeg) {
  const c = Math.sqrt((Math.cos(angleDeg * DEG) + 0.5) / 1.5);
  const s = Math.sqrt(1 - c * c);
  const at = phi => new THREE.Vector3(s * Math.cos(phi * DEG), -c, s * Math.sin(phi * DEG));
  return [new THREE.Vector3(0, 1, 0), at(90), at(210), at(330)];
}

// Domains 2 and 3 stay bonds at the given angle; 0 and 1 become lone pairs, 114° apart in the
// perpendicular plane. Each keeps the side it had in the tetrahedron so the morph is smooth.
function bent(angleDeg) {
  const t = tetrahedral();
  const bisector = t[2].clone().add(t[3]).normalize();
  const across = t[2].clone().sub(t[3]).normalize();
  const lpAcross = t[0].clone().sub(t[1]).normalize();
  const h = (angleDeg / 2) * DEG;
  const l = 57 * DEG;
  const away = bisector.clone().negate();
  return [
    away.clone().multiplyScalar(Math.cos(l)).addScaledVector(lpAcross, Math.sin(l)),
    away.clone().multiplyScalar(Math.cos(l)).addScaledVector(lpAcross, -Math.sin(l)),
    bisector.clone().multiplyScalar(Math.cos(h)).addScaledVector(across, Math.sin(h)),
    bisector.clone().multiplyScalar(Math.cos(h)).addScaledVector(across, -Math.sin(h)),
  ];
}

const STAGES = [
  { el: 'C', formula: 'CH4', len: 1.087, angle: 109.5, dirs: tetrahedral(), lone: [0, 0, 0, 0],
    text: '4 bonding pairs and no lone pairs: a perfect tetrahedron at 109.5°.' },
  { el: 'N', formula: 'NH3', len: 1.012, angle: 106.7, dirs: pyramidal(106.7), lone: [1, 0, 0, 0],
    text: 'One bond became a lone pair. It repels harder than a bond, so the other three close to 106.7°.' },
  { el: 'O', formula: 'H2O', len: 0.958, angle: 104.5, dirs: bent(104.5), lone: [1, 1, 0, 0],
    text: 'Two lone pairs now. They squeeze the two remaining bonds even closer: 104.5°.' },
];

export function createMorphMode(ctx) {
  const { root, ui } = ctx;
  let rig = null;
  let t = 0;
  let target = 0;

  const panel = $('morph-panel');
  panel.innerHTML = `
    <div class="row">
      ${STAGES.map((s, i) => `<button data-stage="${i}">${formulaHTML(s.formula)}</button>`).join('')}
      <button id="m-play">Play</button>
    </div>
    <input id="m-slider" type="range" min="0" max="2" step="0.01" value="0">
    <div id="m-readout"></div>`;
  panel.querySelectorAll('[data-stage]').forEach(b => b.addEventListener('click', () => { target = Number(b.dataset.stage); }));
  $('m-play').addEventListener('click', () => { target = t < 1.99 ? 2 : 0; });
  $('m-slider').addEventListener('input', e => { t = target = Number(e.target.value); });

  function frame() {
    const k = Math.min(Math.floor(t), STAGES.length - 2);
    const f = t - k;
    const a = STAGES[k];
    const b = STAGES[k + 1];
    const near = STAGES[Math.round(t)];
    const color = new THREE.Color(element(a.el).color).lerp(new THREE.Color(element(b.el).color), f);
    const radius = THREE.MathUtils.lerp(element(a.el).radius, element(b.el).radius, f);
    rig.setCentral(color.getHex(), radius, near.el);
    const domains = a.dirs.map((dir, i) => {
      const lone = THREE.MathUtils.lerp(a.lone[i], b.lone[i], f);
      return {
        dir: dir.clone().lerp(b.dirs[i], f).normalize(),
        len: THREE.MathUtils.lerp(a.len, b.len, f),
        bond: 1 - lone,
        lone,
        el: 'H',
      };
    });
    return { angles: rig.sync(domains), near, hasLone: t > 0.01 };
  }

  const title = () => ui.setTitle(`${tr('Morph')} <span class="formula">${tr('lone pairs squeeze bond angles')}</span>`);

  return {
    viewAllowed: false,
    enter() {
      rig = new DomainRig();
      root.add(rig.group);
      title();
    },
    exit() {
      root.remove(rig.group);
      rig.dispose();
      rig = null;
    },
    relabel() { title(); },
    swipe(step) {
      target = THREE.MathUtils.clamp(Math.round(target) + step, 0, 2);
    },
    update(dt) {
      const delta = target - t;
      t += Math.sign(delta) * Math.min(Math.abs(delta), SPEED * dt);
      $('m-slider').value = t;
      $('m-play').textContent = Math.abs(target - t) > 0.001 ? tr('Playing…') : t < 1.99 ? tr('Play') : tr('Play back');
      panel.querySelectorAll('[data-stage]').forEach(btn => btn.classList.toggle('active', Math.abs(t - btn.dataset.stage) < 0.01));

      const { angles, near, hasLone } = frame();
      const angle = angles.length ? `${angles[0].toFixed(1)}°` : '—';
      $('m-readout').textContent = tr('H–{el}–H angle: {angle}', { el: near.el, angle });
      ui.setLegend({ elements: [near.el, 'H'], hasLone });
      ui.setInfo(`<h2>${formulaHTML(near.formula)}</h2><p class="hint">${tr(near.text)}</p>
        <dl>${STAGES.map(s => `<dt>${formulaHTML(s.formula)}</dt><dd>${s.angle}°${s === near ? ' ←' : ''}</dd>`).join('')}</dl>`);
    },
    state() { return { morphT: t }; },
  };
}

// Build: add bonds and lone pairs to a central atom and watch them repel into a VSEPR shape.
// The repulsion model is qualitative; angles come from the simulation, not from measurements.
import * as THREE from 'three';
import { DomainRig } from '../domainRig.js';
import { element } from '../elements.js';
import { DOMAIN_DIRECTIONS, ELECTRON_GEOMETRY, shapeName, axeNotation } from '../vsepr.js';
import { fitTemplate } from '../fitTemplate.js';
import { t } from '../i18n.js';
import { domainsText } from '../ui.js';

const $ = id => document.getElementById(id);

const CENTRALS = ['C', 'N', 'O', 'P', 'S', 'Xe'];
const OUTERS = ['H', 'F', 'Cl'];
const MAX_DOMAINS = 6;
const BOND_LENGTH = 1.1;
// Lone pairs repel this much more than bonding pairs (lone-lone > lone-bond > bond-bond).
const LONE_STRENGTH = 1.25;
const DAMPING = 0.8;
const SUBSTEPS = 4;
const STEP = 0.1;
const GRAB_RADIUS_PX = 70;
// With 5 or 6 domains, plain repulsion often gets stuck with lone pairs in the wrong places (for example
// axial instead of equatorial). A gentle pull toward the nearest correct VSEPR arrangement fixes that.
const TEMPLATE_PULL = 2;
const TEMPLATE_EVERY = 15; // substeps between refits

export function createBuildMode(ctx) {
  const { root, ui, camera } = ctx;
  let rig = null;
  let central = 'C';
  let outer = 'H';
  let domains = [];
  let dragged = null;
  // Random kicks after a change, so domains do not settle in an unstable arrangement.
  let jitter = 0;
  let targets = null;
  let stepCount = 0;

  const panel = $('build-panel');
  panel.innerHTML = `
    <div class="row"><span class="label" data-i18n>Central atom</span>${CENTRALS.map(el => `<button data-central="${el}">${el}</button>`).join('')}</div>
    <div class="row"><span class="label" data-i18n>Outer atom</span>${OUTERS.map(el => `<button data-outer="${el}">${el}</button>`).join('')}</div>
    <div class="row">
      <button id="b-add-bond" data-i18n>+ Bond</button><button id="b-add-lone" data-i18n>+ Lone pair</button>
      <button id="b-del-bond" data-i18n>− Bond</button><button id="b-del-lone" data-i18n>− Lone pair</button><button id="b-clear" data-i18n>Clear</button>
    </div>`;
  panel.querySelectorAll('[data-central]').forEach(b => b.addEventListener('click', () => { central = b.dataset.central; refreshPanel(); }));
  panel.querySelectorAll('[data-outer]').forEach(b => b.addEventListener('click', () => { outer = b.dataset.outer; refreshPanel(); }));
  $('b-add-bond').addEventListener('click', () => add('bond'));
  $('b-add-lone').addEventListener('click', () => add('lone'));
  $('b-del-bond').addEventListener('click', () => remove('bond'));
  $('b-del-lone').addEventListener('click', () => remove('lone'));
  $('b-clear').addEventListener('click', () => { domains = []; dragged = null; });

  function refreshPanel() {
    panel.querySelectorAll('[data-central]').forEach(b => b.classList.toggle('active', b.dataset.central === central));
    panel.querySelectorAll('[data-outer]').forEach(b => b.classList.toggle('active', b.dataset.outer === outer));
    const el = element(central);
    rig?.setCentral(el.color, el.radius, central);
    ui.setLegend({ elements: [central, outer], hasLone: domains.some(d => d.type === 'lone') });
  }

  // Start from the direction farthest from the existing domains.
  function freeDirection() {
    let best = null;
    let bestScore = -1;
    for (let n = 0; n < 60; n++) {
      const v = new THREE.Vector3().randomDirection();
      const score = Math.min(...domains.map(d => d.dir.distanceTo(v)), 3);
      if (score > bestScore) { best = v; bestScore = score; }
    }
    return best;
  }

  function add(type) {
    if (domains.length >= MAX_DOMAINS) {
      ctx.flash(t('Up to {n} domains', { n: MAX_DOMAINS }));
      return;
    }
    domains.push({ type, dir: freeDirection(), vel: new THREE.Vector3() });
    jitter = 0.6;
    refreshPanel();
  }

  function remove(type) {
    const i = domains.map(d => d.type).lastIndexOf(type);
    if (i < 0) return;
    if (domains[i] === dragged) dragged = null;
    domains.splice(i, 1);
    jitter = 0.4;
    refreshPanel();
  }

  function step() {
    if (domains.length < 5) targets = null;
    else if (stepCount % TEMPLATE_EVERY === 0 || targets?.length !== domains.length) {
      targets = fitTemplate(domains.map(d => d.dir.toArray()), domains.map(d => d.type === 'lone'), DOMAIN_DIRECTIONS[domains.length])
        .map(v => new THREE.Vector3(...v));
    }
    stepCount++;
    const forces = domains.map(() => new THREE.Vector3());
    for (let i = 0; i < domains.length; i++) {
      for (let j = i + 1; j < domains.length; j++) {
        const diff = domains[i].dir.clone().sub(domains[j].dir);
        const d = Math.max(diff.length(), 0.05);
        const w = (domains[i].type === 'lone' ? LONE_STRENGTH : 1) * (domains[j].type === 'lone' ? LONE_STRENGTH : 1);
        diff.multiplyScalar(w / (d * d * d));
        forces[i].add(diff);
        forces[j].sub(diff);
      }
    }
    domains.forEach((dom, i) => {
      if (dom === dragged) return;
      const f = forces[i];
      if (jitter > 0.01) f.add(new THREE.Vector3().randomDirection().multiplyScalar(jitter));
      if (targets) f.addScaledVector(targets[i].clone().sub(dom.dir), TEMPLATE_PULL);
      // Keep only the part of the force along the sphere's surface.
      f.addScaledVector(dom.dir, -f.dot(dom.dir));
      dom.vel.addScaledVector(f, STEP).multiplyScalar(DAMPING);
      dom.dir.addScaledVector(dom.vel, STEP).normalize();
    });
    jitter *= 0.97;
  }

  function tipOnScreen(dom) {
    const p = dom.dir.clone().multiplyScalar(BOND_LENGTH);
    rig.group.localToWorld(p);
    p.project(camera);
    return { x: ((p.x + 1) / 2) * window.innerWidth, y: ((1 - p.y) / 2) * window.innerHeight };
  }

  // Screen point -> direction from the central atom, by casting a ray at the sphere the domains sit on.
  function directionAt(x, y) {
    const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const center = rig.group.getWorldPosition(new THREE.Vector3());
    const radius = BOND_LENGTH * rig.group.getWorldScale(new THREE.Vector3()).x;
    const hit = ray.ray.intersectSphere(new THREE.Sphere(center, radius), new THREE.Vector3())
      ?? ray.ray.closestPointToPoint(center, new THREE.Vector3());
    const worldDir = hit.sub(center);
    const inverse = rig.group.getWorldQuaternion(new THREE.Quaternion()).invert();
    return worldDir.applyQuaternion(inverse).normalize();
  }

  function infoHTML(angles) {
    const bonding = domains.filter(d => d.type === 'bond').length;
    const lone = domains.length - bonding;
    const shape = bonding === 0 ? null : shapeName(bonding, lone);
    const rows = [
      [t('VSEPR'), bonding ? axeNotation(bonding, lone) : '—'],
      [t('Domains'), domainsText(bonding, lone)],
      [t('Electron geometry'), ELECTRON_GEOMETRY[domains.length] ? t(ELECTRON_GEOMETRY[domains.length]) : '—'],
      [t('Shape'), shape ? t(shape) : '—'],
      [t('Angles now'), angles.length ? angles.map(a => `${a.toFixed(1)}°`).join(', ') : '—'],
    ];
    return `<h2>${t('Build a shape')}</h2><dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      <p class="hint">${t('Domains push apart until they are as far from each other as they can get. Lone pairs push harder than bonds, so they squeeze the bond angles. Pinch a domain (or drag it with the mouse) to move it, then let go and watch it spring back. Angles come from a simple repulsion model.')}</p>`;
  }

  const title = () => ui.setTitle(`${t('Build')} <span class="formula">${t('VSEPR sandbox')}</span>`);

  return {
    viewAllowed: false,
    enter() {
      rig = new DomainRig();
      root.add(rig.group);
      domains = [];
      add('bond');
      add('bond');
      refreshPanel();
      title();
    },
    exit() {
      root.remove(rig.group);
      rig.dispose();
      rig = null;
      dragged = null;
    },
    relabel() {
      title();
      refreshPanel();
    },
    update() {
      for (let n = 0; n < SUBSTEPS; n++) step();
      const angles = rig.sync(domains.map(d => ({
        dir: d.dir,
        len: BOND_LENGTH,
        bond: d.type === 'bond' ? 1 : 0,
        lone: d.type === 'lone' ? 1 : 0,
        el: outer,
      })));
      ui.setInfo(infoHTML(angles));
    },
    tryGrab(x, y) {
      let best = null;
      let bestDist = GRAB_RADIUS_PX;
      for (const dom of domains) {
        const p = tipOnScreen(dom);
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < bestDist) { best = dom; bestDist = d; }
      }
      dragged = best;
      return Boolean(best);
    },
    drag(x, y) {
      if (!dragged) return;
      dragged.dir.copy(directionAt(x, y));
      dragged.vel.set(0, 0, 0);
    },
    release() {
      dragged = null;
      jitter = 0.15;
    },
    state() { return { buildCount: domains.length }; },
  };
}

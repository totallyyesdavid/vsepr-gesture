import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { element } from './elements.js';
import { t } from './i18n.js';
import { perpendicular } from './vecutil.js';
import { buildElectronCloud } from './electrons.js';
import { bondDipoles, netDipole, partialCharges } from './polarity.js';

export const LONE_PAIR_LOBE_HEX = 0xd27dff;
const BOND_HEX = 0xb8bcc4;
const DIPOLE_HEX = 0xffa64d;
const NET_DIPOLE_HEX = 0xff5f5f;
const BOND_RADIUS = 0.07;
const MULTI_BOND_RADIUS = 0.045;
const MULTI_BOND_OFFSET = 0.07;
// Molecules larger than this (center to outermost atom surface) are scaled down to fit the view.
const FIT_RADIUS = 1.3;
const LABEL_GAP = 0.3;
// Exaggerated so the motion is visible.
const VIB_AMPLITUDE = 0.12;
const VIB_FREQUENCY = 1.2;

const UP = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  container.appendChild(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.domElement.style.position = 'absolute';
  labelRenderer.domElement.style.inset = '0';
  labelRenderer.domElement.style.pointerEvents = 'none';
  container.appendChild(labelRenderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x15171c);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404050, 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 2.0);
  key.position.set(3, 4, 5);
  scene.add(key);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0, 4.5);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.4, 0.2));
  composer.addPass(new OutputPass());
  let bloomOn = false;

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h);
    labelRenderer.setSize(w, h);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  return {
    scene,
    camera,
    controls,
    render() {
      if (bloomOn) composer.render();
      else renderer.render(scene, camera);
      labelRenderer.render(scene, camera);
    },
    setBloom(on) {
      bloomOn = on;
      scene.background?.set(on ? 0x07080b : 0x15171c);
    },
    // The intro shows a page element behind the molecule, so the canvas must not paint its own backdrop.
    setTransparent(on) {
      scene.background = on ? null : new THREE.Color(bloomOn ? 0x07080b : 0x15171c);
    },
    // Device pixels per world unit at distance 1 from the camera.
    pixelScale() {
      return renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    },
  };
}

// CSS2DRenderer ignores a hidden parent, so labels must be shown and hidden one by one.
export function setCSSVisible(object, visible) {
  object.traverse(o => {
    if (o.isCSS2DObject) o.visible = visible;
  });
}

export function makeLabel(text, position, className = 'angle-label') {
  const div = document.createElement('div');
  div.className = className;
  div.textContent = text;
  const label = new CSS2DObject(div);
  label.position.copy(position);
  return label;
}

export function makeArrow(from, to, color, radius) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  dir.normalize();
  const head = Math.min(len * 0.4, radius * 6);
  const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.5 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len - head, 12), material);
  shaft.position.copy(from).addScaledVector(dir, (len - head) / 2);
  shaft.quaternion.setFromUnitVectors(UP, dir);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.4, head, 16), material);
  cone.position.copy(from).addScaledVector(dir, len - head / 2);
  cone.quaternion.setFromUnitVectors(UP, dir);
  const group = new THREE.Group();
  group.add(shaft, cone);
  return group;
}

// Arc in the plane of the three atoms, from bond j->i to bond j->k.
function makeAngleMarker(pi, pj, pk, value, radius) {
  const a = new THREE.Vector3().subVectors(pi, pj).normalize();
  const b = new THREE.Vector3().subVectors(pk, pj).normalize();
  const theta = a.angleTo(b);
  const group = new THREE.Group();

  if (theta > Math.PI - 1e-3) {
    // Straight angle: no plane to draw the arc in, so only place the label beside the center.
    const label = makeLabel(`${value}°`, pj.clone().addScaledVector(perpendicular(a), radius + 0.15));
    group.add(label);
    return { group, label, value };
  }

  const w = b.clone().addScaledVector(a, -a.dot(b)).normalize();
  const points = [];
  const steps = 48;
  for (let s = 0; s <= steps; s++) {
    const t = (theta * s) / steps;
    points.push(pj.clone()
      .addScaledVector(a, radius * Math.cos(t))
      .addScaledVector(w, radius * Math.sin(t)));
  }
  group.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: 0xffd866 }),
  ));
  const mid = a.clone().add(b).normalize();
  const label = makeLabel(`${value}°`, pj.clone().addScaledVector(mid, radius + 0.2));
  group.add(label);
  return { group, label, value };
}

// Returns a handle for one molecule: its group plus display switches, per-frame update and cleanup.
export function buildMolecule(mol) {
  const group = new THREE.Group();
  const stick = new THREE.Group();
  const labels = new THREE.Group();
  const atomLabels = new THREE.Group();
  const polarity = new THREE.Group();
  const cloud = buildElectronCloud(mol);
  group.add(stick, cloud.points, labels, atomLabels, polarity);

  const base = mol.atoms.map(atom => new THREE.Vector3(...atom.pos));
  const current = base.map(p => p.clone());

  const atomMeshes = mol.atoms.map((atom, i) => {
    const { color, radius } = element(atom.el);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 48, 32),
      new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.0 }),
    );
    stick.add(mesh);
    return mesh;
  });
  const atomLabelObjects = mol.atoms.map((atom, i) => {
    const label = makeLabel(atom.el, base[i], 'atom-label');
    atomLabels.add(label);
    return label;
  });

  // Unit-height cylinders, stretched to the bond length each time atoms move.
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 24);
  const bondMaterial = new THREE.MeshStandardMaterial({ color: BOND_HEX, roughness: 0.5 });
  const bondParts = [];
  for (const [i, j, order = 1] of mol.bonds) {
    const side = perpendicular(base[j].clone().sub(base[i]).normalize());
    for (let line = 0; line < order; line++) {
      const offset = order === 1 ? 0 : (line - (order - 1) / 2) * 2 * MULTI_BOND_OFFSET;
      const mesh = new THREE.Mesh(cylinder, bondMaterial);
      stick.add(mesh);
      bondParts.push({ mesh, i, j, shift: side.clone().multiplyScalar(offset), radius: order === 1 ? BOND_RADIUS : MULTI_BOND_RADIUS });
    }
  }

  const lobeGeometry = new THREE.SphereGeometry(1, 32, 24);
  const lobeMaterial = new THREE.MeshStandardMaterial({
    color: LONE_PAIR_LOBE_HEX, transparent: true, opacity: 0.45, roughness: 0.4, depthWrite: false,
  });
  const lobes = (mol.lonePairs ?? []).map(({ atom, dir }) => {
    const axis = new THREE.Vector3(...dir);
    const mesh = new THREE.Mesh(lobeGeometry, lobeMaterial);
    mesh.scale.set(0.24, 0.24, 0.42);
    mesh.quaternion.setFromUnitVectors(Z, axis);
    stick.add(mesh);
    return { mesh, atom, offset: axis.multiplyScalar(element(mol.atoms[atom].el).radius + 0.3) };
  });

  function applyPositions() {
    atomMeshes.forEach((mesh, i) => mesh.position.copy(current[i]));
    atomLabelObjects.forEach((label, i) => label.position.copy(current[i]));
    for (const b of bondParts) {
      const dir = new THREE.Vector3().subVectors(current[b.j], current[b.i]);
      b.mesh.scale.set(b.radius, dir.length(), b.radius);
      b.mesh.position.copy(current[b.i]).addScaledVector(dir, 0.5).add(b.shift);
      b.mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
    }
    for (const l of lobes) l.mesh.position.copy(current[l.atom]).add(l.offset);
  }
  applyPositions();

  const angleMarkers = [];
  const placedLabels = [];
  for (const { atoms: [i, j, k], value } of mol.angles) {
    const marker = makeAngleMarker(base[i], base[j], base[k], value, element(mol.atoms[j].el).radius + 0.2);
    // Two angles can share a bisector (e.g. SF4's 173.1° and 101.6°): push later labels farther out.
    const outward = marker.label.position.clone().sub(base[j]).normalize();
    for (let n = 0; n < 6 && placedLabels.some(p => p.distanceTo(marker.label.position) < LABEL_GAP); n++) {
      marker.label.position.addScaledVector(outward, LABEL_GAP);
    }
    placedLabels.push(marker.label.position);
    labels.add(marker.group);
    angleMarkers.push(marker);
  }

  // Polarity: bond dipole arrows beside each bond, a net dipole arrow, and δ+/δ− labels.
  for (const d of bondDipoles(mol)) {
    const mag = d.vector.length();
    if (mag < 0.1) continue;
    const dir = d.vector.clone().normalize();
    const along = d.end.clone().sub(d.start);
    const mid = d.start.clone().addScaledVector(along, 0.5).add(perpendicular(along.clone().normalize()).multiplyScalar(0.2));
    const half = along.length() * 0.25;
    polarity.add(makeArrow(
      mid.clone().addScaledVector(dir, -half), mid.clone().addScaledVector(dir, half),
      DIPOLE_HEX, 0.015 + 0.012 * Math.min(mag, 2),
    ));
  }
  const net = netDipole(mol);
  if (net.length() > 0.05) {
    const dir = net.clone().normalize();
    const r0 = element(mol.atoms[0].el).radius + 0.08;
    const tip = dir.clone().multiplyScalar(r0 + Math.min(0.5 + 0.35 * net.length(), 1.3));
    polarity.add(makeArrow(dir.clone().multiplyScalar(r0), tip, NET_DIPOLE_HEX, 0.04));
    const netLabel = makeLabel(t('net dipole'), tip.clone().addScaledVector(dir, 0.2), 'dipole-label');
    // Retranslated by applyStatic when the language changes.
    netLabel.element.dataset.i18n = '';
    netLabel.element.dataset.en = 'net dipole';
    polarity.add(netLabel);
  }
  partialCharges(mol).forEach((q, i) => {
    if (Math.abs(q) < 0.1) return;
    const r = element(mol.atoms[i].el).radius;
    const out = i === 0 ? new THREE.Vector3(0.7, 0.9, 0).normalize() : base[i].clone().normalize();
    polarity.add(makeLabel(q > 0 ? 'δ+' : 'δ−', base[i].clone().addScaledVector(out, r + 0.16),
      q > 0 ? 'charge-label plus' : 'charge-label minus'));
  });

  const extent = Math.max(...mol.atoms.map((atom, i) => base[i].length() + element(atom.el).radius));
  group.scale.setScalar(Math.min(1, FIT_RADIUS / extent));
  // A slight tilt so the default view shows depth instead of looking straight down an axis.
  group.rotation.set(0.3, -0.5, 0);

  let view = 'stick';
  let showPolarity = false;
  let vibration = null;
  let angleDisplay = 'all';
  const offsets = mol.atoms.map(() => new THREE.Vector3());

  function refresh() {
    stick.visible = view === 'stick';
    cloud.points.visible = view === 'electron';
    setCSSVisible(atomLabels, view === 'stick');
    polarity.visible = showPolarity;
    setCSSVisible(polarity, showPolarity);
    angleMarkers.forEach((m, k) => {
      const single = typeof angleDisplay === 'object';
      // Angles are hidden while vibrating because they would be wrong mid-motion.
      const show = !vibration && (angleDisplay === 'all' || (single && angleDisplay.index === k));
      m.group.visible = show;
      m.label.visible = show;
      m.label.element.textContent = single && !angleDisplay.reveal ? '?' : `${m.value}°`;
    });
  }
  refresh();

  return {
    group,
    mol,
    setView(v) { view = v; refresh(); },
    setPolarity(on) { showPolarity = on; refresh(); },
    // disps: one direction per atom from vibrationDisplacements(), or null to stop.
    setVibration(disps) {
      vibration = disps;
      if (!disps) {
        current.forEach((p, i) => p.copy(base[i]));
        offsets.forEach(o => o.set(0, 0, 0));
        applyPositions();
      }
      refresh();
    },
    // 'all', 'none', or { index, reveal } to show a single angle, as "?" until revealed.
    setAngleDisplay(mode) { angleDisplay = mode; refresh(); },
    update(time, pixelScale, grid) {
      if (vibration) {
        const s = VIB_AMPLITUDE * Math.sin(2 * Math.PI * VIB_FREQUENCY * time);
        vibration.forEach((d, i) => {
          offsets[i].copy(d).multiplyScalar(s);
          current[i].copy(base[i]).add(offsets[i]);
        });
        applyPositions();
      }
      cloud.update(time, pixelScale, grid, vibration ? offsets : null);
    },
    dispose() {
      group.traverse(obj => {
        obj.geometry?.dispose();
        obj.material?.dispose();
        if (obj.isCSS2DObject) obj.element.remove();
      });
    },
  };
}

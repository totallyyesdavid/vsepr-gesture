// Draws a central atom with electron domains (bonds and lone pairs) that can move every frame.
// Used by the Build and Morph modes, where geometry changes continuously.
import * as THREE from 'three';
import { element } from './elements.js';
import { makeLabel, setCSSVisible, LONE_PAIR_LOBE_HEX } from './scene.js';
import { perpendicular } from './vecutil.js';

const BOND_RADIUS = 0.07;
const UP = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

export class DomainRig {
  group = new THREE.Group();
  slots = [];
  angleLabels = [];

  constructor() {
    this.sphere = new THREE.SphereGeometry(1, 40, 28);
    this.cylinder = new THREE.CylinderGeometry(1, 1, 1, 20);
    this.bondMaterial = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, roughness: 0.5 });
    this.lobeMaterial = new THREE.MeshStandardMaterial({
      color: LONE_PAIR_LOBE_HEX, transparent: true, opacity: 0.45, roughness: 0.4, depthWrite: false,
    });
    this.centralMaterial = new THREE.MeshStandardMaterial({ roughness: 0.35 });
    this.central = new THREE.Mesh(this.sphere, this.centralMaterial);
    this.centralLabel = makeLabel('', new THREE.Vector3(), 'atom-label');
    this.group.add(this.central, this.centralLabel);
    this.centralRadius = 0.3;
    // Same default tilt as buildMolecule, so the view shows depth.
    this.group.rotation.set(0.3, -0.5, 0);
  }

  setCentral(colorHex, radius, symbol) {
    this.centralMaterial.color.setHex(colorHex);
    this.central.scale.setScalar(radius);
    this.centralRadius = radius;
    this.centralLabel.element.textContent = symbol;
  }

  slot(k) {
    while (this.slots.length <= k) {
      const s = {
        bond: new THREE.Mesh(this.cylinder, this.bondMaterial),
        atomMaterial: new THREE.MeshStandardMaterial({ roughness: 0.35 }),
        lobe: new THREE.Mesh(this.sphere, this.lobeMaterial),
        label: makeLabel('', new THREE.Vector3(), 'atom-label'),
      };
      s.atom = new THREE.Mesh(this.sphere, s.atomMaterial);
      this.group.add(s.bond, s.atom, s.lobe, s.label);
      this.slots.push(s);
    }
    return this.slots[k];
  }

  // domains: [{ dir: unit Vector3, len, bond: 0..1, lone: 0..1, el }]. bond and lone are blend weights,
  // so a domain can fade from a bonded atom into a lone pair. Returns the distinct bond angles shown.
  sync(domains) {
    domains.forEach((d, k) => {
      const s = this.slot(k);
      const tip = d.dir.clone().multiplyScalar(d.len);
      s.bond.visible = d.bond > 0.01;
      s.atom.visible = d.bond > 0.01;
      s.label.visible = d.bond > 0.5;
      if (s.bond.visible) {
        const el = element(d.el);
        s.bond.scale.set(BOND_RADIUS * d.bond, d.len, BOND_RADIUS * d.bond);
        s.bond.position.copy(tip).multiplyScalar(0.5);
        s.bond.quaternion.setFromUnitVectors(UP, d.dir);
        s.atomMaterial.color.setHex(el.color);
        s.atom.scale.setScalar(el.radius * d.bond);
        s.atom.position.copy(tip);
        s.label.position.copy(tip);
        s.label.element.textContent = d.el;
      }
      s.lobe.visible = d.lone > 0.01;
      if (s.lobe.visible) {
        s.lobe.scale.set(0.24 * d.lone, 0.24 * d.lone, 0.42 * d.lone);
        s.lobe.quaternion.setFromUnitVectors(Z, d.dir);
        s.lobe.position.copy(d.dir).multiplyScalar(this.centralRadius + 0.3 * d.lone);
      }
    });
    for (let k = domains.length; k < this.slots.length; k++) {
      const s = this.slots[k];
      s.bond.visible = s.atom.visible = s.lobe.visible = s.label.visible = false;
    }
    return this.syncAngles(domains);
  }

  syncAngles(domains) {
    const bonded = domains.filter(d => d.bond > 0.5);
    const found = [];
    for (let a = 0; a < bonded.length; a++) {
      for (let b = a + 1; b < bonded.length; b++) {
        const value = (bonded[a].dir.angleTo(bonded[b].dir) * 180) / Math.PI;
        // Treat angles within a degree as the same value, so near-symmetric shapes show one label.
        if (found.some(f => Math.abs(f.value - value) < 1)) continue;
        found.push({ value, a: bonded[a].dir, b: bonded[b].dir });
      }
    }
    found.sort((x, y) => x.value - y.value);
    const placed = [];
    found.forEach((f, k) => {
      while (this.angleLabels.length <= k) {
        const label = makeLabel('', new THREE.Vector3());
        this.group.add(label);
        this.angleLabels.push(label);
      }
      const label = this.angleLabels[k];
      const mid = f.value > 179 ? perpendicular(f.a) : f.a.clone().add(f.b).normalize();
      const pos = mid.multiplyScalar(this.centralRadius + 0.45);
      for (let n = 0; n < 6 && placed.some(p => p.distanceTo(pos) < 0.3); n++) pos.addScaledVector(pos.clone().normalize(), 0.3);
      placed.push(pos);
      label.position.copy(pos);
      label.element.textContent = `${f.value.toFixed(1)}°`;
      label.visible = true;
    });
    for (let k = found.length; k < this.angleLabels.length; k++) this.angleLabels[k].visible = false;
    return found.map(f => Math.round(f.value * 10) / 10);
  }

  setLabelsVisible(on) {
    setCSSVisible(this.group, on);
  }

  dispose() {
    this.group.traverse(obj => {
      obj.material?.dispose();
      if (obj.isCSS2DObject) obj.element.remove();
    });
    this.sphere.dispose();
    this.cylinder.dispose();
  }
}

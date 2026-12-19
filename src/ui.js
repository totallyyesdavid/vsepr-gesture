// Shared page UI: title, mode tabs, view toggle, color key and info panel.
import { element } from './elements.js';
import { BOND_HEX, LONE_PAIR_HEX } from './electrons.js';
import { LONE_PAIR_LOBE_HEX } from './scene.js';
import { axeNotation } from './vsepr.js';
import { isPolar } from './polarity.js';
import { t } from './i18n.js';

const $ = id => document.getElementById(id);

const hex = n => `#${n.toString(16).padStart(6, '0')}`;
const swatch = (color, label) => `<li><i style="background:${hex(color)}"></i>${label}</li>`;

export function formulaHTML(formula, charge = 0) {
  let html = formula.replace(/(\d+)/g, '<sub>$1</sub>');
  if (charge) html += `<sup>${Math.abs(charge) > 1 ? Math.abs(charge) : ''}${charge > 0 ? '+' : '−'}</sup>`;
  return html;
}

export function domainsText(bonding, lone) {
  return t(lone === 1 ? '{b} bonding, {l} lone pair' : '{b} bonding, {l} lone pairs', { b: bonding, l: lone });
}

export function moleculeInfoHTML(mol) {
  const bonding = mol.bonds.length;
  const lone = mol.lonePairs.length;
  const polar = isPolar(mol);
  const rows = [
    [t('Domains'), domainsText(bonding, lone)],
    [t('Electron geometry'), t(mol.electronGeometry)],
    [t('Shape'), t(mol.shape)],
    [t('Bond angles'), mol.angles.map(a => `${a.value}°`).join(', ') + (mol.ideal ? ` ${t('(ideal)')}` : '')],
    [t('Polarity'), polar ? t('Polar: the dipoles do not cancel') : t('Nonpolar: the dipoles cancel')],
  ];
  if (mol.ideal) rows.push([t('Note'), t('Built from the formula: ideal angles, estimated bond lengths.')]);
  if (mol.note) rows.push(['', t(mol.note)]);
  const notation = axeNotation(bonding, lone).replace(/\d+/g, n => `<sub>${n}</sub>`);
  return `<h2>${mol.ideal ? '' : `${t(mol.name)} `}${formulaHTML(mol.formula, mol.charge)}</h2>
    <div class="notation">${notation}</div><div class="notation-caption">${t('VSEPR notation')}</div>
    <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}

export function legendFor(mol) {
  return { elements: [...new Set(mol.atoms.map(a => a.el))], hasLone: mol.lonePairs.length > 0 };
}

function legendHTML({ elements, hasLone }, view) {
  const items = [];
  const named = el => t('{name} ({el})', { name: t(element(el).name), el });
  if (view === 'electron') {
    items.push(swatch(BOND_HEX, t('Bonding electrons (shared)')));
    if (hasLone) items.push(swatch(LONE_PAIR_HEX, t('Lone pairs (nonbonding)')));
    for (const el of elements) items.push(swatch(element(el).color, t('{atom} core and shell', { atom: named(el) })));
    return `<h3>${t('Electron cloud colors')}</h3><ul>${items.join('')}</ul>
      <p>${t('Brighter means more electron density. Shared electrons sit closer to the more electronegative atom.')}</p>`;
  }
  for (const el of elements) items.push(swatch(element(el).color, named(el)));
  if (hasLone) items.push(swatch(LONE_PAIR_LOBE_HEX, t('Lone pair')));
  return `<h3>${t('Atom colors')}</h3><ul>${items.join('')}</ul>`;
}

export function createUI({ onMode, onView }) {
  const modeButtons = [...document.querySelectorAll('#modetabs button')];
  modeButtons.forEach(b => b.addEventListener('click', () => onMode(b.dataset.mode)));
  const viewButtons = [...document.querySelectorAll('#viewtoggle button[data-view]')];
  viewButtons.forEach(b => b.addEventListener('click', () => onView(b.dataset.view)));

  let legend = null;
  let view = 'stick';
  let electronAllowed = true;
  // Skips DOM writes when nothing changed; modes call these every frame.
  const last = {};
  function setHTML(id, html) {
    if (last[id] === html) return;
    last[id] = html;
    $(id).innerHTML = html;
  }
  function renderLegend() {
    $('legend').hidden = !legend;
    if (legend) setHTML('legend', legendHTML(legend, view));
  }
  function renderElectronTitle() {
    const electron = viewButtons.find(b => b.dataset.view === 'electron');
    electron.disabled = !electronAllowed;
    electron.title = electronAllowed ? '' : t('Ball and stick only in this mode');
  }

  return {
    setTitle(html) { setHTML('title', html); },
    setInfo(html) {
      $('info').hidden = !html;
      if (html) setHTML('info', html);
    },
    // { elements, hasLone } or null to hide.
    setLegend(spec) { legend = spec; renderLegend(); },
    showView(v, allowed) {
      view = v;
      electronAllowed = allowed;
      viewButtons.forEach(b => b.classList.toggle('active', b.dataset.view === v));
      renderElectronTitle();
      renderLegend();
    },
    showMode(name) {
      modeButtons.forEach(b => b.classList.toggle('active', b.dataset.mode === name));
      document.querySelectorAll('[data-mode-panel]').forEach(el => {
        el.hidden = el.dataset.modePanel !== name;
      });
    },
    // Redraw text that was built from the previous language.
    relabel() {
      renderLegend();
      renderElectronTitle();
    },
  };
}

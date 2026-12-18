// Finds where the ideal VSEPR arrangement sits closest to a set of domain directions: the best rotation
// (Horn's quaternion method) over every way of putting lone pairs in lone-pair slots and bonds in bond slots.
// Plain arrays, no three.js, so it can be tested outside the browser.

function permutations(items) {
  if (items.length <= 1) return [items];
  return items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map(p => [x, ...p]));
}

function rotate([w, x, y, z], v) {
  const u = [x, y, z];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const c1 = cross(u, v);
  const c2 = cross(u, c1);
  return v.map((vi, k) => vi + 2 * w * c1[k] + 2 * c2[k]);
}

// Rotation q that best maps template vectors t[i] onto d[i]; also returns the fit score (higher is better).
function bestRotation(t, d) {
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  t.forEach((ti, i) => { for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) S[a][b] += ti[a] * d[i][b]; });
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S;
  const N = [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
  ];
  // Power iteration on N + nI (shifted so every eigenvalue is positive) finds the largest eigenvector.
  const shift = t.length;
  let q = [1, 0.3, 0.2, 0.1];
  for (let it = 0; it < 80; it++) {
    const next = N.map((row, r) => row.reduce((s, v, c) => s + v * q[c], 0) + shift * q[r]);
    const len = Math.hypot(...next);
    q = next.map(v => v / len);
  }
  const score = N.reduce((s, row, r) => s + q[r] * row.reduce((s2, v, c) => s2 + v * q[c], 0), 0);
  return { q, score };
}

// dirs: unit [x,y,z] per domain. isLone: boolean per domain. template: slots, lone-pair slots first.
// Returns the ideal direction for each domain.
export function fitTemplate(dirs, isLone, template) {
  const lone = dirs.map((_, i) => i).filter(i => isLone[i]);
  const bond = dirs.map((_, i) => i).filter(i => !isLone[i]);
  const loneSlots = template.slice(0, lone.length);
  const bondSlots = template.slice(lone.length);
  let best = null;
  for (const lp of permutations(loneSlots)) {
    for (const bp of permutations(bondSlots)) {
      const t = [...lp, ...bp];
      const d = [...lone, ...bond].map(i => dirs[i]);
      const { q, score } = bestRotation(t, d);
      if (!best || score > best.score) best = { q, score, t };
    }
  }
  const out = [];
  [...lone, ...bond].forEach((domain, k) => { out[domain] = rotate(best.q, best.t[k]); });
  return out;
}

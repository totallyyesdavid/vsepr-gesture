import * as THREE from 'three';
import { createScene } from './scene.js';
import { HandTracker, drawHand } from './handTracker.js';
import { HandRotationController, PinchDetector, handScale, pinchRatio } from './controls.js';
import { GestureDetector, handPose } from './gestures.js';
import { FingerPointer, toScreen } from './pointer.js';
import { TwoHandController, fingerVAngle } from './twoHands.js';
import { createUI } from './ui.js';
import { Tutorial, ADVANCED_STEPS } from './tutorial.js';
import { Intro } from './intro.js';
import { MOLECULES } from './molecules.js';
import { t, applyStatic, onLanguage, setLang } from './i18n.js';
import { createExploreMode } from './modes/explore.js';
import { createBuildMode } from './modes/build.js';
import { createMorphMode } from './modes/morph.js';
import { createQuizMode } from './modes/quiz.js';

const $ = id => document.getElementById(id);
const video = $('video');
const overlay = $('overlay');
const overlayCtx = overlay.getContext('2d');

// Status values are kept as translation keys so they can be redrawn when the language changes.
const statuses = {};
function paintAllStatuses() {
  Object.keys(statuses).forEach(paintStatus);
}
function paintStatus(id) {
  const { key, cls, params, suffix } = statuses[id];
  const el = $(id);
  el.textContent = t(key, params) + suffix;
  el.className = cls;
}
function setStatus(id, key, cls = '', params = null, suffix = '') {
  statuses[id] = { key, cls, params, suffix };
  paintStatus(id);
}
for (const [id, key] of [['s-camera', 'starting'], ['s-model', 'loading'], ['s-hand', 'none'], ['s-pinch', 'no'], ['s-gesture', 'none'], ['s-fps', '0']]) {
  setStatus(id, key);
}

let flashTimer = null;
function flash(text) {
  const el = $('flash');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => el.classList.remove('show'), 900);
}

const view3d = createScene($('viewport'));
const { scene, camera, controls } = view3d;

// Hands rotate and scale this root; each mode puts its content beneath it.
const root = new THREE.Group();
scene.add(root);

// Debug panel
const inputs = { close: $('i-close'), release: $('i-release'), smooth: $('i-smooth'), pixel: $('i-pixel') };
const controller = new HandRotationController(root, camera, {
  closeThreshold: +inputs.close.value,
  releaseThreshold: +inputs.release.value,
  smoothing: +inputs.smooth.value / 1000,
});
const secondPinch = new PinchDetector(+inputs.close.value, +inputs.release.value);

function syncSettings(changed) {
  let close = +inputs.close.value;
  let release = +inputs.release.value;
  // Hysteresis needs release above close; move the other slider instead of rejecting the input.
  if (release < close) {
    if (changed === inputs.close) inputs.release.value = release = close;
    else inputs.close.value = close = release;
  }
  controller.setThresholds(close, release);
  secondPinch.closeThreshold = close;
  secondPinch.releaseThreshold = release;
  controller.setSmoothing(+inputs.smooth.value / 1000);
  $('o-close').textContent = close.toFixed(2);
  $('o-release').textContent = release.toFixed(2);
  $('o-smooth').textContent = `${inputs.smooth.value} ms`;
  $('o-pixel').textContent = (+inputs.pixel.value).toFixed(3);
}
Object.values(inputs).forEach(input => input.addEventListener('input', () => syncSettings(input)));
syncSettings();

// Modes
const pick = id => $('picker').children[MOLECULES.findIndex(m => m.id === id)].click();
const intro = new Intro({
  beforeStart: () => { setMode('explore'); setView('stick'); view3d.setTransparent(true); },
  onStep: (step, first) => { pick(step.mol); popT = first ? -1.2 : 0; },
  onFinish: () => { view3d.setTransparent(false); pick('water'); startReset(); setTimeout(() => tutorial.open(), 700); },
});
const tutorial = new Tutorial();
tutorial.onStep = step => step.mode && setMode(step.mode);
$('tut-open').addEventListener('click', () => intro.start());
let view = 'stick';
let mode = null;
let modeName = null;

const ui = createUI({ onMode: name => setMode(name), onView: v => setView(v) });

const ctx = {
  root,
  scene,
  camera,
  view3d,
  ui,
  flash,
  currentView: () => (mode?.viewAllowed ? view : 'stick'),
  grid: () => +inputs.pixel.value,
  notify: name => tutorial.notify(name),
};

const modes = {
  explore: createExploreMode(ctx),
  build: createBuildMode(ctx),
  morph: createMorphMode(ctx),
  quiz: createQuizMode(ctx),
};

document.querySelectorAll('[data-lang]').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
onLanguage(() => {
  paintAllStatuses();
  paintCameraUI();
  ui.relabel();
  mode.relabel?.();
  tutorial.relabel();
  intro.relabel();
  paintAdvancedUI();
});
applyStatic();

function setMode(name) {
  if (name === modeName) return;
  mode?.exit();
  root.quaternion.identity();
  root.scale.setScalar(1);
  resetAnim = null;
  modeName = name;
  mode = modes[name];
  ui.showMode(name);
  mode.enter();
  applyView();
}

function setView(v) {
  view = v;
  applyView();
}

function applyView() {
  const v = ctx.currentView();
  mode.setView?.(v);
  view3d.setBloom(v === 'electron');
  ui.showView(v, mode.viewAllowed);
}

// During the intro the molecule turns to follow the cursor, and sways gently until the cursor first moves.
const cursor = { x: 0.5, y: 0.5, moved: false };
window.addEventListener('pointermove', e => {
  cursor.x = e.clientX / innerWidth;
  cursor.y = e.clientY / innerHeight;
  cursor.moved = true;
});
const introTurn = { yaw: 0, pitch: 0 };
const introEuler = new THREE.Euler();
let popT = 1; // seconds since the molecule last popped in; negative while the cloud is still forming
const easeOutBack = x => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2;
let resetAnim = null;
setMode('explore');

// Advanced (off by default) unlocks Build, Morph, Quiz, the tools and the settings.
let advanced = false;
function paintAdvancedUI() {
  const button = $('advanced-toggle');
  button.textContent = advanced ? t('Advanced: on') : t('Advanced: off');
  button.classList.toggle('active', advanced);
}
function setAdvanced(on) {
  advanced = on;
  document.body.classList.toggle('advanced', on);
  if (!on) {
    setMode('explore');
    tutorial.closeAdvanced();
  }
  paintAdvancedUI();
  if (on) {
    tutorial.notify('advanced'); // finishes the basic tutorial's last step, which closes it
    setTimeout(() => advanced && tutorial.open(ADVANCED_STEPS), 700);
  }
}
$('advanced-toggle').addEventListener('click', () => setAdvanced(!advanced));
paintAdvancedUI();

intro.start();

window.addEventListener('keydown', e => {
  if (e.target.matches('input')) return;
  if (e.key === 'ArrowRight') mode.swipe?.(1);
  if (e.key === 'ArrowLeft') mode.swipe?.(-1);
});

// Mouse dragging of domains in Build. Capture phase, so it runs before OrbitControls sees the click.
let mouseGrab = false;
$('viewport').addEventListener('pointerdown', e => {
  if (mode.tryGrab?.(e.clientX, e.clientY)) {
    mouseGrab = true;
    e.stopPropagation();
  }
}, { capture: true });
window.addEventListener('pointermove', e => { if (mouseGrab) mode.drag(e.clientX, e.clientY); });
window.addEventListener('pointerup', () => {
  if (!mouseGrab) return;
  mouseGrab = false;
  mode.release();
});

// Fist gesture: ease the molecule back to its starting orientation and size.
function startReset() {
  resetAnim = { t: 0, q: root.quaternion.clone(), s: root.scale.x };
}
function stepReset(dt) {
  if (!resetAnim) return;
  resetAnim.t = Math.min(1, resetAnim.t + dt / 0.6);
  const e = 1 - Math.pow(1 - resetAnim.t, 3);
  root.quaternion.slerpQuaternions(resetAnim.q, new THREE.Quaternion(), e);
  root.scale.setScalar(THREE.MathUtils.lerp(resetAnim.s, 1, e));
  if (resetAnim.t === 1) resetAnim = null;
}

// Camera
let cameraReady = false;
let cameraBusy = false;
let stream = null;

function paintCameraUI() {
  const button = $('camera-toggle');
  button.textContent = cameraReady ? t('Camera: on') : t('Camera: off');
  button.classList.toggle('active', cameraReady);
  $('preview-off').hidden = cameraReady || cameraBusy;
}

async function startCamera() {
  if (cameraBusy || cameraReady) return;
  cameraBusy = true;
  paintCameraUI();
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('s-camera', 'not supported (use localhost)', 'bad');
      tutorial.setCameraAvailable(false);
      return;
    }
    setStatus('s-camera', 'requesting permission');
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480, facingMode: 'user' },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    overlay.width = video.videoWidth;
    overlay.height = video.videoHeight;
    cameraReady = true;
    setStatus('s-camera', 'live', 'good');
    tutorial.setCameraAvailable(true);
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      if (stream) stopCamera('stopped');
    });
  } catch (err) {
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    const messages = {
      NotAllowedError: 'permission denied',
      NotFoundError: 'no camera found',
      NotReadableError: 'camera in use by another app',
    };
    setStatus('s-camera', messages[err.name] ?? 'error: {message}', 'bad', { message: err.message });
    tutorial.setCameraAvailable(false);
  } finally {
    cameraBusy = false;
    paintCameraUI();
  }
}

// Turns the camera off and lets go of anything the hands were holding.
function stopCamera(status = 'off') {
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  video.srcObject = null;
  cameraReady = false;
  overlayCtx.clearRect(0, 0, overlay.width, overlay.height);
  releaseHands();
  setStatus('s-camera', status, status === 'off' ? '' : 'bad');
  for (const [id, key] of [['s-hand', 'none'], ['s-pinch', 'no'], ['s-gesture', 'none'], ['s-fps', '0']]) setStatus(id, key);
  tutorial.setCameraAvailable(false);
  paintCameraUI();
}

$('camera-toggle').addEventListener('click', () => (cameraReady ? stopCamera() : startCamera()));

// Hand model
const tracker = new HandTracker();
let trackerReady = false;

async function startTracker() {
  try {
    await tracker.init();
    trackerReady = true;
    setStatus('s-model', 'ready ({delegate})', 'good', { delegate: tracker.delegate });
  } catch (err) {
    console.error(err);
    setStatus('s-model', 'failed to load', 'bad');
  }
}

startCamera();
startTracker();

// Hand input
const gestures = new GestureDetector();
const pointer = new FingerPointer($('cursor'));
const twoHand = new TwoHandController();
let primaryKey = null;
let wasPinched = false;
let grabbing = false;
let handCount = 0;

function pinchPoint(landmarks) {
  return toScreen({ x: (landmarks[4].x + landmarks[8].x) / 2, y: (landmarks[4].y + landmarks[8].y) / 2 });
}

const NO_INPUT = { fingerV: null, handControl: false };

// Same as every hand disappearing at once: ends pinches, drags, two-hand control and the pointer.
function releaseHands() {
  controller.update(null, 0.016, null);
  twoHand.update(false, null, null, root, camera, 0.016, 0);
  gestures.clear();
  pointer.update(performance.now(), null, false);
  if (grabbing) {
    grabbing = false;
    mode.release?.();
  }
  controller.unlock();
  secondPinch.reset();
  wasPinched = false;
  handCount = 0;
  primaryKey = null;
}

function trackHands(now, dt) {
  let hands = [];
  try {
    hands = tracker.detect(video, now);
  } catch (err) {
    console.error(err);
  }
  handCount = hands.length;

  // Keep following the same hand as the primary one while it stays in view.
  const primary = hands.find(h => h.handedness === primaryKey) ?? hands[0] ?? null;
  primaryKey = primary?.handedness ?? null;
  const secondary = hands.find(h => h !== primary) ?? null;
  const aspect = video.videoWidth / video.videoHeight;

  const scale = primary ? handScale(primary.landmarks, primary.world, aspect) : null;
  controller.update(primary?.world ?? null, dt, scale);
  if (controller.pinched) resetAnim = null;

  // Build mode: a pinch that starts on a domain drags it instead of rotating the molecule.
  const primaryPinch = primary ? pinchPoint(primary.landmarks) : null;
  if (controller.pinched && !wasPinched && mode.tryGrab?.(primaryPinch.x, primaryPinch.y)) {
    grabbing = true;
    controller.locked = true;
  }
  if (grabbing) {
    if (controller.pinched && primaryPinch) {
      mode.drag(primaryPinch.x, primaryPinch.y);
    } else {
      grabbing = false;
      mode.release();
      controller.unlock();
    }
  }
  wasPinched = controller.pinched;

  const secondPinched = secondary ? secondPinch.update(pinchRatio(secondary.world)) : (secondPinch.reset(), false);
  const both = controller.pinched && secondPinched && !grabbing;
  const twoState = twoHand.update(both, primaryPinch, secondary ? pinchPoint(secondary.landmarks) : null,
    root, camera, dt, controller.smoother.tau);
  if (twoState === 'started') {
    controller.locked = true;
    tutorial.notify('twohand');
  }
  if (twoState === 'ended' && !grabbing) controller.unlock();

  let pose = 'none';
  if (primary) {
    const g = gestures.update(now, primary.landmarks, primary.world, controller.pinched);
    pose = g.pose;
    if (g.event === 'swipe-right' || g.event === 'swipe-left') {
      const step = g.event === 'swipe-right' ? 1 : -1;
      mode.swipe?.(step);
      flash(t(step > 0 ? 'Next →' : '← Previous'));
      tutorial.notify('swipe');
    }
    if (g.event === 'reset') {
      startReset();
      flash(t('Reset'));
      tutorial.notify('reset');
    }
  } else {
    gestures.clear();
  }

  // Two pointing hands are a finger V (quiz), not a click.
  const secondPose = secondary ? handPose(secondary.world, secondPinched) : 'none';
  const bothPointing = pose === 'point' && secondPose === 'point';
  const pressed = pointer.update(now, primary ? primary.landmarks[8] : null, pose === 'point' && !bothPointing);
  if (pressed && pressed.id !== 'tut-skip' && pressed.id !== 'tut-close') tutorial.notify('dwell');

  overlayCtx.clearRect(0, 0, overlay.width, overlay.height);
  for (const h of hands) drawHand(overlayCtx, h.landmarks, h === primary ? controller.pinched : secondPinched);

  setStatus('s-hand', hands.length ? '{n} detected' : 'none', hands.length ? 'good' : '', { n: hands.length });
  const ratio = controller.ratio === null ? '' : ` (${controller.ratio.toFixed(2)})`;
  setStatus('s-pinch', controller.pinched ? 'yes' : 'no', controller.pinched ? 'good' : '', null, ratio);
  setStatus('s-gesture', twoHand.active ? 'two-hand zoom' : grabbing ? 'dragging' : bothPointing ? 'finger V' : pose);

  return {
    fingerV: bothPointing ? fingerVAngle([primary, secondary], aspect) : null,
    handControl: controller.pinched || twoHand.active,
  };
}

// Main loop
let lastTime = performance.now();
let fpsFrames = 0;
let fpsWindowStart = lastTime;

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  let input = NO_INPUT;
  if (cameraReady && trackerReady && video.readyState >= 2) {
    input = trackHands(now, dt);
    fpsFrames++;
    if (now - fpsWindowStart >= 500) {
      setStatus('s-fps', Math.round((fpsFrames * 1000) / (now - fpsWindowStart)).toString());
      fpsFrames = 0;
      fpsWindowStart = now;
    }
  }
  stepReset(dt);
  if (intro.active) {
    // The molecule bounces in at each intro step and sits clear of the intro card.
    popT += dt;
    root.scale.setScalar(easeOutBack(THREE.MathUtils.clamp(popT / 0.8, 0, 1)));
    root.position.x = 1;
    const k = Math.min(1, dt * 5);
    introTurn.yaw += ((cursor.moved ? (cursor.x - 0.5) * 2.4 : Math.sin(now / 1500) * 0.7) - introTurn.yaw) * k;
    introTurn.pitch += ((cursor.moved ? (cursor.y - 0.5) * 1.2 : 0) - introTurn.pitch) * k;
    root.quaternion.setFromEuler(introEuler.set(introTurn.pitch, introTurn.yaw, 0));
  } else root.position.x -= root.position.x * Math.min(1, dt * 5); // glides back to the center after the intro

  mode.update(dt, now, { ...input, handControl: input.handControl || mouseGrab });
  tutorial.update({
    hand: handCount > 0,
    pinched: controller.pinched,
    rotation: root.quaternion,
    scale: root.scale.x,
    view: ctx.currentView(),
    mode: modeName,
    ...mode.state(),
  });

  controls.enabled = !intro.active && !controller.pinched && !twoHand.active && !mouseGrab;
  controls.update();
  view3d.render();
}
requestAnimationFrame(frame);

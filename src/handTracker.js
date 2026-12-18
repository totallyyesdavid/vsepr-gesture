import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

// Must match the @mediapipe/tasks-vision version pinned in index.html's import map.
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export class HandTracker {
  landmarker = null;
  delegate = null;

  async init() {
    const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
    const options = delegate => ({
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
    });
    try {
      this.landmarker = await HandLandmarker.createFromOptions(fileset, options('GPU'));
      this.delegate = 'GPU';
    } catch (err) {
      console.warn('GPU delegate failed, using CPU', err);
      this.landmarker = await HandLandmarker.createFromOptions(fileset, options('CPU'));
      this.delegate = 'CPU';
    }
  }

  // Returns one entry per hand in view (possibly none). handedness is MediaPipe's label, used only as a
  // stable key to follow the same hand from frame to frame.
  detect(video, timestamp) {
    const result = this.landmarker.detectForVideo(video, timestamp);
    return result.landmarks.map((landmarks, i) => ({
      landmarks,
      world: result.worldLandmarks[i],
      handedness: result.handedness?.[i]?.[0]?.categoryName ?? String(i),
    }));
  }
}

// Draws in unmirrored image coordinates; the canvas itself is mirrored with CSS like the video.
export function drawHand(ctx, landmarks, pinched) {
  const { width, height } = ctx.canvas;
  ctx.lineWidth = Math.max(2, width / 200);
  ctx.strokeStyle = pinched ? '#7ee787' : '#58a6ff';
  ctx.beginPath();
  for (const { start, end } of HandLandmarker.HAND_CONNECTIONS) {
    const a = landmarks[start];
    const b = landmarks[end];
    ctx.moveTo(a.x * width, a.y * height);
    ctx.lineTo(b.x * width, b.y * height);
  }
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  const r = Math.max(3, width / 140);
  for (const p of landmarks) {
    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

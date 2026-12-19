// src/studio/cameraMarkOpticsEngine.ts

export interface FloorActor {
  id: string;
  name: string;
  x: number; // meters (-6 to +6)
  y: number; // meters (-4 to +4)
  color: string;
}

export interface FloorCamera {
  id: string;
  label: string; // e.g., "CAM A", "CAM B"
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  focalMm: number;
  tStop: number;
  iso: number;
  shutterDenom: number; // e.g., 48 for 1/48s
  ndStops: number; // 0, 2, 4, 6
  sensorWidthMm: number; // 36 = Full Frame, 24.89 = Super 35, 17.3 = MFT
  profile: "Rec.709" | "Log (Flat)";
}

export interface DofMetrics {
  subjectDistanceM: number;
  nearLimitM: number;
  farLimitM: number;
  totalDofM: number;
  hyperfocalM: number;
  horizontalFovDeg: number;
  bgBlurPx: number;
  exposureEvDelta: number;
}

export interface ContinuityCheck {
  passed180Rule: boolean;
  passed30Rule: boolean;
  angleDeltaDeg: number;
  message: string;
}

export function computeOpticalMetrics(cam: FloorCamera): DofMetrics {
  const dx = cam.targetX - cam.x;
  const dy = cam.targetY - cam.y;
  const distM = Math.max(0.4, Math.hypot(dx, dy));
  const distMm = distM * 1000;

  const cocMm = (cam.sensorWidthMm * 1.2) / 1500;
  const f = cam.focalMm;
  const N = cam.tStop;

  const hyperfocalMm = (f * f) / (N * cocMm) + f;
  const nearMm = (hyperfocalMm * distMm) / (hyperfocalMm + (distMm - f));
  const farMm =
    distMm >= hyperfocalMm
      ? Infinity
      : (hyperfocalMm * distMm) / Math.max(1, hyperfocalMm - (distMm - f));

  const horizontalFovDeg = (2 * Math.atan(cam.sensorWidthMm / (2 * f)) * 180) / Math.PI;

  const bgDistMm = distMm + 4000;
  const blurCircleMm =
    (f * f * Math.abs(bgDistMm - distMm)) / Math.max(1, N * distMm * Math.max(1, bgDistMm - f));
  const bgBlurPx = Math.min(24, Math.max(0, Number((blurCircleMm * 14).toFixed(1))));

  const evAperture = -2 * Math.log2(N / 2.8);
  const evIso = Math.log2(cam.iso / 800);
  const evShutter = -Math.log2(cam.shutterDenom / 48);
  const exposureEvDelta = Number((evAperture + evIso + evShutter - cam.ndStops).toFixed(1));

  return {
    subjectDistanceM: Number(distM.toFixed(2)),
    nearLimitM: Number((nearMm / 1000).toFixed(2)),
    farLimitM: farMm === Infinity ? Infinity : Number((farMm / 1000).toFixed(2)),
    totalDofM: farMm === Infinity ? Infinity : Number(((farMm - nearMm) / 1000).toFixed(2)),
    hyperfocalM: Number((hyperfocalMm / 1000).toFixed(2)),
    horizontalFovDeg: Number(horizontalFovDeg.toFixed(1)),
    bgBlurPx,
    exposureEvDelta,
  };
}

export function checkCameraContinuity(
  actors: FloorActor[],
  camA: FloorCamera,
  camB?: FloorCamera
): ContinuityCheck {
  if (!camB || actors.length < 2) {
    return {
      passed180Rule: true,
      passed30Rule: true,
      angleDeltaDeg: 0,
      message: "Add a second camera (Cam B) to verify 180° axis & 30° cut rules.",
    };
  }

  const [a1, a2] = actors;
  const sideOfLine = (px: number, py: number) =>
    (a2.x - a1.x) * (py - a1.y) - (a2.y - a1.y) * (px - a1.x);

  const sA = sideOfLine(camA.x, camA.y);
  const sB = sideOfLine(camB.x, camB.y);
  const passed180Rule = sA * sB >= 0;

  const midX = (a1.x + a2.x) / 2;
  const midY = (a1.y + a2.y) / 2;
  const angA = Math.atan2(camA.y - midY, camA.x - midX);
  const angB = Math.atan2(camB.y - midY, camB.x - midX);
  let diffDeg = Math.abs(((angB - angA) * 180) / Math.PI);
  if (diffDeg > 180) diffDeg = 360 - diffDeg;
  const passed30Rule = diffDeg >= 30;

  let message = "All Clear — 180° axis & 30° cut angle respected.";
  if (!passed180Rule) {
    message = "180° Line Crossed! Cam B is on the opposite side of the actor axis.";
  } else if (!passed30Rule) {
    message = `Jump Cut Risk — Cam A & Cam B are only ${Math.round(diffDeg)}° apart (< 30°).`;
  }

  return {
    passed180Rule,
    passed30Rule,
    angleDeltaDeg: Math.round(diffDeg),
    message,
  };
}

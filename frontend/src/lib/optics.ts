import type { DofMetrics } from "./types";

export interface SensorSpec {
  key: string;
  label: string;
  camera_body: string;
  width_mm: number;
  height_mm: number;
}

const FULL_FRAME_DIAG_MM = Math.hypot(36, 24);

export const SENSOR_PRESETS: Record<string, SensorSpec> = {
  full_frame: {
    key: "full_frame",
    label: "Full Frame (36×24mm)",
    camera_body: "Sony Venice 2 (FF)",
    width_mm: 36.0,
    height_mm: 24.0,
  },
  alexa35: {
    key: "alexa35",
    label: "ARRI Alexa 35 (Super 35)",
    camera_body: "ARRI Alexa 35",
    width_mm: 27.99,
    height_mm: 19.22,
  },
  red_vraptor: {
    key: "red_vraptor",
    label: "RED V-Raptor VV (40.96×21.6mm)",
    camera_body: "RED V-Raptor XL",
    width_mm: 40.96,
    height_mm: 21.6,
  },
  medium_format: {
    key: "medium_format",
    label: "Medium Format (43.8×32.9mm)",
    camera_body: "ARRI Alexa 65 / GFX",
    width_mm: 43.8,
    height_mm: 32.9,
  },
  apsc: {
    key: "apsc",
    label: "APS-C / Cinema S35 (23.6×15.7mm)",
    camera_body: "Blackmagic Pocket 6K",
    width_mm: 23.6,
    height_mm: 15.7,
  },
  mft: {
    key: "mft",
    label: "Micro Four Thirds (17.3×13.0mm)",
    camera_body: "Blackmagic Pocket 4K",
    width_mm: 17.3,
    height_mm: 13.0,
  },
  one_inch: {
    key: "one_inch",
    label: '1" Sensor (13.2×8.8mm)',
    camera_body: '1" Compact Cinema',
    width_mm: 13.2,
    height_mm: 8.8,
  },
  smartphone: {
    key: "smartphone",
    label: 'Smartphone 1/1.28" (9.8×7.3mm)',
    camera_body: "Mobile ProRAW",
    width_mm: 9.8,
    height_mm: 7.3,
  },
  custom: {
    key: "custom",
    label: "Custom Sensor (mm)",
    camera_body: "Custom Sensor",
    width_mm: 24.0,
    height_mm: 16.0,
  },
};

export interface DofQuickPreset {
  id: string;
  label: string;
  sensor_key: string;
  focal_length_mm: number;
  aperture_f: number;
  subject_distance_m: number;
}

export const DOF_QUICK_PRESETS: DofQuickPreset[] = [
  { id: "portrait", label: "Portrait 85mm f/1.4", sensor_key: "full_frame", focal_length_mm: 85, aperture_f: 1.4, subject_distance_m: 2.5 },
  { id: "cinema", label: "Cinema Master 35mm f/2.0", sensor_key: "alexa35", focal_length_mm: 35, aperture_f: 2.0, subject_distance_m: 3.2 },
  { id: "street", label: "Street APS-C 23mm f/4.0", sensor_key: "apsc", focal_length_mm: 23, aperture_f: 4.0, subject_distance_m: 4.0 },
  { id: "landscape", label: "Landscape 24mm f/11", sensor_key: "full_frame", focal_length_mm: 24, aperture_f: 11, subject_distance_m: 6.0 },
  { id: "tight_cu", label: "Tight Close-Up 100mm f/2.8", sensor_key: "red_vraptor", focal_length_mm: 100, aperture_f: 2.8, subject_distance_m: 1.5 },
  { id: "mobile", label: "Smartphone 10mm f/1.8", sensor_key: "smartphone", focal_length_mm: 10, aperture_f: 1.8, subject_distance_m: 2.0 },
];

export const REVISION_COLOR_HEX: Record<string, string> = {
  White: "#f8fafc",
  Blue: "#93c5fd",
  Pink: "#f9a8d4",
  Yellow: "#fde047",
  Green: "#86efac",
  Goldenrod: "#f59e0b",
  Buff: "#e7c9a9",
  Salmon: "#fca5a5",
  Cherry: "#fb7185",
};

export function computeDofClient(
  sensorKey: string,
  focalLengthMm: number,
  apertureF: number,
  subjectDistanceM: number,
  customWidthMm?: number,
  customHeightMm?: number,
): DofMetrics {
  let sensor = SENSOR_PRESETS[sensorKey] ?? SENSOR_PRESETS.alexa35;
  if (sensorKey === "custom") {
    const cw = Math.max(2, Math.min(100, customWidthMm ?? 24));
    const ch = Math.max(2, Math.min(100, customHeightMm ?? 16));
    sensor = {
      key: "custom",
      label: `Custom (${cw}×${ch}mm)`,
      camera_body: "Custom Sensor",
      width_mm: cw,
      height_mm: ch,
    };
  }

  const fMm = Math.max(8, Math.min(300, focalLengthMm));
  const nStop = Math.max(0.95, Math.min(32, apertureF));
  const sMm = Math.max(250, subjectDistanceM * 1000);

  const diagMm = Math.hypot(sensor.width_mm, sensor.height_mm);
  const cropFactor = FULL_FRAME_DIAG_MM / diagMm;
  const equiv35 = fMm * cropFactor;
  const cocMm = diagMm / 1500;
  const hyperfocalMm = (fMm * fMm) / (nStop * cocMm) + fMm;

  const denomNear = hyperfocalMm + sMm - 2 * fMm;
  const nearMm = denomNear > 0 ? (sMm * (hyperfocalMm - fMm)) / denomNear : fMm;

  let farM: number | null = null;
  let totalDofM: number | null = null;
  if (sMm < hyperfocalMm) {
    const farMm = (sMm * (hyperfocalMm - fMm)) / (hyperfocalMm - sMm);
    farM = Number((farMm / 1000).toFixed(3));
    totalDofM = Number(((farMm - nearMm) / 1000).toFixed(3));
  }

  const fovHDeg = 2 * (Math.atan(sensor.width_mm / (2 * fMm)) * (180 / Math.PI));
  const fovVDeg = 2 * (Math.atan(sensor.height_mm / (2 * fMm)) * (180 / Math.PI));
  const airyDiskUm = 2.44 * 0.55 * nStop;

  return {
    sensor_key: sensor.key,
    sensor_label: sensor.label,
    camera_body: sensor.camera_body,
    sensor_width_mm: sensor.width_mm,
    sensor_height_mm: sensor.height_mm,
    crop_factor: Number(cropFactor.toFixed(2)),
    equiv_35mm_mm: Number(equiv35.toFixed(1)),
    focal_length_mm: Number(fMm.toFixed(1)),
    aperture_f: Number(nStop.toFixed(2)),
    subject_distance_m: Number((sMm / 1000).toFixed(2)),
    coc_mm: Number(cocMm.toFixed(4)),
    hyperfocal_m: Number((hyperfocalMm / 1000).toFixed(2)),
    near_limit_m: Number((nearMm / 1000).toFixed(3)),
    far_limit_m: farM,
    total_dof_m: totalDofM,
    fov_horizontal_deg: Number(fovHDeg.toFixed(2)),
    fov_vertical_deg: Number(fovVDeg.toFixed(2)),
    airy_disk_um: Number(airyDiskUm.toFixed(2)),
    diffraction_warning: airyDiskUm > cocMm * 1000,
  };
}

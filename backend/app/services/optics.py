"""Optical physics calculations for the Depth of Field Simulator & 3D Camera Lab."""

from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class SensorPreset:
    key: str
    label: str
    camera_body: str
    width_mm: float
    height_mm: float


FULL_FRAME_DIAG_MM = math.hypot(36.0, 24.0)

SENSOR_PRESETS: dict[str, SensorPreset] = {
    "full_frame": SensorPreset(
        key="full_frame",
        label="Full Frame (36×24mm)",
        camera_body="Sony Venice 2 (FF)",
        width_mm=36.0,
        height_mm=24.0,
    ),
    "alexa35": SensorPreset(
        key="alexa35",
        label="ARRI Alexa 35 (Super 35)",
        camera_body="ARRI Alexa 35",
        width_mm=27.99,
        height_mm=19.22,
    ),
    "red_vraptor": SensorPreset(
        key="red_vraptor",
        label="RED V-Raptor VV (40.96×21.6mm)",
        camera_body="RED V-Raptor XL",
        width_mm=40.96,
        height_mm=21.60,
    ),
    "medium_format": SensorPreset(
        key="medium_format",
        label="Medium Format (43.8×32.9mm)",
        camera_body="ARRI Alexa 65 / GFX",
        width_mm=43.8,
        height_mm=32.9,
    ),
    "apsc": SensorPreset(
        key="apsc",
        label="APS-C / Cinema S35 (23.6×15.7mm)",
        camera_body="Blackmagic Pocket 6K",
        width_mm=23.6,
        height_mm=15.7,
    ),
    "mft": SensorPreset(
        key="mft",
        label="Micro Four Thirds (17.3×13.0mm)",
        camera_body="Blackmagic Pocket 4K",
        width_mm=17.3,
        height_mm=13.0,
    ),
    "one_inch": SensorPreset(
        key="one_inch",
        label='1" Cinema / RX100 (13.2×8.8mm)',
        camera_body='1" Compact Sensor',
        width_mm=13.2,
        height_mm=8.8,
    ),
    "smartphone": SensorPreset(
        key="smartphone",
        label='Smartphone 1/1.28" (9.8×7.3mm)',
        camera_body="Mobile ProRAW Camera",
        width_mm=9.8,
        height_mm=7.3,
    ),
}


def compute_dof(
    sensor_key: str,
    focal_length_mm: float,
    aperture_f: float,
    subject_distance_m: float,
    custom_width_mm: float | None = None,
    custom_height_mm: float | None = None,
) -> dict:
    """Compute optical DoF, hyperfocal distance, 35mm-equivalent focal length, FOV, and diffraction."""
    if sensor_key == "custom" and custom_width_mm and custom_height_mm:
        sensor = SensorPreset(
            key="custom",
            label=f"Custom ({custom_width_mm}×{custom_height_mm}mm)",
            camera_body="Custom Sensor",
            width_mm=max(2.0, min(100.0, float(custom_width_mm))),
            height_mm=max(2.0, min(100.0, float(custom_height_mm))),
        )
    else:
        sensor = SENSOR_PRESETS.get(sensor_key, SENSOR_PRESETS["alexa35"])

    f_mm = max(8.0, min(300.0, float(focal_length_mm)))
    n_stop = max(0.95, min(32.0, float(aperture_f)))
    s_mm = max(250.0, float(subject_distance_m) * 1000.0)

    diag_mm = math.hypot(sensor.width_mm, sensor.height_mm)
    crop_factor = FULL_FRAME_DIAG_MM / diag_mm
    equiv_35mm = f_mm * crop_factor
    coc_mm = diag_mm / 1500.0

    hyperfocal_mm = (f_mm * f_mm) / (n_stop * coc_mm) + f_mm

    denom_near = hyperfocal_mm + s_mm - 2.0 * f_mm
    near_mm = (s_mm * (hyperfocal_mm - f_mm)) / denom_near if denom_near > 0 else f_mm

    if s_mm >= hyperfocal_mm:
        far_m = None
        total_dof_m = None
    else:
        far_mm = (s_mm * (hyperfocal_mm - f_mm)) / (hyperfocal_mm - s_mm)
        far_m = round(far_mm / 1000.0, 3)
        total_dof_m = round((far_mm - near_mm) / 1000.0, 3)

    fov_h_deg = 2.0 * math.degrees(math.atan(sensor.width_mm / (2.0 * f_mm)))
    fov_v_deg = 2.0 * math.degrees(math.atan(sensor.height_mm / (2.0 * f_mm)))

    airy_disk_um = 2.44 * 0.55 * n_stop
    diffraction_warning = airy_disk_um > (coc_mm * 1000.0)

    return {
        "sensor_key": sensor.key,
        "sensor_label": sensor.label,
        "camera_body": sensor.camera_body,
        "sensor_width_mm": sensor.width_mm,
        "sensor_height_mm": sensor.height_mm,
        "crop_factor": round(crop_factor, 2),
        "equiv_35mm_mm": round(equiv_35mm, 1),
        "focal_length_mm": round(f_mm, 1),
        "aperture_f": round(n_stop, 2),
        "subject_distance_m": round(s_mm / 1000.0, 2),
        "coc_mm": round(coc_mm, 4),
        "hyperfocal_m": round(hyperfocal_mm / 1000.0, 2),
        "near_limit_m": round(near_mm / 1000.0, 3),
        "far_limit_m": far_m,
        "total_dof_m": total_dof_m,
        "fov_horizontal_deg": round(fov_h_deg, 2),
        "fov_vertical_deg": round(fov_v_deg, 2),
        "airy_disk_um": round(airy_disk_um, 2),
        "diffraction_warning": diffraction_warning,
    }

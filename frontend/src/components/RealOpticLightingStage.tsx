import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Crosshair,
  Grid,
  Lightbulb,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import { SENSOR_PRESETS } from '../lib/optics';
import type { CameraConfig, LightingConfig } from '../lib/types';

interface CameraPreset {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  crop: number;
}

const FULL_FRAME_DIAG = Math.hypot(36, 24);
const CAMERAS: CameraPreset[] = Object.values(SENSOR_PRESETS)
  .filter((s) => s.key !== 'custom')
  .map((s) => ({
    id: s.key,
    label: s.label,
    widthMm: s.width_mm,
    heightMm: s.height_mm,
    crop: Number((FULL_FRAME_DIAG / Math.hypot(s.width_mm, s.height_mm)).toFixed(2)),
  }));

const ASPECT_RATIOS = [
  { id: '2.39:1', label: '2.39:1', ratio: 2.39, cameraAspect: '2.39:1' as const },
  { id: '1.85:1', label: '1.85:1', ratio: 1.85, cameraAspect: '1.85:1' as const },
  { id: '16:9', label: '16:9', ratio: 16 / 9, cameraAspect: '16:9' as const },
  { id: '4:3', label: '4:3', ratio: 4 / 3, cameraAspect: null },
  { id: '9:16', label: '9:16', ratio: 9 / 16, cameraAspect: null },
];

const GEL_COLORS = [
  { name: 'Cinema Gold', hex: '#FDB833' },
  { name: 'Neutral Daylight', hex: '#F5F5F7' },
  { name: 'Noir Red', hex: '#DC2626' },
  { name: 'Optical Teal', hex: '#2DD4BF' },
  { name: 'Void Blue', hex: '#2563EB' },
  { name: 'Neon Magenta', hex: '#D946EF' },
];

const LIGHTING_PRESETS = [
  {
    id: 'noir',
    label: 'Chiaroscuro Noir',
    keyAngle: -62,
    keyHeight: 1.9,
    keyIntensity: 65,
    keyColor: '#F5F5F7',
    fillIntensity: 3,
    rimIntensity: 48,
    rimColor: '#DC2626',
  },
  {
    id: 'rembrandt',
    label: 'Rembrandt Drama',
    keyAngle: -42,
    keyHeight: 2.1,
    keyIntensity: 60,
    keyColor: '#FDB833',
    fillIntensity: 10,
    rimIntensity: 28,
    rimColor: '#F5F5F7',
  },
  {
    id: 'dual-horror',
    label: 'Red / Blue Dual',
    keyAngle: -78,
    keyHeight: 1.5,
    keyIntensity: 70,
    keyColor: '#DC2626',
    fillIntensity: 4,
    rimIntensity: 65,
    rimColor: '#2563EB',
  },
  {
    id: 'teal-orange',
    label: 'Teal & Orange',
    keyAngle: -38,
    keyHeight: 1.8,
    keyIntensity: 58,
    keyColor: '#FDB833',
    fillIntensity: 14,
    rimIntensity: 55,
    rimColor: '#2DD4BF',
  },
  {
    id: 'silhouette',
    label: 'Silhouette Rim',
    keyAngle: 0,
    keyHeight: 1.6,
    keyIntensity: 2,
    keyColor: '#F5F5F7',
    fillIntensity: 0,
    rimIntensity: 95,
    rimColor: '#FDB833',
  },
];

const SHUTTERS = [24, 48, 50, 100, 250, 500, 1000];
const ISOS = [100, 200, 400, 800, 1600, 3200, 6400];
const ND_FILTERS = [
  { label: 'No ND', stops: 0 },
  { label: 'ND4 (2st)', stops: 2 },
  { label: 'ND8 (3st)', stops: 3 },
  { label: 'ND16 (4st)', stops: 4 },
  { label: 'ND64 (6st)', stops: 6 },
];

/**
 * Builds a stylized 3D Mass Hero Silhouette (swept-back voluminous hair,
 * sculpted beard/jawline, reflective dark sunglasses, popped-collar jacket,
 * and heroic head tilt) designed to catch Rim & Chiaroscuro Key lights.
 */
function buildThalapathySilhouette(): THREE.Group {
  const hero = new THREE.Group();

  // Materials tuned for warm, dramatic cinema lighting
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x9e7b64,
    roughness: 0.48,
    metalness: 0.05,
  });
  const hairBeardMat = new THREE.MeshStandardMaterial({
    color: 0x0b0c10,
    roughness: 0.78,
    metalness: 0.08,
  });
  const glassLensMat = new THREE.MeshStandardMaterial({
    color: 0x050608,
    roughness: 0.08,
    metalness: 0.92,
  });
  const frameMetalMat = new THREE.MeshStandardMaterial({
    color: 0xfdb833,
    roughness: 0.25,
    metalness: 0.85,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: 0x12151c,
    roughness: 0.82,
    metalness: 0.1,
  });
  const innerShirtMat = new THREE.MeshStandardMaterial({
    color: 0x1e232e,
    roughness: 0.88,
  });

  const add = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    pos: [number, number, number],
    scale: [number, number, number] = [1, 1, 1],
    rot: [number, number, number] = [0, 0, 0]
  ) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.scale.set(...scale);
    m.rotation.set(...rot);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // --- HEAD GROUP (Slight confident tilt & chin up) ---
  const head = new THREE.Group();
  head.position.set(0, 1.54, 0.01);
  head.rotation.set(-0.06, -0.14, 0.03);
  hero.add(head);

  // Cranium & Face
  add(head, new THREE.SphereGeometry(0.112, 32, 32), skinMat, [0, 0.02, 0], [0.9, 1.12, 0.98]);
  // Smooth Rounded Jaw + Beard Silhouette
  add(head, new THREE.SphereGeometry(0.086, 28, 24), hairBeardMat, [0, -0.068, 0.022], [1.02, 0.86, 0.88]);
  // Beard side-fade connecting jaw to ears
  add(head, new THREE.BoxGeometry(0.172, 0.055, 0.088), hairBeardMat, [0, -0.045, 0.018]);
  // Mustache ridge
  add(head, new THREE.CapsuleGeometry(0.008, 0.05, 8, 12), hairBeardMat, [0, -0.048, 0.098], [1, 1, 1], [0, 0, Math.PI / 2]);
  // Nose bridge
  add(head, new THREE.ConeGeometry(0.02, 0.064, 16), skinMat, [0, -0.01, 0.112], [0.78, 1.0, 1.15], [0.28, 0, 0]);
  // Ears
  add(head, new THREE.SphereGeometry(0.022, 14, 14), skinMat, [-0.102, 0.0, -0.01], [0.45, 1.25, 0.7]);
  add(head, new THREE.SphereGeometry(0.022, 14, 14), skinMat, [0.102, 0.0, -0.01], [0.45, 1.25, 0.7]);

  // --- SIGNATURE VOLUMINOUS SWEPT-BACK HAIR ---
  add(head, new THREE.SphereGeometry(0.125, 28, 24), hairBeardMat, [0, 0.075, -0.018], [1.05, 0.82, 1.14], [-0.18, 0, 0]);
  add(head, new THREE.SphereGeometry(0.088, 24, 20), hairBeardMat, [0.015, 0.125, 0.052], [1.26, 0.56, 0.94], [-0.32, 0.12, -0.08]);
  add(head, new THREE.CapsuleGeometry(0.044, 0.095, 12, 16), hairBeardMat, [-0.086, 0.072, 0.012], [0.9, 1.05, 1.22], [0.45, -0.25, 0.25]);
  add(head, new THREE.CapsuleGeometry(0.044, 0.095, 12, 16), hairBeardMat, [0.086, 0.072, 0.012], [0.9, 1.05, 1.22], [0.45, 0.25, -0.25]);
  add(head, new THREE.SphereGeometry(0.114, 20, 20), hairBeardMat, [0, 0.01, -0.058], [1.02, 1.08, 0.88]);

  // --- ICONIC DARK AVIATOR / WAYFARER SUNGLASSES ---
  const sunglassesGroup = new THREE.Group();
  sunglassesGroup.name = 'sunglasses';
  add(sunglassesGroup, new THREE.BoxGeometry(0.062, 0.036, 0.012), glassLensMat, [-0.044, 0.022, 0.108], [1, 1, 1], [0, 0.12, 0]);
  add(sunglassesGroup, new THREE.BoxGeometry(0.062, 0.036, 0.012), glassLensMat, [0.044, 0.022, 0.108], [1, 1, 1], [0, -0.12, 0]);
  add(sunglassesGroup, new THREE.BoxGeometry(0.165, 0.006, 0.014), frameMetalMat, [0, 0.04, 0.11]);
  add(sunglassesGroup, new THREE.BoxGeometry(0.03, 0.006, 0.014), frameMetalMat, [0, 0.024, 0.112]);
  head.add(sunglassesGroup);

  // --- NECK & POPPED-COLLAR JACKET ---
  add(hero, new THREE.CylinderGeometry(0.054, 0.068, 0.16, 24), skinMat, [0, 1.35, -0.005]);
  add(hero, new THREE.CylinderGeometry(0.165, 0.145, 0.56, 24), innerShirtMat, [0, 0.88, -0.02], [1.18, 1, 0.66]);
  add(hero, new THREE.CapsuleGeometry(0.165, 0.28, 16, 24), jacketMat, [0, 1.15, -0.02], [1.45, 0.72, 0.68], [0, 0, Math.PI / 2]);

  // Popped Collar Left & Right Flaps
  add(hero, new THREE.BoxGeometry(0.032, 0.11, 0.14), jacketMat, [-0.095, 1.33, -0.01], [1, 1, 1], [-0.15, 0.28, 0.22]);
  add(hero, new THREE.BoxGeometry(0.032, 0.11, 0.14), jacketMat, [0.095, 1.33, -0.01], [1, 1, 1], [-0.15, -0.28, -0.22]);
  add(hero, new THREE.CylinderGeometry(0.098, 0.105, 0.1, 20, 1, true, Math.PI * 0.65, Math.PI * 0.7), jacketMat, [0, 1.34, -0.015]);

  // Jacket Lapels (Open V-front)
  add(hero, new THREE.BoxGeometry(0.09, 0.42, 0.045), jacketMat, [-0.11, 1.02, 0.095], [1, 1, 1], [0.05, 0.18, -0.08]);
  add(hero, new THREE.BoxGeometry(0.09, 0.42, 0.045), jacketMat, [0.11, 1.02, 0.095], [1, 1, 1], [0.05, -0.18, 0.08]);

  return hero;
}

interface Props {
  camera?: CameraConfig;
  disabled?: boolean;
  onChange?: (patch: Partial<CameraConfig>) => void;
  onLightsChange?: (patch: Partial<LightingConfig>) => void;
  onSaveToShotCard?: (spec: string) => void;
}

export const RealOpticLightingStage: React.FC<Props> = ({
  camera,
  disabled = false,
  onChange,
  onLightsChange,
  onSaveToShotCard,
}) => {
  const [localCameraId, setLocalCameraId] = useState('alexa35');
  const [unit, setUnit] = useState<'metric' | 'imperial'>('metric');
  const [localFocalMm, setLocalFocalMm] = useState(50);
  const [localAperture, setLocalAperture] = useState(2.0);
  const [localDistanceM, setLocalDistanceM] = useState(1.8);
  const [shutterDenom, setShutterDenom] = useState(48);
  const [iso, setIso] = useState(800);
  const [ndStops, setNdStops] = useState(0);

  const [localAspectId, setLocalAspectId] = useState('2.39:1');
  const [showGrid, setShowGrid] = useState(true);
  const [showShades, setShowShades] = useState(true);
  const [heroYaw, setHeroYaw] = useState(0);
  const [lastCaptureUrl, setLastCaptureUrl] = useState<string | null>(null);
  const rotatingRef = useRef<{ active: boolean; startX: number; startYaw: number }>({
    active: false,
    startX: 0,
    startYaw: 0,
  });
  const [keyAngle, setKeyAngle] = useState(-62);
  const [keyHeight, setKeyHeight] = useState(1.9);
  const [keyIntensity, setKeyIntensity] = useState(65);
  const [keyColor, setKeyColor] = useState('#F5F5F7');
  const [fillIntensity, setFillIntensity] = useState(3);
  const [rimIntensity, setRimIntensity] = useState(48);
  const [rimColor, setRimColor] = useState('#DC2626');
  const [copied, setCopied] = useState(false);

  const cameraId = camera?.sensor_key && SENSOR_PRESETS[camera.sensor_key] ? camera.sensor_key : localCameraId;
  const focalMm = camera?.focal_length_mm ?? localFocalMm;
  const aperture = camera?.aperture_f ?? localAperture;
  const distanceM = camera?.subject_distance_m ?? localDistanceM;
  const aspectId = localAspectId;

  const setCameraId = (val: string) => {
    setLocalCameraId(val);
    onChange?.({ sensor_key: val });
  };
  const setFocalMm = (val: number) => {
    setLocalFocalMm(val);
    onChange?.({ focal_length_mm: val });
  };
  const setAperture = (val: number) => {
    setLocalAperture(val);
    onChange?.({ aperture_f: val });
  };
  const setDistanceM = (val: number) => {
    setLocalDistanceM(val);
    onChange?.({ subject_distance_m: val });
  };
  const setAspectId = (id: string) => {
    setLocalAspectId(id);
    const match = ASPECT_RATIOS.find((a) => a.id === id);
    if (match?.cameraAspect) onChange?.({ aspect: match.cameraAspect });
  };

  const mountRef = useRef<HTMLDivElement | null>(null);
  const benchRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const threeRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    hero: THREE.Group;
    sunglasses: THREE.Object3D | null;
    keyLight: THREE.SpotLight;
    fillLight: THREE.DirectionalLight;
    rimLight: THREE.SpotLight;
    bokehOrbs: THREE.Mesh[];
  } | null>(null);

  const cam = CAMERAS.find((c) => c.id === cameraId) ?? CAMERAS[0];
  const aspect = ASPECT_RATIOS.find((a) => a.id === aspectId) ?? ASPECT_RATIOS[0];

  const fmtDist = (m: number) => {
    if (m === Infinity) return '∞';
    if (unit === 'imperial') {
      const totalIn = m * 39.3701;
      return `${Math.floor(totalIn / 12)}' ${Math.round(totalIn % 12)}"`;
    }
    return m < 10 ? `${Math.round(m * 100)} cm` : `${m.toFixed(2)} m`;
  };

  const calc = useMemo(() => {
    const diagMm = Math.hypot(cam.widthMm, cam.heightMm);
    const cocMm = diagMm / 1500;
    const f = focalMm;
    const N = aperture;
    const sMm = Math.max(400, distanceM * 1000);

    const hyperfocalMm = f + (f * f) / (N * cocMm);
    const nearMm = (hyperfocalMm * sMm) / (hyperfocalMm + (sMm - f));
    const farMm =
      sMm >= hyperfocalMm ? Infinity : (hyperfocalMm * sMm) / Math.max(1, hyperfocalMm - (sMm - f));

    const vFovDeg = (2 * Math.atan(cam.heightMm / (2 * f)) * 180) / Math.PI;
    const diffractionLimit = cocMm / 0.001342;
    const isDiffractionLimited = N > diffractionLimit;

    const cameraEv = Math.log2((N * N) / (1 / shutterDenom)) - Math.log2(iso / 100) + ndStops;
    const evDelta = Number((7.0 - cameraEv).toFixed(1));
    const exposureFactor = Math.max(0.18, Math.min(3.5, Math.pow(2, evDelta * 0.45)));
    const bokehScale = Math.max(0.4, Math.min(2.6, f / (N * 18)));

    return {
      equiv35mm: Math.round(f * cam.crop),
      hyperfocalM: hyperfocalMm / 1000,
      nearM: nearMm / 1000,
      farM: farMm === Infinity ? Infinity : farMm / 1000,
      totalDofM: farMm === Infinity ? Infinity : (farMm - nearMm) / 1000,
      vFovDeg: Number(vFovDeg.toFixed(1)),
      diffractionLimit: Number(diffractionLimit.toFixed(1)),
      isDiffractionLimited,
      evDelta,
      exposureFactor,
      bokehScale,
    };
  }, [cam, focalMm, aperture, distanceM, shutterDenom, iso, ndStops]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050506);
    scene.fog = new THREE.Fog(0x050506, 4.5, 14);

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 360;

    const persp = new THREE.PerspectiveCamera(35, width / height, 0.1, 40);
    persp.position.set(0, 1.52, 1.8);
    persp.lookAt(0, 1.48, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const bust = buildThalapathySilhouette();
    scene.add(bust);
    const sunglasses = bust.getObjectByName('sunglasses') ?? null;

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 7),
      new THREE.MeshStandardMaterial({ color: 0x0f0f11, roughness: 0.92 })
    );
    backdrop.position.set(0, 3.2, -3.5);
    backdrop.receiveShadow = true;
    scene.add(backdrop);

    const bokehOrbs: THREE.Mesh[] = [];
    const orbPositions: Array<[number, number, number]> = [
      [-1.3, 1.9, -2.4],
      [-0.65, 1.65, -2.7],
      [0.75, 1.85, -2.5],
      [1.35, 1.55, -2.8],
    ];
    orbPositions.forEach(([x, y, z]) => {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0xfdb833, transparent: true, opacity: 0.55 })
      );
      orb.position.set(x, y, z);
      scene.add(orb);
      bokehOrbs.push(orb);
    });

    const ambient = new THREE.AmbientLight(0x111216, 0.25);
    scene.add(ambient);

    const keyLight = new THREE.SpotLight(0xf5f5f7, 65, 14, Math.PI / 4, 0.45, 1.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0004;
    keyLight.target.position.set(0, 1.48, 0);
    scene.add(keyLight, keyLight.target);

    const fillLight = new THREE.DirectionalLight(0xa1a1aa, 0.15);
    fillLight.position.set(2.2, 1.6, 1.8);
    scene.add(fillLight);

    const rimLight = new THREE.SpotLight(0xdc2626, 48, 12, Math.PI / 3.5, 0.55, 1.4);
    rimLight.position.set(1.2, 2.1, -1.6);
    rimLight.target.position.set(0, 1.5, 0);
    scene.add(rimLight, rimLight.target);

    threeRef.current = { renderer, scene, camera: persp, hero: bust, sunglasses, keyLight, fillLight, rimLight, bokehOrbs };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 360;
      persp.aspect = w / h;
      persp.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      renderer.render(scene, persp);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    const t = threeRef.current;
    if (!t) return;

    t.camera.fov = Math.max(8, Math.min(95, calc.vFovDeg));
    t.camera.position.set(0, 1.52, Math.min(8, Math.max(0.7, distanceM)));
    t.camera.lookAt(0, 1.48, 0);
    t.camera.updateProjectionMatrix();

    t.renderer.toneMappingExposure = calc.exposureFactor;

    const rad = (keyAngle * Math.PI) / 180;
    const radius = 2.4;
    t.keyLight.position.set(Math.sin(rad) * radius, keyHeight, Math.cos(rad) * radius);
    t.keyLight.intensity = keyIntensity;
    t.keyLight.color.set(keyColor);

    t.fillLight.intensity = fillIntensity / 35;
    t.rimLight.intensity = rimIntensity;
    t.rimLight.color.set(rimColor);

    t.bokehOrbs.forEach((orb) => orb.scale.setScalar(calc.bokehScale));
    t.hero.rotation.y = heroYaw;
    if (t.sunglasses) t.sunglasses.visible = showShades;
  }, [calc, distanceM, keyAngle, keyHeight, keyIntensity, keyColor, fillIntensity, rimIntensity, rimColor, heroYaw, showShades]);

  const applyPreset = (p: (typeof LIGHTING_PRESETS)[number]) => {
    setKeyAngle(p.keyAngle);
    setKeyHeight(p.keyHeight);
    setKeyIntensity(p.keyIntensity);
    setKeyColor(p.keyColor);
    setFillIntensity(p.fillIntensity);
    setRimIntensity(p.rimIntensity);
    setRimColor(p.rimColor);
    const mappedPreset: LightingConfig['preset'] =
      p.id === 'noir' || p.id === 'dual-horror' || p.id === 'silhouette'
        ? 'noir'
        : p.id === 'rembrandt'
        ? 'golden_hour'
        : p.id === 'teal-orange'
        ? 'neon'
        : 'three_point';
    onLightsChange?.({
      preset: mappedPreset,
      keyIntensity: Number(((p.keyIntensity / 120) * 3.5).toFixed(2)),
      fillIntensity: Number(((p.fillIntensity / 100) * 2.0).toFixed(2)),
      rimIntensity: Number(((p.rimIntensity / 120) * 3.0).toFixed(2)),
    });
  };

  const MAX_M = 8;
  const toX = (m: number) => 70 + (Math.min(MAX_M, Math.max(0, m)) / MAX_M) * 560;
  const onBenchDrag = (clientX: number) => {
    const r = benchRef.current?.getBoundingClientRect();
    if (!r) return;
    const sx = ((clientX - r.left) / r.width) * 680;
    const m = ((sx - 70) / 560) * MAX_M;
    setDistanceM(Number(Math.min(MAX_M, Math.max(0.6, m)).toFixed(2)));
  };

  const handleSave = () => {
    const t = threeRef.current;
    if (t) {
      try {
        t.renderer.render(t.scene, t.camera);
        setLastCaptureUrl(t.renderer.domElement.toDataURL('image/png'));
      } catch {
        // Ignore if tainted canvas in restricted contexts
      }
    }
    const spec = `${cam.label} | ${focalMm}mm f/${aperture} (${aspect.label}) | Dist ${fmtDist(
      distanceM
    )} | 1/${shutterDenom}s ISO ${iso} ND-${ndStops} | Key ${keyAngle}° (${keyColor}) · Fill ${fillIntensity}% · Rim ${rimIntensity}% (${rimColor})`;
    navigator.clipboard?.writeText(spec);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    onSaveToShotCard?.(spec);
  };

  return (
    <div className="rounded-xl border border-[#2C2C2E] bg-[#0A0A0A] p-5 text-[#F5F5F7] space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2C2E] pb-3">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-[#D4D4D8]">
            Real 3D Optical &amp; Lighting Viewfinder
          </p>
          <h2 className="mt-0.5 text-base font-semibold text-[#F5F5F7]">
            {focalMm}mm f/{aperture} · {fmtDist(distanceM)} · {aspect.label}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {calc.isDiffractionLimited && (
            <span className="inline-flex items-center gap-1 rounded border border-[#FF453A]/50 bg-[#FF453A]/10 px-2 py-1 font-hud text-[10px] text-[#FF453A]">
              <AlertTriangle className="h-3 w-3" /> Diffraction &gt; f/{calc.diffractionLimit}
            </span>
          )}
          <button
            type="button"
            onClick={() => setDistanceM(Number(Math.min(MAX_M, calc.hyperfocalM).toFixed(2)))}
            className="inline-flex items-center gap-1 rounded border border-[#2C2C2E] bg-[#161618] px-2.5 py-1.5 font-hud text-[10px] text-[#FDB833]"
          >
            <Crosshair className="h-3 w-3" /> Hyperfocal
          </button>
          <button
            type="button"
            onClick={() => setUnit(unit === 'metric' ? 'imperial' : 'metric')}
            className="rounded border border-[#2C2C2E] bg-[#161618] px-2.5 py-1.5 font-hud text-[10px] uppercase text-[#A1A1AA]"
          >
            {unit}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#FDB833] px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A] transition hover:brightness-110 disabled:opacity-45"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Saved' : 'Save Shot Spec'}
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="apple-rim lg:col-span-8 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 font-hud text-[10px]">
            <span className="text-[#FDB833]">
              1/{shutterDenom} · F{aperture} · ISO {iso} · FOV {calc.vFovDeg}° ·{' '}
              {calc.evDelta >= 0 ? `+${calc.evDelta}` : calc.evDelta} EV
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {ASPECT_RATIOS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAspectId(a.id)}
                  className={`rounded border px-1.5 py-0.5 transition ${
                    aspectId === a.id
                      ? 'border-[#FDB833] bg-[#FDB833]/15 text-[#FDB833]'
                      : 'border-[#2C2C2E] text-[#A1A1AA]'
                  }`}
                >
                  {a.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowShades((v) => !v)}
                className={`rounded border px-1.5 py-0.5 transition ${
                  showShades ? 'border-[#FDB833] bg-[#FDB833]/15 text-[#FDB833]' : 'border-[#2C2C2E] text-[#A1A1AA]'
                }`}
              >
                {showShades ? 'Shades ON' : 'Shades OFF'}
              </button>
              <button
                type="button"
                title="Reset Hero Angle"
                onClick={() => setHeroYaw(0)}
                className="rounded border border-[#2C2C2E] p-1 text-[#A1A1AA] transition hover:border-[#FDB833] hover:text-[#FDB833]"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`rounded border p-1 transition ${
                  showGrid ? 'border-[#FDB833] text-[#FDB833]' : 'border-[#2C2C2E] text-[#A1A1AA]'
                }`}
              >
                <Grid className="h-3 w-3" />
              </button>
            </div>
          </div>

          <div
            className="relative h-[340px] w-full cursor-grab overflow-hidden rounded-lg border border-[#2C2C2E] bg-black active:cursor-grabbing"
            onPointerDown={(e) => {
              rotatingRef.current = { active: true, startX: e.clientX, startYaw: heroYaw };
              (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!rotatingRef.current.active) return;
              const delta = e.clientX - rotatingRef.current.startX;
              setHeroYaw(rotatingRef.current.startYaw + delta * 0.01);
            }}
            onPointerUp={() => {
              rotatingRef.current.active = false;
            }}
            onPointerLeave={() => {
              rotatingRef.current.active = false;
            }}
          >
            <div ref={mountRef} className="h-full w-full" />
            <div className="pointer-events-none absolute bottom-2 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/10 bg-black/75 px-2.5 py-0.5 font-hud text-[9px] text-[#D4D4D8] backdrop-blur-sm">
              Drag to Rotate Hero · {Math.round((heroYaw * 180) / Math.PI)}°
            </div>

            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div
                style={{
                  aspectRatio: `${aspect.ratio}`,
                  maxHeight: '100%',
                  maxWidth: '100%',
                }}
                className="relative h-full border border-[#FDB833]/60 shadow-[0_0_0_9999px_rgba(0,0,0,0.68)]"
              >
                {showGrid && (
                  <div className="grid h-full w-full grid-cols-3 grid-rows-3">
                    {Array.from({ length: 9 }).map((_, i) => (
                      <div key={i} className="border border-white/10" />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {lastCaptureUrl && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-2">
              <div className="flex items-center gap-2.5">
                <img
                  src={lastCaptureUrl}
                  alt="Captured Lighting Frame"
                  className="h-12 w-20 rounded border border-[#2C2C2E] object-cover"
                />
                <div className="font-hud text-[10px]">
                  <div className="inline-flex items-center gap-1 text-[#FDB833]">
                    <Camera className="h-3 w-3" /> Frame Captured
                  </div>
                  <div className="text-[#A1A1AA]">{focalMm}mm · f/{aperture} · {aspect.label}</div>
                </div>
              </div>
              <a
                href={lastCaptureUrl}
                download={`opticstage-${focalMm}mm-${aspect.id.replace(':', 'x')}.png`}
                className="rounded border border-[#2C2C2E] px-2.5 py-1 font-hud text-[10px] text-[#F5F5F7] hover:border-[#FDB833] hover:text-[#FDB833]"
              >
                Download PNG
              </a>
            </div>
          )}

          <div className="grid grid-cols-4 gap-2 font-hud text-[11px]">
            <div className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1.5">
              <div className="text-[9px] text-[#A1A1AA]">NEAR SHARP</div>
              <div className="font-bold text-[#F5F5F7]">{fmtDist(calc.nearM)}</div>
            </div>
            <div className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1.5">
              <div className="text-[9px] text-[#A1A1AA]">FAR SHARP</div>
              <div className="font-bold text-[#F5F5F7]">{fmtDist(calc.farM)}</div>
            </div>
            <div className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1.5">
              <div className="text-[9px] text-[#A1A1AA]">TOTAL DOF</div>
              <div className="font-bold text-[#FDB833]">{fmtDist(calc.totalDofM)}</div>
            </div>
            <div className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1.5">
              <div className="text-[9px] text-[#A1A1AA]">HYPERFOCAL</div>
              <div className="font-bold text-[#D4D4D8]">{fmtDist(calc.hyperfocalM)}</div>
            </div>
          </div>
        </section>

        <section className="apple-rim lg:col-span-4 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4 space-y-3 text-xs">
          <div className="flex items-center gap-1.5 border-b border-[#2C2C2E] pb-2 font-hud text-[10px] uppercase text-[#FDB833]">
            <Lightbulb className="h-3.5 w-3.5" /> 3D SpotLight Rig
          </div>

          <div className="flex flex-wrap gap-1.5">
            {LIGHTING_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-1 font-hud text-[10px] text-[#D4D4D8] transition hover:border-[#FDB833] hover:text-[#F5F5F7]"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3">
            <div className="flex justify-between font-hud text-[10px]">
              <span className="text-[#A1A1AA]">KEY ANGLE ({keyAngle}°)</span>
              <span className="text-[#FDB833]">HEIGHT {keyHeight.toFixed(1)}m</span>
            </div>
            <input type="range" min={-120} max={120} value={keyAngle} onChange={(e) => setKeyAngle(Number(e.target.value))} className="w-full accent-[#FDB833]" />
            <input type="range" min={0.6} max={3.2} step={0.1} value={keyHeight} onChange={(e) => setKeyHeight(Number(e.target.value))} className="w-full accent-[#FDB833]" />
            <div className="flex justify-between font-hud text-[10px]">
              <span className="text-[#A1A1AA]">KEY POWER</span>
              <span className="text-[#FDB833]">{keyIntensity}</span>
            </div>
            <input
              type="range"
              min={0}
              max={120}
              value={keyIntensity}
              onChange={(e) => {
                const v = Number(e.target.value);
                setKeyIntensity(v);
                onLightsChange?.({ keyIntensity: Number(((v / 120) * 3.5).toFixed(2)) });
              }}
              className="w-full accent-[#FDB833]"
            />
            <div className="flex items-center gap-1.5 pt-1">
              <span className="font-hud text-[9px] text-[#A1A1AA]">KEY GEL:</span>
              {GEL_COLORS.map((g) => (
                <button
                  key={g.name}
                  type="button"
                  title={g.name}
                  onClick={() => setKeyColor(g.hex)}
                  style={{ backgroundColor: g.hex }}
                  className={`h-4 w-4 rounded-full border transition ${keyColor === g.hex ? 'border-white scale-110' : 'border-black/50'}`}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3">
            <label className="block space-y-1">
              <span className="font-hud text-[10px] text-[#A1A1AA]">FILL / AMBIENT ({fillIntensity}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                value={fillIntensity}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setFillIntensity(v);
                  onLightsChange?.({ fillIntensity: Number(((v / 100) * 2.0).toFixed(2)) });
                }}
                className="w-full accent-[#D4D4D8]"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-hud text-[10px] text-[#A1A1AA]">RIM BACKLIGHT ({rimIntensity})</span>
              <input
                type="range"
                min={0}
                max={120}
                value={rimIntensity}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setRimIntensity(v);
                  onLightsChange?.({ rimIntensity: Number(((v / 120) * 3.0).toFixed(2)) });
                }}
                className="w-full accent-[#FF453A]"
              />
            </label>
            <div className="flex items-center gap-1.5">
              <span className="font-hud text-[9px] text-[#A1A1AA]">RIM GEL:</span>
              {GEL_COLORS.map((g) => (
                <button
                  key={g.name}
                  type="button"
                  title={g.name}
                  onClick={() => setRimColor(g.hex)}
                  style={{ backgroundColor: g.hex }}
                  className={`h-4 w-4 rounded-full border transition ${rimColor === g.hex ? 'border-white scale-110' : 'border-black/50'}`}
                />
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="apple-rim lg:col-span-6 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4">
          <div className="mb-2 flex justify-between font-hud text-[10px] text-[#A1A1AA]">
            <span>SIDE-PROFILE OPTICAL BENCH (DRAG SUBJECT)</span>
            <span className="text-[#FDB833]">35MM EQ: {calc.equiv35mm}MM</span>
          </div>
          <svg
            ref={benchRef}
            viewBox="0 0 680 155"
            onPointerMove={(e) => dragging && onBenchDrag(e.clientX)}
            onPointerUp={() => setDragging(false)}
            onPointerLeave={() => setDragging(false)}
            className="w-full rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] select-none touch-none"
          >
            {[0, 2, 4, 6, 8].map((m) => (
              <g key={m}>
                <line x1={toX(m)} y1="12" x2={toX(m)} y2="130" stroke="#1F1F23" strokeDasharray="3 4" />
                <text x={toX(m)} y="146" textAnchor="middle" fill="#71717A" fontSize="10" fontFamily="monospace">
                  {unit === 'imperial' ? `${Math.round(m * 3.28)}ft` : `${m}m`}
                </text>
              </g>
            ))}
            <rect x="20" y="60" width="34" height="22" rx="4" fill="#1C1C1E" stroke="#FDB833" />
            <rect x="54" y="66" width="12" height="10" rx="2" fill="#FDB833" />
            <polygon
              points={`66,71 630,${Math.max(12, 71 - calc.vFovDeg)} 630,${Math.min(132, 71 + calc.vFovDeg)}`}
              fill="rgba(212,212,216,0.06)"
              stroke="#D4D4D8"
              strokeOpacity="0.35"
            />
            <rect
              x={toX(calc.nearM)}
              y="18"
              width={Math.max(4, (calc.farM === Infinity ? 630 : toX(calc.farM)) - toX(calc.nearM))}
              height="108"
              fill="rgba(253,184,51,0.14)"
              stroke="#FDB833"
              strokeOpacity="0.7"
            />
            <g
              transform={`translate(${toX(distanceM)}, 0)`}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDragging(true);
              }}
              className="cursor-ew-resize"
            >
              <line x1="0" y1="16" x2="0" y2="128" stroke="#FDB833" strokeWidth="2" />
              <circle cx="0" cy="58" r="7" fill="#FDB833" />
              <rect x="-6" y="68" width="12" height="30" rx="5" fill="#FDB833" />
            </g>
          </svg>
        </section>

        <section className="apple-rim lg:col-span-6 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4 space-y-2.5 text-xs">
          <div className="flex items-center gap-1.5 border-b border-[#2C2C2E] pb-2 font-hud text-[10px] uppercase text-[#D4D4D8]">
            <Sliders className="h-3.5 w-3.5 text-[#FDB833]" /> Camera, Lens &amp; Exposure
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <select value={cameraId} onChange={(e) => setCameraId(e.target.value)} className="col-span-2 sm:col-span-3 rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1.5 text-[11px] text-[#F5F5F7]">
              {CAMERAS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
            <label className="space-y-0.5">
              <span className="font-hud text-[9px] text-[#A1A1AA]">FOCAL {focalMm}mm</span>
              <input type="range" min={18} max={135} value={focalMm} onChange={(e) => setFocalMm(Number(e.target.value))} className="w-full accent-[#FDB833]" />
            </label>
            <label className="space-y-0.5">
              <span className="font-hud text-[9px] text-[#A1A1AA]">APERTURE f/{aperture}</span>
              <input type="range" min={1.4} max={16} step={0.2} value={aperture} onChange={(e) => setAperture(Number(e.target.value))} className="w-full accent-[#D4D4D8]" />
            </label>
            <label className="space-y-0.5">
              <span className="font-hud text-[9px] text-[#A1A1AA]">DIST {fmtDist(distanceM)}</span>
              <input type="range" min={0.6} max={8} step={0.1} value={distanceM} onChange={(e) => setDistanceM(Number(e.target.value))} className="w-full accent-[#FDB833]" />
            </label>
            <select value={shutterDenom} onChange={(e) => setShutterDenom(Number(e.target.value))} className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-1.5 font-hud text-[11px] text-[#F5F5F7]">
              {SHUTTERS.map((s) => <option key={s} value={s}>1/{s}s</option>)}
            </select>
            <select value={iso} onChange={(e) => setIso(Number(e.target.value))} className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-1.5 font-hud text-[11px] text-[#F5F5F7]">
              {ISOS.map((v) => <option key={v} value={v}>ISO {v}</option>)}
            </select>
            <select value={ndStops} onChange={(e) => setNdStops(Number(e.target.value))} className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-1.5 font-hud text-[11px] text-[#F5F5F7]">
              {ND_FILTERS.map((nd) => <option key={nd.label} value={nd.stops}>{nd.label}</option>)}
            </select>
          </div>
        </section>
      </div>
    </div>
  );
};

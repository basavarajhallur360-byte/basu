import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ProcurementScheduleItem } from '../types';

export type CameraPreset = 'aerial' | 'weighbridge' | 'silos' | 'tractor';
export type LightingPreset = 'daylight' | 'golden' | 'monsoon';

interface Mandi3DSceneProps {
  schedules: ProcurementScheduleItem[];
  selectedScheduleId: number | null;
  onSelectSchedule: (schedule: ProcurementScheduleItem) => void;
  cameraPreset: CameraPreset;
  lightingPreset: LightingPreset;
  explodeFactor: number;
  className?: string;
  compact?: boolean;
}

const _camTargetPos = new THREE.Vector3();
const _lookTargetPos = new THREE.Vector3();
const _rayMouse = new THREE.Vector2();
const _dummyMatrix = new THREE.Object3D();
const _treeColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function makeAsphaltYardTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#2d352e';
  ctx.fillRect(0, 0, 512, 512);

  // Fine aggregate speckle
  for (let i = 0; i < 4500; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 19341.123) % 1;
    const px = Math.abs(x) * 512;
    const py = Math.abs(y) * 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(px, py, 2, 2);
  }

  // Painted yellow mandi lane lines
  ctx.strokeStyle = '#FBC02D';
  ctx.lineWidth = 6;
  ctx.setLineDash([28, 18]);
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, 476, 476);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.anisotropy = maxAniso;
  return tex;
}

function makeSignTexture(
  title: string,
  subtitle: string,
  accentHex: string,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c2210';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = accentHex;
  ctx.font = '700 32px "Mulish", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 70);

  ctx.fillStyle = '#E8F5E9';
  ctx.font = '600 22px "Spline Sans Mono", monospace';
  ctx.fillText(subtitle, 256, 118);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function makeContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 120);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Mandi3DScene: React.FC<Mandi3DSceneProps> = ({
  schedules,
  selectedScheduleId,
  onSelectSchedule,
  cameraPreset,
  lightingPreset,
  explodeFactor,
  className = '',
  compact = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  // Refs so React prop changes never recreate the WebGL context
  const schedulesRef = useRef(schedules);
  const selectedIdRef = useRef(selectedScheduleId);
  const onSelectRef = useRef(onSelectSchedule);
  const cameraPresetRef = useRef(cameraPreset);
  const lightingPresetRef = useRef(lightingPreset);
  const explodeRef = useRef(explodeFactor);

  schedulesRef.current = schedules;
  selectedIdRef.current = selectedScheduleId;
  onSelectRef.current = onSelectSchedule;
  cameraPresetRef.current = cameraPreset;
  lightingPresetRef.current = lightingPreset;
  explodeRef.current = explodeFactor;

  // Trigger camera transition flag when preset or selected schedule changes
  const camTransitionRef = useRef<{ active: boolean; mode: CameraPreset | 'bay' }>({
    active: false,
    mode: cameraPreset,
  });

  useEffect(() => {
    camTransitionRef.current = { active: true, mode: cameraPreset };
  }, [cameraPreset]);

  useEffect(() => {
    if (selectedScheduleId !== null) {
      camTransitionRef.current = { active: true, mode: 'bay' };
    }
  }, [selectedScheduleId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const initWidth = Math.max(Math.round(container.clientWidth), 320);
    const initHeight = Math.max(Math.round(container.clientHeight), 260);
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.inset = '0';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    renderer.setSize(initWidth, initHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    const skyColor = new THREE.Color('#dcebd8');
    scene.background = skyColor;
    scene.fog = new THREE.FogExp2('#dcebd8', 0.011);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      compact ? 42 : 44,
      initWidth / initHeight,
      0.5,
      240
    );
    camera.position.set(22, 15, 24);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.minPolarAngle = 0.22;
    controls.minDistance = 8;
    controls.maxDistance = 52;
    controls.target.set(0, 1.5, 0);

    controls.addEventListener('start', () => {
      camTransitionRef.current.active = false;
    });

    // 3-Point Agricultural Daylight Rig
    const hemiLight = new THREE.HemisphereLight('#bfe4ff', '#4b5a34', 0.85);
    hemiLight.position.set(0, 35, 0);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff2d6', 2.1);
    sunLight.position.set(24, 30, 18);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 90;
      const d = 26;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
      sunLight.shadow.normalBias = 0.02;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#b7e4c7', 0.65);
    rimLight.position.set(-22, 14, -20);
    scene.add(rimLight);

    // Disposables tracking
    const disposables: { dispose: () => void }[] = [envTarget];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Textures
    const yardTex = track(makeAsphaltYardTexture(maxAniso));
    const shadowTex = track(makeContactShadowTexture());
    const signTex = track(
      makeSignTexture('WEIGHBRIDGE · BAY 01', 'DIGITAL J-FORM LOCK', '#FBC02D', maxAniso)
    );
    const siloTex = track(
      makeSignTexture('WDRA GRAIN SILO', 'e-NWR ACCREDITED', '#81C784', maxAniso)
    );

    // 1. Extended Ground Terrain & Paved Mandi Apron (Y offset >= 0.02 to prevent Z-fighting)
    const meadowMat = track(
      new THREE.MeshStandardMaterial({
        color: '#6b8e4e',
        roughness: 0.94,
        metalness: 0.0,
      })
    );
    const meadowGeo = track(new THREE.CircleGeometry(130, 48));
    meadowGeo.rotateX(-Math.PI / 2);
    const meadowMesh = new THREE.Mesh(meadowGeo, meadowMat);
    meadowMesh.position.y = -0.04;
    meadowMesh.receiveShadow = true;
    scene.add(meadowMesh);

    const yardApronMat = track(
      new THREE.MeshStandardMaterial({
        map: yardTex,
        roughness: 0.85,
        metalness: 0.04,
      })
    );
    const yardApronGeo = track(new THREE.BoxGeometry(32, 0.14, 22));
    const yardApron = new THREE.Mesh(yardApronGeo, yardApronMat);
    yardApron.position.set(0, -0.05, 0);
    yardApron.receiveShadow = true;
    scene.add(yardApron);

    // Distant Perimeter Hills (Natural Outdoor Perimeter)
    const hillMat = track(
      new THREE.MeshStandardMaterial({
        color: '#527340',
        roughness: 0.95,
        metalness: 0,
      })
    );
    const hillGeo = track(new THREE.ConeGeometry(16, 7, 12));
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      const dist = 62 + (i % 3) * 10;
      const hill = new THREE.Mesh(hillGeo, hillMat);
      hill.position.set(Math.cos(angle) * dist, 3.2, Math.sin(angle) * dist);
      hill.scale.set(1.4 + (i % 2) * 0.6, 0.8 + (i % 3) * 0.35, 1.3);
      scene.add(hill);
    }

    // Perimeter Instanced Trees (Neem / Cypress Grove)
    const treeCount = 36;
    const trunkGeo = track(new THREE.CylinderGeometry(0.18, 0.28, 1.6, 7));
    trunkGeo.translate(0, 0.8, 0);
    const trunkMat = track(
      new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 })
    );
    const crownGeo = track(new THREE.DodecahedronGeometry(1.15, 1));
    crownGeo.translate(0, 2.35, 0);
    const crownMat = track(
      new THREE.MeshStandardMaterial({
        color: '#2e6f34',
        roughness: 0.82,
        metalness: 0.02,
      })
    );
    const trunksInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crownsInst = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    trunksInst.castShadow = !isSoftwareGl;
    crownsInst.castShadow = !isSoftwareGl;

    for (let i = 0; i < treeCount; i++) {
      const a = (i / treeCount) * Math.PI * 2;
      const r = 24 + (i % 4) * 3.5;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.82;
      const s = 0.85 + ((i * 17) % 10) * 0.03;
      _dummyMatrix.position.set(x, 0, z);
      _dummyMatrix.rotation.set(0, a, 0);
      _dummyMatrix.scale.set(s, s, s);
      _dummyMatrix.updateMatrix();
      trunksInst.setMatrixAt(i, _dummyMatrix.matrix);
      crownsInst.setMatrixAt(i, _dummyMatrix.matrix);
      _treeColor.setHSL(0.31 + (i % 5) * 0.012, 0.44, 0.28 + (i % 3) * 0.04);
      crownsInst.setColorAt(i, _treeColor);
    }
    trunksInst.instanceMatrix.needsUpdate = true;
    crownsInst.instanceMatrix.needsUpdate = true;
    if (crownsInst.instanceColor) crownsInst.instanceColor.needsUpdate = true;
    trunksInst.computeBoundingSphere();
    crownsInst.computeBoundingSphere();
    scene.add(trunksInst, crownsInst);

    // 2. Hero Model 1: Composite Electronic Weighbridge & Gate Canopy (8 parts)
    const weighbridgeGroup = new THREE.Group();
    weighbridgeGroup.position.set(-4.5, 0.02, -1.5);
    scene.add(weighbridgeGroup);

    const concreteMat = track(
      new THREE.MeshStandardMaterial({ color: '#c7cfc3', roughness: 0.88, metalness: 0.05 })
    );
    const steelGreenMat = track(
      new THREE.MeshStandardMaterial({ color: '#1B5E20', roughness: 0.38, metalness: 0.55 })
    );
    const steelDeckMat = track(
      new THREE.MeshStandardMaterial({ color: '#37474f', roughness: 0.35, metalness: 0.78 })
    );
    const harvestGoldMat = track(
      new THREE.MeshStandardMaterial({ color: '#FBC02D', roughness: 0.32, metalness: 0.42 })
    );
    const roofMetalMat = track(
      new THREE.MeshStandardMaterial({ color: '#0f4716', roughness: 0.3, metalness: 0.65 })
    );

    // Plinth & Weighbridge Steel Platform
    const wbPlinth = new THREE.Mesh(
      track(new THREE.BoxGeometry(8.6, 0.22, 4.6)),
      concreteMat
    );
    wbPlinth.position.y = 0.11;
    wbPlinth.receiveShadow = true;
    weighbridgeGroup.add(wbPlinth);

    const wbDeck = new THREE.Mesh(
      track(new THREE.BoxGeometry(7.2, 0.16, 3.2)),
      steelDeckMat
    );
    wbDeck.position.y = 0.26;
    wbDeck.receiveShadow = true;
    weighbridgeGroup.add(wbDeck);

    // Yellow safety curbs along weighbridge
    const curbGeo = track(new THREE.BoxGeometry(7.4, 0.18, 0.18));
    const curbFront = new THREE.Mesh(curbGeo, harvestGoldMat);
    curbFront.position.set(0, 0.27, 1.72);
    const curbBack = new THREE.Mesh(curbGeo, harvestGoldMat);
    curbBack.position.set(0, 0.27, -1.72);
    weighbridgeGroup.add(curbFront, curbBack);

    // 4 Corner Steel Pillars
    const pillarGeo = track(new THREE.BoxGeometry(0.28, 4.1, 0.28));
    for (const [px, pz] of [
      [-3.6, -2.0],
      [3.6, -2.0],
      [-3.6, 2.0],
      [3.6, 2.0],
    ]) {
      const pillar = new THREE.Mesh(pillarGeo, steelGreenMat);
      pillar.position.set(px, 2.05, pz);
      pillar.castShadow = !isSoftwareGl;
      weighbridgeGroup.add(pillar);
    }

    // Explodable Roof Canopy + Gantry LED Board
    const canopyGroup = new THREE.Group();
    canopyGroup.position.set(0, 4.1, 0);
    weighbridgeGroup.add(canopyGroup);

    const roofSlab = new THREE.Mesh(
      track(new THREE.BoxGeometry(8.8, 0.26, 5.2)),
      roofMetalMat
    );
    roofSlab.position.y = 0.13;
    roofSlab.castShadow = !isSoftwareGl;
    canopyGroup.add(roofSlab);

    const fascia = new THREE.Mesh(
      track(new THREE.BoxGeometry(9.0, 0.18, 5.35)),
      harvestGoldMat
    );
    fascia.position.y = 0.0;
    canopyGroup.add(fascia);

    const ledBoard = new THREE.Mesh(
      track(new THREE.BoxGeometry(4.4, 1.15, 0.22)),
      track(
        new THREE.MeshStandardMaterial({
          map: signTex,
          roughness: 0.35,
          metalness: 0.2,
          emissive: '#ffffff',
          emissiveMap: signTex,
          emissiveIntensity: 0.45,
        })
      )
    );
    ledBoard.position.set(0, 0.85, 2.4);
    canopyGroup.add(ledBoard);

    // Animated Gate Barrier Boom
    const gatePost = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.14, 0.18, 1.2, 10)),
      harvestGoldMat
    );
    gatePost.position.set(-4.3, 0.6, 2.2);
    weighbridgeGroup.add(gatePost);

    const gatePivot = new THREE.Group();
    gatePivot.position.set(-4.3, 1.05, 2.2);
    weighbridgeGroup.add(gatePivot);
    const gateArm = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.12, 0.12, 3.2)),
      track(new THREE.MeshStandardMaterial({ color: '#d32f2f', roughness: 0.4 }))
    );
    gateArm.position.set(0, 0, -1.5);
    gatePivot.add(gateArm);

    // 3. Hero Model 2: Twin WDRA Accredited Grain Silos (9 parts)
    const siloGroup = new THREE.Group();
    siloGroup.position.set(7.5, 0.02, -4.8);
    scene.add(siloGroup);

    const siloPlinth = new THREE.Mesh(
      track(new THREE.BoxGeometry(9.4, 0.35, 5.0)),
      concreteMat
    );
    siloPlinth.position.y = 0.175;
    siloPlinth.receiveShadow = true;
    siloGroup.add(siloPlinth);

    const brushedSteelMat = track(
      new THREE.MeshPhysicalMaterial({
        color: '#d9e2ec',
        metalness: 0.85,
        roughness: 0.24,
        clearcoat: 0.3,
      })
    );
    const grainHeapMat = track(
      new THREE.MeshStandardMaterial({
        color: '#eab308',
        roughness: 0.88,
        metalness: 0.02,
      })
    );

    const siloCapsGroup = new THREE.Group();
    siloGroup.add(siloCapsGroup);

    for (const sx of [-2.3, 2.3]) {
      // Silo cylindrical body
      const body = new THREE.Mesh(
        track(new THREE.CylinderGeometry(1.9, 1.95, 5.4, 24)),
        brushedSteelMat
      );
      body.position.set(sx, 3.05, 0);
      body.castShadow = !isSoftwareGl;
      body.receiveShadow = true;
      siloGroup.add(body);

      // Grain stored inside (visible when exploded!)
      const innerGrain = new THREE.Mesh(
        track(new THREE.CylinderGeometry(1.7, 1.7, 4.1, 20)),
        grainHeapMat
      );
      innerGrain.position.set(sx, 2.4, 0);
      siloGroup.add(innerGrain);

      // Conical roof dome (moves up on explode)
      const cone = new THREE.Mesh(
        track(new THREE.ConeGeometry(2.05, 1.55, 24)),
        steelGreenMat
      );
      cone.position.set(sx, 6.5, 0);
      cone.castShadow = !isSoftwareGl;
      siloCapsGroup.add(cone);

      const collar = new THREE.Mesh(
        track(new THREE.TorusGeometry(1.95, 0.08, 8, 28)),
        harvestGoldMat
      );
      collar.rotation.x = Math.PI / 2;
      collar.position.set(sx, 5.75, 0);
      siloCapsGroup.add(collar);
    }

    // Overhead Auger Conveyor Bridge + WDRA Sign
    const bridgeBeam = new THREE.Mesh(
      track(new THREE.BoxGeometry(5.6, 0.42, 0.72)),
      steelGreenMat
    );
    bridgeBeam.position.set(0, 7.3, 0);
    siloCapsGroup.add(bridgeBeam);

    const siloSign = new THREE.Mesh(
      track(new THREE.BoxGeometry(4.2, 1.05, 0.16)),
      track(
        new THREE.MeshStandardMaterial({
          map: siloTex,
          roughness: 0.35,
          metalness: 0.25,
          emissive: '#ffffff',
          emissiveMap: siloTex,
          emissiveIntensity: 0.25,
        })
      )
    );
    siloSign.position.set(0, 4.2, 2.02);
    siloGroup.add(siloSign);

    // 4. Hero Model 3: Animated Tractor & Golden Grain Trolley (11 parts)
    const tractorUnit = new THREE.Group();
    tractorUnit.position.set(-9, 0.02, 2.2);
    scene.add(tractorUnit);

    const tractorChassisMat = track(
      new THREE.MeshStandardMaterial({ color: '#1b5e20', roughness: 0.34, metalness: 0.45 })
    );
    const tireMat = track(
      new THREE.MeshStandardMaterial({ color: '#1c2024', roughness: 0.88, metalness: 0.05 })
    );
    const cabGlassMat = track(
      new THREE.MeshPhysicalMaterial({
        color: '#cce8f4',
        roughness: 0.12,
        metalness: 0.05,
        transparent: true,
        opacity: isSoftwareGl ? 0.55 : 0.72,
      })
    );

    const engineBody = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.9, 0.85, 1.1)),
      tractorChassisMat
    );
    engineBody.position.set(0.6, 0.85, 0);
    engineBody.castShadow = !isSoftwareGl;
    tractorUnit.add(engineBody);

    const cabFrame = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.1, 1.15, 1.05)),
      cabGlassMat
    );
    cabFrame.position.set(-0.45, 1.45, 0);
    tractorUnit.add(cabFrame);

    const cabRoof = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.25, 0.14, 1.15)),
      harvestGoldMat
    );
    cabRoof.position.set(-0.45, 2.08, 0);
    tractorUnit.add(cabRoof);

    const exhaust = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.06, 0.07, 0.85, 8)),
      steelDeckMat
    );
    exhaust.position.set(1.1, 1.55, 0.35);
    tractorUnit.add(exhaust);

    // Trolley Trailer + Wheat Mound
    const trailerBed = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.9, 0.75, 1.55)),
      steelDeckMat
    );
    trailerBed.position.set(-2.9, 0.95, 0);
    trailerBed.castShadow = !isSoftwareGl;
    tractorUnit.add(trailerBed);

    const wheatHeap = new THREE.Mesh(
      track(new THREE.SphereGeometry(1.15, 14, 10)),
      grainHeapMat
    );
    wheatHeap.scale.set(1.15, 0.48, 0.62);
    wheatHeap.position.set(-2.9, 1.38, 0);
    tractorUnit.add(wheatHeap);

    const wheels: THREE.Mesh[] = [];
    const wheelConfigs: [number, number, number, number][] = [
      [1.15, 0.38, 0.62, 0.38],
      [1.15, 0.38, -0.62, 0.38],
      [-0.45, 0.56, 0.65, 0.56],
      [-0.45, 0.56, -0.65, 0.56],
      [-2.3, 0.42, 0.84, 0.42],
      [-2.3, 0.42, -0.84, 0.42],
      [-3.5, 0.42, 0.84, 0.42],
      [-3.5, 0.42, -0.84, 0.42],
    ];
    for (const [wx, wy, wz, radius] of wheelConfigs) {
      const wGeo = track(new THREE.CylinderGeometry(radius, radius, 0.24, 14));
      wGeo.rotateX(Math.PI / 2);
      const wMesh = new THREE.Mesh(wGeo, tireMat);
      wMesh.position.set(wx, wy, wz);
      wMesh.castShadow = !isSoftwareGl;
      tractorUnit.add(wMesh);
      wheels.push(wMesh);
    }

    // Contact Shadow Grounding under Hero Assembly
    const contactShadowMat = track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const contactShadow = new THREE.Mesh(
      track(new THREE.PlaneGeometry(14, 8)),
      contactShadowMat
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(-4.5, 0.04, -1.5);
    scene.add(contactShadow);

    // 5. Interactive Raycastable Mandi Schedule Bays (driven by live schedules)
    const clickableBayMeshes: THREE.Object3D[] = [];
    const bayPositions = new Map<number, THREE.Vector3>();
    const bayGroups: THREE.Group[] = [];

    const syncBayPads = () => {
      for (const g of bayGroups) scene.remove(g);
      bayGroups.length = 0;
      clickableBayMeshes.length = 0;
      bayPositions.clear();

      const items = schedulesRef.current.slice(0, 6);
      items.forEach((sched, idx) => {
        const x = -11 + idx * 4.4;
        const z = 5.4;
        const pos = new THREE.Vector3(x, 0.02, z);
        bayPositions.set(sched.id, pos);

        const group = new THREE.Group();
        group.position.copy(pos);
        scene.add(group);
        bayGroups.push(group);

        const isSelected = selectedIdRef.current === sched.id;
        const crowdHex =
          sched.crowd_level === 'Green'
            ? '#16a34a'
            : sched.crowd_level === 'Amber'
            ? '#f59e0b'
            : '#dc2626';

        const padMat = track(
          new THREE.MeshStandardMaterial({
            color: isSelected ? '#fff9c4' : '#e8efe5',
            roughness: 0.72,
            metalness: 0.08,
          })
        );
        const padMesh = new THREE.Mesh(
          track(new THREE.BoxGeometry(3.5, 0.16, 2.8)),
          padMat
        );
        padMesh.position.y = 0.08;
        padMesh.receiveShadow = true;
        padMesh.userData = { schedule: sched };
        padMesh.layers.enable(1);
        group.add(padMesh);
        clickableBayMeshes.push(padMesh);

        // Status Beacon Pylon
        const beaconMat = track(
          new THREE.MeshStandardMaterial({
            color: crowdHex,
            emissive: crowdHex,
            emissiveIntensity: isSelected ? 0.75 : 0.35,
            roughness: 0.28,
          })
        );
        const pylon = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.14, 0.18, 1.5, 12)),
          steelDeckMat
        );
        pylon.position.set(1.3, 0.75, -1.0);
        group.add(pylon);

        const beaconOrb = new THREE.Mesh(
          track(new THREE.OctahedronGeometry(0.24, 1)),
          beaconMat
        );
        beaconOrb.position.set(1.3, 1.7, -1.0);
        beaconOrb.userData = { schedule: sched };
        beaconOrb.layers.enable(1);
        group.add(beaconOrb);
        clickableBayMeshes.push(beaconOrb);

        // Bay Plate Sign
        const plateTex = track(
          makeSignTexture(
            sched.centre_code,
            `${sched.available_slots}/${sched.total_slots} SLOTS`,
            crowdHex,
            maxAniso
          )
        );
        const plateMesh = new THREE.Mesh(
          track(new THREE.BoxGeometry(2.6, 0.78, 0.12)),
          track(
            new THREE.MeshStandardMaterial({
              map: plateTex,
              roughness: 0.4,
            })
          )
        );
        plateMesh.position.set(-0.2, 0.56, -1.2);
        plateMesh.userData = { schedule: sched };
        plateMesh.layers.enable(1);
        group.add(plateMesh);
        clickableBayMeshes.push(plateMesh);
      });
    };
    syncBayPads();

    // 6. Optional Monsoon Rain Particles (Active only when lightingPreset === 'monsoon')
    const rainCount = 260;
    const rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPositions[i * 3] = (Math.random() - 0.5) * 34;
      rainPositions[i * 3 + 1] = Math.random() * 14 + 1;
      rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 26;
    }
    const rainGeo = track(new THREE.BufferGeometry());
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = track(
      new THREE.PointsMaterial({
        color: '#c7e8ff',
        size: 0.16,
        transparent: true,
        opacity: 0.75,
      })
    );
    const rainPoints = new THREE.Points(rainGeo, rainMat);
    rainPoints.visible = false;
    scene.add(rainPoints);

    // Raycaster for Bay Clicking & Hover Cursor
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    let pointerDownPos = { x: 0, y: 0 };

    const updateMouseNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _rayMouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _rayMouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return; // Dragging camera, not clicking
      updateMouseNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_rayMouse, camera);
      const hits = raycaster.intersectObjects(clickableBayMeshes, false);
      if (hits.length > 0) {
        const sched = hits[0].object.userData.schedule as
          | ProcurementScheduleItem
          | undefined;
        if (sched) {
          onSelectRef.current(sched);
        }
      }
    };

    let lastHoverCheck = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 55) return;
      lastHoverCheck = now;
      updateMouseNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(_rayMouse, camera);
      const hits = raycaster.intersectObjects(clickableBayMeshes, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);

    // WebGL Context Loss Guard
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    const handleContextRestored = () => {
      setWebglUnavailable(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      handleContextRestored
    );

    // Animation Loop & Passive Size Sync (no ResizeObserver feedback loops)
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let lastScheduleSig = '';
    let lastWidth = initWidth;
    let lastHeight = initHeight;

    const syncCanvasSize = () => {
      if (disposed) return;
      const w = Math.max(Math.round(container.clientWidth), 280);
      const h = Math.max(Math.round(container.clientHeight), 240);
      if (w !== lastWidth || h !== lastHeight) {
        lastWidth = w;
        lastHeight = h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    };
    window.addEventListener('resize', syncCanvasSize);

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      syncCanvasSize();
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // Sync bays when live schedules or selection change
      const sig =
        schedulesRef.current.map((s) => `${s.id}:${s.available_slots}`).join('|') +
        `#${selectedIdRef.current ?? ''}`;
      if (sig !== lastScheduleSig) {
        lastScheduleSig = sig;
        syncBayPads();
      }

      // Lighting & Weather Atmosphere Transitions
      const lp = lightingPresetRef.current;
      if (lp === 'golden') {
        skyColor.set('#f4dfc2');
        sunLight.color.set('#ffbe6b');
        sunLight.intensity = 2.3;
        sunLight.position.set(28, 13, 20);
        hemiLight.color.set('#ffd9a8');
        hemiLight.intensity = 0.72;
        rainPoints.visible = false;
      } else if (lp === 'monsoon') {
        skyColor.set('#9bb0b8');
        sunLight.color.set('#d8e6f0');
        sunLight.intensity = 1.25;
        sunLight.position.set(12, 26, 10);
        hemiLight.color.set('#9ab4c2');
        hemiLight.intensity = 0.95;
        rainPoints.visible = true;
        const posAttr = rainGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          let ry = posAttr.getY(i) - delta * 15;
          if (ry < 0.2) ry = 14.5;
          posAttr.setY(i, ry);
        }
        posAttr.needsUpdate = true;
      } else {
        skyColor.set('#dcebd8');
        sunLight.color.set('#fff2d6');
        sunLight.intensity = 2.1;
        sunLight.position.set(24, 30, 18);
        hemiLight.color.set('#bfe4ff');
        hemiLight.intensity = 0.85;
        rainPoints.visible = false;
      }
      (scene.background as THREE.Color).lerp(skyColor, 0.08);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(scene.background as THREE.Color);
      }

      // Exploded Cutaway Animation (Weighbridge Canopy & Silo Domes)
      const expTarget = explodeRef.current * 2.8;
      canopyGroup.position.y = THREE.MathUtils.damp(
        canopyGroup.position.y,
        4.1 + expTarget,
        6,
        delta
      );
      siloCapsGroup.position.y = THREE.MathUtils.damp(
        siloCapsGroup.position.y,
        expTarget * 1.15,
        6,
        delta
      );

      // Gate Barrier Arm smoothly lifts when a bay is selected or tractor nears
      const cyclePos = ((elapsed * 1.35) % 24) - 12; // -12 to +12 along X road
      const nearWeighbridge = cyclePos > -8 && cyclePos < -1;
      const gateTargetRot =
        selectedIdRef.current !== null || nearWeighbridge ? -1.15 : 0;
      gatePivot.rotation.x = THREE.MathUtils.damp(
        gatePivot.rotation.x,
        gateTargetRot,
        5,
        delta
      );

      // Tractor & Grain Trolley continuous road pass along Z=1.8
      tractorUnit.position.x = cyclePos;
      tractorUnit.position.z = 1.85;
      for (const w of wheels) {
        w.rotation.z -= delta * 2.8;
      }

      // Smooth Camera Preset Transitions (cleared on arrival or user drag)
      if (camTransitionRef.current.active) {
        const mode = camTransitionRef.current.mode;
        if (mode === 'bay' && selectedIdRef.current !== null) {
          const bp = bayPositions.get(selectedIdRef.current);
          if (bp) {
            _camTargetPos.set(bp.x + 4.5, 6.2, bp.z + 8.5);
            _lookTargetPos.set(bp.x, 0.8, bp.z);
          }
        } else if (mode === 'weighbridge') {
          _camTargetPos.set(-4.5, 5.2, 8.8);
          _lookTargetPos.set(-4.5, 1.8, -1.5);
        } else if (mode === 'silos') {
          _camTargetPos.set(14.5, 7.6, 8.0);
          _lookTargetPos.set(7.5, 3.2, -4.8);
        } else if (mode === 'tractor') {
          _camTargetPos.set(
            tractorUnit.position.x + 5.5,
            3.8,
            tractorUnit.position.z + 6.5
          );
          _lookTargetPos.set(tractorUnit.position.x, 1.1, tractorUnit.position.z);
        } else {
          _camTargetPos.set(20, 14, 22);
          _lookTargetPos.set(0, 1.4, 0.5);
        }

        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          _camTargetPos.x,
          4.5,
          delta
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          _camTargetPos.y,
          4.5,
          delta
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          _camTargetPos.z,
          4.5,
          delta
        );
        controls.target.x = THREE.MathUtils.damp(
          controls.target.x,
          _lookTargetPos.x,
          5,
          delta
        );
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          _lookTargetPos.y,
          5,
          delta
        );
        controls.target.z = THREE.MathUtils.damp(
          controls.target.z,
          _lookTargetPos.z,
          5,
          delta
        );

        if (
          mode !== 'tractor' &&
          camera.position.distanceTo(_camTargetPos) < 0.12
        ) {
          camTransitionRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', syncCanvasSize);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener(
        'webglcontextlost',
        handleContextLost
      );
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored
      );
      for (const item of disposables) {
        item.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [compact]);

  if (webglUnavailable) {
    return (
      <div
        className={`agri-topographic-bg w-full h-full flex flex-col items-center justify-center p-8 text-center text-white ${className}`}
      >
        <span
          className="material-symbols-outlined text-[44px] text-harvest-yellow mb-3"
          aria-hidden="true"
        >
          view_in_ar
        </span>
        <h3 className="font-headline text-[18px] font-bold">
          3D Digital Mandi Preview
        </h3>
        <p className="font-body text-[14px] text-white/80 max-w-md mt-1">
          Interactive 3D rendering is paused on this device. All live schedules, slot booking, and MSP tools remain fully accessible below.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={
        className
          ? `overflow-hidden select-none ${className}`
          : 'w-full h-full relative overflow-hidden select-none'
      }
      aria-label="Interactive 3D Digital Mandi Yard"
    />
  );
};

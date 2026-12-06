/**
 * LoginBackground3D - Photorealistic PBR Three.js Medical Studio Scene
 * Barangay 386 LINKod Health Portal
 *
 * Features physically shaded 3D studio-lit assets using PMREM procedural softbox
 * reflections, ACES Filmic tone mapping, and atmospheric studio depth:
 *  - Sculpted 3D Double Helix (glossy navy ceramic backbones, ruby & pearl base-pairs, metallic collars)
 *  - Photorealistic two-tone pharmaceutical capsules (lathe-sculpted cap/body with clearcoat gelatin gloss)
 *  - Anatomically sculpted biconcave red blood cells (Evans-Fung mathematical profile + velvet ruby sheen)
 *  - Translucent optical glass micro-droplets & suspended bokeh spheres in laminar fluid currents
 */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.min.js';

(function initPhotorealisticMedicalBackdrop() {
  const container = document.getElementById('login-bg-dna');
  const canvas = document.getElementById('login-bg-canvas');
  if (!container || !canvas) return;

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointerQuery = window.matchMedia('(hover: hover) and (pointer: fine)');

  function revealContainer() {
    container.classList.add('is-ready');
  }

  if (document.documentElement.classList.contains('has-anime-intro') && !window.__kalingaIntroRevealed) {
    window.addEventListener('kalinga:intro-reveal', revealContainer, { once: true });
  } else {
    window.requestAnimationFrame(revealContainer);
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    return;
  }

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#FFFFFF', 0.034);

  const FOV_DEG = 38;
  const DEFAULT_CAM_Z = 13.4;
  const camera = new THREE.PerspectiveCamera(
    FOV_DEG,
    window.innerWidth / Math.max(window.innerHeight, 1),
    0.1,
    45
  );
  camera.position.set(0, 0, DEFAULT_CAM_Z);

  let visibleHalfHeight = Math.tan(THREE.MathUtils.degToRad(FOV_DEG / 2)) * DEFAULT_CAM_Z;
  let visibleHalfWidth = visibleHalfHeight * camera.aspect;

  /* ==========================================================================
     1. Procedural Studio Softbox Environment Map (HDR-like Specular Reflections)
     ========================================================================== */
  function createStudioEnvironment(webglRenderer) {
    const pmrem = new THREE.PMREMGenerator(webglRenderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#EEF3FC');

    const lightPanelGeo = new THREE.PlaneGeometry(1, 1);

    function addSoftbox(w, h, pos, lookAt, rgb) {
      const col = new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2]);
      const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
      const panel = new THREE.Mesh(lightPanelGeo, mat);
      panel.scale.set(w, h, 1);
      panel.position.set(pos[0], pos[1], pos[2]);
      panel.lookAt(lookAt[0], lookAt[1], lookAt[2]);
      envScene.add(panel);
      return mat;
    }

    const mats = [
      // Main overhead clinical white softbox
      addSoftbox(14, 9, [0, 10, 4], [0, 0, 0], [3.6, 3.8, 4.1]),
      // Crisp key studio window (upper-left)
      addSoftbox(8, 12, [-10, 5, 7], [0, 0, 0], [2.8, 3.2, 4.2]),
      // Clean silver rim fill (right-front)
      addSoftbox(7, 11, [11, 2, 5], [0, 0, 0], [2.6, 2.7, 3.0]),
      // Subtle warm crimson accent reflection card (lower-right)
      addSoftbox(6, 5, [8, -7, 3], [0, 0, 0], [1.9, 0.35, 0.38]),
      // Deep navy floor bounce card for grounded studio contrast
      addSoftbox(16, 12, [0, -10, 0], [0, 0, 0], [0.22, 0.30, 0.58])
    ];

    const envRT = pmrem.fromScene(envScene, 0.035);
    lightPanelGeo.dispose();
    mats.forEach((m) => m.dispose());
    pmrem.dispose();
    return envRT.texture;
  }

  scene.environment = createStudioEnvironment(renderer);

  /* ==========================================================================
     2. Three-Point Clinical Studio Lighting
     ========================================================================== */
  const hemiLight = new THREE.HemisphereLight('#FFFFFF', '#D2DDF7', 1.15);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#FFFFFF', 2.35);
  keyLight.position.set(6.5, 9.5, 10.5);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#B8CCF8', 1.45);
  rimLight.position.set(-8.5, 4.5, -6.0);
  scene.add(rimLight);

  const accentLight = new THREE.PointLight('#FF3B47', 4.0, 24, 1.6);
  accentLight.position.set(6.5, -5.0, 5.0);
  scene.add(accentLight);

  /* ==========================================================================
     3. Physically Based Materials (Ceramic, Gelatin Enamel, Bio-Membrane, Glass)
     ========================================================================== */
  const matNavyCeramic = new THREE.MeshPhysicalMaterial({
    color: '#162573',
    roughness: 0.16,
    metalness: 0.10,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    reflectivity: 0.95,
    envMapIntensity: 1.55
  });

  const matNavySatin = new THREE.MeshPhysicalMaterial({
    color: '#253EA3',
    roughness: 0.22,
    metalness: 0.18,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.4
  });

  const matCrimsonGelatin = new THREE.MeshPhysicalMaterial({
    color: '#D81919',
    roughness: 0.13,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 1.0,
    sheen: 0.35,
    sheenColor: new THREE.Color('#FF6B6B'),
    envMapIntensity: 1.65
  });

  const matPearlWhite = new THREE.MeshPhysicalMaterial({
    color: '#F7F9FD',
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.45
  });

  const matBrushedMetal = new THREE.MeshPhysicalMaterial({
    color: '#DCE4F2',
    roughness: 0.20,
    metalness: 0.88,
    clearcoat: 0.4,
    envMapIntensity: 1.5
  });

  const matErythrocyte = new THREE.MeshPhysicalMaterial({
    color: '#C71624',
    roughness: 0.27,
    metalness: 0.02,
    clearcoat: 0.68,
    clearcoatRoughness: 0.20,
    sheen: 0.92,
    sheenRoughness: 0.36,
    sheenColor: new THREE.Color('#FF7380'),
    envMapIntensity: 1.3
  });

  const matOpticalGlass = new THREE.MeshPhysicalMaterial({
    color: '#EEF4FF',
    roughness: 0.04,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.46,
    reflectivity: 1.0,
    envMapIntensity: 2.1,
    depthWrite: false
  });

  const matSoftIceSphere = new THREE.MeshPhysicalMaterial({
    color: '#DBE5FA',
    roughness: 0.18,
    metalness: 0.06,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.62,
    envMapIntensity: 1.5
  });

  /* ==========================================================================
     4. Sculpted 3D Double Helix (Continuous PBR Tubes + Base-Pair Bridges)
     ========================================================================== */
  const helixPivot = new THREE.Group();
  const helixSpinner = new THREE.Group();
  helixPivot.add(helixSpinner);
  scene.add(helixPivot);

  const HELIX_HEIGHT = 17.5;
  const HELIX_RADIUS = 1.68;
  const HELIX_TURNS = 2.15;
  const HELIX_SAMPLES = 96;

  const strandPointsA = [];
  const strandPointsB = [];
  for (let i = 0; i <= HELIX_SAMPLES; i++) {
    const t = i / HELIX_SAMPLES;
    const y = (t - 0.5) * HELIX_HEIGHT;
    const theta = t * Math.PI * 2 * HELIX_TURNS;
    strandPointsA.push(new THREE.Vector3(Math.cos(theta) * HELIX_RADIUS, y, Math.sin(theta) * HELIX_RADIUS));
    strandPointsB.push(new THREE.Vector3(-Math.cos(theta) * HELIX_RADIUS, y, -Math.sin(theta) * HELIX_RADIUS));
  }

  const curveA = new THREE.CatmullRomCurve3(strandPointsA);
  const curveB = new THREE.CatmullRomCurve3(strandPointsB);

  const backboneGeoA = new THREE.TubeGeometry(curveA, 150, 0.125, 14, false);
  const backboneGeoB = new THREE.TubeGeometry(curveB, 150, 0.125, 14, false);

  const backboneMeshA = new THREE.Mesh(backboneGeoA, matNavyCeramic);
  const backboneMeshB = new THREE.Mesh(backboneGeoB, matNavySatin);
  helixSpinner.add(backboneMeshA, backboneMeshB);

  // Sculpted 3D base-pair bridges with pearl/ruby ends and metallic center collars
  const RUNG_COUNT = 26;
  const halfRungGeo = new THREE.CylinderGeometry(0.056, 0.066, HELIX_RADIUS * 0.94, 14);
  halfRungGeo.rotateZ(Math.PI / 2); // Align along X
  const collarGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.24, 16);
  collarGeo.rotateZ(Math.PI / 2);
  const nodeCapGeo = new THREE.SphereGeometry(0.185, 18, 14);

  const tempDir = new THREE.Vector3();
  const xAxis = new THREE.Vector3(1, 0, 0);

  for (let r = 0; r < RUNG_COUNT; r++) {
    const t = (r + 0.5) / RUNG_COUNT;
    const pA = curveA.getPoint(t);
    const pB = curveB.getPoint(t);
    const mid = pA.clone().add(pB).multiplyScalar(0.5);

    const rungGroup = new THREE.Group();
    rungGroup.position.copy(mid);
    tempDir.subVectors(pB, pA).normalize();
    rungGroup.quaternion.setFromUnitVectors(xAxis, tempDir);

    const isCrimsonPair = r % 3 === 1;
    const halfOffset = HELIX_RADIUS * 0.47;

    const leftHalf = new THREE.Mesh(halfRungGeo, matPearlWhite);
    leftHalf.position.x = -halfOffset;

    const rightHalf = new THREE.Mesh(halfRungGeo, isCrimsonPair ? matCrimsonGelatin : matPearlWhite);
    rightHalf.position.x = halfOffset;

    const collar = new THREE.Mesh(collarGeo, matBrushedMetal);

    const capA = new THREE.Mesh(nodeCapGeo, isCrimsonPair ? matCrimsonGelatin : matNavyCeramic);
    capA.position.x = -HELIX_RADIUS;
    const capB = new THREE.Mesh(nodeCapGeo, isCrimsonPair ? matPearlWhite : matNavySatin);
    capB.position.x = HELIX_RADIUS;

    rungGroup.add(leftHalf, rightHalf, collar, capA, capB);
    helixSpinner.add(rungGroup);
  }

  helixPivot.position.set(0, 0, -2.3);
  helixPivot.rotation.set(0.12, 0, -0.58);

  /* ==========================================================================
     5. Photorealistic Two-Tone Clinical Capsules (Precision Lathe Geometry)
     ========================================================================== */
  function createCapsuleHalfGeometry(radius, cylLen, isCap) {
    const pts = [];
    const domeSteps = 14;
    if (isCap) {
      // Slight rounded lip seam at y = 0 -> straight barrel -> hemispherical top dome
      pts.push(new THREE.Vector2(radius * 0.94, 0));
      pts.push(new THREE.Vector2(radius, 0.03));
      pts.push(new THREE.Vector2(radius, cylLen));
      for (let i = 1; i <= domeSteps; i++) {
        const a = (i / domeSteps) * (Math.PI / 2);
        pts.push(new THREE.Vector2(Math.cos(a) * radius, cylLen + Math.sin(a) * radius));
      }
    } else {
      // Hemispherical bottom dome -> straight barrel -> inset shoulder
      for (let i = domeSteps; i >= 0; i--) {
        const a = (i / domeSteps) * (Math.PI / 2);
        pts.push(new THREE.Vector2(Math.cos(a) * radius, -cylLen - Math.sin(a) * radius));
      }
      pts.push(new THREE.Vector2(radius, 0.02));
    }
    const geo = new THREE.LatheGeometry(pts, 32);
    geo.computeVertexNormals();
    return geo;
  }

  const capsuleCapGeo = createCapsuleHalfGeometry(0.365, 0.44, true);
  const capsuleBodyGeo = createCapsuleHalfGeometry(0.345, 0.44, false);
  const capsuleSeamGeo = new THREE.TorusGeometry(0.352, 0.018, 12, 32);
  capsuleSeamGeo.rotateX(Math.PI / 2);

  function buildCapsule(variant) {
    const group = new THREE.Group();
    const topMat = variant === 'crimson-white' ? matCrimsonGelatin : matNavyCeramic;
    const botMat = variant === 'navy-crimson' ? matCrimsonGelatin : matPearlWhite;

    const cap = new THREE.Mesh(capsuleCapGeo, topMat);
    const body = new THREE.Mesh(capsuleBodyGeo, botMat);
    const seam = new THREE.Mesh(capsuleSeamGeo, matBrushedMetal);
    seam.position.y = 0.015;

    group.add(cap, body, seam);
    return group;
  }

  // Positioned cleanly in left and right studio flanks across varying optical depths
  const capsuleSpecs = [
    { nx: -0.76, ny: 0.56, z: 0.9, scale: 1.08, variant: 'navy-white', rot: [0.5, 0.3, -0.65], spin: [0.16, 0.22, 0.08], bobAmp: 0.24, bobFreq: 0.48, phase: 0.4 },
    { nx: 0.78, ny: -0.52, z: 1.1, scale: 1.12, variant: 'crimson-white', rot: [-0.4, 0.6, 0.55], spin: [-0.14, 0.20, -0.09], bobAmp: 0.26, bobFreq: 0.44, phase: 2.1 },
    { nx: -0.84, ny: -0.44, z: -2.4, scale: 0.88, variant: 'crimson-white', rot: [0.8, -0.4, 0.42], spin: [0.12, -0.18, 0.11], bobAmp: 0.22, bobFreq: 0.42, phase: 3.7 },
    { nx: 0.82, ny: 0.54, z: -2.2, scale: 0.92, variant: 'navy-crimson', rot: [-0.6, 0.5, -0.48], spin: [-0.15, -0.16, 0.10], bobAmp: 0.22, bobFreq: 0.46, phase: 1.3 },
    { nx: -0.54, ny: -0.76, z: -3.8, scale: 0.72, variant: 'navy-white', rot: [0.3, 0.9, 0.82], spin: [0.10, 0.14, -0.08], bobAmp: 0.18, bobFreq: 0.38, phase: 4.9 },
    { nx: 0.56, ny: 0.76, z: -3.6, scale: 0.74, variant: 'crimson-white', rot: [-0.7, -0.3, -0.75], spin: [-0.11, 0.15, 0.07], bobAmp: 0.18, bobFreq: 0.40, phase: 5.4 }
  ];

  const capsules = capsuleSpecs.map((spec) => {
    const mesh = buildCapsule(spec.variant);
    mesh.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
    scene.add(mesh);
    return { ...spec, mesh };
  });

  /* ==========================================================================
     6. Anatomically Sculpted Biconcave Red Blood Cells (Evans-Fung Profile)
     ========================================================================== */
  function createErythrocyteGeometry(radius = 0.58) {
    const pts = [];
    const steps = 26;
    const c0 = 0.207;
    const c1 = 2.003;
    const c2 = -1.123;

    // Lower surface from bottom center (r=0) outward to rim (r=1) — bottom-to-top winding for outward normals
    for (let i = 0; i <= steps; i++) {
      const rNorm = i / steps;
      const r2 = rNorm * rNorm;
      const root = Math.sqrt(Math.max(0, 1 - r2));
      const yNorm = -0.5 * root * (c0 + c1 * r2 + c2 * r2 * r2);
      pts.push(new THREE.Vector2(rNorm * radius, yNorm * radius));
    }
    // Upper surface from rim (r=1) inward to top center (r=0)
    for (let i = steps - 1; i >= 0; i--) {
      const rNorm = i / steps;
      const r2 = rNorm * rNorm;
      const root = Math.sqrt(Math.max(0, 1 - r2));
      const yNorm = 0.5 * root * (c0 + c1 * r2 + c2 * r2 * r2);
      pts.push(new THREE.Vector2(rNorm * radius, yNorm * radius));
    }

    const geo = new THREE.LatheGeometry(pts, 40);
    geo.computeVertexNormals();
    return geo;
  }

  const rbcGeo = createErythrocyteGeometry(0.56);
  const rbcSpecs = [
    { nx: -0.68, ny: 0.04, z: -0.6, scale: 0.96, rot: [0.95, 0.35, 0.2], spin: [0.14, 0.24, 0.12], bobAmp: 0.24, bobFreq: 0.52, phase: 0.9 },
    { nx: 0.72, ny: 0.06, z: -0.9, scale: 0.92, rot: [1.15, -0.45, -0.3], spin: [-0.12, 0.22, -0.14], bobAmp: 0.24, bobFreq: 0.48, phase: 2.6 },
    { nx: -0.90, ny: 0.24, z: -3.4, scale: 0.78, rot: [0.75, 0.85, 0.5], spin: [0.16, -0.18, 0.10], bobAmp: 0.20, bobFreq: 0.44, phase: 4.1 },
    { nx: 0.90, ny: -0.22, z: -3.2, scale: 0.80, rot: [1.30, 0.25, -0.6], spin: [-0.15, -0.19, 0.11], bobAmp: 0.20, bobFreq: 0.46, phase: 5.2 },
    { nx: -0.58, ny: 0.78, z: -4.2, scale: 0.68, rot: [0.85, -0.60, 0.4], spin: [0.12, 0.16, -0.09], bobAmp: 0.18, bobFreq: 0.39, phase: 1.8 },
    { nx: 0.58, ny: -0.78, z: -4.0, scale: 0.70, rot: [1.05, 0.50, -0.4], spin: [-0.11, 0.18, 0.08], bobAmp: 0.18, bobFreq: 0.41, phase: 3.3 }
  ];

  const erythrocytes = rbcSpecs.map((spec) => {
    const mesh = new THREE.Mesh(rbcGeo, matErythrocyte);
    mesh.rotation.set(spec.rot[0], spec.rot[1], spec.rot[2]);
    scene.add(mesh);
    return { ...spec, mesh };
  });

  /* ==========================================================================
     7. Translucent Optical Glass Micro-Droplets & Suspended Serum Bokeh Spheres
     ========================================================================== */
  const dropletGeo = new THREE.SphereGeometry(1, 24, 18);
  const dropletSpecs = [
    { nx: -0.58, ny: 0.34, z: 1.8, r: 0.24, glass: true, vy: 0.04, sway: 0.18, phase: 0.5 },
    { nx: 0.62, ny: -0.26, z: 2.0, r: 0.22, glass: true, vy: 0.035, sway: 0.16, phase: 1.9 },
    { nx: -0.88, ny: -0.10, z: 0.4, r: 0.28, glass: true, vy: 0.03, sway: 0.20, phase: 3.2 },
    { nx: 0.86, ny: 0.26, z: 0.2, r: 0.26, glass: true, vy: 0.032, sway: 0.18, phase: 4.5 },
    { nx: -0.66, ny: -0.66, z: -1.2, r: 0.18, glass: false, vy: 0.045, sway: 0.14, phase: 2.4 },
    { nx: 0.68, ny: 0.68, z: -1.4, r: 0.19, glass: false, vy: 0.042, sway: 0.15, phase: 5.1 },
    { nx: -0.46, ny: 0.62, z: -2.6, r: 0.15, glass: false, vy: 0.05, sway: 0.12, phase: 1.1 },
    { nx: 0.48, ny: -0.64, z: -2.8, r: 0.16, glass: false, vy: 0.048, sway: 0.12, phase: 3.9 }
  ];

  const droplets = dropletSpecs.map((spec) => {
    const mesh = new THREE.Mesh(dropletGeo, spec.glass ? matOpticalGlass : matSoftIceSphere);
    mesh.scale.setScalar(spec.r);
    scene.add(mesh);
    return { ...spec, mesh };
  });

  // Instanced ambient micro-spheres drifting gently in studio depth
  const MICRO_COUNT = 54;
  const microGeo = new THREE.SphereGeometry(0.065, 12, 10);
  const microInstanced = new THREE.InstancedMesh(microGeo, matSoftIceSphere, MICRO_COUNT);
  const microData = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < MICRO_COUNT; i++) {
    // Keep most ambient micro-spheres gracefully outside the central text corridor
    const side = i % 2 === 0 ? -1 : 1;
    const nx = i < 42
      ? side * (0.40 + Math.random() * 0.64)
      : (Math.random() - 0.5) * 1.9;
    microData.push({
      nx,
      ny: (Math.random() - 0.5) * 2.1,
      z: -5.5 + Math.random() * 7.2,
      scale: 0.45 + Math.random() * 1.05,
      vy: 0.022 + Math.random() * 0.032,
      swayAmp: 0.10 + Math.random() * 0.18,
      swayFreq: 0.35 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2
    });
  }
  scene.add(microInstanced);

  /* ==========================================================================
     8. Responsive Layout, Camera Parallax & Auth-State Synchronization
     ========================================================================== */
  let pointerTargetX = 0;
  let pointerTargetY = 0;
  let camCurX = 0;
  let camCurY = 0;
  let camCurZ = DEFAULT_CAM_Z;
  let camTargetZ = DEFAULT_CAM_Z;
  let speedMult = 1.0;
  let targetSpeedMult = 1.0;
  let simTime = 0;
  let errorImpulse = 0;
  let isMobileLayout = window.innerWidth <= 640;

  window.addEventListener('pointermove', (e) => {
    if (!finePointerQuery.matches || reducedMotionQuery.matches) return;
    const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
    const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
    pointerTargetX = nx * 0.68;
    pointerTargetY = -ny * 0.42;
  }, { passive: true });

  window.addEventListener('pointerleave', () => {
    pointerTargetX = 0;
    pointerTargetY = 0;
  });

  window.addEventListener('kalinga:auth-state', (e) => {
    const state = e.detail && e.detail.state;
    if (state === 'verifying') {
      targetSpeedMult = 1.55;
      camTargetZ = 12.4;
    } else if (state === 'privacy') {
      targetSpeedMult = 0.42;
      camTargetZ = 13.8;
      pointerTargetX = 0;
      pointerTargetY = 0;
    } else if (state === 'unlocking') {
      targetSpeedMult = 2.45;
      camTargetZ = 8.8;
      pointerTargetX = 0;
      pointerTargetY = 0;
    } else if (state === 'error') {
      targetSpeedMult = 1.0;
      camTargetZ = DEFAULT_CAM_Z;
      errorImpulse = 0.45;
    } else {
      targetSpeedMult = 1.0;
      camTargetZ = DEFAULT_CAM_Z;
    }
  });

  function updateResponsiveLayout() {
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    visibleHalfHeight = Math.tan(THREE.MathUtils.degToRad(FOV_DEG / 2)) * DEFAULT_CAM_Z;
    visibleHalfWidth = visibleHalfHeight * aspect;

    const pr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);

    isMobileLayout = window.innerWidth <= 640;
    const helixScale = isMobileLayout ? 0.72 : 1.0;
    helixPivot.scale.setScalar(helixScale);
    helixPivot.rotation.z = isMobileLayout ? -0.44 : -0.58;
  }

  function updateSimulation(dt) {
    const camEase = 1 - Math.exp(-3.8 * dt);
    const zEase = 1 - Math.exp(-3.0 * dt);
    const speedEase = 1 - Math.exp(-3.4 * dt);

    errorImpulse *= Math.exp(-8.0 * dt);
    camCurX += (pointerTargetX + Math.sin(simTime * 28) * errorImpulse * 0.25 - camCurX) * camEase;
    camCurY += (pointerTargetY - camCurY) * camEase;
    camCurZ += (camTargetZ - camCurZ) * zEase;
    speedMult += (targetSpeedMult - speedMult) * speedEase;

    camera.position.set(camCurX, camCurY, camCurZ);
    camera.lookAt(0, 0, -1.2);

    simTime += dt * speedMult;
    const t = simTime;

    // 1. Sculpted 3D Double Helix slow studio rotation & organic buoyancy
    helixSpinner.rotation.y = t * 0.34;
    helixPivot.position.y = Math.sin(t * 0.42) * 0.26;
    helixPivot.rotation.x = 0.12 + Math.cos(t * 0.31) * 0.04;

    // 2. Photorealistic Two-Tone Capsules
    const mobileScale = isMobileLayout ? 0.68 : 1.0;
    const flankSpread = isMobileLayout ? 1.08 : 1.0;

    for (let i = 0; i < capsules.length; i++) {
      const c = capsules[i];
      const depthFactor = (DEFAULT_CAM_Z - c.z) / DEFAULT_CAM_Z;
      const x = c.nx * visibleHalfWidth * flankSpread * depthFactor + Math.cos(t * 0.34 + c.phase) * 0.18;
      const y = c.ny * visibleHalfHeight * depthFactor + Math.sin(t * c.bobFreq + c.phase) * c.bobAmp;
      c.mesh.position.set(x, y, c.z);
      c.mesh.scale.setScalar(c.scale * mobileScale);
      c.mesh.rotation.x = c.rot[0] + t * c.spin[0];
      c.mesh.rotation.y = c.rot[1] + t * c.spin[1];
      c.mesh.rotation.z = c.rot[2] + Math.sin(t * 0.38 + c.phase) * 0.18;
    }

    // 3. Sculpted Biconcave Red Blood Cells
    for (let i = 0; i < erythrocytes.length; i++) {
      const cell = erythrocytes[i];
      const depthFactor = (DEFAULT_CAM_Z - cell.z) / DEFAULT_CAM_Z;
      const x = cell.nx * visibleHalfWidth * flankSpread * depthFactor + Math.sin(t * 0.30 + cell.phase) * 0.22;
      const y = cell.ny * visibleHalfHeight * depthFactor + Math.cos(t * cell.bobFreq + cell.phase) * cell.bobAmp;
      cell.mesh.position.set(x, y, cell.z);
      cell.mesh.scale.setScalar(cell.scale * mobileScale);
      cell.mesh.rotation.x = cell.rot[0] + t * cell.spin[0];
      cell.mesh.rotation.y = cell.rot[1] + t * cell.spin[1];
      cell.mesh.rotation.z = cell.rot[2] + t * cell.spin[2];
    }

    // 4. Translucent Glass Micro-Droplets
    for (let i = 0; i < droplets.length; i++) {
      const d = droplets[i];
      const depthFactor = (DEFAULT_CAM_Z - d.z) / DEFAULT_CAM_Z;
      let ny = ((d.ny + t * d.vy + 1.15) % 2.30);
      if (ny < 0) ny += 2.30;
      ny -= 1.15;

      const x = d.nx * visibleHalfWidth * flankSpread * depthFactor + Math.sin(t * 0.55 + d.phase) * d.sway;
      const y = ny * visibleHalfHeight * depthFactor;
      d.mesh.position.set(x, y, d.z);
      d.mesh.scale.setScalar(d.r * mobileScale);
    }

    // 5. Suspended Micro-Spheres
    for (let i = 0; i < MICRO_COUNT; i++) {
      const m = microData[i];
      const depthFactor = (DEFAULT_CAM_Z - m.z) / DEFAULT_CAM_Z;
      let ny = ((m.ny + t * m.vy + 1.15) % 2.30);
      if (ny < 0) ny += 2.30;
      ny -= 1.15;

      const x = m.nx * visibleHalfWidth * depthFactor + Math.sin(t * m.swayFreq + m.phase) * m.swayAmp;
      const y = ny * visibleHalfHeight * depthFactor;
      dummy.position.set(x, y, m.z);
      dummy.scale.setScalar(m.scale * mobileScale);
      dummy.updateMatrix();
      microInstanced.setMatrixAt(i, dummy.matrix);
    }
    microInstanced.instanceMatrix.needsUpdate = true;

    // Gentle studio key light breath for subtle shifting specular highlights
    keyLight.position.x = 6.5 + Math.sin(t * 0.25) * 1.4;
    keyLight.position.y = 9.5 + Math.cos(t * 0.22) * 0.9;
  }

  updateResponsiveLayout();

  let rafId = null;
  let lastTime = performance.now();

  function renderSingleFrame() {
    updateSimulation(0.016);
    renderer.render(scene, camera);
  }

  function tick(now) {
    if (document.hidden || reducedMotionQuery.matches) {
      rafId = null;
      return;
    }
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    updateSimulation(dt);
    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(tick);
  }

  function startLoop() {
    if (rafId !== null || document.hidden || reducedMotionQuery.matches) return;
    lastTime = performance.now();
    rafId = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  renderSingleFrame();
  if (!reducedMotionQuery.matches) {
    startLoop();
  }

  window.addEventListener('resize', () => {
    updateResponsiveLayout();
    if (reducedMotionQuery.matches) {
      renderSingleFrame();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stopLoop();
    } else {
      startLoop();
    }
  });

  reducedMotionQuery.addEventListener('change', (e) => {
    if (e.matches) {
      stopLoop();
      renderSingleFrame();
    } else {
      startLoop();
    }
  });
})();

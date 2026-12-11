"use client";

import { useEffect, useMemo, useRef, type ComponentRef, type MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import {
  Environment,
  Float,
  Lightformer,
  MeshReflectorMaterial,
  OrbitControls,
  PerspectiveCamera,
  Sparkles,
  useGLTF,
  useTexture,
} from "@react-three/drei";
import * as THREE from "three";
import { HOSPITALITY_PROJECTS, STUDIO_CONFIG, type HospitalityProject } from "@/data/portfolio";

export interface GameScrollState {
  progress: number;
  mountFlash: number;
  shotImpulse: number;
  labSplit: number;
  labSampleIdx: number;
  freeCam: boolean;
  hoveredProjectId: string | null;
}

interface GameWorld3DProps {
  gameStateRef: MutableRefObject<GameScrollState>;
  freeCam: boolean;
  onSelectProject: (project: HospitalityProject) => void;
  onHoverProject: (project: HospitalityProject | null) => void;
}

const MODEL_PATH = "/models/camera/Camera_01_2k.gltf";
const LENS_AXIS_X = 0.00797;
const LENS_AXIS_Y = 0.03381;
const MODEL_Z_OFFSET = -0.022;
const MODEL_SCALE = 25;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

function createKnurledBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    for (let x = 0; x < 512; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? "#dedede" : "#2f2f2f";
      ctx.fillRect(x, 0, 2, 64);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  return tex;
}

function extractBodyViewfinderGlass(sourceGeom: THREE.BufferGeometry): THREE.BufferGeometry {
  const posAttr = sourceGeom.getAttribute("position");
  const normAttr = sourceGeom.getAttribute("normal");
  const uvAttr = sourceGeom.getAttribute("uv");
  const indexAttr = sourceGeom.getIndex();

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const pushVertex = (idx: number) => {
    positions.push(posAttr.getX(idx), posAttr.getY(idx), posAttr.getZ(idx));
    if (normAttr) normals.push(normAttr.getX(idx), normAttr.getY(idx), normAttr.getZ(idx));
    if (uvAttr) uvs.push(uvAttr.getX(idx), uvAttr.getY(idx));
  };

  const triCount = indexAttr ? indexAttr.count / 3 : posAttr.count / 3;
  for (let t = 0; t < triCount; t++) {
    const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
    const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

    const cx = (posAttr.getX(i0) + posAttr.getX(i1) + posAttr.getX(i2)) / 3;
    const cz = (posAttr.getZ(i0) + posAttr.getZ(i1) + posAttr.getZ(i2)) / 3;

    const isOldFrontLens = cz > 0.025 && cx > -0.024 && cx < 0.042;
    if (!isOldFrontLens) {
      pushVertex(i0);
      pushVertex(i1);
      pushVertex(i2);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  if (normals.length > 0) geom.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  if (uvs.length > 0) geom.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geom.computeBoundingSphere();
  return geom;
}

// Custom GLSL fragment shader for the 3D Color Grading Vault (LOG C3 Raw vs. 2383 Warm Print Grade)
const COLOR_VAULT_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const COLOR_VAULT_FRAG = `
  uniform sampler2D uTexture;
  uniform float uSplit;
  uniform float uTime;
  varying vec2 vUv;

  float rand(vec2 co) {
    return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);
  }

  void main() {
    vec4 tex = texture2D(uTexture, vUv);
    vec3 color = tex.rgb;

    // Left side: simulated flat cool LOG C3 raw camera capture
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    vec3 logRaw = mix(vec3(luma), color, 0.36);
    logRaw = (logRaw - 0.5) * 0.72 + 0.54;
    logRaw += vec3(-0.02, 0.0, 0.035);

    // Right side: final warm tungsten print grade with subtle film grain (safe on mobile mediump float)
    float grain = (rand(fract(vUv * 48.0) + fract(uTime * 0.35)) - 0.5) * 0.028;
    vec3 graded = color + vec3(0.025, 0.01, -0.015) + grain;

    float mask = step(uSplit, vUv.x);
    vec3 finalCol = mix(logRaw, graded, mask);

    // Glowing vertical laser wipe line
    float line = smoothstep(0.0045, 0.0, abs(vUv.x - uSplit));
    finalCol = mix(finalCol, vec3(0.98, 0.94, 0.88), line);

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

// Architectural monolith placement along the 3D gallery corridor
const MONOLITH_POSITIONS: { pos: [number, number, number]; rotY: number }[] = [
  { pos: [-2.35, 0.15, -16.5], rotY: 0.42 },
  { pos: [2.35, 0.15, -21.5], rotY: -0.42 },
  { pos: [-2.35, 0.15, -26.5], rotY: 0.42 },
  { pos: [2.35, 0.15, -31.5], rotY: -0.42 },
];

const APERTURE_GATE_Z = [-7.8, -10.2, -12.6, -14.8];
const CORRIDOR_PILLAR_Z = [1.5, -4, -9.5, -15, -20.5, -26, -31.5, -37, -42.5];

export default function GameWorld3D({
  gameStateRef,
  freeCam,
  onSelectProject,
  onHoverProject,
}: GameWorld3DProps) {
  const gltf = useGLTF(MODEL_PATH);
  const heroTex = useTexture(STUDIO_CONFIG.heroCapture.image);
  const projectTextures = useTexture(HOSPITALITY_PROJECTS.map((p) => p.image));
  const labTextures = useTexture(["/images/work-kitchen.jpg", "/images/work-plating.jpg"]);

  const camRef = useRef<THREE.PerspectiveCamera>(null);
  const orbitRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const heroAssemblyRef = useRef<THREE.Group>(null);
  const heroLensRef = useRef<THREE.Group>(null);
  const mountGlowRef = useRef<THREE.MeshBasicMaterial>(null);
  const shockwaveRingRef = useRef<THREE.Mesh>(null);
  const shockwaveMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const finaleRigRef = useRef<THREE.Group>(null);
  const gateRingRefs = useRef<(THREE.Group | null)[]>([]);
  const monolithRefs = useRef<(THREE.Group | null)[]>([]);
  const vaultShaderRef = useRef<THREE.ShaderMaterial>(null);

  const pointerSmooth = useRef({ x: 0, y: 0 });
  const lookTargetVec = useRef(new THREE.Vector3(0, 0.1, 0));
  const curvePosTmp = useRef(new THREE.Vector3());
  const curveLookTmp = useRef(new THREE.Vector3());
  const prevLockTriggered = useRef(false);
  const shockwaveProgress = useRef(1);

  const knurlTex = useMemo(() => createKnurledBumpTexture(), []);
  const bladeAngles = useMemo(
    () => Array.from({ length: 8 }, (_, idx) => (idx * Math.PI * 2) / 8),
    []
  );

  const heroMap = useMemo(() => {
    const t = heroTex.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }, [heroTex]);

  const projectMaps = useMemo(
    () =>
      projectTextures.map((tex) => {
        const t = tex.clone();
        t.colorSpace = THREE.SRGBColorSpace;
        t.needsUpdate = true;
        return t;
      }),
    [projectTextures]
  );

  const labMaps = useMemo(
    () =>
      labTextures.map((tex) => {
        const t = tex.clone();
        t.colorSpace = THREE.SRGBColorSpace;
        t.needsUpdate = true;
        return t;
      }),
    [labTextures]
  );

  // Smooth CatmullRom3D Rail for Camera Flight AFTER bursting through Hero Camera Lens (p = 0.22 -> 1.00)
  const { posCurve, lookCurve } = useMemo(() => {
    const pCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.22, -1.6), // Emerge through hero camera lens
      new THREE.Vector3(0, 0.28, -5.2), // Gaze at Hero Cinema Portal
      new THREE.Vector3(-0.35, 0.35, -9.8), // Bank through brass aperture rings
      new THREE.Vector3(0.35, 0.3, -14.2), // Sweep into Gallery Corridor
      new THREE.Vector3(-0.65, 0.28, -17.6), // Monolith 01
      new THREE.Vector3(0.65, 0.28, -22.6), // Monolith 02
      new THREE.Vector3(-0.65, 0.28, -27.6), // Monolith 03
      new THREE.Vector3(0.55, 0.28, -32.6), // Monolith 04
      new THREE.Vector3(0, 0.42, -35.8), // Face 3D GLSL Color Grading Vault
      new THREE.Vector3(0.35, 0.48, -41.5), // Approach Studio Commission Arena
      new THREE.Vector3(1.15, 0.44, -43.0), // Final Sculptural Framing (Left: Trophy Camera, Right: HUD Form)
    ]);

    const lCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.2, -5.2),
      new THREE.Vector3(0, 0.25, -8.5),
      new THREE.Vector3(0, 0.25, -13.5),
      new THREE.Vector3(-1.1, 0.2, -16.8),
      new THREE.Vector3(-2.1, 0.18, -17.2),
      new THREE.Vector3(2.1, 0.18, -22.2),
      new THREE.Vector3(-2.1, 0.18, -27.2),
      new THREE.Vector3(2.1, 0.18, -32.2),
      new THREE.Vector3(0, 0.35, -39.5),
      new THREE.Vector3(-0.4, 0.25, -46.8),
      new THREE.Vector3(-0.2, 0.18, -47.2),
    ]);

    return { posCurve: pCurve, lookCurve: lCurve };
  }, []);

  const bodyParts = useMemo<{
    meshes: { geometry: THREE.BufferGeometry; material: THREE.Material }[];
    viewfinderGlass: THREE.BufferGeometry | null;
    glassMaterial: THREE.MeshPhysicalMaterial;
  }>(() => {
    const meshes: { geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
    let viewfinderGlass: THREE.BufferGeometry | null = null;

    const glassMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color("#142228"),
      metalness: 0.1,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      iridescence: 0.9,
      iridescenceIOR: 1.48,
      reflectivity: 0.95,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });

    const cameraNode = gltf.scene.getObjectByName("Camera_01");
    if (cameraNode) {
      cameraNode.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        const mat = obj.material as THREE.Material;
        const matName = mat?.name || "";
        if (matName === "Camera_01_lens_body") return;
        if (matName === "Camera_01_lens") {
          viewfinderGlass = extractBodyViewfinderGlass(obj.geometry);
          return;
        }
        meshes.push({ geometry: obj.geometry, material: mat });
      });
    }

    return { meshes, viewfinderGlass, glassMaterial };
  }, [gltf.scene]);

  const shaderUniforms = useMemo(
    () => ({
      uTexture: { value: labMaps[0] },
      uSplit: { value: 0.5 },
      uTime: { value: 0 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      window.setTimeout(() => {
        if (mountedRef.current) return;
        knurlTex.dispose();
        heroMap.dispose();
        projectMaps.forEach((m) => m.dispose());
        labMaps.forEach((m) => m.dispose());
        bodyParts.viewfinderGlass?.dispose();
        bodyParts.glassMaterial.dispose();
      }, 120);
    };
  }, [knurlTex, heroMap, projectMaps, labMaps, bodyParts]);

  useEffect(() => {
    if (freeCam && orbitRef.current) {
      orbitRef.current.target.copy(lookTargetVec.current);
      orbitRef.current.update();
    }
  }, [freeCam]);

  useFrame((state, delta) => {
    const gs = gameStateRef.current;
    const p = clamp01(gs.progress);
    const isMobile = state.size.width < 768;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const isPortrait = aspect < 1;
    const narrowFactor = isPortrait ? clamp01(1 - aspect) : 0;
    const pointerMul = isMobile ? 0 : 1;

    pointerSmooth.current.x = THREE.MathUtils.lerp(
      pointerSmooth.current.x,
      state.pointer.x * pointerMul,
      1 - Math.exp(-delta * 5)
    );
    pointerSmooth.current.y = THREE.MathUtils.lerp(
      pointerSmooth.current.y,
      state.pointer.y * pointerMul,
      1 - Math.exp(-delta * 5)
    );

    gs.mountFlash = THREE.MathUtils.damp(gs.mountFlash, 0, 6, delta);
    gs.shotImpulse = THREE.MathUtils.damp(gs.shotImpulse, 0, 7, delta);

    // 1. Hero Camera & Lens Assembly (Zone 1: p = 0.00 -> 0.18)
    const tMount = easeInOutCubic(clamp01(p / 0.085));
    const tTwist = easeOutQuart(clamp01((p - 0.055) / 0.03));
    const tDive = easeInOutCubic(clamp01((p - 0.085) / 0.075));

    // Trigger shockwave pulse right as lens bayonet locks!
    if (p >= 0.082 && !prevLockTriggered.current) {
      prevLockTriggered.current = true;
      shockwaveProgress.current = 0;
    } else if (p < 0.075) {
      prevLockTriggered.current = false;
    }
    shockwaveProgress.current = Math.min(1, shockwaveProgress.current + delta * 1.9);

    if (shockwaveRingRef.current && shockwaveMatRef.current) {
      const sp = shockwaveProgress.current;
      shockwaveRingRef.current.visible = sp < 0.99;
      shockwaveRingRef.current.scale.setScalar(1 + sp * 3.8);
      shockwaveMatRef.current.opacity = (1 - sp) * 0.7;
    }

    if (mountGlowRef.current) {
      mountGlowRef.current.opacity = gs.mountFlash * 0.95;
    }

    if (heroAssemblyRef.current) {
      const heroIdle = Math.sin(state.clock.elapsedTime * 1.35) * 0.025 * (1 - tDive);
      heroAssemblyRef.current.rotation.y =
        THREE.MathUtils.lerp(-0.74, 0, tMount) + pointerSmooth.current.x * 0.14 * (1 - tDive);
      heroAssemblyRef.current.rotation.x =
        THREE.MathUtils.lerp(0.14, 0, tMount) - pointerSmooth.current.y * 0.08 * (1 - tDive);
      heroAssemblyRef.current.position.y = heroIdle;
      heroAssemblyRef.current.scale.setScalar(
        isPortrait ? 0.58 : isMobile ? 0.68 : 1.0
      );
      // Hide hero rig once camera bursts cleanly past z = 0 into the gallery
      heroAssemblyRef.current.visible = p < 0.185 || gs.freeCam;
    }

    if (heroLensRef.current) {
      heroLensRef.current.position.z = THREE.MathUtils.lerp(1.75, -0.02, tMount);
      heroLensRef.current.rotation.z = THREE.MathUtils.lerp(-0.62, 0, tTwist);
    }

    // 2. Rotate Aperture Tunnel Rings Continuously + Spin on Scroll
    gateRingRefs.current.forEach((ring, idx) => {
      if (!ring) return;
      ring.rotation.z =
        state.clock.elapsedTime * (idx % 2 === 0 ? 0.18 : -0.15) + p * 8;
    });

    // 3. Monoliths Hover & Floating Motion
    monolithRefs.current.forEach((mono, idx) => {
      if (!mono) return;
      const proj = HOSPITALITY_PROJECTS[idx];
      const isHovered = gs.hoveredProjectId === proj.id;
      const targetRotY = MONOLITH_POSITIONS[idx].rotY * (isHovered ? 0.35 : 1);
      const targetY =
        MONOLITH_POSITIONS[idx].pos[1] +
        Math.sin(state.clock.elapsedTime * 1.2 + idx * 1.4) * 0.06 +
        (isHovered ? 0.14 : 0);
      mono.rotation.y = THREE.MathUtils.damp(mono.rotation.y, targetRotY, 6, delta);
      mono.position.y = THREE.MathUtils.damp(mono.position.y, targetY, 6, delta);
      const s = THREE.MathUtils.damp(mono.scale.x, isHovered ? 1.05 : 1.0, 7, delta);
      mono.scale.setScalar(s);
    });

    // 4. GLSL Color Vault Uniforms
    if (vaultShaderRef.current) {
      vaultShaderRef.current.uniforms.uTexture.value =
        labMaps[gs.labSampleIdx] ?? labMaps[0];
      vaultShaderRef.current.uniforms.uSplit.value = THREE.MathUtils.damp(
        vaultShaderRef.current.uniforms.uSplit.value,
        gs.labSplit,
        10,
        delta
      );
      vaultShaderRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    }

    // 5. Finale Trophy Camera Gentle Orbit & Impulse
    if (finaleRigRef.current) {
      finaleRigRef.current.rotation.y =
        0.55 + Math.sin(state.clock.elapsedTime * 0.5) * 0.14 + pointerSmooth.current.x * 0.22;
      finaleRigRef.current.rotation.x = 0.08 - pointerSmooth.current.y * 0.1;
      finaleRigRef.current.position.y =
        0.15 + Math.sin(state.clock.elapsedTime * 1.2) * 0.04;
      finaleRigRef.current.position.z = -47.5 - gs.shotImpulse * 0.12;
    }

    // 6. Camera Flight Rail Control (Disabled when user enters Free Orbit Cam!)
    if (!gs.freeCam && camRef.current) {
      if (p <= 0.16) {
        // Hero Approach & Dive Straight Into Lens
        const startZ = isPortrait
          ? THREE.MathUtils.clamp(3.85 / Math.max(0.55, aspect), 4.5, 6.2)
          : isMobile
            ? 4.8
            : 3.85;
        const targetZ = THREE.MathUtils.lerp(startZ, 1.35, tDive);
        const targetY = THREE.MathUtils.lerp(isPortrait ? 0.04 : 0.18, 0.0, tDive);
        const targetFov = THREE.MathUtils.lerp(isPortrait ? 38 : 33, 52, tDive);

        camRef.current.position.set(
          pointerSmooth.current.x * 0.12 * (1 - tDive),
          targetY - pointerSmooth.current.y * 0.08 * (1 - tDive),
          targetZ
        );
        camRef.current.fov = targetFov;
        lookTargetVec.current.set(0, 0, 0.3);
        camRef.current.lookAt(lookTargetVec.current);
        camRef.current.updateProjectionMatrix();
      } else {
        // Smooth CatmullRom3D Corridor Flight (p = 0.16 -> 1.00)
        const railT = clamp01((p - 0.16) / 0.84);
        posCurve.getPointAt(railT, curvePosTmp.current);
        lookCurve.getPointAt(railT, curveLookTmp.current);

        // Portrait mobile compensation pulls Z back slightly so wide 3D frames & shader vault fit edge-to-edge
        if (narrowFactor > 0) {
          curvePosTmp.current.z += narrowFactor * 4.2;
          curvePosTmp.current.y += narrowFactor * 0.28;
        }

        // Subtle pointer look-around offset + banking on X curves
        curvePosTmp.current.x += pointerSmooth.current.x * 0.22;
        curvePosTmp.current.y += pointerSmooth.current.y * 0.14;

        camRef.current.position.lerp(curvePosTmp.current, 1 - Math.exp(-delta * 8));
        lookTargetVec.current.lerp(curveLookTmp.current, 1 - Math.exp(-delta * 8));
        const targetFov = isPortrait ? 44 + narrowFactor * 52 : isMobile ? 52 : 44;
        camRef.current.fov = THREE.MathUtils.damp(
          camRef.current.fov,
          targetFov,
          6,
          delta
        );
        camRef.current.lookAt(lookTargetVec.current);

        // Subtle video-game flight bank in camera-local Z axis proportional to lateral velocity
        const lateralDelta = curvePosTmp.current.x - camRef.current.position.x;
        camRef.current.rotateZ(THREE.MathUtils.clamp(-lateralDelta * 0.12, -0.09, 0.09));
        camRef.current.updateProjectionMatrix();
      }
    }
  });

  return (
    <>
      <PerspectiveCamera
        makeDefault
        ref={camRef}
        position={[0, 0.18, 3.85]}
        fov={33}
        near={0.1}
        far={90}
      />

      {freeCam && (
        <OrbitControls
          ref={orbitRef}
          enableDamping
          dampingFactor={0.07}
          maxDistance={55}
          minDistance={1.4}
        />
      )}

      {/* Bright Monumental Museum Studio Sky & Fog */}
      <color attach="background" args={["#ede8de"]} />
      <fog attach="fog" args={["#ede8de", 12, 42]} />

      {/* Studio Softbox HDR Reflections */}
      <Environment resolution={256}>
        <group rotation={[-Math.PI / 5, 0.25, 0]}>
          <Lightformer
            form="rect"
            intensity={3.6}
            color="#fffdf8"
            position={[0, 6, 0]}
            scale={[10, 24, 1]}
            target={[0, 0, 0]}
          />
          <Lightformer
            form="rect"
            intensity={2.6}
            color="#fff1d8"
            position={[-6, 3, 2]}
            scale={[4, 12, 1]}
            target={[0, 0, 0]}
          />
          <Lightformer
            form="rect"
            intensity={2.4}
            color="#e8f1ff"
            position={[6, 3, 2]}
            scale={[4, 12, 1]}
            target={[0, 0, 0]}
          />
        </group>
      </Environment>

      {/* Studio Lighting Rig */}
      <hemisphereLight args={["#fffdf9", "#cfc5b4", 1.25]} />
      <directionalLight position={[6, 10, 6]} intensity={2.1} color="#fff9ee" />
      <directionalLight position={[-6, 6, -18]} intensity={1.3} color="#e7effc" />
      <pointLight position={[0, 2.5, -18]} intensity={4} color="#fff2dd" distance={22} />
      <pointLight position={[0, 2.5, -36]} intensity={5} color="#fff5e6" distance={20} />

      {/* Floating Golden Embers / Atmospheric Studio Dust */}
      <Sparkles
        count={120}
        scale={[14, 6, 56]}
        position={[0, 1.2, -22]}
        size={2.0}
        speed={0.22}
        opacity={0.35}
        color="#9a472c"
      />

      {/* REAL-TIME REFLECTIVE LIMESTONE STUDIO FLOOR */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.65, -22]}>
        <planeGeometry args={[60, 100]} />
        <MeshReflectorMaterial
          blur={[320, 100]}
          resolution={512}
          mixBlur={0.9}
          mixStrength={1.65}
          roughness={0.62}
          depthScale={1.0}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#e4dccf"
          metalness={0.18}
          mirror={0.55}
        />
      </mesh>

      {/* ARCHITECTURAL CORRIDOR RIBS & LIGHT STRIPS */}
      {CORRIDOR_PILLAR_Z.map((zPos) => (
        <group key={`arch-${zPos}`} position={[0, 0, zPos]}>
          <mesh position={[-5.4, 1.8, 0]}>
            <boxGeometry args={[0.35, 7, 0.55]} />
            <meshStandardMaterial color="#f6f3ec" roughness={0.75} metalness={0.05} />
          </mesh>
          <mesh position={[5.4, 1.8, 0]}>
            <boxGeometry args={[0.35, 7, 0.55]} />
            <meshStandardMaterial color="#f6f3ec" roughness={0.75} metalness={0.05} />
          </mesh>
          <mesh position={[0, 5.1, 0]}>
            <boxGeometry args={[11.15, 0.25, 0.45]} />
            <meshStandardMaterial color="#f6f3ec" roughness={0.7} />
          </mesh>
          <mesh position={[0, 4.92, 0]}>
            <boxGeometry args={[6.2, 0.04, 0.14]} />
            <meshBasicMaterial color="#fff8ea" />
          </mesh>
        </group>
      ))}

      {/* ================= ZONE 1: HERO OPTICS PEDESTAL + 2K CAMERA ================= */}
      <group position={[0, -1.38, 0]}>
        <mesh>
          <cylinderGeometry args={[1.35, 1.48, 0.54, 64]} />
          <meshStandardMaterial color="#f6f3ec" roughness={0.45} metalness={0.12} />
        </mesh>
        <mesh position={[0, 0.275, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.22, 1.32, 64]} />
          <meshBasicMaterial color="#9a472c" />
        </mesh>
      </group>

      <group ref={heroAssemblyRef}>
        <group name="HeroCameraBody">
          <group
            scale={MODEL_SCALE}
            position={[
              -LENS_AXIS_X * MODEL_SCALE,
              -LENS_AXIS_Y * MODEL_SCALE,
              MODEL_Z_OFFSET * MODEL_SCALE,
            ]}
          >
            {bodyParts.meshes.map((item, idx) => (
              <mesh key={`hb-${idx}`} geometry={item.geometry} material={item.material} />
            ))}
            {bodyParts.viewfinderGlass && (
              <mesh geometry={bodyParts.viewfinderGlass} material={bodyParts.glassMaterial} />
            )}
          </group>

          <group position={[0, 0, -0.02]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.68, 0.7, 0.08, 64]} />
              <meshStandardMaterial color="#d9d4cb" metalness={0.95} roughness={0.16} />
            </mesh>
            <mesh position={[0, 0, 0.01]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.58, 0.58, 0.07, 48]} />
              <meshStandardMaterial color="#11100f" roughness={0.92} metalness={0.1} />
            </mesh>
            <mesh position={[0, 0, -0.01]}>
              <planeGeometry args={[0.56, 0.38]} />
              <meshPhysicalMaterial
                color="#142d3a"
                metalness={0.88}
                roughness={0.07}
                iridescence={1.0}
                iridescenceIOR={1.5}
                clearcoat={1.0}
              />
            </mesh>
            <mesh position={[0, 0, 0.048]}>
              <ringGeometry args={[0.58, 0.7, 64]} />
              <meshBasicMaterial
                ref={mountGlowRef}
                color="#9a472c"
                transparent
                opacity={0}
                side={THREE.DoubleSide}
              />
            </mesh>
            {/* Expanding Shockwave Pulse Ring on Bayonet Lock */}
            <mesh ref={shockwaveRingRef} position={[0, 0, 0.05]} visible={false}>
              <ringGeometry args={[0.62, 0.68, 64]} />
              <meshBasicMaterial
                ref={shockwaveMatRef}
                color="#9a472c"
                transparent
                opacity={0}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        </group>

        <group ref={heroLensRef} name="HeroPrimeLens" position={[0, 0, 1.75]}>
          <mesh position={[0, 0, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.62, 0.59, 0.09, 64]} />
            <meshStandardMaterial color="#dad4ca" metalness={0.96} roughness={0.15} />
          </mesh>
          <mesh position={[0, 0, 0.19]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.66, 0.63, 0.2, 64]} />
            <meshStandardMaterial
              color="#cfc9be"
              metalness={0.9}
              roughness={0.22}
              bumpMap={knurlTex}
              bumpScale={0.012}
            />
          </mesh>
          <mesh position={[0, 0, 0.42]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.68, 0.66, 0.28, 64]} />
            <meshStandardMaterial color="#1d1b19" metalness={0.68} roughness={0.34} />
          </mesh>
          <mesh position={[0, 0, 0.57]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.686, 0.686, 0.032, 64]} />
            <meshStandardMaterial color="#9a472c" metalness={0.82} roughness={0.24} />
          </mesh>
          <mesh position={[0, 0, 0.76]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.71, 0.71, 0.32, 64]} />
            <meshStandardMaterial
              color="#171513"
              metalness={0.52}
              roughness={0.44}
              bumpMap={knurlTex}
              bumpScale={0.026}
            />
          </mesh>
          <mesh position={[0, 0, 0.99]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.72, 0.695, 0.15, 64, 1, true]} />
            <meshStandardMaterial
              color="#221f1c"
              metalness={0.78}
              roughness={0.26}
              side={THREE.DoubleSide}
            />
          </mesh>
          <group position={[0, 0, 0.72]}>
            {bladeAngles.map((angle, idx) => (
              <mesh
                key={idx}
                position={[Math.cos(angle) * 0.43, Math.sin(angle) * 0.43, 0]}
                rotation={[0, 0, angle + 0.45]}
              >
                <planeGeometry args={[0.32, 0.16]} />
                <meshStandardMaterial
                  color="#181614"
                  metalness={0.7}
                  roughness={0.46}
                  side={THREE.DoubleSide}
                />
              </mesh>
            ))}
          </group>
          <mesh position={[0, 0, 0.62]}>
            <circleGeometry args={[0.5, 48]} />
            <meshBasicMaterial map={heroMap} transparent opacity={0.36} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0, 0.56]}>
            <circleGeometry args={[0.51, 48]} />
            <meshStandardMaterial color="#090e12" metalness={0.88} roughness={0.14} />
          </mesh>
          <mesh position={[0, 0, 0.56]} rotation={[Math.PI / 2, 0, 0]}>
            <sphereGeometry args={[0.69, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.25]} />
            <meshPhysicalMaterial
              color="#122129"
              metalness={0.14}
              roughness={0.03}
              clearcoat={1.0}
              clearcoatRoughness={0.03}
              iridescence={1.0}
              iridescenceIOR={1.5}
              reflectivity={0.96}
              transparent
              opacity={0.68}
            />
          </mesh>
        </group>
      </group>

      {/* ================= ZONE 1.5: HERO 3D CINEMA PORTAL SCREEN ================= */}
      <Float speed={1.2} rotationIntensity={0.06} floatIntensity={0.18}>
        <group position={[0, 0.25, -5.6]}>
          <mesh position={[0, 0, -0.08]}>
            <boxGeometry args={[4.4, 2.55, 0.1]} />
            <meshStandardMaterial color="#171512" roughness={0.45} metalness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0]}>
            <planeGeometry args={[4.15, 2.34]} />
            <meshBasicMaterial map={heroMap} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0, -0.02]}>
            <ringGeometry args={[2.5, 2.55, 64]} />
            <meshBasicMaterial color="#9a472c" transparent opacity={0.55} side={THREE.DoubleSide} />
          </mesh>
        </group>
      </Float>

      {/* ================= ZONE 2: ROTATING BRASS APERTURE FLIGHT TUNNEL ================= */}
      {APERTURE_GATE_Z.map((zPos, idx) => (
        <group
          key={`gate-${idx}`}
          ref={(el) => {
            gateRingRefs.current[idx] = el;
          }}
          position={[idx % 2 === 0 ? -0.15 : 0.15, 0.3, zPos]}
        >
          <mesh>
            <torusGeometry args={[2.1, 0.032, 16, 64]} />
            <meshStandardMaterial color="#9a472c" metalness={0.85} roughness={0.22} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 8]}>
            <torusGeometry args={[2.35, 0.015, 12, 6]} />
            <meshStandardMaterial color="#171512" metalness={0.6} roughness={0.35} />
          </mesh>
        </group>
      ))}

      {/* ================= ZONE 3: INTERACTIVE 3D HOSPITALITY MONOLITHS ================= */}
      {HOSPITALITY_PROJECTS.map((project, idx) => {
        const placement = MONOLITH_POSITIONS[idx];
        return (
          <group key={project.id}>
            {/* Stone Pedestal Under Each Monolith */}
            <mesh position={[placement.pos[0], -1.42, placement.pos[2]]}>
              <cylinderGeometry args={[1.25, 1.38, 0.45, 48]} />
              <meshStandardMaterial color="#f6f3ec" roughness={0.5} metalness={0.1} />
            </mesh>
            <mesh
              position={[placement.pos[0], -1.19, placement.pos[2]]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <ringGeometry args={[1.15, 1.24, 48]} />
              <meshBasicMaterial color="#9a472c" />
            </mesh>

            {/* Interactive Floating 3D Monolith Frame */}
            <group
              ref={(el) => {
                monolithRefs.current[idx] = el;
              }}
              position={placement.pos}
              rotation={[0, placement.rotY, 0]}
              onClick={(e) => {
                e.stopPropagation();
                onSelectProject(project);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
                  document.body.style.cursor = "pointer";
                  onHoverProject(project);
                }
              }}
              onPointerOut={() => {
                document.body.style.cursor = "auto";
                onHoverProject(null);
              }}
            >
              <mesh position={[0, 0, -0.09]}>
                <boxGeometry args={[2.95, 2.08, 0.14]} />
                <meshStandardMaterial color="#171512" metalness={0.45} roughness={0.4} />
              </mesh>
              <mesh position={[0, 0, -0.015]}>
                <boxGeometry args={[2.76, 1.9, 0.03]} />
                <meshStandardMaterial color="#fbf9f4" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0, 0.005]}>
                <planeGeometry args={[2.58, 1.72]} />
                <meshBasicMaterial map={projectMaps[idx]} toneMapped={false} />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* ================= ZONE 4: 3D GLSL COLOR GRADING VAULT ================= */}
      <group position={[0, 0.35, -39.5]}>
        <mesh position={[0, 0, -0.1]}>
          <boxGeometry args={[4.9, 2.85, 0.14]} />
          <meshStandardMaterial color="#171512" metalness={0.5} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0]}>
          <planeGeometry args={[4.62, 2.6]} />
          <shaderMaterial
            ref={vaultShaderRef}
            vertexShader={COLOR_VAULT_VERT}
            fragmentShader={COLOR_VAULT_FRAG}
            uniforms={shaderUniforms}
          />
        </mesh>
      </group>

      {/* ================= ZONE 5: SCULPTURAL STUDIO FINALE MONUMENT ================= */}
      <group position={[-0.75, -1.35, -47.5]}>
        <mesh>
          <cylinderGeometry args={[1.55, 1.7, 0.6, 64]} />
          <meshStandardMaterial color="#f6f3ec" roughness={0.4} metalness={0.15} />
        </mesh>
        <mesh position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.42, 1.52, 64]} />
          <meshBasicMaterial color="#9a472c" />
        </mesh>
      </group>

      {/* Trophy Finale Camera Sculpture on Studio Pedestal */}
      <group ref={finaleRigRef} position={[-0.75, 0.15, -47.5]} scale={0.95}>
        <group
          scale={MODEL_SCALE}
          position={[
            -LENS_AXIS_X * MODEL_SCALE,
            -LENS_AXIS_Y * MODEL_SCALE,
            MODEL_Z_OFFSET * MODEL_SCALE,
          ]}
        >
          {bodyParts.meshes.map((item, idx) => (
            <mesh key={`fb-${idx}`} geometry={item.geometry} material={item.material} />
          ))}
          {bodyParts.viewfinderGlass && (
            <mesh geometry={bodyParts.viewfinderGlass} material={bodyParts.glassMaterial} />
          )}
        </group>
        {/* Mounted Lens */}
        <group position={[0, 0, -0.02]}>
          <mesh position={[0, 0, 0.38]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.67, 0.62, 0.72, 48]} />
            <meshStandardMaterial color="#1b1917" metalness={0.72} roughness={0.32} />
          </mesh>
          <mesh position={[0, 0, 0.57]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.686, 0.686, 0.032, 48]} />
            <meshStandardMaterial color="#9a472c" metalness={0.85} roughness={0.22} />
          </mesh>
          <mesh position={[0, 0, 0.56]} rotation={[Math.PI / 2, 0, 0]}>
            <sphereGeometry args={[0.69, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.25]} />
            <meshPhysicalMaterial
              color="#122129"
              metalness={0.14}
              roughness={0.03}
              clearcoat={1.0}
              iridescence={1.0}
              transparent
              opacity={0.7}
            />
          </mesh>
        </group>
      </group>
    </>
  );
}

useGLTF.preload(MODEL_PATH);
useTexture.preload(STUDIO_CONFIG.heroCapture.image);
HOSPITALITY_PROJECTS.forEach((p) => useTexture.preload(p.image));
useTexture.preload("/images/work-kitchen.jpg");
useTexture.preload("/images/work-plating.jpg");

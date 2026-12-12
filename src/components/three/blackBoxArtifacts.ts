import * as THREE from 'three';
import type { ErrorPageCode } from '../../pages/errorCatalog';
import { ERROR_CATALOG_META } from '../../pages/errorCatalog';

export type CaptchaModelVariant = 'core-cube' | 'faceted-prism' | 'hex-vault';

export interface BlackBoxErrorArtifactHandle {
  root: THREE.Group;
  coreGroup: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  bracketsGroup: THREE.Group;
  coreLight: THREE.PointLight;
  emissiveMaterial: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export interface BlackBoxCaptchaArtifactHandle {
  root: THREE.Group;
  dispose: () => void;
}

export function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    if (!gl) return false;
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererString = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    return /SwiftShader|llvmpipe|Software|Microsoft Basic Render Driver/i.test(rendererString);
  } catch {
    return false;
  }
}

export function disposeThreeHierarchy(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      geometries.add(mesh.geometry);
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => materials.add(m));
      } else {
        materials.add(mesh.material);
      }
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

/**
 * Builds a precision multi-part BLACK BOX cube artifact tailored for interactive error states.
 * Maintains strong roughness contrast (>=0.28 delta) between matte obsidian chassis and brushed silver hardware.
 */
export function createBlackBoxErrorArtifact(code: ErrorPageCode): BlackBoxErrorArtifactHandle {
  const meta = ERROR_CATALOG_META[code];
  const root = new THREE.Group();
  const coreGroup = new THREE.Group();
  const bracketsGroup = new THREE.Group();

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#111318'),
    metalness: 0.72,
    roughness: 0.44,
  });

  const brushedSilverMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#CBD5E1'),
    metalness: 0.92,
    roughness: 0.14,
  });

  const darkTitaniumMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1E293B'),
    metalness: 0.84,
    roughness: 0.24,
  });

  const accentColor = new THREE.Color(meta.accentHex);
  const emissiveMaterial = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: code === 'offline' ? 0.35 : 0.95,
    metalness: 0.35,
    roughness: 0.18,
  });

  // 1. Primary Obsidian Cube Body
  const bodyGeo = new THREE.BoxGeometry(1.42, 1.42, 1.42);
  const bodyMesh = new THREE.Mesh(bodyGeo, obsidianMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  coreGroup.add(bodyMesh);

  // 2. Precision Silver Wireframe Frame
  const frameGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.45, 1.45, 1.45));
  const frameMat = new THREE.LineBasicMaterial({
    color: new THREE.Color('#94A3B8'),
    transparent: true,
    opacity: 0.55,
  });
  const frameLines = new THREE.LineSegments(frameGeo, frameMat);
  coreGroup.add(frameLines);

  // 3. Royal Blue Optical Core Aperture (front & back recessed panels)
  const apertureGeo = new THREE.BoxGeometry(0.68, 0.68, 1.48);
  const apertureMesh = new THREE.Mesh(apertureGeo, emissiveMaterial);
  coreGroup.add(apertureMesh);

  // 4. Cross-axis titanium stabilizer ribs
  const ribGeoA = new THREE.BoxGeometry(1.52, 0.22, 0.22);
  const ribMeshA = new THREE.Mesh(ribGeoA, darkTitaniumMat);
  coreGroup.add(ribMeshA);

  const ribGeoB = new THREE.BoxGeometry(0.22, 1.52, 0.22);
  const ribMeshB = new THREE.Mesh(ribGeoB, darkTitaniumMat);
  coreGroup.add(ribMeshB);

  // 5. Eight Brushed Silver Corner Brackets (expand slightly on split/fault states)
  const bracketGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
  const offset = 0.64;
  const signs: Array<[number, number, number]> = [
    [-1, -1, -1],
    [1, -1, -1],
    [-1, 1, -1],
    [1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [-1, 1, 1],
    [1, 1, 1],
  ];

  for (const [sx, sy, sz] of signs) {
    const corner = new THREE.Mesh(bracketGeo, brushedSilverMat);
    const spread =
      code === '500' || code === '502' || code === 'unexpected'
        ? 1.14
        : code === '409' || code === '400'
        ? 1.08
        : 1.0;
    corner.position.set(sx * offset * spread, sy * offset * spread, sz * offset * spread);
    corner.castShadow = true;
    bracketsGroup.add(corner);
  }
  coreGroup.add(bracketsGroup);

  root.add(coreGroup);

  // 6. Outer Gyroscopic Telemetry Ring
  const outerRingGeo = new THREE.TorusGeometry(1.55, 0.032, 16, 72);
  const outerRing = new THREE.Mesh(outerRingGeo, brushedSilverMat);
  outerRing.rotation.x = Math.PI * 0.38;
  outerRing.rotation.y = Math.PI * 0.16;
  root.add(outerRing);

  // 7. Inner Shield Ring (accented or muted based on state)
  const innerRingGeo = new THREE.TorusGeometry(1.24, 0.024, 14, 64);
  const innerRing = new THREE.Mesh(innerRingGeo, emissiveMaterial);
  innerRing.rotation.x = -Math.PI * 0.28;
  innerRing.rotation.z = Math.PI * 0.22;
  root.add(innerRing);

  // 8. Core Glow Point Light
  const coreLight = new THREE.PointLight(accentColor, code === 'offline' ? 1.2 : 2.8, 6.5);
  coreLight.position.set(0, 0, 1.45);
  root.add(coreLight);

  return {
    root,
    coreGroup,
    outerRing,
    innerRing,
    bracketsGroup,
    coreLight,
    emissiveMaterial,
    dispose: () => disposeThreeHierarchy(root),
  };
}

/**
 * Builds the interactive 3D CAPTCHA model whose faces and markers strictly match
 * server/captchaService.ts's Euler YXZ wireframe renderer.
 */
export function createBlackBoxCaptchaArtifact(
  variant: CaptchaModelVariant
): BlackBoxCaptchaArtifactHandle {
  const root = new THREE.Group();

  const chassisMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#111318'),
    metalness: 0.72,
    roughness: 0.46,
  });

  const frontFaceMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1D4ED8'),
    emissive: new THREE.Color('#1E40AF'),
    emissiveIntensity: 0.45,
    metalness: 0.45,
    roughness: 0.26,
  });

  const topCrownMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#CBD5E1'),
    metalness: 0.9,
    roughness: 0.16,
  });

  const notchMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#F8FAFC'),
    emissive: new THREE.Color('#3B82F6'),
    emissiveIntensity: 0.65,
    metalness: 0.3,
    roughness: 0.15,
  });

  const emblemMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#60A5FA'),
    emissive: new THREE.Color('#3B82F6'),
    emissiveIntensity: 0.85,
    metalness: 0.35,
    roughness: 0.18,
  });

  // 1. Primary 1.84-unit cube (+Z = front face, +Y = top face)
  const faceMaterials = [
    chassisMat, // +X right
    chassisMat, // -X left
    topCrownMat, // +Y top silver crown
    chassisMat, // -Y bottom
    frontFaceMat, // +Z royal blue front face
    chassisMat, // -Z back
  ];
  const cubeGeo = new THREE.BoxGeometry(1.84, 1.84, 1.84);
  const cubeMesh = new THREE.Mesh(cubeGeo, faceMaterials);
  root.add(cubeMesh);

  // 2. Crisp silver wireframe edge frame matching server SVG outline
  const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.86, 1.86, 1.86));
  const edgeMat = new THREE.LineBasicMaterial({
    color: new THREE.Color('#E2E8F0'),
    transparent: true,
    opacity: 0.72,
  });
  root.add(new THREE.LineSegments(edgeGeo, edgeMat));

  // 3. Variant-specific front emblem (+Z face at z = 0.94)
  let emblemGeo: THREE.BufferGeometry;
  if (variant === 'faceted-prism') {
    emblemGeo = new THREE.OctahedronGeometry(0.56, 0);
    const prism = new THREE.Mesh(emblemGeo, emblemMat);
    prism.position.set(0, 0, 0.94);
    prism.scale.set(1, 1, 0.16);
    root.add(prism);
  } else if (variant === 'hex-vault') {
    emblemGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.1, 6);
    const hex = new THREE.Mesh(emblemGeo, emblemMat);
    hex.rotation.x = Math.PI / 2;
    hex.rotation.y = Math.PI / 6;
    hex.position.set(0, 0, 0.95);
    root.add(hex);
  } else {
    emblemGeo = new THREE.BoxGeometry(0.8, 0.8, 0.1);
    const coreSq = new THREE.Mesh(emblemGeo, emblemMat);
    coreSq.position.set(0, 0, 0.95);
    root.add(coreSq);
  }

  // 4. Prominent top alignment notch at (0, 0.95, 0.25) matching SVG notch circle
  const notchGeo = new THREE.SphereGeometry(0.16, 20, 20);
  const notchMesh = new THREE.Mesh(notchGeo, notchMat);
  notchMesh.position.set(0, 0.96, 0.28);
  root.add(notchMesh);

  // 5. Recessed silver corner pins for spatial depth cueing
  const pinGeo = new THREE.BoxGeometry(0.2, 0.2, 0.2);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pin = new THREE.Mesh(pinGeo, topCrownMat);
        pin.position.set(sx * 0.86, sy * 0.86, sz * 0.86);
        root.add(pin);
      }
    }
  }

  return {
    root,
    dispose: () => disposeThreeHierarchy(root),
  };
}

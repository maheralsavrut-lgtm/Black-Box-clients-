import * as THREE from 'three';
import type { ErrorPageCode } from '../../pages/errorCatalog';
import { ERROR_CATALOG_META } from '../../pages/errorCatalog';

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

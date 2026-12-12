import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ErrorPageCode } from '../../pages/errorCatalog';
import { ERROR_CATALOG_META } from '../../pages/errorCatalog';
import {
  createBlackBoxErrorArtifact,
  detectSoftwareWebGL,
} from './blackBoxArtifacts';

interface BlackBoxErrorSceneProps {
  statusCode: ErrorPageCode;
  hintLabel: string;
  fallbackLabel: string;
}

const FallbackInteractive2DCore: React.FC<{
  statusCode: ErrorPageCode;
  fallbackLabel: string;
}> = ({ statusCode, fallbackLabel }) => {
  const meta = ERROR_CATALOG_META[statusCode];
  const [tilt, setTilt] = useState({ x: -16, y: 28 });
  const draggingRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

  return (
    <div
      className="relative w-full h-full flex flex-col items-center justify-center select-none touch-none bg-[#0A0B0E]"
      onPointerDown={(e) => {
        draggingRef.current = { active: true, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current.active) return;
        const dx = e.clientX - draggingRef.current.x;
        const dy = e.clientY - draggingRef.current.y;
        draggingRef.current.x = e.clientX;
        draggingRef.current.y = e.clientY;
        setTilt((prev) => ({
          x: Math.max(-45, Math.min(45, prev.x - dy * 0.45)),
          y: prev.y + dx * 0.55,
        }));
      }}
      onPointerUp={() => {
        draggingRef.current.active = false;
      }}
      onPointerCancel={() => {
        draggingRef.current.active = false;
      }}
      onClick={() => {
        setTilt((prev) => ({ x: -18, y: prev.y + 45 }));
      }}
      role="img"
      aria-label={`BLACK BOX 3D ${meta.displayCode}`}
    >
      <svg
        viewBox="0 0 240 240"
        className="w-48 h-48 transition-transform duration-300"
        style={{
          transform: `perspective(600px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
        }}
      >
        <defs>
          <linearGradient id="bb2dCube" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1E293B" />
            <stop offset="55%" stopColor="#111318" />
            <stop offset="100%" stopColor="#0A0B0E" />
          </linearGradient>
        </defs>
        <circle
          cx="120"
          cy="120"
          r="92"
          fill="none"
          stroke={meta.accentHex}
          strokeOpacity="0.32"
          strokeWidth="1.5"
          strokeDasharray="6 6"
        />
        <polygon
          points="120,44 186,82 186,158 120,196 54,158 54,82"
          fill="url(#bb2dCube)"
          stroke="#CBD5E1"
          strokeOpacity="0.6"
          strokeWidth="2"
        />
        <line x1="120" y1="44" x2="120" y2="120" stroke="#94A3B8" strokeWidth="1.2" />
        <line x1="54" y1="82" x2="120" y2="120" stroke="#94A3B8" strokeWidth="1.2" />
        <line x1="186" y1="82" x2="120" y2="120" stroke="#94A3B8" strokeWidth="1.2" />
        <polygon
          points="120,86 150,104 150,138 120,156 90,138 90,104"
          fill={meta.accentHex}
          fillOpacity="0.28"
          stroke={meta.accentHex}
          strokeWidth="1.8"
        />
      </svg>
      <span className="mt-2 font-mono-tabular text-[11px] uppercase tracking-widest text-slate-400">
        {fallbackLabel}
      </span>
    </div>
  );
};

export const BlackBoxErrorScene: React.FC<BlackBoxErrorSceneProps> = ({
  statusCode,
  hintLabel,
  fallbackLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const interactionRef = useRef({
    dragging: false,
    lastX: 0,
    lastY: 0,
    targetYaw: 0.45,
    targetPitch: -0.25,
    impulseSpin: 0,
  });

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let camera: THREE.PerspectiveCamera | null = null;
    let pmremGenerator: THREE.PMREMGenerator | null = null;
    let envTexture: THREE.Texture | null = null;
    let artifact: ReturnType<typeof createBlackBoxErrorArtifact> | null = null;
    let shadowFloorGeo: THREE.PlaneGeometry | null = null;
    let shadowFloorMat: THREE.ShadowMaterial | null = null;
    let rafId = 0;
    let contextLost = false;

    try {
      const width = Math.max(container.clientWidth || 340, 220);
      const height = Math.max(container.clientHeight || 300, 220);
      const isCompact = width < 480;

      renderer = new THREE.WebGLRenderer({
        antialias: !isCompact,
        alpha: false,
        powerPreference: 'high-performance',
      });

      const isSoftwareGl = detectSoftwareWebGL(renderer);
      const maxDpr = isSoftwareGl || isCompact ? 1 : 2;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setClearColor(0x0a0b0e, 1);

      const canvas = renderer.domElement;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(canvas);

      scene = new THREE.Scene();
      scene.background = new THREE.Color('#0A0B0E');

      camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 40);
      camera.position.set(0, 0.45, 5.25);
      camera.lookAt(0, 0, 0);

      // Studio specular reflection environment
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTexture = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      scene.environment = envTexture;
      roomEnv.dispose();

      // Grounded key + rim lighting
      const ambientLight = new THREE.AmbientLight(0x94a3b8, 0.45);
      scene.add(ambientLight);

      const keyLight = new THREE.DirectionalLight(0xf8fafc, 2.2);
      keyLight.position.set(4.5, 6.2, 5.0);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(isCompact ? 512 : 1024, isCompact ? 512 : 1024);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x2563eb, 1.8);
      rimLight.position.set(-4.5, -2.0, -3.5);
      scene.add(rimLight);

      shadowFloorGeo = new THREE.PlaneGeometry(8, 8);
      shadowFloorMat = new THREE.ShadowMaterial({ opacity: 0.36 });
      const shadowFloor = new THREE.Mesh(shadowFloorGeo, shadowFloorMat);
      shadowFloor.rotation.x = -Math.PI / 2;
      shadowFloor.position.y = -1.65;
      shadowFloor.receiveShadow = true;
      scene.add(shadowFloor);

      artifact = createBlackBoxErrorArtifact(statusCode);
      scene.add(artifact.root);

      const profile = ERROR_CATALOG_META[statusCode].motionProfile;
      let prevTime = performance.now();
      let elapsed = 0;

      const handleContextLost = (ev: Event) => {
        ev.preventDefault();
        contextLost = true;
      };
      const handleContextRestored = () => {
        contextLost = false;
      };
      canvas.addEventListener('webglcontextlost', handleContextLost, false);
      canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

      const handleResize = () => {
        if (!container || !renderer || !camera) return;
        const w = Math.max(container.clientWidth, 220);
        const h = Math.max(container.clientHeight, 220);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };

      const ro = new ResizeObserver(handleResize);
      ro.observe(container);

      const renderFrame = (now: number) => {
        rafId = window.requestAnimationFrame(renderFrame);
        if (contextLost || !renderer || !scene || !camera || !artifact) return;

        const dt = Math.min((now - prevTime) / 1000, 0.05);
        prevTime = now;
        elapsed += dt;

        const st = interactionRef.current;
        if (!st.dragging && !reducedMotion) {
          const autoSpeed =
            profile === 'offline-sleep'
              ? 0.08
              : profile === 'rate-throttle'
              ? 0.55
              : profile === 'unexpected-surge'
              ? 0.42
              : 0.24;
          st.targetYaw += dt * autoSpeed;
        }

        if (st.impulseSpin > 0.001) {
          st.targetYaw += st.impulseSpin * dt;
          st.impulseSpin = THREE.MathUtils.damp(st.impulseSpin, 0, 5.5, dt);
        }

        const speedBoost = reducedMotion ? 10 : 7;
        artifact.root.rotation.y = THREE.MathUtils.damp(
          artifact.root.rotation.y,
          st.targetYaw,
          speedBoost,
          dt
        );
        artifact.root.rotation.x = THREE.MathUtils.damp(
          artifact.root.rotation.x,
          st.targetPitch,
          speedBoost,
          dt
        );

        if (!reducedMotion) {
          // State-specific precision kinematics with zero allocations
          if (profile === 'offline-sleep') {
            artifact.coreGroup.position.y = Math.sin(elapsed * 0.9) * 0.04;
            artifact.outerRing.rotation.z += dt * 0.06;
            artifact.emissiveMaterial.emissiveIntensity = 0.28 + Math.sin(elapsed * 1.4) * 0.08;
          } else if (profile === 'timeout-orbit' || profile === 'gateway-lag') {
            artifact.outerRing.rotation.z += dt * 0.85;
            artifact.innerRing.rotation.y -= dt * 0.6;
            artifact.coreGroup.position.y = Math.sin(elapsed * 1.6) * 0.07;
          } else if (profile === 'rate-throttle') {
            const pulse = Math.abs(Math.sin(elapsed * 3.1));
            artifact.outerRing.rotation.z += dt * (0.25 + pulse * 0.9);
            artifact.emissiveMaterial.emissiveIntensity = 0.65 + pulse * 0.7;
          } else if (profile === 'core-fault' || profile === 'unexpected-surge') {
            artifact.coreGroup.position.y = Math.sin(elapsed * 2.4) * 0.08;
            artifact.outerRing.rotation.x += dt * 0.32;
            artifact.innerRing.rotation.z -= dt * 0.48;
            artifact.emissiveMaterial.emissiveIntensity = 0.75 + Math.sin(elapsed * 4) * 0.35;
          } else if (profile === 'shield-deny' || profile === 'auth-lock') {
            artifact.outerRing.rotation.z += dt * 0.28;
            artifact.innerRing.rotation.x = THREE.MathUtils.damp(
              artifact.innerRing.rotation.x,
              Math.sin(elapsed * 1.2) * 0.32,
              4,
              dt
            );
          } else {
            artifact.coreGroup.position.y = Math.sin(elapsed * 1.4) * 0.06;
            artifact.outerRing.rotation.z += dt * 0.35;
            artifact.innerRing.rotation.y -= dt * 0.25;
          }
        }

        renderer.render(scene, camera);
        if (isSoftwareGl) {
          renderer.getContext().finish();
        }
      };

      // Render one crisp initial frame immediately
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        renderer.getContext().finish();
      }
      rafId = window.requestAnimationFrame(renderFrame);

      return () => {
        window.cancelAnimationFrame(rafId);
        ro.disconnect();
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        artifact?.dispose();
        shadowFloorGeo?.dispose();
        shadowFloorMat?.dispose();
        envTexture?.dispose();
        pmremGenerator?.dispose();
        renderer?.dispose();
        if (canvas.parentElement === container) {
          container.removeChild(canvas);
        }
      };
    } catch {
      artifact?.dispose();
      shadowFloorGeo?.dispose();
      shadowFloorMat?.dispose();
      envTexture?.dispose();
      pmremGenerator?.dispose();
      renderer?.dispose();
      setWebglFailed(true);
      return undefined;
    }
  }, [statusCode, reducedMotion]);

  return (
    <div className="relative w-full h-[270px] sm:h-[320px] rounded-2xl border border-slate-800/80 bg-[#0A0B0E] overflow-hidden shadow-2xl">
      {webglFailed ? (
        <FallbackInteractive2DCore statusCode={statusCode} fallbackLabel={fallbackLabel} />
      ) : (
        <div
          ref={containerRef}
          className="w-full h-full cursor-grab active:cursor-grabbing touch-none select-none"
          onPointerDown={(e) => {
            interactionRef.current.dragging = true;
            interactionRef.current.lastX = e.clientX;
            interactionRef.current.lastY = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!interactionRef.current.dragging) return;
            const dx = e.clientX - interactionRef.current.lastX;
            const dy = e.clientY - interactionRef.current.lastY;
            interactionRef.current.lastX = e.clientX;
            interactionRef.current.lastY = e.clientY;
            interactionRef.current.targetYaw += dx * 0.012;
            interactionRef.current.targetPitch = Math.max(
              -1.15,
              Math.min(1.15, interactionRef.current.targetPitch + dy * 0.012)
            );
          }}
          onPointerUp={(e) => {
            interactionRef.current.dragging = false;
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // ignore release errors
            }
          }}
          onPointerCancel={() => {
            interactionRef.current.dragging = false;
          }}
          onClick={() => {
            interactionRef.current.impulseSpin += 5.2;
          }}
          aria-label={hintLabel}
        />
      )}
      <div className="pointer-events-none flex items-center justify-between px-4 py-2 border-t border-slate-800/80 bg-[#111318] text-[11px] text-slate-400">
        <span>{hintLabel}</span>
        <span className="font-mono-tabular text-[#60A5FA]" dir="ltr">
          {ERROR_CATALOG_META[statusCode].displayCode}
        </span>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  createBlackBoxCaptchaArtifact,
  detectSoftwareWebGL,
  type CaptchaModelVariant,
} from './blackBoxArtifacts';

interface BlackBoxCaptchaSceneProps {
  variant: CaptchaModelVariant;
  yawDeg: number;
  pitchDeg: number;
  onOrientationChange: (nextYawDeg: number, nextPitchDeg: number) => void;
  fallbackLabel: string;
  interactiveLabel: string;
}

function clampPitch(deg: number): number {
  return Math.max(-65, Math.min(65, Math.round(deg)));
}

function normalizeYaw(deg: number): number {
  const m = ((Math.round(deg) % 360) + 360) % 360;
  return m;
}

/**
 * Software 2D Canvas 3D-projection fallback matching the exact Euler YXZ convention
 * used by the server target SVG projection, rendered automatically when WebGL is unavailable.
 */
const Fallback2DProjectionCanvas: React.FC<{
  variant: CaptchaModelVariant;
  yawDeg: number;
  pitchDeg: number;
  onOrientationChange: (nextYawDeg: number, nextPitchDeg: number) => void;
  fallbackLabel: string;
  interactiveLabel: string;
}> = ({ variant, yawDeg, pitchDeg, onOrientationChange, fallbackLabel, interactiveLabel }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 240;
    const h = 240;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0A0B0E';
    ctx.fillRect(0, 0, w, h);

    const rYaw = (yawDeg * Math.PI) / 180;
    const rPitch = (pitchDeg * Math.PI) / 180;
    const cy = Math.cos(rYaw);
    const sy = Math.sin(rYaw);
    const cp = Math.cos(rPitch);
    const sp = Math.sin(rPitch);

    const project = (x: number, y: number, z: number) => {
      const y1 = y * cp - z * sp;
      const z1 = y * sp + z * cp;
      const x2 = x * cy + z1 * sy;
      const z2 = -x * sy + z1 * cy;
      const scale = 160 / (3.55 - z2);
      return { sx: 120 + x2 * scale, sy: 120 - y1 * scale, pz: z2 };
    };

    const pts: Array<[number, number, number]> = [
      [-0.92, -0.92, 0.92],
      [0.92, -0.92, 0.92],
      [0.92, 0.92, 0.92],
      [-0.92, 0.92, 0.92],
      [-0.92, -0.92, -0.92],
      [0.92, -0.92, -0.92],
      [0.92, 0.92, -0.92],
      [-0.92, 0.92, -0.92],
    ];
    const proj = pts.map(([x, y, z]) => project(x, y, z));

    const faces: Array<{ indices: number[]; role: 'core' | 'top' | 'side' }> = [
      { indices: [0, 1, 2, 3], role: 'core' },
      { indices: [3, 2, 6, 7], role: 'top' },
      { indices: [1, 5, 6, 2], role: 'side' },
      { indices: [4, 0, 3, 7], role: 'side' },
      { indices: [4, 5, 1, 0], role: 'side' },
      { indices: [5, 4, 7, 6], role: 'side' },
    ];

    faces
      .map((f) => ({
        ...f,
        avgZ: f.indices.reduce((sum, idx) => sum + proj[idx].pz, 0) / f.indices.length,
      }))
      .sort((a, b) => a.avgZ - b.avgZ)
      .forEach((f) => {
        ctx.beginPath();
        f.indices.forEach((idx, i) => {
          const p = proj[idx];
          if (i === 0) ctx.moveTo(p.sx, p.sy);
          else ctx.lineTo(p.sx, p.sy);
        });
        ctx.closePath();
        if (f.role === 'core') {
          ctx.fillStyle = 'rgba(37,99,235,0.45)';
          ctx.strokeStyle = '#60A5FA';
          ctx.lineWidth = 2;
        } else if (f.role === 'top') {
          ctx.fillStyle = 'rgba(203,213,225,0.24)';
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 1.5;
        } else {
          ctx.fillStyle = 'rgba(17,19,24,0.82)';
          ctx.strokeStyle = 'rgba(148,163,184,0.48)';
          ctx.lineWidth = 1.1;
        }
        ctx.fill();
        ctx.stroke();
      });

    const coreCenter = project(0, 0, 0.94);
    if (coreCenter.pz > -0.15) {
      const emblemPts: Array<[number, number, number]> =
        variant === 'faceted-prism'
          ? [
              [0, 0.52, 0.94],
              [0.52, 0, 0.94],
              [0, -0.52, 0.94],
              [-0.52, 0, 0.94],
            ]
          : variant === 'hex-vault'
          ? [
              [-0.25, 0.45, 0.94],
              [0.25, 0.45, 0.94],
              [0.5, 0, 0.94],
              [0.25, -0.45, 0.94],
              [-0.25, -0.45, 0.94],
              [-0.5, 0, 0.94],
            ]
          : [
              [-0.4, -0.4, 0.94],
              [0.4, -0.4, 0.94],
              [0.4, 0.4, 0.94],
              [-0.4, 0.4, 0.94],
            ];
      ctx.beginPath();
      emblemPts.forEach(([x, y, z], i) => {
        const p = project(x, y, z);
        if (i === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      });
      ctx.closePath();
      ctx.fillStyle = 'rgba(59,130,246,0.58)';
      ctx.strokeStyle = '#93C5FD';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
    }

    const notch = project(0, 0.95, 0.25);
    if (notch.pz > -0.25) {
      ctx.beginPath();
      ctx.arc(notch.sx, notch.sy, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#F8FAFC';
      ctx.strokeStyle = '#3B82F6';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();
    }
  }, [variant, yawDeg, pitchDeg]);

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#0A0B0E] select-none touch-none">
      <canvas
        ref={canvasRef}
        width={240}
        height={240}
        tabIndex={0}
        aria-label={interactiveLabel}
        className="w-52 h-52 cursor-grab active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6] rounded-xl"
        onPointerDown={(e) => {
          dragRef.current = { active: true, x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.x;
          const dy = e.clientY - dragRef.current.y;
          dragRef.current.x = e.clientX;
          dragRef.current.y = e.clientY;
          onOrientationChange(normalizeYaw(yawDeg + dx * 0.65), clampPitch(pitchDeg + dy * 0.55));
        }}
        onPointerUp={(e) => {
          dragRef.current.active = false;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onOrientationChange(normalizeYaw(yawDeg - 15), pitchDeg);
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            onOrientationChange(normalizeYaw(yawDeg + 15), pitchDeg);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            onOrientationChange(yawDeg, clampPitch(pitchDeg - 15));
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            onOrientationChange(yawDeg, clampPitch(pitchDeg + 15));
          }
        }}
      />
      <span className="mt-1 font-mono-tabular text-[10px] uppercase tracking-wider text-slate-400">
        {fallbackLabel}
      </span>
    </div>
  );
};

export const BlackBoxCaptchaScene: React.FC<BlackBoxCaptchaSceneProps> = ({
  variant,
  yawDeg,
  pitchDeg,
  onOrientationChange,
  fallbackLabel,
  interactiveLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const poseRef = useRef({ yawDeg, pitchDeg });
  poseRef.current = { yawDeg, pitchDeg };

  const callbackRef = useRef(onOrientationChange);
  callbackRef.current = onOrientationChange;

  const dragRef = useRef({
    active: false,
    lastX: 0,
    lastY: 0,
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
    let artifact: ReturnType<typeof createBlackBoxCaptchaArtifact> | null = null;
    let rafId = 0;
    let contextLost = false;

    try {
      const width = Math.max(container.clientWidth || 240, 180);
      const height = Math.max(container.clientHeight || 220, 180);
      const isCompact = width < 300;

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
      renderer.setClearColor(0x0a0b0e, 1);

      const canvas = renderer.domElement;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(canvas);

      scene = new THREE.Scene();
      scene.background = new THREE.Color('#0A0B0E');

      camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 30);
      camera.position.set(0, 0, 3.85);
      camera.lookAt(0, 0, 0);

      pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envTexture = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      scene.environment = envTexture;
      roomEnv.dispose();

      const ambient = new THREE.AmbientLight(0xcbd5e1, 0.55);
      scene.add(ambient);

      const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
      keyLight.position.set(3.2, 4.4, 5.2);
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x3b82f6, 1.45);
      rimLight.position.set(-4.0, -2.5, -2.0);
      scene.add(rimLight);

      artifact = createBlackBoxCaptchaArtifact(variant);
      artifact.root.rotation.order = 'YXZ';
      artifact.root.rotation.y = THREE.MathUtils.degToRad(poseRef.current.yawDeg);
      artifact.root.rotation.x = THREE.MathUtils.degToRad(poseRef.current.pitchDeg);
      scene.add(artifact.root);

      let currentYawRad = artifact.root.rotation.y;
      let currentPitchRad = artifact.root.rotation.x;
      let prevTime = performance.now();

      const handleContextLost = (ev: Event) => {
        ev.preventDefault();
        contextLost = true;
      };
      const handleContextRestored = () => {
        contextLost = false;
      };
      canvas.addEventListener('webglcontextlost', handleContextLost, false);
      canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

      const ro = new ResizeObserver(() => {
        if (!container || !renderer || !camera) return;
        const w = Math.max(container.clientWidth, 180);
        const h = Math.max(container.clientHeight, 180);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
      ro.observe(container);

      const tick = (now: number) => {
        rafId = window.requestAnimationFrame(tick);
        if (contextLost || !renderer || !scene || !camera || !artifact) return;

        const dt = Math.min((now - prevTime) / 1000, 0.05);
        prevTime = now;

        const targetYawRad = THREE.MathUtils.degToRad(poseRef.current.yawDeg);
        const targetPitchRad = THREE.MathUtils.degToRad(poseRef.current.pitchDeg);

        if (reducedMotion) {
          currentYawRad = targetYawRad;
          currentPitchRad = targetPitchRad;
        } else {
          // Shortest angular interpolation for wrapped yaw
          let diffYaw = targetYawRad - currentYawRad;
          while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
          while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
          currentYawRad += diffYaw * Math.min(1, dt * 16);
          currentPitchRad = THREE.MathUtils.damp(currentPitchRad, targetPitchRad, 16, dt);
        }

        artifact.root.rotation.y = currentYawRad;
        artifact.root.rotation.x = currentPitchRad;

        renderer.render(scene, camera);
        if (isSoftwareGl) {
          renderer.getContext().finish();
        }
      };

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        renderer.getContext().finish();
      }
      rafId = window.requestAnimationFrame(tick);

      return () => {
        window.cancelAnimationFrame(rafId);
        ro.disconnect();
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        artifact?.dispose();
        envTexture?.dispose();
        pmremGenerator?.dispose();
        renderer?.dispose();
        if (canvas.parentElement === container) {
          container.removeChild(canvas);
        }
      };
    } catch {
      artifact?.dispose();
      envTexture?.dispose();
      pmremGenerator?.dispose();
      renderer?.dispose();
      setWebglFailed(true);
      return undefined;
    }
  }, [variant, reducedMotion]);

  if (webglFailed) {
    return (
      <div className="w-full h-[210px] sm:h-[224px] rounded-xl border border-slate-800 bg-[#0A0B0E] overflow-hidden">
        <Fallback2DProjectionCanvas
          variant={variant}
          yawDeg={yawDeg}
          pitchDeg={pitchDeg}
          onOrientationChange={onOrientationChange}
          fallbackLabel={fallbackLabel}
          interactiveLabel={interactiveLabel}
        />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="application"
      aria-label={interactiveLabel}
      className="w-full h-[210px] sm:h-[224px] rounded-xl border border-slate-800 bg-[#0A0B0E] overflow-hidden cursor-grab active:cursor-grabbing touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
      onPointerDown={(e) => {
        dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        const nextYaw = normalizeYaw(poseRef.current.yawDeg + dx * 0.65);
        const nextPitch = clampPitch(poseRef.current.pitchDeg + dy * 0.55);
        callbackRef.current(nextYaw, nextPitch);
      }}
      onPointerUp={(e) => {
        dragRef.current.active = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }}
      onPointerCancel={() => {
        dragRef.current.active = false;
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          callbackRef.current(normalizeYaw(poseRef.current.yawDeg - 15), poseRef.current.pitchDeg);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          callbackRef.current(normalizeYaw(poseRef.current.yawDeg + 15), poseRef.current.pitchDeg);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          callbackRef.current(poseRef.current.yawDeg, clampPitch(poseRef.current.pitchDeg - 15));
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          callbackRef.current(poseRef.current.yawDeg, clampPitch(poseRef.current.pitchDeg + 15));
        }
      }}
    />
  );
};

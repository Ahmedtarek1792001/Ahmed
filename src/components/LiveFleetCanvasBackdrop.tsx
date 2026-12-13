import React, { useEffect, useRef } from 'react';

interface LiveFleetCanvasBackdropProps {
  theme?: 'light' | 'dark';
  className?: string;
}

interface Point {
  x: number;
  y: number;
}

interface CubicBezierCurve {
  p0: Point;
  p1: Point;
  p2: Point;
  p3: Point;
}

interface RoadCorridor {
  curve: CubicBezierCurve;
  width: number;
  isPrimary: boolean;
}

interface HighwayVehicle {
  corridorIndex: number;
  progress: number;
  speed: number;
  direction: 1 | -1;
  laneOffset: number;
  kind: 'semi' | 'tipper' | 'cargo';
  cabColor: string;
  trailerColor: string;
  accentColor: string;
}

interface HubNode {
  xFrac: number;
  yFrac: number;
  radius: number;
  color: string;
  phase: number;
}

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
}

function evalCubicBezier(c: CubicBezierCurve, t: number): Point {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x:
      uuu * c.p0.x +
      3 * uu * t * c.p1.x +
      3 * u * tt * c.p2.x +
      ttt * c.p3.x,
    y:
      uuu * c.p0.y +
      3 * uu * t * c.p1.y +
      3 * u * tt * c.p2.y +
      ttt * c.p3.y,
  };
}

function evalCubicTangent(c: CubicBezierCurve, t: number): Point {
  const u = 1 - t;
  const dx =
    3 * u * u * (c.p1.x - c.p0.x) +
    6 * u * t * (c.p2.x - c.p1.x) +
    3 * t * t * (c.p3.x - c.p2.x);
  const dy =
    3 * u * u * (c.p1.y - c.p0.y) +
    6 * u * t * (c.p2.y - c.p1.y) +
    3 * t * t * (c.p3.y - c.p2.y);
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

function buildCorridors(w: number, h: number): RoadCorridor[] {
  return [
    // Sweeping Primary Diagonal Expressway (bottom-left -> center-top-right)
    {
      curve: {
        p0: { x: -0.08 * w, y: 0.78 * h },
        p1: { x: 0.24 * w, y: 0.68 * h },
        p2: { x: 0.62 * w, y: 0.22 * h },
        p3: { x: 1.08 * w, y: 0.24 * h },
      },
      width: Math.max(36, Math.min(54, w * 0.036)),
      isPrimary: true,
    },
    // Sweeping Coastal / Port Interchange (top-left -> bottom-right)
    {
      curve: {
        p0: { x: -0.08 * w, y: 0.22 * h },
        p1: { x: 0.28 * w, y: 0.28 * h },
        p2: { x: 0.68 * w, y: 0.76 * h },
        p3: { x: 1.08 * w, y: 0.72 * h },
      },
      width: Math.max(32, Math.min(48, w * 0.032)),
      isPrimary: true,
    },
    // Northern Freight Bypass
    {
      curve: {
        p0: { x: 0.14 * w, y: -0.08 * h },
        p1: { x: 0.22 * w, y: 0.32 * h },
        p2: { x: 0.78 * w, y: 0.14 * h },
        p3: { x: 0.94 * w, y: 1.08 * h },
      },
      width: Math.max(24, Math.min(34, w * 0.022)),
      isPrimary: false,
    },
    // Southern Dock Spur
    {
      curve: {
        p0: { x: 0.08 * w, y: 1.06 * h },
        p1: { x: 0.34 * w, y: 0.86 * h },
        p2: { x: 0.66 * w, y: 0.9 * h },
        p3: { x: 1.08 * w, y: 0.44 * h },
      },
      width: Math.max(24, Math.min(34, w * 0.022)),
      isPrimary: false,
    },
  ];
}

function createFleetVehicles(): HighwayVehicle[] {
  return [
    {
      corridorIndex: 0,
      progress: 0.06,
      speed: 0.044,
      direction: 1,
      laneOffset: 0.25,
      kind: 'semi',
      cabColor: '#3B82F6',
      trailerColor: '#E2E8F0',
      accentColor: '#2563EB',
    },
    {
      corridorIndex: 0,
      progress: 0.52,
      speed: 0.038,
      direction: 1,
      laneOffset: 0.25,
      kind: 'tipper',
      cabColor: '#F59E0B',
      trailerColor: '#CBD5E1',
      accentColor: '#D97706',
    },
    {
      corridorIndex: 0,
      progress: 0.28,
      speed: 0.041,
      direction: -1,
      laneOffset: -0.25,
      kind: 'semi',
      cabColor: '#F8FAFC',
      trailerColor: '#94A3B8',
      accentColor: '#0EA5E9',
    },
    {
      corridorIndex: 0,
      progress: 0.81,
      speed: 0.046,
      direction: -1,
      laneOffset: -0.25,
      kind: 'cargo',
      cabColor: '#38BDF8',
      trailerColor: '#E2E8F0',
      accentColor: '#0284C7',
    },
    {
      corridorIndex: 1,
      progress: 0.14,
      speed: 0.039,
      direction: 1,
      laneOffset: 0.25,
      kind: 'semi',
      cabColor: '#10B981',
      trailerColor: '#F1F5F9',
      accentColor: '#059669',
    },
    {
      corridorIndex: 1,
      progress: 0.66,
      speed: 0.045,
      direction: 1,
      laneOffset: 0.25,
      kind: 'cargo',
      cabColor: '#F59E0B',
      trailerColor: '#E2E8F0',
      accentColor: '#B45309',
    },
    {
      corridorIndex: 1,
      progress: 0.39,
      speed: 0.037,
      direction: -1,
      laneOffset: -0.25,
      kind: 'tipper',
      cabColor: '#60A5FA',
      trailerColor: '#CBD5E1',
      accentColor: '#1D4ED8',
    },
    {
      corridorIndex: 1,
      progress: 0.9,
      speed: 0.043,
      direction: -1,
      laneOffset: -0.25,
      kind: 'semi',
      cabColor: '#E2E8F0',
      trailerColor: '#CBD5E1',
      accentColor: '#3B82F6',
    },
    {
      corridorIndex: 2,
      progress: 0.2,
      speed: 0.035,
      direction: 1,
      laneOffset: 0.22,
      kind: 'cargo',
      cabColor: '#38BDF8',
      trailerColor: '#F1F5F9',
      accentColor: '#0284C7',
    },
    {
      corridorIndex: 2,
      progress: 0.72,
      speed: 0.04,
      direction: -1,
      laneOffset: -0.22,
      kind: 'tipper',
      cabColor: '#FBBF24',
      trailerColor: '#CBD5E1',
      accentColor: '#D97706',
    },
    {
      corridorIndex: 3,
      progress: 0.32,
      speed: 0.042,
      direction: 1,
      laneOffset: 0.22,
      kind: 'semi',
      cabColor: '#3B82F6',
      trailerColor: '#F8FAFC',
      accentColor: '#2563EB',
    },
    {
      corridorIndex: 3,
      progress: 0.78,
      speed: 0.036,
      direction: -1,
      laneOffset: -0.22,
      kind: 'cargo',
      cabColor: '#34D399',
      trailerColor: '#E2E8F0',
      accentColor: '#059669',
    },
  ];
}

const HUB_NODES: HubNode[] = [
  { xFrac: 0.16, yFrac: 0.71, radius: 18, color: '#38BDF8', phase: 0 },
  { xFrac: 0.22, yFrac: 0.25, radius: 15, color: '#F59E0B', phase: 1.7 },
  { xFrac: 0.81, yFrac: 0.27, radius: 18, color: '#60A5FA', phase: 3.1 },
  { xFrac: 0.85, yFrac: 0.73, radius: 16, color: '#38BDF8', phase: 4.5 },
  { xFrac: 0.14, yFrac: 0.46, radius: 11, color: '#FBBF24', phase: 2.3 },
  { xFrac: 0.88, yFrac: 0.5, radius: 12, color: '#60A5FA', phase: 0.9 },
];

export const LiveFleetCanvasBackdrop: React.FC<LiveFleetCanvasBackdropProps> = ({
  theme = 'dark',
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let reducedMotion = Boolean(mq?.matches);

    const handleMotionChange = () => {
      reducedMotion = Boolean(mq?.matches);
    };
    mq?.addEventListener('change', handleMotionChange);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const particles: AmbientParticle[] = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.014,
      vy: (Math.random() - 0.5) * 0.014,
      size: 1 + Math.random() * 1.8,
      alpha: 0.12 + Math.random() * 0.28,
    }));

    const vehicles = createFleetVehicles();
    let corridors = buildCorridors(width, height);

    const updateSize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      corridors = buildCorridors(width, height);
    };

    updateSize();
    window.addEventListener('resize', updateSize);

    let lastTime = performance.now();
    let elapsedSec = 0;
    let rafId = 0;

    const drawTruck = (v: HighwayVehicle) => {
      const corridor = corridors[v.corridorIndex];
      if (!corridor) return;

      const c = corridor.curve;
      const tCab = v.progress;
      const trailerStep = (v.kind === 'cargo' ? 0.018 : 0.026) * v.direction;
      const tTrailer = Math.min(1, Math.max(0, tCab - trailerStep));

      const cabPos = evalCubicBezier(c, tCab);
      const cabTan = evalCubicTangent(c, tCab);
      const cabDir = {
        x: cabTan.x * v.direction,
        y: cabTan.y * v.direction,
      };
      const cabNormal = { x: -cabTan.y, y: cabTan.x };
      const offsetPx = v.laneOffset * corridor.width;

      const cx = cabPos.x + cabNormal.x * offsetPx;
      const cy = cabPos.y + cabNormal.y * offsetPx;
      const cabAngle = Math.atan2(cabDir.y, cabDir.x);

      const trailerPos = evalCubicBezier(c, tTrailer);
      const trailerTan = evalCubicTangent(c, tTrailer);
      const trailerDir = {
        x: trailerTan.x * v.direction,
        y: trailerTan.y * v.direction,
      };
      const trailerNormal = { x: -trailerTan.y, y: trailerTan.x };
      const tx = trailerPos.x + trailerNormal.x * offsetPx;
      const ty = trailerPos.y + trailerNormal.y * offsetPx;
      const trailerAngle = Math.atan2(trailerDir.y, trailerDir.x);

      const scale = Math.max(0.75, Math.min(1.08, corridor.width / 44));

      // Draw trailer behind cab
      if (v.kind !== 'cargo') {
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(trailerAngle);
        ctx.scale(scale, scale);

        // Soft road shadow
        ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
        ctx.beginPath();
        ctx.roundRect(-18, -5.5, 34, 13, 2.5);
        ctx.fill();

        // Trailer body
        ctx.fillStyle = v.trailerColor;
        ctx.beginPath();
        ctx.roundRect(-19, -5.5, 32, 11, 2);
        ctx.fill();

        // Accent stripe
        ctx.fillStyle = v.accentColor;
        ctx.fillRect(-17, -1.5, 28, 3);

        // Red tail lights
        ctx.fillStyle = '#FB7185';
        ctx.shadowColor = '#EF4444';
        ctx.shadowBlur = 8;
        ctx.fillRect(-20, -4.5, 1.8, 2.5);
        ctx.fillRect(-20, 2, 1.8, 2.5);
        ctx.shadowBlur = 0;
        ctx.restore();
      }

      // Draw cab + headlights
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(cabAngle);
      ctx.scale(scale, scale);

      // Headlight beam cone
      const beamGrad = ctx.createLinearGradient(8, 0, 74, 0);
      beamGrad.addColorStop(0, 'rgba(254, 243, 199, 0.36)');
      beamGrad.addColorStop(0.55, 'rgba(253, 224, 71, 0.1)');
      beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(8, -4.5);
      ctx.lineTo(74, -18);
      ctx.lineTo(74, 18);
      ctx.lineTo(8, 4.5);
      ctx.closePath();
      ctx.fill();

      // Cab shadow
      ctx.fillStyle = 'rgba(2, 6, 23, 0.6)';
      ctx.beginPath();
      ctx.roundRect(
        v.kind === 'cargo' ? -15 : -6,
        -5.5,
        v.kind === 'cargo' ? 24 : 15,
        12.5,
        2.5
      );
      ctx.fill();

      if (v.kind === 'cargo') {
        // Integrated box truck body
        ctx.fillStyle = v.trailerColor;
        ctx.beginPath();
        ctx.roundRect(-16, -5.2, 17, 10.4, 2);
        ctx.fill();

        ctx.fillStyle = v.accentColor;
        ctx.fillRect(-15, -1.4, 15, 2.8);

        ctx.fillStyle = '#FB7185';
        ctx.shadowColor = '#EF4444';
        ctx.shadowBlur = 6;
        ctx.fillRect(-17, -4.2, 1.6, 2.2);
        ctx.fillRect(-17, 2, 1.6, 2.2);
        ctx.shadowBlur = 0;
      }

      // Tractor Cab
      ctx.fillStyle = v.cabColor;
      ctx.beginPath();
      ctx.roundRect(-4, -5.2, 13, 10.4, 2.5);
      ctx.fill();

      // Windshield visor
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(4.2, -3.8, 3, 7.6, 1);
      ctx.fill();

      // Glowing twin headlights
      ctx.fillStyle = '#FEF9C3';
      ctx.shadowColor = '#FDE047';
      ctx.shadowBlur = 8;
      ctx.fillRect(8.4, -4.3, 1.6, 2.2);
      ctx.fillRect(8.4, 2.1, 1.6, 2.2);
      ctx.shadowBlur = 0;

      ctx.restore();
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!reducedMotion) {
        elapsedSec += dt;
      }

      const isLight = themeRef.current === 'light';

      // 1. Deep Architectural Atmospheric Canvas
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.25,
        width * 0.05,
        width * 0.5,
        height * 0.55,
        Math.max(width, height) * 0.85
      );
      if (isLight) {
        bgGrad.addColorStop(0, '#172E52');
        bgGrad.addColorStop(0.55, '#0C1A33');
        bgGrad.addColorStop(1, '#050C1A');
      } else {
        bgGrad.addColorStop(0, '#0F223F');
        bgGrad.addColorStop(0.55, '#071225');
        bgGrad.addColorStop(1, '#030814');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Subtle Moving Blueprint Coordinate Grid
      const gridStep = 64;
      const driftX = reducedMotion ? 0 : (elapsedSec * 9) % gridStep;
      const driftY = reducedMotion ? 0 : (elapsedSec * 5) % gridStep;
      ctx.strokeStyle = isLight
        ? 'rgba(148, 163, 184, 0.08)'
        : 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = -gridStep + driftX; x < width + gridStep; x += gridStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = -gridStep + driftY; y < height + gridStep; y += gridStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // 3. Soft Atmospheric Glow Pools at Hub Quadrants
      const glowOffset = reducedMotion ? 0 : Math.sin(elapsedSec * 0.35) * 18;
      const leftGlow = ctx.createRadialGradient(
        width * 0.16 + glowOffset,
        height * 0.72,
        0,
        width * 0.16 + glowOffset,
        height * 0.72,
        width * 0.32
      );
      leftGlow.addColorStop(0, 'rgba(37, 99, 235, 0.18)');
      leftGlow.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = leftGlow;
      ctx.fillRect(0, 0, width, height);

      const rightGlow = ctx.createRadialGradient(
        width * 0.84 - glowOffset,
        height * 0.28,
        0,
        width * 0.84 - glowOffset,
        height * 0.28,
        width * 0.3
      );
      rightGlow.addColorStop(0, 'rgba(14, 165, 233, 0.15)');
      rightGlow.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = rightGlow;
      ctx.fillRect(0, 0, width, height);

      // 4. Highway Corridors (Roadway Surface + Shoulder Lines + Animated Lane Dashes)
      for (const corridor of corridors) {
        const { p0, p1, p2, p3 } = corridor.curve;

        // Outer subtle glow border
        ctx.save();
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
        ctx.strokeStyle = corridor.isPrimary
          ? 'rgba(56, 189, 248, 0.16)'
          : 'rgba(148, 163, 184, 0.1)';
        ctx.lineWidth = corridor.width + 6;
        ctx.stroke();

        // Asphalt surface
        ctx.strokeStyle = corridor.isPrimary
          ? 'rgba(15, 23, 42, 0.84)'
          : 'rgba(15, 23, 42, 0.68)';
        ctx.lineWidth = corridor.width;
        ctx.stroke();

        // Animated flowing center lane divider
        ctx.strokeStyle = corridor.isPrimary
          ? 'rgba(251, 191, 36, 0.34)'
          : 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([18, 22]);
        ctx.lineDashOffset = reducedMotion ? 0 : -elapsedSec * 28;
        ctx.stroke();

        // Crisp glowing logistics route pulse along roadway shoulder
        ctx.strokeStyle = corridor.isPrimary
          ? 'rgba(56, 189, 248, 0.45)'
          : 'rgba(96, 165, 250, 0.32)';
        ctx.lineWidth = 2;
        ctx.setLineDash([70, 260]);
        ctx.lineDashOffset = reducedMotion ? 0 : -elapsedSec * 95;
        ctx.stroke();
        ctx.restore();
      }

      // 5. Animated Hub Waypoint Radar Rings (left & right flanks)
      for (const hub of HUB_NODES) {
        const hx = hub.xFrac * width;
        const hy = hub.yFrac * height;
        const cycle = reducedMotion ? 0.35 : ((elapsedSec * 0.42 + hub.phase) % 1);
        const pulseRadius = hub.radius + cycle * 36;
        const pulseAlpha = (1 - cycle) * 0.42;

        ctx.save();
        ctx.beginPath();
        ctx.arc(hx, hy, pulseRadius, 0, Math.PI * 2);
        ctx.strokeStyle = hub.color;
        ctx.globalAlpha = pulseAlpha;
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.globalAlpha = 0.7;
        ctx.fillStyle = '#0B1324';
        ctx.beginPath();
        ctx.arc(hx, hy, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = hub.color;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = hub.color;
        ctx.beginPath();
        ctx.arc(hx, hy, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 6. Update & Draw Live Articulated Heavy Fleet Trucks
      for (const v of vehicles) {
        if (!reducedMotion) {
          v.progress += v.speed * v.direction * dt;
          if (v.progress > 1.04) v.progress = -0.04;
          if (v.progress < -0.04) v.progress = 1.04;
        }
        drawTruck(v);
      }

      // 7. Subtle Drifting Atmospheric Motes
      ctx.save();
      for (const p of particles) {
        if (!reducedMotion) {
          p.x = (p.x + p.vx * dt + 1) % 1;
          p.y = (p.y + p.vy * dt + 1) % 1;
        }
        ctx.fillStyle = `rgba(186, 230, 253, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x * width, p.y * height, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateSize);
      mq?.removeEventListener('change', handleMotionChange);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 select-none overflow-hidden bg-[#040914] ${className}`}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(2,6,23,0.18)_0%,rgba(2,6,23,0.52)_100%)]" />
    </div>
  );
};

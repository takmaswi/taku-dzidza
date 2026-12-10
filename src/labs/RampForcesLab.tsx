import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copy } from "../copy/en";
import { RangeControl } from "./LabControl";
import { LabShell, type LabChallengeItem } from "./LabShell";
import { rampKinematics, withinTolerance } from "./mathModel";
import type { RampPreset } from "./types";

const TRACK_M = 4.0;
const MAX_T = 3.0;

export default function RampForcesLab({ preset }: { preset?: RampPreset }) {
  const t = copy.labs.items["ramp-forces"];
  const [angleDeg, setAngleDeg] = useState(preset?.angleDeg ?? 25);
  const [massKg, setMassKg] = useState(preset?.massKg ?? 2);
  const [mu, setMu] = useState(preset?.mu ?? 0.3);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [hasInteracted, setHasInteracted] = useState(false);

  const ramp = useMemo(() => rampKinematics(angleDeg, massKg, mu), [angleDeg, massKg, mu]);
  const rafRef = useRef<number | null>(null);

  const stopAnim = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setRunning(false);
  }, []);

  const reset = useCallback(() => {
    stopAnim();
    setElapsed(0);
    setAngleDeg(preset?.angleDeg ?? 25);
    setMassKg(preset?.massKg ?? 2);
    setMu(preset?.mu ?? 0.3);
    setHasInteracted(false);
  }, [stopAnim, preset]);

  useEffect(() => {
    if (!running) return;
    if (!ramp.moving) {
      setRunning(false);
      return;
    }
    const reduced = document.documentElement.dataset.motion === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setElapsed(Math.min(MAX_T, Math.sqrt((2 * TRACK_M) / ramp.accelMs2)));
      setRunning(false);
      return;
    }
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setElapsed((prev) => {
        const next = prev + dt;
        const dist = 0.5 * ramp.accelMs2 * next * next;
        if (dist >= TRACK_M || next >= MAX_T) {
          setRunning(false);
          return Math.min(MAX_T, Math.sqrt((2 * TRACK_M) / ramp.accelMs2));
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [running, ramp.moving, ramp.accelMs2]);

  const distanceM = Math.min(TRACK_M, 0.5 * ramp.accelMs2 * elapsed * elapsed);
  const speedMs = ramp.accelMs2 * elapsed;

  const telemetry = [
    { label: t.telemetry.parallel, value: `${ramp.parallelN.toFixed(1)} N` },
    { label: t.telemetry.friction, value: `${ramp.frictionN.toFixed(1)} N` },
    { label: t.telemetry.netForce, value: `${ramp.netForceN.toFixed(1)} N` },
    {
      label: t.telemetry.accel,
      value: ramp.moving ? `${ramp.accelMs2.toFixed(2)} m/s\u00B2` : t.telemetry.held,
    },
    { label: t.telemetry.speed, value: `${speedMs.toFixed(2)} m/s` },
  ];

  const challenges: LabChallengeItem[] = useMemo(
    () => [
      {
        ...t.challenges[0],
        kind: "state",
        check: () => Math.abs(mu - 0.3) < 0.02 && Math.abs(massKg - 2) < 0.1 && ramp.moving,
      },
      {
        ...t.challenges[1],
        kind: "number",
        unit: "m/s\u00B2",
        check: (ans) => withinTolerance(ans, 4.48, 0.15),
      },
      {
        ...t.challenges[2],
        kind: "choice",
        check: (ans) => ans === "same",
      },
    ],
    [t.challenges, mu, massKg, ramp.moving],
  );

  const baseRightX = 605;
  const baseY = 268;
  const rampLenPx = 355;
  const rad = (angleDeg * Math.PI) / 180;
  const topX = baseRightX - rampLenPx * Math.cos(rad);
  const topY = baseY - rampLenPx * Math.sin(rad);

  const frac = 0.14 + (distanceM / TRACK_M) * 0.72;
  const bx = topX + (baseRightX - topX) * frac;
  const by = topY + (baseY - topY) * frac;
  const rotDeg = angleDeg;

  const vScale = Math.min(3.3, 90 / Math.max(ramp.weightN, 10));
  const lenPar = ramp.parallelN * vScale;
  const lenFric = ramp.frictionN * vScale;
  const lenNorm = ramp.normalN * vScale;
  const lenWeight = ramp.weightN * vScale;

  const plotPoints = Array.from({ length: 16 }, (_, i) => {
    const ti = (i / 15) * MAX_T;
    const vi = Math.min(18, ramp.accelMs2 * ti);
    const px = 38 + (ti / MAX_T) * 134;
    const py = 92 - (vi / 18) * 60;
    return `${px.toFixed(1)},${py.toFixed(1)}`;
  }).join(" ");

  const stage = (
    <svg viewBox="0 0 680 320" className="lab-svg" role="img" aria-label={t.title}>
      <rect x={0} y={0} width={680} height={320} fill="transparent" rx={12} />

      <line x1={60} y1={baseY} x2={625} y2={baseY} stroke="var(--line-strong)" strokeWidth={1.6} />

      <polygon
        points={`${topX.toFixed(1)},${topY.toFixed(1)} ${baseRightX},${baseY} ${topX.toFixed(1)},${baseY}`}
        fill="var(--honey)"
        fillOpacity={0.18}
        stroke="var(--text)"
        strokeWidth={1.8}
      />

      <text x={baseRightX - 58} y={baseY - 10} fontSize={12} className="mono" fill="var(--text)">
        {angleDeg}°
      </text>

      <g transform={`translate(${bx.toFixed(1)}, ${by.toFixed(1)}) rotate(${rotDeg})`}>
        <rect x={-22} y={-32} width={44} height={32} rx={5} fill="var(--honey)" stroke="var(--ink)" strokeWidth={1.8} />
        <text x={0} y={-12} fontSize={11} fontWeight="600" textAnchor="middle" className="mono" fill="var(--ink)">
          {massKg} kg
        </text>

        <line x1={0} y1={-16} x2={0} y2={-16 - lenNorm} stroke="var(--ok)" strokeWidth={2.5} />
        <circle cx={0} cy={-16 - lenNorm} r={3} fill="var(--ok)" />
        <text x={8} y={-18 - lenNorm} fontSize={10.5} className="mono" fill="var(--ok)">
          N
        </text>

        {lenPar > 4 && (
          <>
            <line x1={0} y1={-16} x2={lenPar} y2={-16} stroke="var(--chart-1)" strokeWidth={2.5} />
            <circle cx={lenPar} cy={-16} r={3} fill="var(--chart-1)" />
            <text x={lenPar + 6} y={-12} fontSize={10.5} className="mono" fill="var(--chart-1)">
              W||
            </text>
          </>
        )}

        {lenFric > 4 && (
          <>
            <line x1={0} y1={-16} x2={-lenFric} y2={-16} stroke="var(--danger)" strokeWidth={2.5} />
            <circle cx={-lenFric} cy={-16} r={3} fill="var(--danger)" />
            <text x={-lenFric - 6} y={-24} fontSize={10.5} textAnchor="end" className="mono" fill="var(--danger)">
              f
            </text>
          </>
        )}
      </g>

      <line
        x1={bx + 16 * Math.sin(rad)}
        y1={by - 16 * Math.cos(rad)}
        x2={bx + 16 * Math.sin(rad)}
        y2={by - 16 * Math.cos(rad) + lenWeight}
        stroke="var(--text-soft)"
        strokeDasharray="4 3"
        strokeWidth={2}
      />
      <text x={bx + 16 * Math.sin(rad) + 6} y={by - 16 * Math.cos(rad) + lenWeight - 2} fontSize={10.5} className="mono" fill="var(--text-soft)">
        mg
      </text>

      <g transform="translate(18, 16)">
        <rect x={0} y={0} width={186} height={110} rx={10} fill="var(--sunken)" stroke="var(--line)" />
        <text x={12} y={19} fontSize={11} fontWeight="600" fill="var(--text)">
          Speed vs time (m/s)
        </text>
        <line x1={38} y1={30} x2={38} y2={92} stroke="var(--line-strong)" strokeWidth={1.2} />
        <line x1={38} y1={92} x2={172} y2={92} stroke="var(--line-strong)" strokeWidth={1.2} />
        <polyline points={plotPoints} fill="none" stroke="var(--chart-1)" strokeWidth={2.2} />
        <circle
          cx={38 + (elapsed / MAX_T) * 134}
          cy={92 - (Math.min(18, speedMs) / 18) * 60}
          r={4}
          fill="var(--danger)"
        />
        <text x={172} y={104} fontSize={9.5} textAnchor="end" className="mono" fill="var(--text-soft)">
          3.0 s
        </text>
      </g>
    </svg>
  );

  const controls = (
    <>
      <div className="lab-seg" role="group" aria-label={t.controls.surfaces}>
        {[
          { label: t.controls.ice, val: 0.05 },
          { label: t.controls.wood, val: 0.3 },
          { label: t.controls.rubber, val: 0.65 },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            aria-pressed={Math.abs(mu - item.val) < 0.01}
            onClick={() => {
              stopAnim();
              setElapsed(0);
              setMu(item.val);
              setHasInteracted(true);
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <RangeControl
        label={t.controls.angle}
        value={angleDeg}
        min={5}
        max={55}
        step={1}
        displayValue={`${angleDeg}\u00B0`}
        onChange={(v) => {
          stopAnim();
          setElapsed(0);
          setAngleDeg(v);
          setHasInteracted(true);
        }}
      />
      <RangeControl
        label={t.controls.mass}
        value={massKg}
        min={1}
        max={8}
        step={0.5}
        displayValue={`${massKg.toFixed(1)} kg`}
        onChange={(v) => {
          stopAnim();
          setElapsed(0);
          setMassKg(v);
          setHasInteracted(true);
        }}
      />
      <RangeControl
        label={t.controls.friction}
        value={mu}
        min={0}
        max={0.8}
        step={0.05}
        displayValue={mu.toFixed(2)}
        onChange={(v) => {
          stopAnim();
          setElapsed(0);
          setMu(v);
          setHasInteracted(true);
        }}
      />

      <div className="actions">
        <button
          type="button"
          className="pill small"
          disabled={!ramp.moving}
          onClick={() => {
            if (distanceM >= TRACK_M - 0.05) setElapsed(0);
            setHasInteracted(true);
            setRunning((r) => !r);
          }}
        >
          {running ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
          {running ? t.controls.pause : t.controls.release}
        </button>
      </div>
    </>
  );

  return (
    <LabShell
      slug="ramp-forces"
      title={t.title}
      guide={t.guide.about}
      tryAction={t.guide.tryAction}
      hasInteracted={hasInteracted}
      prediction={t.prediction}
      telemetry={telemetry}
      stage={stage}
      controls={controls}
      challenges={challenges}
      onReset={reset}
    />
  );
}

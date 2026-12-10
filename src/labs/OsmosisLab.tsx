import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copy } from "../copy/en";
import { RangeControl } from "./LabControl";
import { LabShell, type LabChallengeItem } from "./LabShell";
import { osmosisState, withinTolerance } from "./mathModel";
import type { OsmosisPreset } from "./types";

const INSIDE_CONC = 0.4;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  kind: "water" | "solute";
  side: "left" | "right";
}

function makeParticles(outsideConc: number): Particle[] {
  const list: Particle[] = [];
  const leftSolutes = Math.round(outsideConc * 22);
  const rightSolutes = Math.round(INSIDE_CONC * 22);
  const leftWaters = Math.max(8, 28 - leftSolutes);
  const rightWaters = Math.max(8, 28 - rightSolutes);

  const seed = (i: number, max: number, min = 0) => min + (((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1) * (max - min);

  for (let i = 0; i < leftSolutes; i++) {
    list.push({
      x: seed(i + 1, 185, 34),
      y: seed(i + 101, 250, 54),
      vx: (seed(i + 201, 1) - 0.5) * 28,
      vy: (seed(i + 301, 1) - 0.5) * 28,
      kind: "solute",
      side: "left",
    });
  }
  for (let i = 0; i < rightSolutes; i++) {
    list.push({
      x: seed(i + 401, 386, 224),
      y: seed(i + 501, 250, 54),
      vx: (seed(i + 601, 1) - 0.5) * 28,
      vy: (seed(i + 701, 1) - 0.5) * 28,
      kind: "solute",
      side: "right",
    });
  }
  for (let i = 0; i < leftWaters; i++) {
    list.push({
      x: seed(i + 801, 192, 32),
      y: seed(i + 901, 254, 52),
      vx: (seed(i + 1001, 1) - 0.5) * 45,
      vy: (seed(i + 1101, 1) - 0.5) * 45,
      kind: "water",
      side: "left",
    });
  }
  for (let i = 0; i < rightWaters; i++) {
    list.push({
      x: seed(i + 1201, 388, 218),
      y: seed(i + 1301, 254, 52),
      vx: (seed(i + 1401, 1) - 0.5) * 45,
      vy: (seed(i + 1501, 1) - 0.5) * 45,
      kind: "water",
      side: "right",
    });
  }
  return list;
}

export default function OsmosisLab({ preset }: { preset?: OsmosisPreset }) {
  const t = copy.labs.items["osmosis-diffusion"];
  const [outsideConc, setOutsideConc] = useState(preset?.outsideConc ?? 0.15);
  const [tempC, setTempC] = useState(preset?.tempC ?? 25);
  const [playing, setPlaying] = useState(true);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [particles, setParticles] = useState<Particle[]>(() => makeParticles(preset?.outsideConc ?? 0.15));

  const state = useMemo(() => osmosisState(outsideConc, INSIDE_CONC, tempC), [outsideConc, tempC]);
  const rafRef = useRef<number | null>(null);

  const reset = useCallback(() => {
    setOutsideConc(preset?.outsideConc ?? 0.15);
    setTempC(preset?.tempC ?? 25);
    setPlaying(true);
    setHasInteracted(false);
  }, [preset]);

  useEffect(() => {
    setParticles(makeParticles(outsideConc));
  }, [outsideConc]);

  useEffect(() => {
    const reduced =
      document.documentElement.dataset.motion === "off" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!playing || reduced) return;

    const speedScale = 0.5 + tempC / 35;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000) * speedScale;
      last = now;
      setParticles((prev) =>
        prev.map((p) => {
          let nx = p.x + p.vx * dt;
          let ny = p.y + p.vy * dt;
          let nvx = p.vx;
          let nvy = p.vy;

          if (ny < 50 || ny > 256) {
            nvy = -nvy;
            ny = Math.max(50, Math.min(256, ny));
          }

          if (p.kind === "solute") {
            const minX = p.side === "left" ? 32 : 222;
            const maxX = p.side === "left" ? 192 : 388;
            if (nx < minX || nx > maxX) {
              nvx = -nvx;
              nx = Math.max(minX, Math.min(maxX, nx));
            }
          } else {
            if (nx < 30 || nx > 390) {
              nvx = -nvx;
              nx = Math.max(30, Math.min(390, nx));
            }
            if (Math.abs(nx - 207) < 12) {
              if (state.netDirection === "into_cell" && nvx < 0) nvx = Math.abs(nvx);
              if (state.netDirection === "out_of_cell" && nvx > 0) nvx = -Math.abs(nvx);
            }
          }
          return { ...p, x: nx, y: ny, vx: nvx, vy: nvy };
        }),
      );
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, tempC, state.netDirection]);

  const tonicityText =
    state.tonicity === "hypotonic"
      ? t.telemetry.hypotonic
      : state.tonicity === "isotonic"
        ? t.telemetry.isotonic
        : t.telemetry.hypertonic;

  const flowText =
    state.netDirection === "into_cell"
      ? t.telemetry.intoCell
      : state.netDirection === "balanced"
        ? t.telemetry.balanced
        : t.telemetry.outOfCell;

  const cellText =
    state.cellState === "turgid"
      ? t.telemetry.turgid
      : state.cellState === "flaccid"
        ? t.telemetry.flaccid
        : t.telemetry.plasmolysed;

  const telemetry = [
    { label: t.telemetry.tonicity, value: tonicityText },
    { label: t.telemetry.netFlow, value: flowText },
    { label: t.telemetry.cellState, value: cellText },
    { label: t.telemetry.rate, value: `${Math.round(state.rate * 100)}%` },
  ];

  const challenges: LabChallengeItem[] = useMemo(
    () => [
      {
        ...t.challenges[0],
        kind: "state",
        check: () => state.cellState === "turgid" && state.netDirection === "into_cell",
      },
      {
        ...t.challenges[1],
        kind: "choice",
        check: (ans) => ans === "plasmolysed",
      },
      {
        ...t.challenges[2],
        kind: "number",
        unit: "M",
        check: (ans) => withinTolerance(ans, 0.4, 0.02),
      },
    ],
    [t.challenges, state.cellState, state.netDirection],
  );

  const membraneInset = state.cellState === "turgid" ? 6 : state.cellState === "flaccid" ? 16 : 30;
  const vacuoleScale = state.cellState === "turgid" ? 1 : state.cellState === "flaccid" ? 0.72 : 0.44;

  const stage = (
    <svg viewBox="0 0 680 320" className="lab-svg" role="img" aria-label={t.title}>
      <rect x={0} y={0} width={680} height={320} fill="transparent" rx={12} />

      <text x={112} y={28} fontSize={12} fontWeight="600" textAnchor="middle" fill="var(--text)">
        Outside ({outsideConc.toFixed(2)} M)
      </text>
      <text x={305} y={28} fontSize={12} fontWeight="600" textAnchor="middle" fill="var(--text)">
        Cell sap ({INSIDE_CONC.toFixed(2)} M)
      </text>

      <rect x={22} y={40} width={376} height={228} rx={10} fill="var(--sunken)" stroke="var(--text)" strokeWidth={1.6} />

      {[52, 82, 112, 142, 172, 202, 232].map((y) => (
        <rect key={y} x={205} y={y} width={5} height={18} rx={2} fill="var(--text-soft)" />
      ))}

      {particles.map((p, i) =>
        p.kind === "water" ? (
          <circle key={i} cx={p.x} cy={p.y} r={3.5} fill="var(--ok)" fillOpacity={0.9} />
        ) : (
          <circle key={i} cx={p.x} cy={p.y} r={6.8} fill="var(--honey)" stroke="var(--ink)" strokeWidth={1.1} />
        ),
      )}

      {state.netDirection !== "balanced" && (
        <g>
          <line
            x1={state.netDirection === "into_cell" ? 170 : 244}
            y1={286}
            x2={state.netDirection === "into_cell" ? 244 : 170}
            y2={286}
            stroke="var(--ok)"
            strokeWidth={3}
          />
          <polygon
            points={
              state.netDirection === "into_cell"
                ? "252,286 240,280 240,292"
                : "162,286 174,280 174,292"
            }
            fill="var(--ok)"
          />
          <text x={207} y={306} fontSize={11} textAnchor="middle" fill="var(--ok)" fontWeight="600">
            Net water flow
          </text>
        </g>
      )}

      <g transform="translate(26, 282)">
        <circle cx={6} cy={4} r={3.5} fill="var(--ok)" />
        <text x={15} y={8} fontSize={10.5} fill="var(--text-soft)">Water</text>
        <circle cx={68} cy={4} r={5.5} fill="var(--honey)" stroke="var(--ink)" strokeWidth={1} />
        <text x={78} y={8} fontSize={10.5} fill="var(--text-soft)">Solute</text>
      </g>

      <g transform="translate(425, 40)">
        <text x={115} y={-12} fontSize={12} fontWeight="600" textAnchor="middle" fill="var(--text)">
          Plant cell: {cellText}
        </text>
        <rect x={15} y={10} width={200} height={190} rx={20} fill="var(--sunken)" stroke="var(--text)" strokeWidth={4} />
        <rect
          x={15 + membraneInset}
          y={10 + membraneInset}
          width={200 - membraneInset * 2}
          height={190 - membraneInset * 2}
          rx={Math.max(12, 24 - membraneInset * 0.3)}
          fill="var(--honey)"
          fillOpacity={0.28}
          stroke="var(--chart-1)"
          strokeWidth={2}
        />
        <ellipse
          cx={115}
          cy={105}
          rx={62 * vacuoleScale}
          ry={54 * vacuoleScale}
          fill="var(--ok)"
          fillOpacity={0.32}
          stroke="var(--ok)"
          strokeWidth={1.8}
        />
        <text x={115} y={109} fontSize={11} textAnchor="middle" fill="var(--text)">
          Vacuole
        </text>
        <text x={115} y={222} fontSize={11} textAnchor="middle" fill="var(--text-soft)">
          Cell wall stays rigid
        </text>
      </g>
    </svg>
  );

  const controls = (
    <>
      <div className="lab-equation-box">{t.controls.insideConc}</div>

      <RangeControl
        label={t.controls.outsideConc}
        value={outsideConc}
        min={0}
        max={1.0}
        step={0.05}
        displayValue={`${outsideConc.toFixed(2)} M`}
        onChange={(v) => {
          setOutsideConc(v);
          setHasInteracted(true);
        }}
      />
      <RangeControl
        label={t.controls.temperature}
        value={tempC}
        min={5}
        max={45}
        step={5}
        displayValue={`${tempC} \u00B0C`}
        onChange={(v) => {
          setTempC(v);
          setHasInteracted(true);
        }}
      />

      <div className="actions">
        <button type="button" className="pill ghost small" onClick={() => setPlaying((p) => !p)}>
          {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
          {playing ? t.controls.pause : t.controls.play}
        </button>
      </div>
    </>
  );

  return (
    <LabShell
      slug="osmosis-diffusion"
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

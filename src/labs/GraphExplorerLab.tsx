import "mafs/core.css";
import { Coordinates, Line, Mafs, MovablePoint, Plot, Point, Text } from "mafs";
import { useCallback, useMemo, useState } from "react";
import { MathText } from "../components/MathText";
import { copy } from "../copy/en";
import { RangeControl, useMafsHeight } from "./LabControl";
import { LabShell, type LabChallengeItem } from "./LabShell";
import { evalLinear, evalQuadratic, quadraticRoots, quadraticVertex, withinTolerance } from "./mathModel";
import type { GraphPreset } from "./types";

function fmt(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return Object.is(rounded, -0) ? "0" : rounded.toFixed(Math.abs(rounded % 1) < 0.005 ? 0 : 2);
}

function fmtSigned(n: number): string {
  const s = fmt(Math.abs(n));
  return n < 0 ? `\u2212${s}` : s;
}

function buildEquationTex(mode: "linear" | "quadratic", m: number, a: number, b: number, c: number): string {
  if (mode === "linear") {
    const cTerm = c === 0 ? "" : c > 0 ? ` + ${fmt(c)}` : ` - ${fmt(Math.abs(c))}`;
    return `$y = ${fmt(m)}x${cTerm}$`;
  }
  const bTerm = b === 0 ? "" : b > 0 ? ` + ${fmt(b)}x` : ` - ${fmt(Math.abs(b))}x`;
  const cTerm = c === 0 ? "" : c > 0 ? ` + ${fmt(c)}` : ` - ${fmt(Math.abs(c))}`;
  return `$y = ${fmt(a)}x^2${bTerm}${cTerm}$`;
}

export default function GraphExplorerLab({ preset }: { preset?: GraphPreset }) {
  const t = copy.labs.items["graph-explorer"];
  const [mode, setMode] = useState<"linear" | "quadratic">(preset?.mode ?? "linear");
  const [m, setM] = useState(preset?.m ?? 1);
  const [a, setA] = useState(preset?.a ?? 1);
  const [b, setB] = useState(preset?.b ?? 0);
  const [c, setC] = useState(preset?.c ?? -1);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [activeChallengeId, setActiveChallengeId] = useState<string | null>(null);

  const reset = useCallback(() => {
    setMode(preset?.mode ?? "linear");
    setM(preset?.m ?? 1);
    setA(preset?.a ?? 1);
    setB(preset?.b ?? 0);
    setC(preset?.c ?? -1);
    setHasInteracted(false);
  }, [preset]);

  const roots = useMemo(() => {
    if (mode === "linear") {
      if (Math.abs(m) < 1e-6) return { kind: "none" as const, roots: [] };
      return { kind: "one" as const, roots: [-c / m] };
    }
    return quadraticRoots(a, b, c);
  }, [mode, m, a, b, c]);

  const vertex = useMemo(() => quadraticVertex(a, b, c), [a, b, c]);
  const equationTex = useMemo(() => buildEquationTex(mode, m, a, b, c), [mode, m, a, b, c]);

  const rootText =
    roots.kind === "none"
      ? t.telemetry.none
      : roots.roots.map((r) => `(${fmtSigned(r)}, 0)`).join(", ");

  const telemetry = [
    {
      label: t.telemetry.equation,
      value:
        mode === "linear"
          ? `y = ${fmtSigned(m)}x ${c >= 0 ? "+" : "\u2212"} ${fmt(Math.abs(c))}`
          : `y = ${fmtSigned(a)}x\u00B2 ${b >= 0 ? "+" : "\u2212"} ${fmt(Math.abs(b))}x ${c >= 0 ? "+" : "\u2212"} ${fmt(Math.abs(c))}`,
    },
    { label: t.telemetry.yIntercept, value: `(0, ${fmtSigned(c)})` },
    { label: t.telemetry.roots, value: rootText },
    mode === "linear"
      ? { label: t.telemetry.gradient, value: fmtSigned(m) }
      : { label: t.telemetry.vertex, value: `(${fmtSigned(vertex.x)}, ${fmtSigned(vertex.y)})` },
  ];

  const challenges: LabChallengeItem[] = useMemo(
    () => [
      {
        ...t.challenges[0],
        kind: "state",
        check: () => mode === "linear" && Math.abs(m - 2) < 0.05 && Math.abs(c - -1) < 0.05,
      },
      {
        ...t.challenges[1],
        kind: "state",
        check: () =>
          mode === "quadratic" &&
          Math.abs(a - 1) < 0.05 &&
          Math.abs(b - -4) < 0.05 &&
          Math.abs(c - 3) < 0.05,
      },
      {
        ...t.challenges[2],
        kind: "number",
        unit: "x =",
        check: (ans) => withinTolerance(ans, 2, 0.05),
      },
    ],
    [t.challenges, mode, m, a, b, c],
  );

  const stageHeight = useMafsHeight();

  const stage = (
    <div className="lab-mafs">
      <Mafs viewBox={{ x: [-6, 6], y: [-5, 5] }} preserveAspectRatio={false} height={stageHeight}>
        <Coordinates.Cartesian />

        {activeChallengeId === "ge1" && (
          <Plot.OfX y={(x) => evalLinear(2, -1, x)} color="var(--text-soft)" style="dashed" weight={2} opacity={0.65} />
        )}
        {activeChallengeId === "ge2" && (
          <Plot.OfX y={(x) => evalQuadratic(1, -4, 3, x)} color="var(--text-soft)" style="dashed" weight={2} opacity={0.65} />
        )}

        {mode === "linear" ? (
          <Plot.OfX y={(x) => evalLinear(m, c, x)} color="var(--chart-1)" weight={3} />
        ) : (
          <Plot.OfX y={(x) => evalQuadratic(a, b, c, x)} color="var(--chart-1)" weight={3} />
        )}

        {roots.roots.map((rx, i) => (
          <Point key={i} x={rx} y={0} color="var(--ok)" />
        ))}

        {mode === "linear" && Math.abs(m) > 0.05 && (
          <>
            <Line.Segment point1={[0, c]} point2={[1, c]} color="var(--text-soft)" style="dashed" weight={1.5} />
            <Line.Segment point1={[1, c]} point2={[1, c + m]} color="var(--text-soft)" style="dashed" weight={1.5} />
          </>
        )}

        <MovablePoint
          point={[0, c]}
          color="var(--danger)"
          constrain={([, y]) => [0, Math.max(-5, Math.min(5, Math.round(y * 2) / 2))]}
          onMove={([, y]) => {
            setC(Math.round(y * 2) / 2);
            setHasInteracted(true);
          }}
        />

        {!hasInteracted && (
          <Text x={-0.65} y={c - 0.55} size={12}>
            {copy.labs.dragCue}
          </Text>
        )}

        {mode === "linear" ? (
          <MovablePoint
            point={[1, Math.max(-5, Math.min(5, c + m))]}
            color="var(--chart-2)"
            constrain={([, y]) => [1, Math.max(-5, Math.min(5, Math.round(y * 2) / 2))]}
            onMove={([, y]) => {
              setM(Math.max(-4, Math.min(4, Math.round((y - c) * 2) / 2)));
              setHasInteracted(true);
            }}
          />
        ) : (
          <Point x={vertex.x} y={vertex.y} color="var(--chart-5)" />
        )}
      </Mafs>
    </div>
  );

  const controls = (
    <>
      <div className="lab-seg" role="group" aria-label="Graph type">
        <button
          type="button"
          aria-pressed={mode === "linear"}
          onClick={() => setMode("linear")}
        >
          {t.modes.linear}
        </button>
        <button
          type="button"
          aria-pressed={mode === "quadratic"}
          onClick={() => setMode("quadratic")}
        >
          {t.modes.quadratic}
        </button>
      </div>

      <div className="lab-equation-box">
        <MathText text={equationTex} />
      </div>

      {mode === "linear" ? (
        <>
          <RangeControl
            label={t.controls.m}
            value={m}
            min={-4}
            max={4}
            step={0.5}
            displayValue={fmtSigned(m)}
            onChange={(v) => {
              setM(v);
              setHasInteracted(true);
            }}
          />
          <RangeControl
            label={t.controls.c}
            value={c}
            min={-5}
            max={5}
            step={0.5}
            displayValue={fmtSigned(c)}
            onChange={(v) => {
              setC(v);
              setHasInteracted(true);
            }}
          />
        </>
      ) : (
        <>
          <RangeControl
            label={t.controls.a}
            value={a}
            min={-3}
            max={3}
            step={0.5}
            displayValue={fmtSigned(a)}
            onChange={(v) => {
              setA(v);
              setHasInteracted(true);
            }}
          />
          <RangeControl
            label={t.controls.b}
            value={b}
            min={-6}
            max={6}
            step={0.5}
            displayValue={fmtSigned(b)}
            onChange={(v) => {
              setB(v);
              setHasInteracted(true);
            }}
          />
          <RangeControl
            label={t.controls.c}
            value={c}
            min={-5}
            max={5}
            step={0.5}
            displayValue={fmtSigned(c)}
            onChange={(v) => {
              setC(v);
              setHasInteracted(true);
            }}
          />
        </>
      )}
    </>
  );

  const activeGuide = t.guides[mode];

  return (
    <LabShell
      slug="graph-explorer"
      title={t.title}
      guide={activeGuide.about}
      tryAction={activeGuide.tryAction}
      hasInteracted={hasInteracted}
      prediction={t.prediction}
      telemetry={telemetry}
      stage={stage}
      controls={controls}
      challenges={challenges}
      onReset={reset}
      onChallengeChange={setActiveChallengeId}
    />
  );
}

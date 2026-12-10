import "mafs/core.css";
import { Circle, Coordinates, Line, Mafs, MovablePoint, Point, Polygon, Text } from "mafs";
import { useCallback, useMemo, useState } from "react";
import { copy } from "../copy/en";
import { useMafsHeight } from "./LabControl";
import { LabShell, type LabChallengeItem } from "./LabShell";
import { angleBetween, circleAngle, withinTolerance } from "./mathModel";
import type { CirclePreset } from "./types";

type TheoremMode = "centre" | "semicircle" | "segment" | "cyclic";

const R = 3.2;

function snapOnCircle(x: number, y: number, minDeg?: number, maxDeg?: number): [number, number] {
  let deg = circleAngle(0, 0, x, y);
  if (minDeg !== undefined && maxDeg !== undefined) {
    if (deg < minDeg || deg > maxDeg) {
      const distMin = Math.min(Math.abs(deg - minDeg), 360 - Math.abs(deg - minDeg));
      const distMax = Math.min(Math.abs(deg - maxDeg), 360 - Math.abs(deg - maxDeg));
      deg = distMin < distMax ? minDeg : maxDeg;
    }
  }
  const rad = (deg * Math.PI) / 180;
  return [R * Math.cos(rad), R * Math.sin(rad)];
}

function pointAt(deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  return [R * Math.cos(rad), R * Math.sin(rad)];
}

function labelOffset(p: readonly [number, number]): [number, number] {
  const mag = Math.hypot(p[0], p[1]) || 1;
  return [p[0] + (p[0] / mag) * 0.5, p[1] + (p[1] / mag) * 0.5];
}

/** Three polygon points forming a crisp 90 degree right angle square corner at vertex C. */
function rightAngleCorner(
  c: readonly [number, number],
  a: readonly [number, number],
  b: readonly [number, number],
  size = 0.42,
): { p1: [number, number]; p2: [number, number]; p3: [number, number] } {
  const uAx = (a[0] - c[0]) / (Math.hypot(a[0] - c[0], a[1] - c[1]) || 1);
  const uAy = (a[1] - c[1]) / (Math.hypot(a[0] - c[0], a[1] - c[1]) || 1);
  const uBx = (b[0] - c[0]) / (Math.hypot(b[0] - c[0], b[1] - c[1]) || 1);
  const uBy = (b[1] - c[1]) / (Math.hypot(b[0] - c[0], b[1] - c[1]) || 1);
  return {
    p1: [c[0] + uAx * size, c[1] + uAy * size],
    p2: [c[0] + (uAx + uBx) * size, c[1] + (uAy + uBy) * size],
    p3: [c[0] + uBx * size, c[1] + uBy * size],
  };
}

export default function CircleTheoremsLab({ preset }: { preset?: CirclePreset }) {
  const t = copy.labs.items["circle-theorems"];
  const [mode, setMode] = useState<TheoremMode>(preset?.mode ?? "centre");
  const [hasInteracted, setHasInteracted] = useState(false);

  const [pA, setPA] = useState<[number, number]>(() =>
    preset?.mode === "semicircle" ? [-R, 0] : pointAt(215),
  );
  const [pB, setPB] = useState<[number, number]>(() =>
    preset?.mode === "semicircle" ? [R, 0] : pointAt(325),
  );
  const [pC, setPC] = useState<[number, number]>(() => pointAt(74));
  const [pD, setPD] = useState<[number, number]>(() => pointAt(132));

  const switchMode = (next: TheoremMode) => {
    setMode(next);
    if (next === "semicircle") {
      setPA([-R, 0]);
      setPB([R, 0]);
      setPC(pointAt(65));
    } else if (next === "centre") {
      setPA(pointAt(215));
      setPB(pointAt(325));
      setPC(pointAt(74));
    } else if (next === "segment") {
      setPA(pointAt(215));
      setPB(pointAt(325));
      setPC(pointAt(55));
      setPD(pointAt(125));
    } else {
      setPA(pointAt(200));
      setPB(pointAt(310));
      setPC(pointAt(45));
      setPD(pointAt(135));
    }
  };

  const reset = useCallback(() => {
    switchMode(preset?.mode ?? "centre");
    setHasInteracted(false);
  }, [preset]);

  const angAtC = Math.round(angleBetween(pA, pC, pB));
  const angAtD = Math.round(angleBetween(pA, pD, pB));
  const rawCentre = angleBetween(pA, [0, 0], pB);
  const angCentre = angAtC > 90 ? Math.round(360 - rawCentre) : Math.round(rawCentre);

  const quadA = Math.round(angleBetween(pD, pA, pB));
  const quadC = Math.round(angleBetween(pB, pC, pD));

  const telemetry = useMemo(() => {
    if (mode === "centre") {
      return [
        { label: t.telemetry.centreAngle, value: `${angCentre}\u00B0` },
        { label: t.telemetry.circumferenceAngle, value: `${angAtC}\u00B0` },
        { label: t.telemetry.rule, value: t.rules.centre },
      ];
    }
    if (mode === "semicircle") {
      return [
        { label: t.telemetry.centreAngle, value: "180\u00B0" },
        { label: t.telemetry.circumferenceAngle, value: `${angAtC}\u00B0` },
        { label: t.telemetry.rule, value: t.rules.semicircle },
      ];
    }
    if (mode === "segment") {
      return [
        { label: "Angle C", value: `${angAtC}\u00B0` },
        { label: "Angle D", value: `${angAtD}\u00B0` },
        { label: t.telemetry.rule, value: t.rules.segment },
      ];
    }
    return [
      { label: t.telemetry.angleA, value: `${quadA}\u00B0` },
      { label: t.telemetry.angleC, value: `${quadC}\u00B0` },
      { label: t.telemetry.sumAC, value: `${quadA + quadC}\u00B0` },
      { label: t.telemetry.rule, value: t.rules.cyclic },
    ];
  }, [mode, angCentre, angAtC, angAtD, quadA, quadC, t]);

  const challenges: LabChallengeItem[] = useMemo(
    () => [
      {
        ...t.challenges[0],
        kind: "number",
        unit: "deg",
        check: (ans) => withinTolerance(ans, 76, 0.5),
      },
      {
        ...t.challenges[1],
        kind: "number",
        unit: "deg",
        check: (ans) => withinTolerance(ans, 68, 0.5),
      },
      {
        ...t.challenges[2],
        kind: "number",
        unit: "deg",
        check: (ans) => withinTolerance(ans, 90, 0.5),
      },
    ],
    [t.challenges],
  );

  const corner = useMemo(
    () => (mode === "semicircle" ? rightAngleCorner(pC, [-R, 0], [R, 0]) : null),
    [mode, pC],
  );

  const dragWrap = (setter: (p: [number, number]) => void) => (next: [number, number]) => {
    setter(next);
    setHasInteracted(true);
  };

  const stageHeight = useMafsHeight();

  const stage = (
    <div className="lab-mafs">
      <Mafs viewBox={{ x: [-4.5, 4.5], y: [-4.2, 4.2] }} preserveAspectRatio="contain" height={stageHeight}>
        <Coordinates.Cartesian xAxis={false} yAxis={false} subdivisions={false} />
        <Circle center={[0, 0]} radius={R} color="var(--text)" weight={2} fillOpacity={0.03} />
        <Point x={0} y={0} color="var(--text-soft)" />
        <Text x={0} y={0.34} size={13}>
          O
        </Text>

        {mode === "centre" && (
          <>
            <Line.Segment point1={pA} point2={[0, 0]} color="var(--danger)" weight={2.6} />
            <Line.Segment point1={pB} point2={[0, 0]} color="var(--danger)" weight={2.6} />
            <Line.Segment point1={pA} point2={pC} color="var(--chart-1)" weight={2.6} />
            <Line.Segment point1={pB} point2={pC} color="var(--chart-1)" weight={2.6} />
            <Line.Segment point1={pA} point2={pB} color="var(--line-strong)" style="dashed" weight={1.5} />
            <MovablePoint point={pA} color="var(--chart-1)" constrain={([x, y]) => snapOnCircle(x, y, 185, 260)} onMove={dragWrap(setPA)} />
            <MovablePoint point={pB} color="var(--chart-1)" constrain={([x, y]) => snapOnCircle(x, y, 280, 355)} onMove={dragWrap(setPB)} />
            <MovablePoint point={pC} color="var(--ok)" constrain={([x, y]) => snapOnCircle(x, y, 20, 160)} onMove={dragWrap(setPC)} />
          </>
        )}

        {mode === "semicircle" && (
          <>
            <Line.Segment point1={[-R, 0]} point2={[R, 0]} color="var(--text)" weight={2.6} />
            <Line.Segment point1={[-R, 0]} point2={pC} color="var(--chart-1)" weight={2.6} />
            <Line.Segment point1={[R, 0]} point2={pC} color="var(--chart-1)" weight={2.6} />
            {corner !== null && (
              <>
                <Line.Segment point1={corner.p1} point2={corner.p2} color="var(--ok)" weight={2} />
                <Line.Segment point1={corner.p2} point2={corner.p3} color="var(--ok)" weight={2} />
              </>
            )}
            <Point x={-R} y={0} color="var(--text)" />
            <Point x={R} y={0} color="var(--text)" />
            <MovablePoint point={pC} color="var(--ok)" constrain={([x, y]) => snapOnCircle(x, y, 15, 165)} onMove={dragWrap(setPC)} />
          </>
        )}

        {mode === "segment" && (
          <>
            <Line.Segment point1={pA} point2={pB} color="var(--text)" weight={2.4} />
            <Line.Segment point1={pA} point2={pC} color="var(--chart-1)" weight={2.4} />
            <Line.Segment point1={pB} point2={pC} color="var(--chart-1)" weight={2.4} />
            <Line.Segment point1={pA} point2={pD} color="var(--danger)" weight={2.4} />
            <Line.Segment point1={pB} point2={pD} color="var(--danger)" weight={2.4} />
            <MovablePoint point={pA} color="var(--text)" constrain={([x, y]) => snapOnCircle(x, y, 190, 255)} onMove={dragWrap(setPA)} />
            <MovablePoint point={pB} color="var(--text)" constrain={([x, y]) => snapOnCircle(x, y, 285, 350)} onMove={dragWrap(setPB)} />
            <MovablePoint point={pC} color="var(--chart-1)" constrain={([x, y]) => snapOnCircle(x, y, 15, 95)} onMove={dragWrap(setPC)} />
            <MovablePoint point={pD} color="var(--danger)" constrain={([x, y]) => snapOnCircle(x, y, 100, 170)} onMove={dragWrap(setPD)} />
            <Text x={labelOffset(pD)[0]} y={labelOffset(pD)[1]} size={13}>
              D ({angAtD}°)
            </Text>
          </>
        )}

        {mode === "cyclic" && (
          <>
            <Polygon points={[pA, pB, pC, pD]} color="var(--chart-1)" weight={2.4} fillOpacity={0.09} />
            <MovablePoint point={pA} color="var(--danger)" constrain={([x, y]) => snapOnCircle(x, y, 185, 255)} onMove={dragWrap(setPA)} />
            <MovablePoint point={pB} color="var(--text)" constrain={([x, y]) => snapOnCircle(x, y, 275, 345)} onMove={dragWrap(setPB)} />
            <MovablePoint point={pC} color="var(--ok)" constrain={([x, y]) => snapOnCircle(x, y, 10, 85)} onMove={dragWrap(setPC)} />
            <MovablePoint point={pD} color="var(--text)" constrain={([x, y]) => snapOnCircle(x, y, 100, 170)} onMove={dragWrap(setPD)} />
            <Text x={labelOffset(pD)[0]} y={labelOffset(pD)[1]} size={13}>
              D
            </Text>
          </>
        )}

        <Text x={labelOffset(mode === "semicircle" ? [-R, 0] : pA)[0]} y={labelOffset(mode === "semicircle" ? [-R, 0] : pA)[1]} size={13}>
          {mode === "cyclic" ? `A (${quadA}°)` : "A"}
        </Text>
        <Text x={labelOffset(mode === "semicircle" ? [R, 0] : pB)[0]} y={labelOffset(mode === "semicircle" ? [R, 0] : pB)[1]} size={13}>
          B
        </Text>
        <Text x={labelOffset(pC)[0]} y={labelOffset(pC)[1]} size={13}>
          {mode === "cyclic" ? `C (${quadC}°)` : `C (${angAtC}°)`}
        </Text>

        {!hasInteracted && (
          <Text x={pC[0] + 0.95} y={pC[1] - 0.15} size={12}>
            {`${copy.labs.dragCue} C`}
          </Text>
        )}
      </Mafs>
    </div>
  );

  const controls = (
    <div className="lab-seg" role="group" aria-label="Theorem">
      {(["centre", "semicircle", "segment", "cyclic"] as const).map((key) => (
        <button key={key} type="button" aria-pressed={mode === key} onClick={() => switchMode(key)}>
          {t.modes[key]}
        </button>
      ))}
    </div>
  );

  const activeGuide = t.guides[mode];

  return (
    <LabShell
      slug="circle-theorems"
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
    />
  );
}

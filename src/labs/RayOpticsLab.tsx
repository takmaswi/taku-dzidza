import { useCallback, useMemo, useRef, useState, type PointerEvent } from "react";
import { copy } from "../copy/en";
import { RangeControl } from "./LabControl";
import { LabShell, type LabChallengeItem } from "./LabShell";
import { snellRefraction, thinLens, withinTolerance } from "./mathModel";
import type { OpticsPreset } from "./types";

type OpticsMode = "convex" | "concave" | "block";

const VIEW_W = 680;
const VIEW_H = 340;
const CX = 340;
const CY = 175;
const PX_PER_CM = 9;

export default function RayOpticsLab({ preset }: { preset?: OpticsPreset }) {
  const t = copy.labs.items["ray-optics"];
  const [mode, setMode] = useState<OpticsMode>(preset?.mode ?? "convex");
  const [fAbs, setFAbs] = useState(preset?.focalLength ?? 10);
  const [uCm, setUCm] = useState(preset?.objectDistance ?? 18);
  const [hCm, setHCm] = useState(preset?.objectHeight ?? 6);

  const [incDeg, setIncDeg] = useState(preset?.incidentAngle ?? 32);
  const [nGlass, setNGlass] = useState(preset?.refractiveIndex ?? 1.5);
  const [hasInteracted, setHasInteracted] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState(false);

  const reset = useCallback(() => {
    setMode(preset?.mode ?? "convex");
    setFAbs(preset?.focalLength ?? 10);
    setUCm(preset?.objectDistance ?? 18);
    setHCm(preset?.objectHeight ?? 6);
    setIncDeg(preset?.incidentAngle ?? 32);
    setNGlass(preset?.refractiveIndex ?? 1.5);
    setHasInteracted(false);
  }, [preset]);

  const fSigned = mode === "concave" ? -fAbs : fAbs;
  const lens = useMemo(() => thinLens(uCm, fSigned, hCm), [uCm, fSigned, hCm]);
  const refr = useMemo(() => snellRefraction(incDeg, nGlass, 1.0), [incDeg, nGlass]);

  const handleBenchPointer = (e: PointerEvent<SVGElement>) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const xSvg = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    const ySvg = ((e.clientY - rect.top) / rect.height) * VIEW_H;
    setHasInteracted(true);
    if (mode === "block") {
      const dx = CX - xSvg;
      const dy = ySvg - CY;
      if (dy > 6) {
        const deg = Math.round((Math.atan2(Math.max(0, dx), dy) * 180) / Math.PI);
        setIncDeg(Math.max(5, Math.min(75, deg)));
      }
      return;
    }
    const nextU = Math.round((CX - xSvg) / PX_PER_CM);
    setUCm(Math.max(4, Math.min(30, nextU)));
  };

  const telemetry = useMemo(() => {
    if (mode === "block") {
      return [
        { label: t.controls.incidentAngle, value: `${incDeg}\u00B0` },
        {
          label: t.telemetry.refractionAngle,
          value: refr.tir ? t.telemetry.tir : `${refr.theta2Deg.toFixed(1)}\u00B0`,
        },
        {
          label: t.telemetry.criticalAngle,
          value: refr.criticalDeg !== null ? `${refr.criticalDeg.toFixed(1)}\u00B0` : "None",
        },
        { label: t.controls.refractiveIndex, value: nGlass.toFixed(2) },
      ];
    }
    if (lens.atFocus) {
      return [
        { label: t.controls.objectDistance, value: `${uCm} cm` },
        { label: t.telemetry.imageDistance, value: "Infinity" },
        { label: t.telemetry.magnification, value: "Undefined" },
        { label: t.telemetry.imageNature, value: t.telemetry.atFocus },
      ];
    }
    return [
      { label: t.controls.objectDistance, value: `${uCm} cm` },
      { label: t.telemetry.imageDistance, value: `${Math.abs(lens.imageDistance).toFixed(1)} cm` },
      { label: t.telemetry.magnification, value: `${Math.abs(lens.magnification).toFixed(2)}\u00D7` },
      {
        label: t.telemetry.imageNature,
        value: lens.real ? t.telemetry.realInverted : t.telemetry.virtualUpright,
      },
    ];
  }, [mode, incDeg, refr, nGlass, lens, uCm, t]);

  const challenges: LabChallengeItem[] = useMemo(
    () => [
      {
        ...t.challenges[0],
        kind: "number",
        unit: "cm",
        check: (ans) => withinTolerance(ans, 20, 0.5),
      },
      {
        ...t.challenges[1],
        kind: "choice",
        check: (ans) => ans === "virtual",
      },
      {
        ...t.challenges[2],
        kind: "number",
        unit: "deg",
        check: (ans) => withinTolerance(ans, 41.8, 0.6),
      },
    ],
    [t.challenges],
  );

  const objX = CX - uCm * PX_PER_CM;
  const objTopY = CY - hCm * PX_PER_CM;
  const fRightX = CX + fSigned * PX_PER_CM;

  const imgX = lens.atFocus ? CX + 340 : CX + lens.imageDistance * PX_PER_CM;
  const imgTopY = lens.atFocus ? CY : CY - lens.imageHeight * PX_PER_CM;

  const lineToX = (x1: number, y1: number, x2: number, y2: number, xEnd: number) => {
    if (Math.abs(x2 - x1) < 1e-4) return y1;
    return y1 + ((y2 - y1) / (x2 - x1)) * (xEnd - x1);
  };

  const incRad = (incDeg * Math.PI) / 180;
  const rayLen = 135;
  const srcX = CX - Math.sin(incRad) * rayLen;
  const srcY = CY + Math.cos(incRad) * rayLen;
  const refrRad = (refr.theta2Deg * Math.PI) / 180;
  const outX = refr.tir ? CX + Math.sin(incRad) * rayLen : CX + Math.sin(refrRad) * rayLen;
  const outY = refr.tir ? CY + Math.cos(incRad) * rayLen : CY - Math.cos(refrRad) * rayLen;

  const stage = (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="lab-svg"
      role="img"
      aria-label={t.title}
      onPointerMove={(e) => {
        if (dragging) handleBenchPointer(e);
      }}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
    >
      <rect x={0} y={0} width={VIEW_W} height={VIEW_H} fill="transparent" rx={12} />

      {mode === "block" ? (
        <>
          <rect x={24} y={CY} width={VIEW_W - 48} height={VIEW_H - CY - 24} fill="var(--honey)" fillOpacity={0.18} rx={8} />
          <line x1={24} y1={CY} x2={VIEW_W - 24} y2={CY} stroke="var(--line-strong)" strokeWidth={1.6} />
          <line x1={CX} y1={28} x2={CX} y2={VIEW_H - 28} stroke="var(--text-soft)" strokeDasharray="5 4" strokeWidth={1.2} />
          <text x={38} y={46} fontSize={12} fill="var(--text-soft)">Air (n = 1.00)</text>
          <text x={38} y={CY + 22} fontSize={12} fill="var(--text)">Glass (n = {nGlass.toFixed(2)})</text>

          <line x1={srcX} y1={srcY} x2={CX} y2={CY} stroke="var(--chart-1)" strokeWidth={2.8} />
          <line
            x1={CX}
            y1={CY}
            x2={outX}
            y2={outY}
            stroke={refr.tir ? "var(--danger)" : "var(--ok)"}
            strokeWidth={2.8}
          />
          <circle cx={CX} cy={CY} r={3.5} fill="var(--text)" />
          <text x={srcX - 18} y={srcY + 18} fontSize={11} className="mono" fill="var(--text)">
            {incDeg}°
          </text>
          <text x={outX - 16} y={refr.tir ? outY + 18 : outY - 8} fontSize={11} className="mono" fill={refr.tir ? "var(--danger)" : "var(--ok)"}>
            {refr.tir ? `TIR ${incDeg}°` : `${refr.theta2Deg.toFixed(1)}°`}
          </text>

          {!hasInteracted && (
            <text x={srcX + 16} y={srcY + 4} fontSize={11.5} fontWeight="600" fill="var(--chart-1)">
              {copy.labs.dragCue}
            </text>
          )}

          <g
            className="lab-handle"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(true);
            }}
          >
            <circle cx={srcX} cy={srcY} r={20} fill="transparent" />
            <circle cx={srcX} cy={srcY} r={8.5} fill="var(--honey)" stroke="var(--ink)" strokeWidth={2} />
          </g>
        </>
      ) : (
        <>
          <line x1={24} y1={CY} x2={VIEW_W - 24} y2={CY} stroke="var(--line-strong)" strokeWidth={1.4} />
          {[-30, -20, -10, 10, 20, 30].map((cm) => {
            const x = CX + cm * PX_PER_CM;
            return (
              <g key={cm}>
                <line x1={x} y1={CY - 4} x2={x} y2={CY + 4} stroke="var(--line-strong)" strokeWidth={1.2} />
                <text x={x} y={CY + 17} fontSize={10} textAnchor="middle" className="mono" fill="var(--text-soft)">
                  {Math.abs(cm)}
                </text>
              </g>
            );
          })}

          {[
            { x: CX - fAbs * PX_PER_CM, lbl: "F" },
            { x: CX + fAbs * PX_PER_CM, lbl: "F'" },
            { x: CX - 2 * fAbs * PX_PER_CM, lbl: "2F" },
            { x: CX + 2 * fAbs * PX_PER_CM, lbl: "2F'" },
          ]
            .filter((pt) => pt.x > 26 && pt.x < VIEW_W - 26)
            .map((pt) => (
              <g key={pt.lbl}>
                <circle cx={pt.x} cy={CY} r={3.5} fill="var(--danger)" />
                <text x={pt.x} y={CY - 9} fontSize={11} textAnchor="middle" className="mono" fill="var(--danger)">
                  {pt.lbl}
                </text>
              </g>
            ))}

          {mode === "convex" ? (
            <path
              d={`M ${CX} 36 Q ${CX + 22} ${CY} ${CX} ${VIEW_H - 36} Q ${CX - 22} ${CY} ${CX} 36 Z`}
              fill="var(--honey)"
              fillOpacity={0.22}
              stroke="var(--text)"
              strokeWidth={1.6}
            />
          ) : (
            <path
              d={`M ${CX - 14} 36 Q ${CX - 2} ${CY} ${CX - 14} ${VIEW_H - 36} L ${CX + 14} ${VIEW_H - 36} Q ${CX + 2} ${CY} ${CX + 14} 36 Z`}
              fill="var(--honey)"
              fillOpacity={0.22}
              stroke="var(--text)"
              strokeWidth={1.6}
            />
          )}

          <line x1={objX} y1={objTopY} x2={CX} y2={objTopY} stroke="var(--chart-1)" strokeWidth={2.5} />
          <line
            x1={CX}
            y1={objTopY}
            x2={VIEW_W - 12}
            y2={lineToX(CX, objTopY, fRightX, CY, VIEW_W - 12)}
            stroke="var(--chart-1)"
            strokeWidth={2.5}
          />

          <line
            x1={objX}
            y1={objTopY}
            x2={VIEW_W - 12}
            y2={lineToX(objX, objTopY, CX, CY, VIEW_W - 12)}
            stroke="var(--ok)"
            strokeWidth={2.3}
          />

          {!lens.atFocus && !lens.real && (
            <>
              <line x1={CX} y1={objTopY} x2={imgX} y2={imgTopY} stroke="var(--chart-1)" strokeDasharray="5 4" strokeWidth={1.5} />
              <line x1={CX} y1={CY} x2={imgX} y2={imgTopY} stroke="var(--ok)" strokeDasharray="5 4" strokeWidth={1.5} />
            </>
          )}

          {!lens.atFocus && imgX > 18 && imgX < VIEW_W - 18 && (
            <g opacity={lens.real ? 1 : 0.85}>
              <line
                x1={imgX}
                y1={CY}
                x2={imgX}
                y2={Math.max(22, Math.min(VIEW_H - 22, imgTopY))}
                stroke="var(--chart-5)"
                strokeWidth={3}
                strokeDasharray={lens.real ? undefined : "5 3"}
              />
              <circle cx={imgX} cy={Math.max(22, Math.min(VIEW_H - 22, imgTopY))} r={4} fill="var(--chart-5)" />
              <text x={imgX} y={imgTopY > CY ? Math.min(VIEW_H - 8, imgTopY + 14) : Math.max(16, imgTopY - 8)} fontSize={11} textAnchor="middle" fill="var(--chart-5)">
                Image
              </text>
            </g>
          )}

          <line x1={objX} y1={CY} x2={objX} y2={objTopY} stroke="var(--text)" strokeWidth={3.2} />
          <polygon points={`${objX},${objTopY - 7} ${objX - 5},${objTopY + 3} ${objX + 5},${objTopY + 3}`} fill="var(--text)" />
          <text x={objX} y={objTopY - 12} fontSize={11} textAnchor="middle" fill="var(--text)">
            Object
          </text>

          {!hasInteracted && (
            <text x={objX} y={CY + 34} fontSize={11} fontWeight="600" textAnchor="middle" fill="var(--chart-1)">
              {copy.labs.dragCue}
            </text>
          )}

          <g
            className="lab-handle"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(true);
            }}
          >
            <circle cx={objX} cy={CY} r={22} fill="transparent" />
            <circle cx={objX} cy={CY} r={8} fill="var(--honey)" stroke="var(--ink)" strokeWidth={2} />
          </g>
        </>
      )}
    </svg>
  );

  const controls = (
    <>
      <div className="lab-seg" role="group" aria-label="Optical element">
        {(["convex", "concave", "block"] as const).map((key) => (
          <button key={key} type="button" aria-pressed={mode === key} onClick={() => setMode(key)}>
            {t.modes[key]}
          </button>
        ))}
      </div>

      {mode === "block" ? (
        <>
          <RangeControl
            label={t.controls.incidentAngle}
            value={incDeg}
            min={5}
            max={75}
            step={1}
            displayValue={`${incDeg}\u00B0`}
            onChange={(v) => {
              setIncDeg(v);
              setHasInteracted(true);
            }}
          />
          <RangeControl
            label={t.controls.refractiveIndex}
            value={nGlass}
            min={1.2}
            max={1.8}
            step={0.05}
            displayValue={nGlass.toFixed(2)}
            onChange={(v) => {
              setNGlass(v);
              setHasInteracted(true);
            }}
          />
        </>
      ) : (
        <>
          <RangeControl
            label={t.controls.focalLength}
            value={fAbs}
            min={5}
            max={15}
            step={1}
            displayValue={`${fAbs} cm`}
            onChange={(v) => {
              setFAbs(v);
              setHasInteracted(true);
            }}
          />
          <RangeControl
            label={t.controls.objectDistance}
            value={uCm}
            min={4}
            max={30}
            step={1}
            displayValue={`${uCm} cm`}
            onChange={(v) => {
              setUCm(v);
              setHasInteracted(true);
            }}
          />
          <RangeControl
            label={t.controls.objectHeight}
            value={hCm}
            min={3}
            max={9}
            step={1}
            displayValue={`${hCm} cm`}
            onChange={(v) => {
              setHCm(v);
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
      slug="ray-optics"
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

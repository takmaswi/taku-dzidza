import { Droplets } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { MathText } from "../components/MathText";
import { copy } from "../copy/en";
import { RangeControl } from "./LabControl";
import { LabShell, type LabChallengeItem } from "./LabShell";
import { indicatorSwatch, titrationPH, withinTolerance, type IndicatorKind } from "./mathModel";
import type { TitrationPreset } from "./types";

const VOL_ACID_ML = 25.0;
const CONC_BASE = 0.1;
const MAX_BURETTE_ML = 40.0;

export default function TitrationLab({ preset }: { preset?: TitrationPreset }) {
  const t = copy.labs.items["acid-base-titration"];
  const [indicator, setIndicator] = useState<IndicatorKind>(preset?.indicator ?? "phenolphthalein");
  const [sample, setSample] = useState<"known" | "mystery">(preset?.sample ?? "known");
  const [volAdded, setVolAdded] = useState(preset?.volAdded ?? 0);
  const [dropTick, setDropTick] = useState(0);
  const [hasInteracted, setHasInteracted] = useState(false);

  const concAcid = sample === "known" ? 0.1 : 0.06;

  const reset = useCallback(() => {
    setVolAdded(preset?.volAdded ?? 0);
    setHasInteracted(false);
  }, [preset]);

  const addBase = (delta: number) => {
    setVolAdded((prev) => Math.min(MAX_BURETTE_ML, Math.round((prev + delta) * 10) / 10));
    setDropTick((k) => k + 1);
    setHasInteracted(true);
  };

  const ph = useMemo(() => titrationPH(volAdded, concAcid, VOL_ACID_ML, CONC_BASE), [volAdded, concAcid]);
  const swatch = useMemo(() => indicatorSwatch(ph, indicator), [ph, indicator]);

  const chartX = 335;
  const chartY = 38;
  const chartW = 305;
  const chartH = 225;

  const mapX = (v: number) => chartX + (v / MAX_BURETTE_ML) * chartW;
  const mapY = (p: number) => chartY + chartH - (p / 14) * chartH;

  const fullCurvePoints = useMemo(() => {
    const pts: string[] = [];
    for (let v = 0; v <= MAX_BURETTE_ML; v += 0.25) {
      const val = titrationPH(v, concAcid, VOL_ACID_ML, CONC_BASE);
      pts.push(`${mapX(v).toFixed(1)},${mapY(val).toFixed(1)}`);
    }
    return pts.join(" ");
  }, [concAcid]);

  const recordedCurvePoints = useMemo(() => {
    const pts: string[] = [];
    const steps = Math.max(1, Math.round(volAdded / 0.25));
    for (let i = 0; i <= steps; i++) {
      const v = Math.min(volAdded, i * 0.25);
      const val = titrationPH(v, concAcid, VOL_ACID_ML, CONC_BASE);
      pts.push(`${mapX(v).toFixed(1)},${mapY(val).toFixed(1)}`);
    }
    return pts.join(" ");
  }, [volAdded, concAcid]);

  const buretteFillFrac = Math.max(0.05, 1 - volAdded / MAX_BURETTE_ML);
  const buretteTopY = 26;
  const buretteH = 148;
  const liquidTopY = buretteTopY + (1 - buretteFillFrac) * buretteH;

  const telemetry = [
    { label: t.telemetry.volumeAdded, value: `${volAdded.toFixed(1)} mL` },
    { label: t.telemetry.ph, value: ph.toFixed(2) },
    { label: t.telemetry.colour, value: swatch.label },
  ];

  const challenges: LabChallengeItem[] = useMemo(
    () => [
      {
        ...t.challenges[0],
        kind: "state",
        check: () => sample === "known" && Math.abs(volAdded - 25.0) <= 0.4,
      },
      {
        ...t.challenges[1],
        kind: "number",
        unit: "mol/L",
        check: (ans) => withinTolerance(ans, 0.06, 0.005),
      },
      {
        ...t.challenges[2],
        kind: "choice",
        check: (ans) => ans === "steep",
      },
    ],
    [t.challenges, sample, volAdded],
  );

  const stage = (
    <svg viewBox="0 0 680 320" className="lab-svg" role="img" aria-label={t.title}>
      <rect x={0} y={0} width={680} height={320} fill="transparent" rx={12} />

      <g>
        <rect x={64} y={292} width={170} height={8} rx={3} fill="var(--line-strong)" />
        <rect x={76} y={22} width={6} height={272} fill="var(--line-strong)" />
        <rect x={82} y={76} width={58} height={5} fill="var(--line-strong)" />

        <rect x={140} y={buretteTopY} width={22} height={buretteH} fill="var(--sunken)" stroke="var(--text)" strokeWidth={1.6} />
        <rect
          x={141.5}
          y={liquidTopY}
          width={19}
          height={buretteTopY + buretteH - liquidTopY - 1}
          fill="var(--honey)"
          fillOpacity={0.55}
        />
        {[0, 10, 20, 30, 40].map((ml) => {
          const y = buretteTopY + (ml / MAX_BURETTE_ML) * buretteH;
          return (
            <g key={ml}>
              <line x1={140} y1={y} x2={147} y2={y} stroke="var(--text)" strokeWidth={1.1} />
              <text x={135} y={y + 3.5} fontSize={9.5} textAnchor="end" className="mono" fill="var(--text-soft)">
                {ml}
              </text>
            </g>
          );
        })}

        <polygon points="146,174 156,174 153,198 149,198" fill="var(--sunken)" stroke="var(--text)" strokeWidth={1.4} />
        <rect x={135} y={180} width={32} height={6} rx={2} fill="var(--honey)" stroke="var(--ink)" strokeWidth={1.2} />

        {dropTick > 0 && (
          <circle key={dropTick} cx={151} cy={208} r={3.5} fill="var(--honey)" stroke="var(--ink)" strokeWidth={0.8} />
        )}

        <path
          d="M 138 214 L 164 214 L 164 228 L 198 282 Q 202 290 192 290 L 110 290 Q 100 290 104 282 L 138 228 Z"
          fill="var(--sunken)"
          stroke="var(--text)"
          strokeWidth={1.8}
        />
        {(() => {
          const fillRatio = 0.45 + (volAdded / MAX_BURETTE_ML) * 0.35;
          const topY = 290 - fillRatio * 46;
          const halfW = 44 - (290 - topY) * 0.56;
          return (
            <path
              d={`M ${151 - halfW} ${topY} L ${151 + halfW} ${topY} L 194 282 Q 198 288 190 288 L 112 288 Q 104 288 108 282 Z`}
              fill={swatch.fill}
              fillOpacity={0.85}
            />
          );
        })()}
        <text x={151} y={310} fontSize={11} textAnchor="middle" fill="var(--text-soft)">
          {sample === "known" ? "25.0 mL 0.10 M HCl" : "25.0 mL Unknown HCl"}
        </text>
      </g>

      <g>
        <text x={chartX} y={24} fontSize={12.5} fontWeight="600" fill="var(--text)">
          pH curve
        </text>
        {[0, 7, 14].map((p) => {
          const y = mapY(p);
          return (
            <g key={p}>
              <line
                x1={chartX}
                y1={y}
                x2={chartX + chartW}
                y2={y}
                stroke={p === 7 ? "var(--line-strong)" : "var(--chart-grid)"}
                strokeDasharray={p === 7 ? "4 3" : undefined}
                strokeWidth={1}
              />
              <text x={chartX - 8} y={y + 4} fontSize={10} textAnchor="end" className="mono" fill="var(--text-soft)">
                {p}
              </text>
            </g>
          );
        })}

        <line x1={chartX} y1={chartY} x2={chartX} y2={chartY + chartH} stroke="var(--line-strong)" strokeWidth={1.3} />
        <line x1={chartX} y1={chartY + chartH} x2={chartX + chartW} y2={chartY + chartH} stroke="var(--line-strong)" strokeWidth={1.3} />
        {[0, 10, 20, 30, 40].map((v) => {
          const x = mapX(v);
          return (
            <g key={v}>
              <line x1={x} y1={chartY + chartH} x2={x} y2={chartY + chartH + 4} stroke="var(--line-strong)" />
              <text x={x} y={chartY + chartH + 16} fontSize={10} textAnchor="middle" className="mono" fill="var(--text-soft)">
                {v}
              </text>
            </g>
          );
        })}
        <text x={chartX + chartW / 2} y={chartY + chartH + 34} fontSize={11} textAnchor="middle" fill="var(--text-soft)">
          Volume of 0.10 M NaOH added (mL)
        </text>

        <polyline points={fullCurvePoints} fill="none" stroke="var(--chart-grid)" strokeWidth={1.5} strokeDasharray="3 3" />
        <polyline points={recordedCurvePoints} fill="none" stroke="var(--chart-1)" strokeWidth={2.8} strokeLinejoin="round" />

        <circle cx={mapX(volAdded)} cy={mapY(ph)} r={5} fill="var(--danger)" stroke="var(--raised)" strokeWidth={1.5} />
      </g>
    </svg>
  );

  const controls = (
    <>
      <div className="lab-equation-box">
        <MathText text={"$\\ce{HCl(aq) + NaOH(aq) -> NaCl(aq) + H2O(l)}$"} />
      </div>

      <div className="lab-seg" role="group" aria-label={t.controls.sample}>
        <button
          type="button"
          aria-pressed={sample === "known"}
          onClick={() => {
            setSample("known");
            setVolAdded(0);
            setHasInteracted(true);
          }}
        >
          {t.controls.known}
        </button>
        <button
          type="button"
          aria-pressed={sample === "mystery"}
          onClick={() => {
            setSample("mystery");
            setVolAdded(0);
            setHasInteracted(true);
          }}
        >
          {t.controls.mystery}
        </button>
      </div>

      <div className="lab-seg" role="group" aria-label={t.controls.indicator}>
        <button
          type="button"
          aria-pressed={indicator === "phenolphthalein"}
          onClick={() => {
            setIndicator("phenolphthalein");
            setHasInteracted(true);
          }}
        >
          {t.controls.phenolphthalein}
        </button>
        <button
          type="button"
          aria-pressed={indicator === "methyl-orange"}
          onClick={() => {
            setIndicator("methyl-orange");
            setHasInteracted(true);
          }}
        >
          {t.controls.methylOrange}
        </button>
      </div>

      <div className="actions">
        <button type="button" className="pill small" onClick={() => addBase(0.2)} disabled={volAdded >= MAX_BURETTE_ML}>
          <Droplets size={15} aria-hidden="true" />
          {t.controls.addDrop}
        </button>
        <button type="button" className="pill ghost small" onClick={() => addBase(1.0)} disabled={volAdded >= MAX_BURETTE_ML}>
          {t.controls.addSmall}
        </button>
        <button type="button" className="pill ghost small" onClick={() => addBase(5.0)} disabled={volAdded >= MAX_BURETTE_ML}>
          {t.controls.addPour}
        </button>
      </div>

      <RangeControl
        label={t.telemetry.volumeAdded}
        value={volAdded}
        min={0}
        max={MAX_BURETTE_ML}
        step={0.2}
        displayValue={`${volAdded.toFixed(1)} mL`}
        onChange={(v) => {
          setVolAdded(v);
          setHasInteracted(true);
        }}
      />
    </>
  );

  return (
    <LabShell
      slug="acid-base-titration"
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

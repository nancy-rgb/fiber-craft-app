"use client";

import { useId, useState } from "react";
import { formatCount } from "@/lib/gaugeUnits";
import {
  estimateAdjustedGauge,
  estimateOriginalGauge,
  toolGaugeRatio,
  toolSizesForCraft,
} from "@/lib/math/toolConversionMath";
import type { CraftType, Gauge, ToolInfo } from "@/lib/types/project";

export interface ToolConversionResult {
  gauge: Gauge;
  toolInfo: ToolInfo;
}

interface ToolConverterDrawerProps {
  craftType: CraftType;
  baseGauge: Gauge | null;
  baseStartingStitches?: number | null;
  calculateStartingStitches?: (gauge: Gauge) => number | null;
  startingStitchesLabel?: string;
  displayUnitInches?: number;
  initialToolInfo?: ToolInfo;
  applyLabel?: string;
  onApply?: (result: ToolConversionResult) => void;
}

function ToolSelect({
  id,
  label,
  value,
  craftType,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  craftType: CraftType;
  onChange: (mm: number) => void;
}) {
  return (
    <label htmlFor={id} className="flex min-w-0 flex-col gap-1 text-sm font-medium">
      {label}
      <select
        id={id}
        value={String(value)}
        onChange={(event) => onChange(Number(event.target.value))}
        className="min-h-11 min-w-0 rounded-lg border border-control bg-card px-3 text-base outline-none focus:border-accent"
      >
        {toolSizesForCraft(craftType).map((tool) => (
          <option key={tool.label} value={tool.mm}>
            {tool.label} · {tool.mm} mm
          </option>
        ))}
      </select>
    </label>
  );
}

export function ToolConverterDrawer({
  craftType,
  baseGauge,
  baseStartingStitches = null,
  calculateStartingStitches,
  startingStitchesLabel = "Starting stitches",
  displayUnitInches = 1,
  initialToolInfo,
  applyLabel = "Use adjusted gauge",
  onApply,
}: ToolConverterDrawerProps) {
  const reactId = useId();
  const options = toolSizesForCraft(craftType);
  const fallbackMm =
    options.find((tool) => tool.mm === 5)?.mm ?? options[0]?.mm ?? 5;
  const expectedInitialGauge = initialToolInfo?.baseGauge
    ? estimateAdjustedGauge(
        initialToolInfo.baseGauge,
        initialToolInfo.patternToolMm,
        initialToolInfo.actualToolMm,
      )
    : null;
  const roundingTolerance = 0.005 / displayUnitInches + 1e-9;
  const gaugeClose = (a: number, b: number) =>
    Math.abs(a - b) <= roundingTolerance;
  const storedConversionIsCurrent =
    !initialToolInfo?.baseGauge ||
    (baseGauge !== null &&
      expectedInitialGauge !== null &&
      gaugeClose(
        baseGauge.stitchesPerInch,
        expectedInitialGauge.stitchesPerInch,
      ) &&
      gaugeClose(baseGauge.rowsPerInch, expectedInitialGauge.rowsPerInch));
  const currentToolInfo = storedConversionIsCurrent ? initialToolInfo : undefined;
  const [patternMm, setPatternMm] = useState(
    currentToolInfo?.patternToolMm ?? fallbackMm,
  );
  const [actualMm, setActualMm] = useState(
    currentToolInfo?.actualToolMm ?? fallbackMm,
  );

  const patternTool = options.find((tool) => tool.mm === patternMm) ?? options[0];
  const actualTool = options.find((tool) => tool.mm === actualMm) ?? options[0];
  const referenceGauge =
    currentToolInfo?.baseGauge ??
    (baseGauge && currentToolInfo
      ? estimateOriginalGauge(
          baseGauge,
          currentToolInfo.patternToolMm,
          currentToolInfo.actualToolMm,
        )
      : baseGauge);
  const referenceStartingStitches =
    baseStartingStitches !== null && currentToolInfo
      ? Math.max(
          1,
          Math.round(
            baseStartingStitches /
              toolGaugeRatio(
                currentToolInfo.patternToolMm,
                currentToolInfo.actualToolMm,
              ),
          ),
        )
      : baseStartingStitches;
  const adjustedGauge = referenceGauge
    ? estimateAdjustedGauge(referenceGauge, patternMm, actualMm)
    : null;
  const ratio = toolGaugeRatio(patternMm, actualMm);
  const unchanged = patternMm === actualMm;
  const matchesCurrentConversion =
    currentToolInfo?.patternToolMm === patternMm &&
    currentToolInfo.actualToolMm === actualMm;
  const noOp = currentToolInfo ? matchesCurrentConversion : unchanged;
  const previewGauge = noOp ? baseGauge : adjustedGauge;
  const adjustedStartingStitches =
    (previewGauge && calculateStartingStitches?.(previewGauge)) ??
    (referenceStartingStitches === null
      ? null
      : Math.max(1, Math.round(referenceStartingStitches * ratio)));

  const apply = () => {
    if (!adjustedGauge || !onApply) return;
    onApply({
      gauge: adjustedGauge,
      toolInfo: {
        craftType,
        baseGauge: referenceGauge ?? undefined,
        patternToolMm: patternMm,
        actualToolMm: actualMm,
        label: `${patternTool.label} → ${actualTool.label}`,
      },
    });
  };

  return (
    <details className="rounded-xl border border-border bg-card open:pb-4">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-semibold">
        <span>
          Needle & hook converter
          <span className="block text-xs font-normal text-muted">
            Estimate gauge when substituting tool sizes
          </span>
        </span>
        <span aria-hidden className="text-xl text-muted">
          +
        </span>
      </summary>
      <div className="flex flex-col gap-3 px-4">
        <div className="grid grid-cols-2 gap-3">
          <ToolSelect
            id={`${reactId}-pattern`}
            label="Pattern calls for"
            value={patternMm}
            craftType={craftType}
            onChange={setPatternMm}
          />
          <ToolSelect
            id={`${reactId}-actual`}
            label="I am using"
            value={actualMm}
            craftType={craftType}
            onChange={setActualMm}
          />
        </div>

        {adjustedGauge ? (
          <div className="rounded-lg bg-oat/60 p-3 text-sm" aria-live="polite">
            <p>
              Estimated gauge:{" "}
              <strong>
                {formatCount(adjustedGauge.stitchesPerInch * displayUnitInches)} sts ·{" "}
                {formatCount(adjustedGauge.rowsPerInch * displayUnitInches)} rows
              </strong>{" "}
              {displayUnitInches === 4 ? 'per 4"' : "per inch"}
            </p>
            {referenceStartingStitches !== null && adjustedStartingStitches !== null && (
              <p className="mt-1 text-muted">
                {startingStitchesLabel}: {referenceStartingStitches} →{" "}
                <strong className="text-foreground">
                  {adjustedStartingStitches}
                </strong>{" "}
                ({adjustedStartingStitches - referenceStartingStitches >= 0 ? "+" : ""}
                {adjustedStartingStitches - referenceStartingStitches})
              </p>
            )}
            {unchanged && (
              <p className="mt-1 text-xs text-muted">
                Same tool size selected, so the gauge is unchanged.
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-accent" role="alert">
            Enter a valid gauge before converting tool sizes.
          </p>
        )}

        {onApply && (
          <button
            type="button"
            onClick={apply}
            disabled={!adjustedGauge || noOp}
            className="min-h-11 rounded-lg border border-accent px-3 font-semibold text-accent disabled:opacity-40"
          >
            {applyLabel}
          </button>
        )}
      </div>
    </details>
  );
}

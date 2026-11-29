import { calculateProjectInstructions } from "@/lib/math/projectInstructions";
import { assertPositive, assertValidGauge } from "@/lib/math/validation";
import type {
  CalculatedInstruction,
  CraftType,
  Gauge,
  Project,
} from "@/lib/types/project";

export interface ToolSizeOption {
  label: string;
  mm: number;
  craftType: CraftType;
}

export const KNITTING_NEEDLE_SIZES: ToolSizeOption[] = [
  ["US 0", 2],
  ["US 1", 2.25],
  ["US 2", 2.75],
  ["US 3", 3.25],
  ["US 4", 3.5],
  ["US 5", 3.75],
  ["US 6", 4],
  ["US 7", 4.5],
  ["US 8", 5],
  ["US 9", 5.5],
  ["US 10", 6],
  ["US 10.5", 6.5],
  ["US 11", 8],
  ["US 13", 9],
  ["US 15", 10],
  ["US 17", 12],
].map(([label, mm]) => ({
  label: label as string,
  mm: mm as number,
  craftType: "knitting",
}));

export const CROCHET_HOOK_SIZES: ToolSizeOption[] = [
  ["B-1", 2.25],
  ["C-2", 2.75],
  ["D-3", 3.25],
  ["E-4", 3.5],
  ["F-5", 3.75],
  ["G-6", 4],
  ["7", 4.5],
  ["H-8", 5],
  ["I-9", 5.5],
  ["J-10", 6],
  ["K-10.5", 6.5],
  ["L-11", 8],
  ["M/N-13", 9],
  ["N/P-15", 10],
  ["P-16", 11.5],
  ["Q", 15],
].map(([label, mm]) => ({
  label: label as string,
  mm: mm as number,
  craftType: "crochet",
}));

export const toolSizesForCraft = (craftType: CraftType) =>
  craftType === "knitting" ? KNITTING_NEEDLE_SIZES : CROCHET_HOOK_SIZES;

/** Yarn does not scale perfectly with tool diameter; exponent 0.85 keeps the estimate realistic. */
export const TOOL_ELASTICITY_DAMPING = 0.85;

export function toolGaugeRatio(
  patternToolMm: number,
  actualToolMm: number,
): number {
  assertPositive(patternToolMm, "patternToolMm");
  assertPositive(actualToolMm, "actualToolMm");
  return Math.pow(patternToolMm / actualToolMm, TOOL_ELASTICITY_DAMPING);
}

export function estimateAdjustedGauge(
  baseGauge: Gauge,
  patternToolMm: number,
  actualToolMm: number,
): Gauge {
  assertValidGauge(baseGauge);
  const ratio = toolGaugeRatio(patternToolMm, actualToolMm);
  return {
    stitchesPerInch: baseGauge.stitchesPerInch * ratio,
    rowsPerInch: baseGauge.rowsPerInch * ratio,
  };
}

/** Undo a prior conversion so changing the actual tool does not compound adjustments. */
export function estimateOriginalGauge(
  adjustedGauge: Gauge,
  patternToolMm: number,
  actualToolMm: number,
): Gauge {
  assertValidGauge(adjustedGauge);
  const ratio = toolGaugeRatio(patternToolMm, actualToolMm);
  return {
    stitchesPerInch: adjustedGauge.stitchesPerInch / ratio,
    rowsPerInch: adjustedGauge.rowsPerInch / ratio,
  };
}

export function recalculatePatternWithGauge(
  project: Project,
  gauge: Gauge,
): CalculatedInstruction[] {
  return calculateProjectInstructions(project, gauge);
}

export function recalculatePatternForTool(
  project: Project,
  patternToolMm: number,
  actualToolMm: number,
): CalculatedInstruction[] {
  return recalculatePatternWithGauge(
    project,
    estimateAdjustedGauge(project.gauge, patternToolMm, actualToolMm),
  );
}


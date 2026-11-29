import { describe, expect, it } from "vitest";
import {
  CROCHET_HOOK_SIZES,
  estimateAdjustedGauge,
  estimateOriginalGauge,
  KNITTING_NEEDLE_SIZES,
  recalculatePatternForTool,
} from "@/lib/math/toolConversionMath";
import { calculateGarmentPattern } from "@/lib/math/garmentMath";
import type { Project } from "@/lib/types/project";

const baseGauge = { stitchesPerInch: 5, rowsPerInch: 7 };

describe("tool size lookup tables", () => {
  it("covers standard US knitting needle sizes through US 17", () => {
    expect(KNITTING_NEEDLE_SIZES[0]).toMatchObject({ label: "US 0", mm: 2 });
    expect(KNITTING_NEEDLE_SIZES.at(-1)).toMatchObject({
      label: "US 17",
      mm: 12,
    });
    expect(KNITTING_NEEDLE_SIZES).toContainEqual(
      expect.objectContaining({ label: "US 8", mm: 5 }),
    );
  });

  it("covers standard US crochet hook letters from B-1 to Q", () => {
    expect(CROCHET_HOOK_SIZES[0]).toMatchObject({ label: "B-1", mm: 2.25 });
    expect(CROCHET_HOOK_SIZES.at(-1)).toMatchObject({ label: "Q", mm: 15 });
    expect(CROCHET_HOOK_SIZES).toContainEqual(
      expect.objectContaining({ label: "H-8", mm: 5 }),
    );
  });
});

describe("estimateAdjustedGauge", () => {
  it("returns the same gauge when the tool size does not change", () => {
    expect(estimateAdjustedGauge(baseGauge, 5, 5)).toEqual(baseGauge);
  });

  it("uses fewer stitches and rows per inch for a larger tool", () => {
    const adjusted = estimateAdjustedGauge(baseGauge, 4, 5);
    expect(adjusted.stitchesPerInch).toBeLessThan(baseGauge.stitchesPerInch);
    expect(adjusted.rowsPerInch).toBeLessThan(baseGauge.rowsPerInch);
  });

  it("uses more stitches and rows per inch for a smaller tool", () => {
    const adjusted = estimateAdjustedGauge(baseGauge, 5, 4);
    expect(adjusted.stitchesPerInch).toBeGreaterThan(baseGauge.stitchesPerInch);
    expect(adjusted.rowsPerInch).toBeGreaterThan(baseGauge.rowsPerInch);
  });

  it("damps the inverse diameter ratio for yarn elasticity", () => {
    const adjusted = estimateAdjustedGauge(baseGauge, 4, 5);
    const undamped = baseGauge.stitchesPerInch * (4 / 5);
    expect(adjusted.stitchesPerInch).toBeGreaterThan(undamped);
    expect(adjusted.stitchesPerInch).toBeCloseTo(
      baseGauge.stitchesPerInch * Math.pow(4 / 5, 0.85),
    );
  });

  it("inverts a prior conversion without compounding", () => {
    const adjusted = estimateAdjustedGauge(baseGauge, 4, 5);
    const original = estimateOriginalGauge(adjusted, 4, 5);
    expect(original.stitchesPerInch).toBeCloseTo(baseGauge.stitchesPerInch);
    expect(original.rowsPerInch).toBeCloseTo(baseGauge.rowsPerInch);
  });

  it("rejects non-positive tool sizes", () => {
    expect(() => estimateAdjustedGauge(baseGauge, 0, 5)).toThrow(RangeError);
    expect(() => estimateAdjustedGauge(baseGauge, 4, -1)).toThrow(RangeError);
  });
});

describe("recalculatePatternForTool", () => {
  const garmentData = {
    chestWidthInches: 20,
    bodyLengthInches: 24,
    sleeveLengthInches: 18,
    sleeveUpperArmInches: 14,
    neckWidthInches: 8,
    easeInches: 4,
  };
  const project: Project = {
    id: "p1",
    title: "Sweater",
    craftType: "knitting",
    category: "garment",
    gauge: baseGauge,
    garmentData,
    hatData: null,
    sockData: null,
    amigurumiShapes: [],
    colorworkData: null,
    instructions: [],
    currentStepIndex: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };

  it("re-runs the garment engine with the adjusted gauge", () => {
    const adjustedGauge = estimateAdjustedGauge(baseGauge, 4, 5);
    expect(recalculatePatternForTool(project, 4, 5)).toEqual(
      calculateGarmentPattern(garmentData, adjustedGauge),
    );
  });

  it("re-runs the amigurumi engine with piece and assembly labels", () => {
    const amigurumi: Project = {
      ...project,
      craftType: "crochet",
      category: "amigurumi",
      garmentData: null,
      amigurumiShapes: [
        {
          id: "body",
          type: "sphere",
          name: "Body",
          maxDiameterInches: 2,
          heightInches: 2,
        },
      ],
    };
    const steps = recalculatePatternForTool(amigurumi, 5, 4);
    expect(steps[0].label).toBe("Body · Rnd 1");
    expect(steps.at(-1)?.label).toBe("Body · Finish");
    expect(steps.length).toBeGreaterThan(2);
  });

  it("rejects unsupported project categories", () => {
    expect(() =>
      recalculatePatternForTool(
        { ...project, category: "uploaded-image", garmentData: null },
        4,
        5,
      ),
    ).toThrow(/cannot be recalculated/);
  });
});

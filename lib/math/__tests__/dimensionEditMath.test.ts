import { describe, expect, it } from "vitest";
import {
  buildDimensionDiff,
  calculateDimensionUpdate,
  preservedProgressIndex,
} from "@/lib/math/dimensionEditMath";
import { calculateGarmentPlan } from "@/lib/math/garmentMath";
import { calculateSockPlan } from "@/lib/math/sockMath";
import type { AmigurumiShape, Project } from "@/lib/types/project";

const gauge = { stitchesPerInch: 5, rowsPerInch: 7 };

const garmentData = {
  chestWidthInches: 20,
  bodyLengthInches: 18,
  sleeveLengthInches: 18,
  sleeveUpperArmInches: 14,
  neckWidthInches: 8,
  easeInches: 4,
};

function project(overrides: Partial<Project>): Project {
  return {
    id: "p1",
    title: "Project",
    craftType: "knitting",
    category: "garment",
    gauge,
    garmentData,
    hatData: null,
    sockData: null,
    amigurumiShapes: [],
    colorworkData: null,
    instructions: [],
    currentStepIndex: 0,
    secondaryRowCount: 4,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("calculateDimensionUpdate", () => {
  it("recalculates garment row counts while preserving the current step index", () => {
    const current = project({ currentStepIndex: 2 });
    const nextGarmentData = { ...garmentData, bodyLengthInches: 21 };
    const result = calculateDimensionUpdate(current, {
      garmentData: nextGarmentData,
    });

    const before = calculateGarmentPlan(garmentData, gauge);
    const after = calculateGarmentPlan(nextGarmentData, gauge);
    expect(after.bodyRows).toBeGreaterThan(before.bodyRows);
    expect(result.currentStepIndex).toBe(2);
    expect(result.instructions.some((step) =>
      step.instructionText.includes(`${after.bodyRows} rows total`),
    )).toBe(true);
    expect(result.update.currentStepIndex).toBe(2);
    expect(result.update.secondaryRowCount).toBeUndefined();
  });

  it("recalculates future sock foot rounds without resetting progress", () => {
    const sockData = {
      footCircumferenceInches: 8.5,
      footLengthInches: 8,
      cuffLengthInches: 6,
      negativeEasePercent: 10,
    };
    const current = project({
      category: "sock",
      garmentData: null,
      sockData,
      currentStepIndex: 5,
    });
    const nextSockData = { ...sockData, footLengthInches: 9.5 };
    const result = calculateDimensionUpdate(current, { sockData: nextSockData });

    expect(calculateSockPlan(nextSockData, gauge).footPlainRounds).toBeGreaterThan(
      calculateSockPlan(sockData, gauge).footPlainRounds,
    );
    expect(result.currentStepIndex).toBe(5);
    expect(result.instructions.length).toBeGreaterThan(5);
  });

  it("recalculates hat stitch counts at the same step position", () => {
    const hatData = {
      headCircumferenceInches: 21,
      brimStyle: "single" as const,
      ribbingType: "2x2" as const,
      bodyStyle: "standard" as const,
      crownStyle: "dome" as const,
    };
    const current = project({
      category: "hat",
      garmentData: null,
      hatData,
      currentStepIndex: 1,
    });
    const result = calculateDimensionUpdate(current, {
      hatData: { ...hatData, headCircumferenceInches: 23 },
    });

    expect(result.currentStepIndex).toBe(1);
    expect(result.instructions[0].stitchCount).toBeGreaterThan(0);
    expect(result.instructions[0].instructionText).toContain(
      `Cast on ${result.instructions[0].stitchCount} sts`,
    );
  });

  it("clamps progress only when the regenerated amigurumi pattern becomes shorter", () => {
    const shape: AmigurumiShape = {
      id: "body",
      type: "cylinder",
      name: "Body",
      maxDiameterInches: 3,
      heightInches: 5,
    };
    const current = project({
      category: "amigurumi",
      craftType: "crochet",
      garmentData: null,
      amigurumiShapes: [shape],
    });
    const original = calculateDimensionUpdate(current, {
      amigurumiShapes: [shape],
    });
    const currentAtEnd = {
      ...current,
      currentStepIndex: original.instructions.length - 1,
    };
    const shorterShape = { ...shape, heightInches: 2 };
    const result = calculateDimensionUpdate(currentAtEnd, {
      amigurumiShapes: [shorterShape],
    });

    expect(result.instructions.length).toBeLessThan(original.instructions.length);
    expect(result.currentStepIndex).toBe(result.instructions.length - 1);
  });
});

describe("preservedProgressIndex", () => {
  it("keeps the same numeric index when enough steps remain", () => {
    expect(
      preservedProgressIndex(3, [
        { stepNumber: 1, label: "a", instructionText: "", stitchCount: 0 },
        { stepNumber: 2, label: "b", instructionText: "", stitchCount: 0 },
        { stepNumber: 3, label: "c", instructionText: "", stitchCount: 0 },
        { stepNumber: 4, label: "d", instructionText: "", stitchCount: 0 },
      ]),
    ).toBe(3);
  });
});

describe("buildDimensionDiff", () => {
  it("reports the garment body-row change shown before saving", () => {
    const diff = buildDimensionDiff(project({}), {
      garmentData: { ...garmentData, bodyLengthInches: 21 },
    });
    expect(diff).toContainEqual(
      expect.objectContaining({
        label: "Body rows",
        before: 126,
        after: 147,
        unit: "rows",
      }),
    );
  });

  it("does not report long-tail crown rounds when the clamped schedule is unchanged", () => {
    const hatData = {
      headCircumferenceInches: 21,
      brimStyle: "single" as const,
      ribbingType: "2x2" as const,
      bodyStyle: "standard" as const,
      crownStyle: "long-tail" as const,
      tailLengthInches: 5,
    };
    const diff = buildDimensionDiff(
      project({ category: "hat", garmentData: null, hatData }),
      { hatData: { ...hatData, tailLengthInches: 6 } },
    );

    expect(diff.some((line) => line.label === "Crown rounds")).toBe(false);
  });
});

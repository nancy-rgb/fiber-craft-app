import { calculateAmigurumiShape } from "@/lib/math/amigurumiMath";
import { calculateGarmentPlan } from "@/lib/math/garmentMath";
import { calculateHatPlan, longTailCrownSchedule } from "@/lib/math/hatMath";
import { calculateProjectInstructions } from "@/lib/math/projectInstructions";
import { calculateSockPlan } from "@/lib/math/sockMath";
import type {
  CalculatedInstruction,
  Project,
  ProjectUpdate,
} from "@/lib/types/project";

export type DimensionDataUpdate = Partial<
  Pick<Project, "garmentData" | "hatData" | "sockData" | "amigurumiShapes">
>;

export interface DimensionUpdateCalculation {
  instructions: CalculatedInstruction[];
  currentStepIndex: number;
  update: ProjectUpdate;
}

/** Keep the numeric step position, clamping only when the regenerated pattern is shorter. */
export function preservedProgressIndex(
  currentStepIndex: number,
  instructions: CalculatedInstruction[],
): number {
  if (instructions.length === 0) return 0;
  return Math.min(Math.max(0, Math.round(currentStepIndex)), instructions.length - 1);
}

export function calculateDimensionUpdate(
  project: Project,
  dataUpdate: DimensionDataUpdate,
): DimensionUpdateCalculation {
  const nextProject = { ...project, ...dataUpdate };
  const instructions = calculateProjectInstructions(nextProject, project.gauge);
  const currentStepIndex = preservedProgressIndex(
    project.currentStepIndex,
    instructions,
  );
  return {
    instructions,
    currentStepIndex,
    update: {
      ...dataUpdate,
      instructions,
      currentStepIndex,
    },
  };
}

export interface DimensionDiffLine {
  label: string;
  before: number;
  after: number;
  unit: string;
}

const changedLine = (
  label: string,
  before: number,
  after: number,
  unit: string,
): DimensionDiffLine[] =>
  before === after ? [] : [{ label, before, after, unit }];

export function buildDimensionDiff(
  project: Project,
  dataUpdate: DimensionDataUpdate,
): DimensionDiffLine[] {
  const nextProject = { ...project, ...dataUpdate };
  switch (project.category) {
    case "garment": {
      if (!project.garmentData || !nextProject.garmentData) return [];
      const before = calculateGarmentPlan(project.garmentData, project.gauge);
      const after = calculateGarmentPlan(nextProject.garmentData, project.gauge);
      return [
        ...changedLine("Body rows", before.bodyRows, after.bodyRows, "rows"),
        ...changedLine("Sleeve rows", before.sleeveRows, after.sleeveRows, "rows"),
        ...changedLine("Panel stitches", before.panelStitches, after.panelStitches, "sts"),
        ...changedLine("Neck stitches", before.neckStitches, after.neckStitches, "sts"),
        ...changedLine("Shoulder stitches", before.shoulderStitches, after.shoulderStitches, "sts"),
        ...changedLine("Sleeve top stitches", before.sleeveTopStitches, after.sleeveTopStitches, "sts"),
      ];
    }
    case "hat": {
      if (!project.hatData || !nextProject.hatData) return [];
      const before = calculateHatPlan(project.hatData, project.gauge);
      const after = calculateHatPlan(nextProject.hatData, project.gauge);
      const crownRounds = (
        inputs: NonNullable<Project["hatData"]>,
        plan: ReturnType<typeof calculateHatPlan>,
      ) =>
        inputs.crownStyle === "long-tail"
          ? longTailCrownSchedule(
              plan.bodyStitches,
              inputs.tailLengthInches ?? 5,
              project.gauge.rowsPerInch,
            ).totalRounds
          : plan.crownRounds;
      return [
        ...changedLine("Cast-on stitches", before.castOn, after.castOn, "sts"),
        ...changedLine("Brim rounds", before.brimRounds, after.brimRounds, "rounds"),
        ...changedLine("Body rounds", before.bodyRounds, after.bodyRounds, "rounds"),
        ...changedLine(
          "Crown rounds",
          crownRounds(project.hatData, before),
          crownRounds(nextProject.hatData, after),
          "rounds",
        ),
      ];
    }
    case "sock": {
      if (!project.sockData || !nextProject.sockData) return [];
      const before = calculateSockPlan(project.sockData, project.gauge);
      const after = calculateSockPlan(nextProject.sockData, project.gauge);
      return [
        ...changedLine("Cast-on stitches", before.castOn, after.castOn, "sts"),
        ...changedLine(
          "Leg rounds",
          before.legRibRounds + before.legPlainRounds,
          after.legRibRounds + after.legPlainRounds,
          "rounds",
        ),
        ...changedLine("Heel flap rows", before.heelFlapRows, after.heelFlapRows, "rows"),
        ...changedLine("Foot rounds before toe", before.footPlainRounds, after.footPlainRounds, "rounds"),
      ];
    }
    case "amigurumi":
      return nextProject.amigurumiShapes.flatMap((shape, index) => {
        const previousShape = project.amigurumiShapes[index];
        if (!previousShape) return [];
        const beforeSteps = calculateAmigurumiShape(previousShape, project.gauge);
        const afterSteps = calculateAmigurumiShape(shape, project.gauge);
        const name = shape.name.trim() || `Piece ${index + 1}`;
        const beforeRounds = beforeSteps.filter((step) => step.label !== "Finish").length;
        const afterRounds = afterSteps.filter((step) => step.label !== "Finish").length;
        const beforeMax = Math.max(...beforeSteps.map((step) => step.stitchCount));
        const afterMax = Math.max(...afterSteps.map((step) => step.stitchCount));
        return [
          ...changedLine(`${name} rounds`, beforeRounds, afterRounds, "rounds"),
          ...changedLine(`${name} max stitches`, beforeMax, afterMax, "sts"),
        ];
      });
    default:
      return [];
  }
}

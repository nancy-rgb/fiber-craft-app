import { calculateAmigurumiShape, calculateAssembly } from "@/lib/math/amigurumiMath";
import { calculateGarmentPattern } from "@/lib/math/garmentMath";
import { calculateHatPattern } from "@/lib/math/hatMath";
import { calculateSockPattern } from "@/lib/math/sockMath";
import { PIECE_SEPARATOR } from "@/lib/projectProgress";
import type {
  AmigurumiShape,
  CalculatedInstruction,
  Gauge,
  Project,
} from "@/lib/types/project";

const pieceName = (shape: AmigurumiShape, index: number) =>
  shape.name.trim() || `Piece ${index + 1}`;

export function calculateAmigurumiProjectInstructions(
  shapes: AmigurumiShape[],
  gauge: Gauge,
): CalculatedInstruction[] {
  return shapes
    .flatMap((shape, index) =>
      calculateAmigurumiShape(shape, gauge).map((step) => ({
        ...step,
        label: `${pieceName(shape, index)}${PIECE_SEPARATOR}${step.label}`,
      })),
    )
    .concat(
      calculateAssembly(shapes, gauge, pieceName).map((step) => ({
        ...step,
        label: `Assembly${PIECE_SEPARATOR}${step.label}`,
      })),
    )
    .map((step, index) => ({ ...step, stepNumber: index + 1 }));
}

export function calculateProjectInstructions(
  project: Project,
  gauge: Gauge,
): CalculatedInstruction[] {
  switch (project.category) {
    case "garment":
      if (!project.garmentData) throw new Error("Garment inputs are missing.");
      return calculateGarmentPattern(project.garmentData, gauge);
    case "hat":
      if (!project.hatData) throw new Error("Hat inputs are missing.");
      return calculateHatPattern(project.hatData, gauge);
    case "sock":
      if (!project.sockData) throw new Error("Sock inputs are missing.");
      return calculateSockPattern(project.sockData, gauge);
    case "amigurumi":
      if (project.amigurumiShapes.length === 0) {
        throw new Error("Amigurumi pieces are missing.");
      }
      return calculateAmigurumiProjectInstructions(project.amigurumiShapes, gauge);
    default:
      throw new Error(
        `${project.category} projects cannot be recalculated.`,
      );
  }
}

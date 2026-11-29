"use client";

import { useState, type ReactNode } from "react";
import { NumberField } from "@/components/forms/NumberField";
import {
  buildDimensionDiff,
  calculateDimensionUpdate,
  type DimensionDataUpdate,
} from "@/lib/math/dimensionEditMath";
import type {
  AmigurumiShape,
  GarmentInputs,
  Project,
  ProjectUpdate,
  SockInputs,
} from "@/lib/types/project";

interface EditDimensionsDrawerProps {
  project: Project;
  onSave: (update: ProjectUpdate) => void;
}

function parseNumber(value: string, allowZero = false): number | null {
  const n = Number.parseFloat(value);
  if (!Number.isFinite(n)) return null;
  if (allowZero ? n < 0 : n <= 0) return null;
  return n;
}

const formatNumber = (value: number) => String(Number(value.toFixed(2)));

function DimensionEditor({
  project,
  dataUpdate,
  inputDiffs,
  validationError,
  onCancel,
  onSave,
  children,
}: {
  project: Project;
  dataUpdate: DimensionDataUpdate | null;
  inputDiffs: string[];
  validationError: string | null;
  onCancel: () => void;
  onSave: (update: ProjectUpdate) => void;
  children: ReactNode;
}) {
  let calculation: ReturnType<typeof calculateDimensionUpdate> | null = null;
  let diff: ReturnType<typeof buildDimensionDiff> = [];
  let error = validationError;
  if (!error && dataUpdate) {
    try {
      calculation = calculateDimensionUpdate(project, dataUpdate);
      diff = buildDimensionDiff(project, dataUpdate);
    } catch (caught) {
      error = caught instanceof Error ? caught.message : "Check these dimensions.";
    }
  }

  const changed = inputDiffs.length > 0 && calculation !== null;
  const preservedStep = calculation?.currentStepIndex ?? project.currentStepIndex;
  const progressWasClamped = preservedStep !== project.currentStepIndex;

  return (
    <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
      {children}

      {error ? (
        <p className="rounded-lg bg-accent/10 px-3 py-2 text-sm text-accent" role="alert">
          {error}
        </p>
      ) : (
        <div className="rounded-lg bg-oat/60 p-3 text-sm" aria-live="polite">
          <h3 className="font-semibold">Preview before saving</h3>
          {inputDiffs.length > 0 ? (
            <ul className="mt-1 flex flex-col gap-1">
              {inputDiffs.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-muted">No dimensions have changed yet.</p>
          )}
          {diff.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1 border-t border-border/70 pt-2">
              {diff.map((line) => (
                <li key={line.label}>
                  {line.label} will change from {line.before} to {line.after} {line.unit}.
                </li>
              ))}
            </ul>
          )}
          {diff.some((line) => line.unit === "sts") && (
            <p className="mt-2 rounded-md border border-accent/40 bg-accent/10 px-2 py-1.5 text-xs font-medium text-accent">
              Stitch-count changes affect fabric already worked. The saved instructions assume the new count; restart the affected piece or adjust your live stitches before continuing.
            </p>
          )}
          {calculation && inputDiffs.length > 0 && diff.length === 0 && (
            <p className="mt-2 text-muted">
              These changes round to the same calculated stitch and row counts.
            </p>
          )}
          {calculation && (
            <p className="mt-2 text-muted">
              Steps: {project.instructions.length} → {calculation.instructions.length}.{" "}
              {progressWasClamped
                ? `Your progress will move to Step ${preservedStep + 1}, the new final step.`
                : `Your current progress (Step ${project.currentStepIndex + 1}) will be preserved.`}
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 rounded-lg border border-border bg-card font-semibold"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!calculation || !changed}
          onClick={() => calculation && onSave(calculation.update)}
          className="min-h-11 rounded-lg bg-accent font-semibold text-accent-foreground disabled:opacity-40"
        >
          Save dimensions
        </button>
      </div>
    </div>
  );
}

function useDimensionInputs<T extends string>(values: Record<T, string>) {
  const [draft, setDraft] = useState(values);
  const patch = (key: T) => (value: string) =>
    setDraft((previous) => ({ ...previous, [key]: value }));
  return { draft, patch };
}

const GARMENT_FIELDS: { key: keyof GarmentInputs; label: string; allowZero?: boolean }[] = [
  { key: "chestWidthInches", label: "Chest width" },
  { key: "bodyLengthInches", label: "Body length" },
  { key: "sleeveLengthInches", label: "Sleeve length" },
  { key: "sleeveUpperArmInches", label: "Upper arm" },
  { key: "neckWidthInches", label: "Neck width" },
  { key: "easeInches", label: "Ease", allowZero: true },
];

function GarmentDimensionForm({
  project,
  onCancel,
  onSave,
}: {
  project: Project;
  onCancel: () => void;
  onSave: (update: ProjectUpdate) => void;
}) {
  const original = project.garmentData!;
  const { draft, patch } = useDimensionInputs(
    Object.fromEntries(
      GARMENT_FIELDS.map(({ key }) => [key, String(original[key])]),
    ) as Record<keyof GarmentInputs, string>,
  );

  const parsed = {} as GarmentInputs;
  let valid = true;
  for (const field of GARMENT_FIELDS) {
    const value = parseNumber(draft[field.key], field.allowZero);
    if (value === null) valid = false;
    else parsed[field.key] = value;
  }
  const inputDiffs = GARMENT_FIELDS.flatMap(({ key, label }) =>
    valid && parsed[key] !== original[key]
      ? [`${label}: ${formatNumber(original[key])}" → ${formatNumber(parsed[key])}"`]
      : [],
  );

  return (
    <DimensionEditor
      project={project}
      dataUpdate={valid ? { garmentData: parsed } : null}
      inputDiffs={inputDiffs}
      validationError={valid ? null : "Enter positive measurements for every dimension."}
      onCancel={onCancel}
      onSave={onSave}
    >
      <div className="grid grid-cols-2 gap-2">
        {GARMENT_FIELDS.map(({ key, label }) => (
          <NumberField
            key={key}
            id={`edit-${key}`}
            label={label}
            value={draft[key]}
            onChange={patch(key)}
            suffix="in"
          />
        ))}
      </div>
    </DimensionEditor>
  );
}

function HatDimensionForm({
  project,
  onCancel,
  onSave,
}: {
  project: Project;
  onCancel: () => void;
  onSave: (update: ProjectUpdate) => void;
}) {
  const original = project.hatData!;
  const usesTail = original.crownStyle === "long-tail";
  const { draft, patch } = useDimensionInputs({
    headCircumferenceInches: String(original.headCircumferenceInches),
    tailLengthInches: String(original.tailLengthInches ?? 5),
  });
  const head = parseNumber(draft.headCircumferenceInches);
  const tail = parseNumber(draft.tailLengthInches);
  const valid = head !== null && (!usesTail || tail !== null);
  const next = valid
    ? {
        ...original,
        headCircumferenceInches: head,
        ...(usesTail ? { tailLengthInches: tail! } : {}),
      }
    : null;
  const inputDiffs = next
    ? [
        ...(next.headCircumferenceInches !== original.headCircumferenceInches
          ? [
              `Head circumference: ${formatNumber(original.headCircumferenceInches)}" → ${formatNumber(next.headCircumferenceInches)}"`,
            ]
          : []),
        ...(usesTail && next.tailLengthInches !== original.tailLengthInches
          ? [
              `Tail length: ${formatNumber(original.tailLengthInches ?? 5)}" → ${formatNumber(next.tailLengthInches ?? 5)}"`,
            ]
          : []),
      ]
    : [];

  return (
    <DimensionEditor
      project={project}
      dataUpdate={next ? { hatData: next } : null}
      inputDiffs={inputDiffs}
      validationError={valid ? null : "Enter positive measurements."}
      onCancel={onCancel}
      onSave={onSave}
    >
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          id="edit-head-circumference"
          label="Head circumference"
          value={draft.headCircumferenceInches}
          onChange={patch("headCircumferenceInches")}
          suffix="in"
        />
        {usesTail && (
          <NumberField
            id="edit-tail-length"
            label="Tail length"
            value={draft.tailLengthInches}
            onChange={patch("tailLengthInches")}
            suffix="in"
          />
        )}
      </div>
    </DimensionEditor>
  );
}

const SOCK_FIELDS: { key: keyof SockInputs; label: string; suffix: string; allowZero?: boolean }[] = [
  { key: "footCircumferenceInches", label: "Foot circumference", suffix: "in" },
  { key: "footLengthInches", label: "Foot length", suffix: "in" },
  { key: "cuffLengthInches", label: "Leg length", suffix: "in" },
  { key: "negativeEasePercent", label: "Negative ease", suffix: "%", allowZero: true },
];

function SockDimensionForm({
  project,
  onCancel,
  onSave,
}: {
  project: Project;
  onCancel: () => void;
  onSave: (update: ProjectUpdate) => void;
}) {
  const original = project.sockData!;
  const { draft, patch } = useDimensionInputs({
    footCircumferenceInches: String(original.footCircumferenceInches),
    footLengthInches: String(original.footLengthInches),
    cuffLengthInches: String(original.cuffLengthInches),
    negativeEasePercent: String(original.negativeEasePercent),
  });

  const values = {
    footCircumferenceInches: parseNumber(draft.footCircumferenceInches),
    footLengthInches: parseNumber(draft.footLengthInches),
    cuffLengthInches: parseNumber(draft.cuffLengthInches),
    negativeEasePercent: parseNumber(draft.negativeEasePercent, true),
  };
  const valid =
    values.footCircumferenceInches !== null &&
    values.footLengthInches !== null &&
    values.cuffLengthInches !== null &&
    values.negativeEasePercent !== null &&
    values.negativeEasePercent < 100;
  const next = valid
    ? {
        ...original,
        footCircumferenceInches: values.footCircumferenceInches!,
        footLengthInches: values.footLengthInches!,
        cuffLengthInches: values.cuffLengthInches!,
        negativeEasePercent: values.negativeEasePercent!,
      }
    : null;
  const inputDiffs = next
    ? SOCK_FIELDS.flatMap(({ key, label, suffix }) =>
        next[key] !== original[key]
          ? [
              `${label}: ${formatNumber(original[key] as number)}${suffix === "in" ? '"' : "%"} → ${formatNumber(next[key] as number)}${suffix === "in" ? '"' : "%"}`,
            ]
          : [],
      )
    : [];

  return (
    <DimensionEditor
      project={project}
      dataUpdate={next ? { sockData: next } : null}
      inputDiffs={inputDiffs}
      validationError={valid ? null : "Enter valid measurements and ease below 100%."}
      onCancel={onCancel}
      onSave={onSave}
    >
      <div className="grid grid-cols-2 gap-2">
        {SOCK_FIELDS.map(({ key, label, suffix }) => (
          <NumberField
            key={key}
            id={`edit-${key}`}
            label={label}
            value={draft[key as keyof typeof draft]}
            onChange={patch(key as keyof typeof draft)}
            suffix={suffix}
          />
        ))}
      </div>
    </DimensionEditor>
  );
}

interface AmigurumiDraft {
  maxDiameterInches: string;
  heightInches: string;
  chainLength: string;
}

function AmigurumiDimensionForm({
  project,
  onCancel,
  onSave,
}: {
  project: Project;
  onCancel: () => void;
  onSave: (update: ProjectUpdate) => void;
}) {
  const [drafts, setDrafts] = useState<AmigurumiDraft[]>(
    project.amigurumiShapes.map((shape) => ({
      maxDiameterInches: String(shape.maxDiameterInches),
      heightInches: String(shape.heightInches),
      chainLength: shape.chainLength ? String(shape.chainLength) : "",
    })),
  );

  let valid = drafts.length === project.amigurumiShapes.length;
  const shapes: AmigurumiShape[] = project.amigurumiShapes.map((shape, index) => {
    const draft = drafts[index] ?? {
      maxDiameterInches: "",
      heightInches: "",
      chainLength: "",
    };
    const maxDiameterInches = parseNumber(draft.maxDiameterInches);
    const heightInches = parseNumber(draft.heightInches);
    const chainLength = draft.chainLength.trim()
      ? parseNumber(draft.chainLength)
      : undefined;
    if (
      maxDiameterInches === null ||
      heightInches === null ||
      (draft.chainLength.trim() !== "" && chainLength == null)
    ) {
      valid = false;
    }
    return {
      ...shape,
      maxDiameterInches: maxDiameterInches ?? shape.maxDiameterInches,
      heightInches: heightInches ?? shape.heightInches,
      chainLength: chainLength ?? undefined,
    };
  });
  const inputDiffs = valid
    ? project.amigurumiShapes.flatMap((shape, index) => {
        const next = shapes[index];
        const name = shape.name.trim() || `Piece ${index + 1}`;
        return [
          ...(next.maxDiameterInches !== shape.maxDiameterInches
            ? [`${name} diameter: ${formatNumber(shape.maxDiameterInches)}" → ${formatNumber(next.maxDiameterInches)}"`]
            : []),
          ...(next.heightInches !== shape.heightInches
            ? [`${name} height: ${formatNumber(shape.heightInches)}" → ${formatNumber(next.heightInches)}"`]
            : []),
          ...(next.chainLength !== shape.chainLength
            ? [`${name} foundation chain: ${shape.chainLength ?? "auto"} → ${next.chainLength ?? "auto"}`]
            : []),
        ];
      })
    : [];

  const patchDraft = (index: number, key: keyof AmigurumiDraft) => (value: string) =>
    setDrafts((previous) =>
      previous.map((draft, draftIndex) =>
        draftIndex === index ? { ...draft, [key]: value } : draft,
      ),
    );

  return (
    <DimensionEditor
      project={project}
      dataUpdate={valid ? { amigurumiShapes: shapes } : null}
      inputDiffs={inputDiffs}
      validationError={valid ? null : "Enter positive dimensions for every piece."}
      onCancel={onCancel}
      onSave={onSave}
    >
      <div className="flex flex-col gap-3">
        {project.amigurumiShapes.map((shape, index) => (
          <fieldset key={shape.id} className="rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-semibold">
              {shape.name.trim() || `Piece ${index + 1}`}
            </legend>
            <div className="grid grid-cols-2 gap-2">
              <NumberField
                id={`edit-piece-${index}-diameter`}
                label="Max diameter"
                value={drafts[index]?.maxDiameterInches ?? ""}
                onChange={patchDraft(index, "maxDiameterInches")}
                suffix="in"
              />
              <NumberField
                id={`edit-piece-${index}-height`}
                label="Height"
                value={drafts[index]?.heightInches ?? ""}
                onChange={patchDraft(index, "heightInches")}
                suffix="in"
              />
              {shape.type === "oval" && (
                <NumberField
                  id={`edit-piece-${index}-chain`}
                  label="Foundation chain"
                  value={drafts[index]?.chainLength ?? ""}
                  onChange={patchDraft(index, "chainLength")}
                  hint="Leave blank for automatic sizing"
                />
              )}
            </div>
          </fieldset>
        ))}
      </div>
    </DimensionEditor>
  );
}

function DimensionForm({
  project,
  onCancel,
  onSave,
}: {
  project: Project;
  onCancel: () => void;
  onSave: (update: ProjectUpdate) => void;
}) {
  if (project.category === "garment" && project.garmentData) {
    return <GarmentDimensionForm project={project} onCancel={onCancel} onSave={onSave} />;
  }
  if (project.category === "hat" && project.hatData) {
    return <HatDimensionForm project={project} onCancel={onCancel} onSave={onSave} />;
  }
  if (project.category === "sock" && project.sockData) {
    return <SockDimensionForm project={project} onCancel={onCancel} onSave={onSave} />;
  }
  if (project.category === "amigurumi" && project.amigurumiShapes.length > 0) {
    return <AmigurumiDimensionForm project={project} onCancel={onCancel} onSave={onSave} />;
  }
  return null;
}

export function EditDimensionsDrawer({ project, onSave }: EditDimensionsDrawerProps) {
  const [open, setOpen] = useState(false);
  const supported =
    (project.category === "garment" && project.garmentData !== null) ||
    (project.category === "hat" && project.hatData !== null) ||
    (project.category === "sock" && project.sockData !== null) ||
    (project.category === "amigurumi" && project.amigurumiShapes.length > 0);
  if (!supported) return null;

  return (
    <section className="rounded-xl border border-border bg-card p-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left font-semibold"
      >
        <span>
          Edit dimensions
          <span className="block text-xs font-normal text-muted">
            Recalculate remaining steps without losing progress
          </span>
        </span>
        <span aria-hidden className="text-xl text-muted">
          {open ? "−" : "+"}
        </span>
      </button>
      {open && (
        <DimensionForm
          key={`${project.id}-${project.category}`}
          project={project}
          onCancel={() => setOpen(false)}
          onSave={(update) => {
            onSave(update);
            setOpen(false);
          }}
        />
      )}
    </section>
  );
}

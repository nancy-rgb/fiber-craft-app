"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ColorworkChart } from "@/components/ColorworkChart";
import { Segmented } from "@/components/forms/Segmented";
import { GarmentPreview } from "@/components/GarmentPreview";
import { HatPreview } from "@/components/HatPreview";
import { PatternImageTracker } from "@/components/PatternImageTracker";
import { EditDimensionsDrawer } from "@/components/project/EditDimensionsDrawer";
import { ToolConverterDrawer } from "@/components/tools/ToolConverterModal";
import {
  cellAspect,
  colorAbbreviations,
  readsRightToLeft,
  rowRuns,
} from "@/lib/math/colorworkMath";
import { calculateGarmentPlan } from "@/lib/math/garmentMath";
import {
  estimateOriginalGauge,
  recalculatePatternForTool,
  recalculatePatternWithGauge,
} from "@/lib/math/toolConversionMath";
import { activePieceIndex, garmentSection } from "@/lib/projectProgress";
import { useProjectStore } from "@/lib/store/useProjectStore";
import type { Project, ProjectUpdate } from "@/lib/types/project";
import { formatProjectCategory } from "@/lib/utils";

const Scene3D = dynamic(() => import("@/components/amigurumi/Scene3D"), {
  ssr: false,
  loading: () => (
    <div className="mx-auto h-72 w-full max-w-sm animate-pulse rounded-xl bg-oat/50" />
  ),
});

function buzz(duration = 50) {
  if ("vibrate" in navigator) navigator.vibrate(duration);
}

const DEFAULT_SECONDARY_COUNTER_LABEL = "Row / Repeat";

interface SecondaryCounterProps {
  count: number;
  label: string;
  onIncrement: () => void;
  onDecrement: () => void;
  onReset: () => void;
  onLabelChange: (label: string) => void;
}

function SecondaryCounter({
  count,
  label,
  onIncrement,
  onDecrement,
  onReset,
  onLabelChange,
}: SecondaryCounterProps) {
  const act = (action: () => void) => () => {
    buzz(30);
    action();
  };

  return (
    <section
      aria-label="Secondary row or repeat counter"
      className="rounded-2xl border-2 border-moss bg-card p-3 shadow-sm"
    >
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <label
            htmlFor="secondary-counter-label"
            className="text-xs font-semibold uppercase tracking-wider text-muted"
          >
            Counter name
          </label>
          <input
            id="secondary-counter-label"
            value={label}
            onChange={(event) => onLabelChange(event.target.value)}
            placeholder={DEFAULT_SECONDARY_COUNTER_LABEL}
            className="w-full border-b border-transparent bg-transparent py-1 text-base font-semibold outline-none focus:border-accent"
          />
        </div>
        <div className="min-w-16 text-center" aria-live="polite">
          <span className="block text-4xl font-bold leading-none tabular-nums">
            {count}
          </span>
          <span className="text-xs uppercase tracking-wider text-muted">
            count
          </span>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_1.5fr_1fr] gap-2">
        <button
          type="button"
          onClick={act(onDecrement)}
          disabled={count === 0}
          aria-label="Decrease secondary counter by one"
          className="min-h-11 rounded-xl border border-border bg-background text-lg font-bold disabled:opacity-40"
        >
          −1
        </button>
        <button
          type="button"
          onClick={act(onIncrement)}
          aria-label="Increase secondary counter by one"
          className="min-h-11 rounded-xl bg-moss text-lg font-bold text-moss-foreground active:bg-accent"
        >
          +1
        </button>
        <button
          type="button"
          onClick={act(onReset)}
          disabled={count === 0}
          className="min-h-11 rounded-xl border border-border bg-background text-sm font-semibold disabled:opacity-40"
        >
          Reset
        </button>
      </div>
    </section>
  );
}

function Preview({ project }: { project: Project }) {
  const index = project.currentStepIndex;
  if (project.category === "amigurumi") {
    if (project.amigurumiShapes.length === 0) return null;
    return (
      <Scene3D
        shapes={project.amigurumiShapes}
        gauge={project.gauge}
        activeIndex={activePieceIndex(project.instructions, index)}
      />
    );
  }
  if (project.category === "hat") {
    if (!project.hatData) return null;
    return <HatPreview inputs={project.hatData} />;
  }
  if (!project.garmentData) return null;
  try {
    const plan = calculateGarmentPlan(project.garmentData, project.gauge);
    const step = project.instructions[index];
    return (
      <GarmentPreview
        inputs={project.garmentData}
        gauge={project.gauge}
        plan={plan}
        active={step ? garmentSection(step.label) : null}
      />
    );
  } catch {
    return null;
  }
}

export function ProjectWorkingView() {
  // Read the id from the URL, not route params: offline, the prerendered
  // shell's params hold OFFLINE_SHELL_ID instead of the real id.
  const id = decodeURIComponent(usePathname().split("/")[2] ?? "");
  const hasHydrated = useProjectStore((s) => s.hasHydrated);
  const project = useProjectStore((s) => s.projects[id]);
  const setCurrentStepIndex = useProjectStore((s) => s.setCurrentStepIndex);
  const updateProject = useProjectStore((s) => s.updateProject);
  const incrementSecondaryCounter = useProjectStore(
    (s) => s.incrementSecondaryCounter,
  );
  const decrementSecondaryCounter = useProjectStore(
    (s) => s.decrementSecondaryCounter,
  );
  const resetSecondaryCounter = useProjectStore(
    (s) => s.resetSecondaryCounter,
  );
  const updateSecondaryCounterLabel = useProjectStore(
    (s) => s.updateSecondaryCounterLabel,
  );
  const setImageLineYPercent = useProjectStore(
    (s) => s.setImageLineYPercent,
  );
  const [resetArmed, setResetArmed] = useState(false);
  const [view, setView] = useState<"chart" | "written">("chart");
  const listRef = useRef<HTMLOListElement>(null);
  const current = project?.currentStepIndex ?? 0;
  const projectId = project?.id;
  const projectCategory = project?.category;
  const persistedImageLineYPercent = project?.imageLineYPercent;
  const [imageLineYPercent, setImageLineY] = useState(20);

  useEffect(() => {
    if (projectCategory !== "uploaded-image") return;
    setImageLineY(persistedImageLineYPercent ?? 20);
  }, [projectId, projectCategory, persistedImageLineYPercent]);

  useEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list || !item) return;
    list.scrollTo({
      top: item.offsetTop - list.clientHeight / 2 + item.clientHeight / 2,
      behavior: "smooth",
    });
  }, [current, hasHydrated, view]);

  useEffect(() => {
    if (!resetArmed) return;
    const timer = setTimeout(() => setResetArmed(false), 3000);
    return () => clearTimeout(timer);
  }, [resetArmed]);

  if (!hasHydrated) return <p className="text-sm text-muted">Loading…</p>;
  if (!project) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Project not found</h1>
        <Link href="/" className="text-sm text-accent underline">
          Back to dashboard
        </Link>
      </div>
    );
  }

  const isUploadedImage = project.category === "uploaded-image";
  const total = project.instructions.length;
  const step = isUploadedImage ? undefined : project.instructions[current];
  const atStart = current === 0;
  const atEnd = isUploadedImage ? false : current >= total - 1;
  const colorwork =
    project.category === "colorwork" ? project.colorworkData : null;
  const abbreviations = colorwork
    ? colorAbbreviations(colorwork.palette)
    : null;
  const colorHex = new Map(colorwork?.palette.map((c) => [c.id, c.hex]));
  const go = (index: number) => setCurrentStepIndex(project.id, index);
  const canConvertTool =
    (project.category === "garment" && project.garmentData !== null) ||
    (project.category === "hat" && project.hatData !== null) ||
    (project.category === "sock" && project.sockData !== null) ||
    (project.category === "amigurumi" && project.amigurumiShapes.length > 0);
  const projectReferenceGauge = project.toolInfo?.baseGauge ?? (project.toolInfo
    ? estimateOriginalGauge(
        project.gauge,
        project.toolInfo.patternToolMm,
        project.toolInfo.actualToolMm,
      )
    : project.gauge);

  const applyToolConversion = ({
    gauge,
    toolInfo,
  }: {
    gauge: typeof project.gauge;
    toolInfo: NonNullable<typeof project.toolInfo>;
  }) => {
    const referenceProject = { ...project, gauge: projectReferenceGauge };
    updateProject(project.id, {
      gauge,
      toolInfo,
      instructions: recalculatePatternForTool(
        referenceProject,
        toolInfo.patternToolMm,
        toolInfo.actualToolMm,
      ),
      currentStepIndex: 0,
    });
    buzz(30);
  };

  const applyDimensionUpdate = (update: ProjectUpdate) => {
    updateProject(project.id, update);
    buzz(30);
  };

  const tap = () => {
    if (atEnd) return;
    buzz();
    go(current + 1);
  };

  const reset = () => {
    if (!resetArmed) {
      setResetArmed(true);
      return;
    }
    setResetArmed(false);
    go(0);
  };

  const stepList = (
    <ol
      ref={listRef}
      className="relative flex max-h-80 flex-col overflow-y-auto rounded-xl border border-border bg-card"
    >
      {project.instructions.map((instruction, index) => {
        const isCurrent = index === current;
        const isDone = index < current;
        return (
          <li key={instruction.stepNumber}>
            <button
              type="button"
              onClick={() => go(index)}
              aria-current={isCurrent ? "step" : undefined}
              className={`flex w-full items-start gap-3 border-b border-border px-4 py-3 text-left last:border-b-0 ${
                isCurrent
                  ? "bg-apricot/45 text-base font-semibold"
                  : "text-sm opacity-50"
              }`}
            >
              <span
                aria-hidden
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs ${
                  isDone
                    ? "border-moss bg-moss text-moss-foreground"
                    : isCurrent
                      ? "border-accent"
                      : "border-border"
                }`}
              >
                {isDone ? "✓" : ""}
              </span>
              <span className={isDone ? "line-through" : ""}>
                {instruction.yarnColor && (
                  <span
                    aria-hidden
                    className="mr-1.5 inline-block size-3 rounded-full border border-border align-middle"
                    style={{ backgroundColor: instruction.yarnColor.hex }}
                  />
                )}
                <span className="font-medium">{instruction.label}:</span>{" "}
                {instruction.instructionText}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{project.title}</h1>
        <p className="text-xs capitalize text-muted">
          {project.craftType} · {formatProjectCategory(project.category)}
        </p>
      </div>

      {canConvertTool && (
        <details className="rounded-xl border border-border bg-card open:pb-3">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3 py-2 text-sm font-semibold">
            Project settings
            <span aria-hidden className="text-lg text-muted">
              +
            </span>
          </summary>
          <div className="flex flex-col gap-3 px-3 pb-1">
            {project.toolInfo?.label && (
              <p className="text-xs text-muted">
                Tool conversion: {project.toolInfo.label}
              </p>
            )}
            <EditDimensionsDrawer
              project={project}
              onSave={applyDimensionUpdate}
            />
            <ToolConverterDrawer
              craftType={project.craftType}
              baseGauge={project.gauge}
              baseStartingStitches={
                project.instructions[0]?.stitchCount ?? null
              }
              calculateStartingStitches={(nextGauge) => {
                try {
                  return (
                    recalculatePatternWithGauge(project, nextGauge)[0]
                      ?.stitchCount ?? null
                  );
                } catch {
                  return null;
                }
              }}
              initialToolInfo={project.toolInfo}
              applyLabel="Recalculate project"
              onApply={applyToolConversion}
            />
          </div>
        </details>
      )}

      {isUploadedImage && project.uploadedImageDataUrl && (
        <section aria-label="Uploaded pattern image" className="flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Drag the highlighter as you work · pinch or zoom to read
          </p>
          <PatternImageTracker
            imageSrc={project.uploadedImageDataUrl}
            alt={`Uploaded pattern for ${project.title}`}
            annotations={project.imageAnnotations ?? []}
            lineYPercent={imageLineYPercent}
            onLineYPercentChange={setImageLineY}
            onLineYPercentCommit={(yPercent) =>
              setImageLineYPercent(project.id, yPercent)
            }
            viewportClassName="max-h-[48vh]"
          />
        </section>
      )}

      {step && (
        <section
          aria-live="polite"
          className="rounded-2xl border-2 border-accent bg-card p-4"
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">
            Now · {step.label}
          </p>
          <p className="mt-1 text-xl font-semibold leading-snug">
            {step.instructionText}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
            {step.stitchCount} sts
            {step.yarnColor && (
              <>
                {" · "}
                <span
                  aria-hidden
                  className="inline-block size-3.5 rounded-full border border-border"
                  style={{ backgroundColor: step.yarnColor.hex }}
                />
                {step.yarnColor.name}
              </>
            )}
          </p>
          {colorwork && abbreviations && (
            <>
              <ul
                aria-label="Stitches in working order"
                className="mt-2 flex flex-wrap gap-1.5"
              >
                {rowRuns(
                  colorwork.cells,
                  current + 1,
                  colorwork.workedInRound,
                ).map((run, i) => (
                  <li
                    key={i}
                    className="flex items-center gap-1 rounded-md border border-border bg-background px-1.5 py-0.5 text-sm tabular-nums"
                  >
                    <span
                      aria-hidden
                      className="size-3 rounded-sm border border-foreground/20"
                      style={{ backgroundColor: colorHex.get(run.colorId) }}
                    />
                    {run.count} {abbreviations.get(run.colorId)}
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-muted">
                {readsRightToLeft(current + 1, colorwork.workedInRound)
                  ? "Read the chart row right to left ←"
                  : "Read the chart row left to right →"}
              </p>
            </>
          )}
        </section>
      )}

      <button
        type="button"
        onClick={tap}
        disabled={atEnd}
        aria-label={
          atEnd
            ? "Pattern complete"
            : isUploadedImage
              ? `Done with row ${current + 1}, go to row ${current + 2}`
              : `Done with step ${current + 1}, go to step ${current + 2}`
        }
        className="flex min-h-[36vh] w-full touch-manipulation select-none flex-col items-center justify-center gap-1 rounded-3xl border-2 border-foreground/15 bg-oat text-foreground shadow-sm transition-transform active:scale-[0.97] disabled:opacity-70"
      >
        <span className="text-xs uppercase tracking-[0.2em] text-muted">
          {isUploadedImage ? "Row" : "Step"}
        </span>
        <span className="text-8xl font-bold tabular-nums leading-none">
          {current + 1}
        </span>
        <span className="text-sm text-muted">
          {isUploadedImage
            ? "tap when row is done"
            : atEnd
              ? `of ${total} · all done!`
              : `of ${total} · tap when done`}
        </span>
      </button>

      <SecondaryCounter
        count={project.secondaryRowCount ?? 0}
        label={
          project.secondaryCounterLabel ?? DEFAULT_SECONDARY_COUNTER_LABEL
        }
        onIncrement={() => incrementSecondaryCounter(project.id)}
        onDecrement={() => decrementSecondaryCounter(project.id)}
        onReset={() => resetSecondaryCounter(project.id)}
        onLabelChange={(label) =>
          updateSecondaryCounterLabel(project.id, label)
        }
      />

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => go(current - 1)}
          disabled={atStart}
          aria-label={isUploadedImage ? "Previous row" : "Previous step"}
          className="min-h-12 rounded-xl border border-border bg-card font-semibold disabled:opacity-40"
        >
          ‹ Back
        </button>
        <button
          type="button"
          onClick={reset}
          disabled={atStart && !resetArmed}
          className={`min-h-12 rounded-xl border font-semibold disabled:opacity-40 ${
            resetArmed
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border bg-card"
          }`}
        >
          {resetArmed ? "Tap to confirm" : "Reset"}
        </button>
        <button
          type="button"
          onClick={() => go(current + 1)}
          disabled={atEnd}
          aria-label={isUploadedImage ? "Next row" : "Next step"}
          className="min-h-12 rounded-xl border border-border bg-card font-semibold disabled:opacity-40"
        >
          Skip ›
        </button>
      </div>

      {colorwork ? (
        <>
          <Segmented
            label="Instructions view"
            value={view}
            onChange={setView}
            options={[
              { value: "chart", label: "Chart view" },
              { value: "written", label: "Written view" },
            ]}
          />
          {view === "chart" ? (
            <section className="rounded-xl border border-border bg-card py-2">
              <ColorworkChart
                grid={colorwork.cells}
                palette={colorwork.palette}
                cellAspect={cellAspect(project.gauge)}
                workedInRound={colorwork.workedInRound}
                activeRow={colorwork.cells.length - 1 - current}
                label={`Colorwork chart with row ${current + 1} highlighted`}
                className="max-h-[60vh]"
              />
            </section>
          ) : (
            stepList
          )}
        </>
      ) : isUploadedImage ? (
        project.instructions.length > 0 && (
          <section className="rounded-xl border border-border bg-card p-3">
            <h2 className="text-sm font-semibold">Checkpoints</h2>
            <ul className="mt-2 flex flex-col gap-1.5 text-sm text-muted">
              {(project.imageAnnotations ?? []).map((annotation) => (
                <li key={annotation.id} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">{annotation.label}</span>
                  <span className="shrink-0 text-xs">
                    {Math.round(annotation.yPercent)}% down
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )
      ) : (
        <>
          <section className="rounded-xl border border-border bg-card p-3">
            <Preview project={project} />
          </section>
          {stepList}
        </>
      )}
    </div>
  );
}

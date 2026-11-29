"use client";

import { Camera, Images, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PatternImageTracker } from "@/components/PatternImageTracker";
import { Section } from "@/components/forms/Section";
import { Segmented } from "@/components/forms/Segmented";
import { useProjectStore } from "@/lib/store/useProjectStore";
import type { CraftType, ImageAnnotation } from "@/lib/types/project";

const MAX_IMAGE_DIMENSION = 2400;
const JPEG_QUALITY = 0.9;
const QUICK_CHECKPOINTS = ["Cast on", "Start shaping", "Bind off"];

const clampPercent = (value: number) => Math.min(100, Math.max(0, value));

async function readPatternImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("Image decode failed"));
      element.src = objectUrl;
    });

    const sourceWidth = image.naturalWidth;
    const sourceHeight = image.naturalHeight;
    if (!sourceWidth || !sourceHeight) throw new Error("Empty image");

    const scale = Math.min(
      1,
      MAX_IMAGE_DIMENSION / Math.max(sourceWidth, sourceHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sourceWidth * scale));
    canvas.height = Math.max(1, Math.round(sourceHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
    if (!dataUrl.startsWith("data:image/jpeg")) {
      throw new Error("Image encoding failed");
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function sortAnnotations(annotations: ImageAnnotation[]) {
  return [...annotations].sort((a, b) => a.yPercent - b.yPercent);
}

export default function ImportPatternPage() {
  const router = useRouter();
  const hasHydrated = useProjectStore((state) => state.hasHydrated);
  const addProjectAsync = useProjectStore((state) => state.addProjectAsync);

  const [title, setTitle] = useState("");
  const [craftType, setCraftType] = useState<CraftType>("knitting");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isReadingImage, setIsReadingImage] = useState(false);
  const [lineYPercent, setLineYPercent] = useState(20);
  const [checkpointLabel, setCheckpointLabel] = useState("");
  const [annotations, setAnnotations] = useState<ImageAnnotation[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setImageError(null);
    setIsReadingImage(true);
    try {
      setImageDataUrl(await readPatternImage(file));
      setLineYPercent(20);
      setAnnotations([]);
    } catch {
      setImageError("Couldn't read that image. Try a JPG, PNG, or screenshot.");
    } finally {
      setIsReadingImage(false);
    }
  };

  const addCheckpoint = (rawLabel: string) => {
    const label = rawLabel.trim();
    if (!label || !imageDataUrl) return;
    setAnnotations((current) =>
      sortAnnotations([
        ...current,
        {
          id: crypto.randomUUID(),
          yPercent: Math.round(clampPercent(lineYPercent) * 10) / 10,
          label,
        },
      ]),
    );
    setCheckpointLabel("");
  };

  const removeCheckpoint = (id: string) =>
    setAnnotations((current) =>
      current.filter((annotation) => annotation.id !== id),
    );

  const canSave =
    hasHydrated && imageDataUrl !== null && !isReadingImage && !isSaving;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSave || !imageDataUrl) return;
    setIsSaving(true);
    setSaveError(null);
    const sorted = sortAnnotations(annotations);
    try {
      const id = await addProjectAsync({
        title: title.trim() || "Imported pattern",
        craftType,
        category: "uploaded-image",
        // Imported images do not use generated gauge math, but gauge is required
        // by the shared project shape.
        gauge: { stitchesPerInch: 1, rowsPerInch: 1 },
        garmentData: null,
        hatData: null,
        sockData: null,
        amigurumiShapes: [],
        colorworkData: null,
        instructions: sorted.map((annotation, index) => ({
          stepNumber: index + 1,
          label: annotation.label,
          instructionText: "Checkpoint in the uploaded pattern image",
          stitchCount: 0,
        })),
        uploadedImageDataUrl: imageDataUrl,
        imageAnnotations: sorted,
        imageLineYPercent: clampPercent(lineYPercent),
      });
      router.push(`/project/${id}`);
    } catch {
      setSaveError(
        "Couldn't save this image. Browser storage may be full; try a smaller image or delete old projects.",
      );
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Import Pattern</h1>
        <p className="mt-1 text-sm text-muted">
          Use a photo or screenshot as an interactive, trackable pattern.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent px-3 text-center text-sm font-semibold text-accent-foreground active:opacity-90">
          <Camera className="size-5 shrink-0" aria-hidden />
          Take Photo of Pattern
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(event) => {
              upload(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
        <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-accent px-3 text-center text-sm font-semibold text-accent active:bg-apricot/30">
          <Images className="size-5 shrink-0" aria-hidden />
          Upload Screenshot / Image
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => {
              upload(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
      </div>

      {isReadingImage && <p className="text-sm text-muted">Loading image…</p>}
      {imageError && (
        <p role="alert" className="text-sm font-medium text-accent">
          {imageError}
        </p>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor="title" className="text-sm font-medium">
          Project name
        </label>
        <input
          id="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Imported pattern"
          className="min-h-11 rounded-lg border border-control bg-card px-3 text-base outline-none focus:border-accent"
        />
      </div>

      <Segmented
        label="Craft"
        value={craftType}
        onChange={setCraftType}
        options={[
          { value: "knitting", label: "Knitting" },
          { value: "crochet", label: "Crochet" },
        ]}
      />

      {imageDataUrl && (
        <>
          <Section
            title="Line tracker"
            description="Drag the highlighter to your current line. Pinch with two fingers or use the zoom buttons, then drag the image to pan."
          >
            <PatternImageTracker
              imageSrc={imageDataUrl}
              alt="Uploaded pattern"
              annotations={annotations}
              lineYPercent={lineYPercent}
              onLineYPercentChange={setLineYPercent}
            />
          </Section>

          <Section
            title="Checkpoints"
            description="Optional. Move the highlighter to a line, then add a marker such as Cast on or Start shaping."
          >
            <div className="flex flex-wrap gap-2">
              {QUICK_CHECKPOINTS.map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => addCheckpoint(label)}
                  className="min-h-10 rounded-full border border-moss px-3 text-sm font-semibold text-moss active:bg-moss active:text-moss-foreground"
                >
                  + {label}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <label htmlFor="checkpoint-label" className="sr-only">
                Custom checkpoint name
              </label>
              <input
                id="checkpoint-label"
                value={checkpointLabel}
                onChange={(event) => setCheckpointLabel(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  addCheckpoint(checkpointLabel);
                }}
                placeholder="Custom checkpoint"
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-control bg-card px-3 text-base outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={() => addCheckpoint(checkpointLabel)}
                disabled={!checkpointLabel.trim()}
                aria-label="Add checkpoint at current line"
                className="flex min-h-11 shrink-0 items-center gap-1 rounded-lg bg-moss px-3 font-semibold text-moss-foreground disabled:opacity-40"
              >
                <Plus className="size-4" aria-hidden />
                Add
              </button>
            </div>
            {annotations.length > 0 && (
              <ul className="flex flex-col gap-2">
                {annotations.map((annotation) => (
                  <li
                    key={annotation.id}
                    className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 text-sm"
                  >
                    <span className="min-w-0 truncate font-medium">
                      {annotation.label}
                    </span>
                    <span className="shrink-0 text-xs text-muted">
                      {Math.round(annotation.yPercent)}% down
                    </span>
                    <button
                      type="button"
                      onClick={() => removeCheckpoint(annotation.id)}
                      aria-label={`Remove ${annotation.label}`}
                      className="min-h-9 min-w-9 shrink-0 text-muted"
                    >
                      <X className="mx-auto size-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}

      {saveError && (
        <p role="alert" className="text-sm font-medium text-accent">
          {saveError}
        </p>
      )}

      <button
        type="submit"
        disabled={!canSave}
        className="min-h-12 rounded-xl bg-accent font-semibold text-accent-foreground disabled:opacity-40"
      >
        {isSaving ? "Saving…" : "Save pattern project"}
      </button>
    </form>
  );
}

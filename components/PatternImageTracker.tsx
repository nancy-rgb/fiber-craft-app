"use client";

import { useEffect, useRef, useState } from "react";
import type { ImageAnnotation } from "@/lib/types/project";

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const clampZoom = (zoom: number) => clamp(zoom, 1, 4);

interface PatternImageTrackerProps {
  imageSrc: string;
  alt: string;
  annotations?: ImageAnnotation[];
  lineYPercent: number;
  onLineYPercentChange: (yPercent: number) => void;
  onLineYPercentCommit?: (yPercent: number) => void;
  className?: string;
  viewportClassName?: string;
}

export function PatternImageTracker({
  imageSrc,
  alt,
  annotations = [],
  lineYPercent,
  onLineYPercentChange,
  onLineYPercentCommit,
  className,
  viewportClassName = "max-h-[65vh]",
}: PatternImageTrackerProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const panRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const pinchRef = useRef<{ startDistance: number; startZoom: number } | null>(
    null,
  );
  const lineDragRef = useRef<{
    pointerId: number;
    startYPercent: number;
  } | null>(null);
  const lineYRef = useRef(lineYPercent);
  const zoomRef = useRef(1);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    lineYRef.current = lineYPercent;
  }, [lineYPercent]);

  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const updateLine = (yPercent: number) => {
    const next = clamp(yPercent, 0, 100);
    lineYRef.current = next;
    onLineYPercentChange(next);
  };

  const updateLineFromClientY = (clientY: number) => {
    const content = contentRef.current;
    if (!content) return;
    const rect = content.getBoundingClientRect();
    if (rect.height <= 0) return;
    updateLine(((clientY - rect.top) / rect.height) * 100);
  };

  const setZoomPreservingCenter = (
    nextZoom: number,
    centerX: number,
    centerY: number,
  ) => {
    const container = scrollRef.current;
    if (!container) return;
    const oldZoom = zoomRef.current;
    const next = clampZoom(nextZoom);
    if (next === oldZoom) return;

    const contentX = (container.scrollLeft + centerX) / oldZoom;
    const contentY = (container.scrollTop + centerY) / oldZoom;
    zoomRef.current = next;
    setZoom(next);
    requestAnimationFrame(() => {
      container.scrollLeft = contentX * next - centerX;
      container.scrollTop = contentY * next - centerY;
    });
  };

  const zoomAroundCenter = (factor: number) => {
    const container = scrollRef.current;
    if (!container) return;
    setZoomPreservingCenter(
      zoomRef.current * factor,
      container.clientWidth / 2,
      container.clientHeight / 2,
    );
  };

  const pointerDistance = () => {
    const points = [...pointersRef.current.values()];
    if (points.length < 2) return 0;
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  };

  const restartPan = () => {
    const container = scrollRef.current;
    const first = pointersRef.current.entries().next().value as
      | [number, { x: number; y: number }]
      | undefined;
    if (!container || !first) return;
    panRef.current = {
      pointerId: first[0],
      startX: first[1].x,
      startY: first[1].y,
      scrollLeft: container.scrollLeft,
      scrollTop: container.scrollTop,
    };
  };

  const beginPinch = () => {
    panRef.current = null;
    pinchRef.current = {
      startDistance: pointerDistance(),
      startZoom: zoomRef.current,
    };
    if (lineDragRef.current) {
      updateLine(lineDragRef.current.startYPercent);
      lineDragRef.current = null;
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // The pointer can already be captured by a child control.
    }
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size === 1) restartPan();
    if (pointersRef.current.size === 2) beginPinch();
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    const container = scrollRef.current;
    if (!container) return;

    if (pinchRef.current && pointersRef.current.size >= 2) {
      const startDistance = pinchRef.current.startDistance;
      if (startDistance <= 0) return;
      const points = [...pointersRef.current.values()];
      const clientCenterX = (points[0].x + points[1].x) / 2;
      const clientCenterY = (points[0].y + points[1].y) / 2;
      const rect = container.getBoundingClientRect();
      const nextZoom =
        pinchRef.current.startZoom * (pointerDistance() / startDistance);
      setZoomPreservingCenter(
        nextZoom,
        clientCenterX - rect.left,
        clientCenterY - rect.top,
      );
      return;
    }

    const pan = panRef.current;
    if (pan && pan.pointerId === event.pointerId) {
      container.scrollLeft = pan.scrollLeft - (event.clientX - pan.startX);
      container.scrollTop = pan.scrollTop - (event.clientY - pan.startY);
    }
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (lineDragRef.current?.pointerId === event.pointerId) {
      lineDragRef.current = null;
      onLineYPercentCommit?.(lineYRef.current);
    }
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 1) restartPan();
    if (pointersRef.current.size === 0) panRef.current = null;
  };

  const linePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.stopPropagation();
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is best-effort; direct moves still update the bar.
    }
    if (pointersRef.current.size >= 2) {
      beginPinch();
      return;
    }
    lineDragRef.current = {
      pointerId: event.pointerId,
      startYPercent: lineYRef.current,
    };
    updateLineFromClientY(event.clientY);
  };

  const linePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pinchRef.current) return;
    if (lineDragRef.current?.pointerId !== event.pointerId) return;
    event.stopPropagation();
    updateLineFromClientY(event.clientY);
  };

  const linePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (pinchRef.current) return;
    if (lineDragRef.current?.pointerId !== event.pointerId) return;
    event.stopPropagation();
    lineDragRef.current = null;
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size === 1) restartPan();
    if (pointersRef.current.size === 0) panRef.current = null;
    onLineYPercentCommit?.(lineYRef.current);
  };

  const revealLine = (yPercent: number) => {
    const container = scrollRef.current;
    const content = contentRef.current;
    if (!container || !content) return;
    const lineY = (yPercent / 100) * content.offsetHeight;
    const margin = 40;
    const visibleTop = container.scrollTop + margin;
    const visibleBottom = container.scrollTop + container.clientHeight - margin;
    if (lineY < visibleTop) container.scrollTop = lineY - margin;
    else if (lineY > visibleBottom) {
      container.scrollTop = lineY - container.clientHeight + margin;
    }
  };

  const lineKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const delta =
      event.key === "ArrowDown"
        ? 1
        : event.key === "ArrowUp"
          ? -1
          : event.key === "PageDown"
            ? 10
            : event.key === "PageUp"
              ? -10
              : null;
    if (delta === null) return;
    event.preventDefault();
    const next = clamp(lineYRef.current + delta, 0, 100);
    updateLine(next);
    revealLine(next);
    onLineYPercentCommit?.(next);
  };

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-border bg-card ${className ?? ""}`}
    >
      <div
        ref={scrollRef}
        className={`${viewportClassName} touch-none overflow-auto overscroll-contain`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        <div
          ref={contentRef}
          className="relative"
          style={{ width: `${zoom * 100}%` }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- local uploaded image data */}
          <img
            src={imageSrc}
            alt={alt}
            draggable={false}
            className="block w-full select-none"
          />

          {annotations.map((annotation, index) => (
            <div
              key={annotation.id}
              aria-hidden
              className="pointer-events-none absolute inset-x-0"
              style={{ top: `${annotation.yPercent}%` }}
            >
              <div className="border-t-2 border-dashed border-moss/80" />
              <span className="absolute right-1 top-0 max-w-[70%] truncate rounded-md bg-moss px-1.5 py-0.5 text-xs font-semibold text-moss-foreground shadow-sm">
                {index + 1}. {annotation.label}
              </span>
            </div>
          ))}

          <div
            role="slider"
            tabIndex={0}
            aria-label="Pattern line tracker"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(lineYPercent)}
            className="absolute inset-x-0 z-10 h-9 -translate-y-1/2 cursor-ns-resize touch-none outline-none focus-visible:ring-2 focus-visible:ring-accent"
            style={{ top: `${lineYPercent}%` }}
            onPointerDown={linePointerDown}
            onPointerMove={linePointerMove}
            onPointerUp={linePointerEnd}
            onPointerCancel={linePointerEnd}
            onKeyDown={lineKeyDown}
          >
            <div className="absolute inset-x-0 top-1/2 h-4 -translate-y-1/2 border-y-2 border-accent bg-apricot/45" />
          </div>
        </div>
      </div>

      <div className="absolute bottom-2 right-2 z-20 flex items-center overflow-hidden rounded-lg border border-border bg-card/95 text-sm font-semibold shadow-sm">
        <button
          type="button"
          onClick={() => zoomAroundCenter(1 / 1.25)}
          disabled={zoom <= 1}
          aria-label="Zoom out"
          className="min-h-9 min-w-9 disabled:opacity-35"
        >
          −
        </button>
        <span className="min-w-12 text-center text-xs tabular-nums">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => zoomAroundCenter(1.25)}
          disabled={zoom >= 4}
          aria-label="Zoom in"
          className="min-h-9 min-w-9 disabled:opacity-35"
        >
          +
        </button>
      </div>
    </div>
  );
}
